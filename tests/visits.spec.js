const { test, expect, seed, book, saved, open, toast, TODAY } = require('./support');

// Visits: several days with someone, kept as one entry that counts once, when it ends.
const AD = { lat: -34.93, lon: 138.6, cc: 'AU', admin: 'South Australia', country: 'Australia', label: 'Adelaide' };
const BNE = { lat: -27.47, lon: 153.03, cc: 'AU', admin: 'Queensland', country: 'Australia', label: 'Brisbane' };
const people = () => [
  { id: 'f-gran', name: 'Gran Munger', tier: 'close', place: 'Newcastle', lastReach: '2026-10-01', reaches: ['2026-10-01'] },
  { id: 'f-ben', name: 'Ben Ward', tier: 'close', lastReach: '2026-11-10', reaches: ['2026-11-10'] },
  { id: 'f-mia', name: 'Mia Chen', tier: 'close', place: 'Adelaide', geo: AD, last: '2026-08-01', history: ['2026-08-01'] },
];
const meta = (more = {}) => ({ seenIntro: true, seenSetup: true, travel: { home: 'Brisbane', homeGeo: BNE }, settings: { checkin: 'daily' }, ...more });
const visit = (over = {}) => ({ id: 'v-1', ids: ['f-gran'], date: '2026-12-06', end: '2026-12-10', time: '', what: '', place: 'Adelaide', geo: AD, ...over });

test.describe('Visits', () => {
  test('planning several days saves one visit, with a trip for the place and a row in the week ahead', async ({ page }) => {
    await seed(page, book(people(), { meta: meta() }));
    await open(page);
    await page.evaluate(() => openLog('plan', ['f-gran'], '2026-12-11'));
    await page.locator('#lMulti').check();
    await expect(page.locator('#lTitle')).toHaveText('Plan a visit');
    await expect(page.locator('#lWhenLbl')).toHaveText('From');
    await expect(page.locator('#lTimeBox')).toBeHidden();
    await expect(page.locator('#lEnd')).toHaveValue('2026-12-13');
    await page.locator('#lEnd').fill('2026-12-15');
    await page.locator('#lEnd').dispatchEvent('change');
    await page.evaluate(g => ppSet('lPlace', 'Adelaide', g), AD);
    await page.locator('#lSave').click();
    await expect(toast(page)).toHaveText(/Visit with Gran planned\. Fri 11 to Tue 15 Dec\./);
    const s = await saved(page);
    expect(s.plans).toHaveLength(1);
    expect(s.plans[0]).toMatchObject({ ids: ['f-gran'], date: '2026-12-11', end: '2026-12-15', place: 'Adelaide', time: '' });
    expect(s.trips.filter(t => t.visit === s.plans[0].id)).toMatchObject([{ place: 'Adelaide', start: '2026-12-11', end: '2026-12-15', with: ['f-gran'] }]);
    expect(await page.evaluate(() => tlEntries().filter(e => e.k === 'plan').map(e => tlText(e)))).toEqual([['Visit with Gran', 'Fri 11 to Tue 15 Dec · Adelaide · Planned']]);
    expect(await page.evaluate(() => tlEntries().filter(e => e.k === 'trip').length)).toBe(0);
  });

  test('a visit at home makes no trip', async ({ page }) => {
    await seed(page, book(people(), { meta: meta() }));
    await open(page);
    await page.evaluate(() => openLog('plan', ['f-gran'], '2026-12-11'));
    await page.locator('#lMulti').check();
    await page.evaluate(g => ppSet('lPlace', 'Brisbane', g), BNE);
    await page.locator('#lSave').click();
    const s = await saved(page);
    expect(s.plans[0].place).toBe('Brisbane');
    expect(s.trips).toEqual([]);
  });

  test('during a visit, Home shows one quiet line and they are left out of suggestions', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [visit()] }));
    await open(page);
    await expect(page.locator('#visitLine')).toContainText('With Gran in Adelaide');
    await expect(page.locator('#visitLine')).toContainText('Day 3 of 5');
    await expect(page.locator('#ci h3')).not.toHaveText('Gran Munger');
    expect(await page.evaluate(() => ciRecent(JSON.parse(localStorage.getItem('tend-book-v1')).friends.find(f => f.id === 'f-gran')))).toBe(true);
    await page.locator('#visitLine [data-act=visitNote]').click();
    await expect(page.locator('#pText')).toBeFocused();
  });

  test('the last day says so, and with several people you pick who the moment is about', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [visit({ ids: ['f-gran', 'f-ben'], date: '2026-12-05', end: TODAY, place: '' })] }));
    await open(page);
    await expect(page.locator('#visitLine')).toContainText('With Gran and Ben');
    await expect(page.locator('#visitLine')).toContainText('Last day');
    await page.locator('#visitLine [data-act=visitNote]').click();
    await expect(page.locator('#visitLine [data-act=visitNote]')).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#visitLine [data-act=visitNoteFor][data-id=f-ben]').click();
    await expect(page.locator('#pText')).toBeFocused();
  });

  test('a long visit line names the first two and how many others, with a pencil on the right', async ({ page }) => {
    const ps = people().concat([{ id: 'f-amy', name: 'Amy Fox', tier: 'close' }]);
    await seed(page, book(ps, { meta: meta(), plans: [visit({ ids: ['f-gran', 'f-ben', 'f-mia', 'f-amy'] })] }));
    await open(page);
    const line = page.locator('#visitLine');
    await expect(line.locator('.vt b')).toHaveText('With Gran, Ben and 2\u00a0others in Adelaide');
    // Commas stay with the name before them.
    expect(await line.locator('.nlw').evaluateAll(els => els.map(e => e.textContent))).toEqual(['Gran,', '2\u00a0others', 'in Adelaide']);
    const note = line.getByRole('button', { name: 'Note a moment' });
    await expect(note).toHaveClass(/vnote/);
    const [t, b] = await Promise.all([line.locator('.vtx').boundingBox(), note.boundingBox()]);
    expect(b.x).toBeGreaterThanOrEqual(t.x + t.width - 1);
    expect(b.y).toBeLessThan(t.y + t.height);
    // Choosing who the moment is about still lists everyone.
    await note.click();
    await expect(line.locator('[data-act=visitNoteFor]')).toHaveCount(4);
  });

  test('friends who live in the visit’s place come up, the person you’re visiting doesn’t', async ({ page }) => {
    const ps = people();
    ps[0].place = 'Adelaide'; ps[0].geo = AD;
    await seed(page, book(ps, { meta: meta(), plans: [visit()], trips: [{ id: 't-1', place: 'Adelaide', geo: AD, start: '2026-12-06', end: '2026-12-10', told: [], visit: 'v-1', with: ['f-gran'] }] }));
    await open(page);
    const t = await page.evaluate(() => { const a = activeTravel(); return a && a.friends.map(f => f.id); });
    expect(t).toEqual(['f-mia']);
    expect(await page.evaluate(() => focusNow().f.id)).toBe('f-mia');
  });

  test('afterwards, one tap notes it as one catch-up dated the last day', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [visit({ date: '2026-12-03', end: '2026-12-07' })] }));
    await open(page);
    await expect(page.locator('#planCard h3')).toHaveText('Visit with Gran');
    await expect(page.locator('#planCard')).toContainText('Thu 3 to Mon 7 Dec · Adelaide');
    await expect(page.locator('#planCard')).toContainText('How was your time together?');
    await page.locator('#planCard [data-act=planYes]').click();
    await expect(page.locator('#lTitle')).toHaveText('Log a visit');
    await expect(page.locator('#lDate')).toHaveValue('2026-12-03');
    await expect(page.locator('#lEnd')).toHaveValue('2026-12-07');
    await page.locator('#lSave').click();
    await expect(toast(page)).toContainText('Time with Gran noted');
    await expect(toast(page)).toContainText('noted, Thu 3 to Mon 7 Dec.');
    const s = await saved(page);
    expect(s.plans).toEqual([]);
    expect(s.events).toMatchObject([{ type: 'catch', ids: ['f-gran'], date: '2026-12-07', start: '2026-12-03', place: 'Adelaide' }]);
    const gran = s.friends.find(f => f.id === 'f-gran');
    expect(gran.last).toBe('2026-12-07');
    expect(gran.history.filter(d => d >= '2026-12-03')).toEqual(['2026-12-07']);
    expect(await page.evaluate(() => tlEntries('f-gran').filter(e => e.start).map(e => tlText(e, 'f-gran')))).toEqual([['Visit', 'Thu 3 to Mon 7 Dec · Adelaide']]);
  });

  test('plans changed takes the trip away too', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [visit({ date: '2026-12-03', end: '2026-12-07' })], trips: [{ id: 't-1', place: 'Adelaide', geo: AD, start: '2026-12-03', end: '2026-12-07', told: [], visit: 'v-1', with: ['f-gran'] }] }));
    await open(page);
    await page.locator('#planCard [data-act=planNo]').click();
    const s = await saved(page);
    expect(s.plans).toEqual([]);
    expect(s.trips).toEqual([]);
  });

  test('a visit can be logged after the fact, and unticking puts the date back', async ({ page }) => {
    await seed(page, book(people(), { meta: meta() }));
    await open(page);
    await page.evaluate(() => openLog('catch', ['f-ben']));
    await page.locator('#lMulti').check();
    await expect(page.locator('#lDate')).toHaveValue('2026-12-06');
    await expect(page.locator('#lEnd')).toHaveValue(TODAY);
    await page.locator('#lMulti').uncheck();
    await expect(page.locator('#lDate')).toHaveValue(TODAY);
    await expect(page.locator('#lEndBox')).toBeHidden();
    await page.locator('#lMulti').check();
    await page.locator('#lSave').click();
    const s = await saved(page);
    expect(s.events).toMatchObject([{ type: 'catch', ids: ['f-ben'], date: TODAY, start: '2026-12-06' }]);
  });

  test('the evening after a visit ends, the nudge asks how it was', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [visit({ date: '2026-12-04', end: '2026-12-07' })] }));
    await open(page);
    const np = await page.evaluate(() => nudgePlan());
    expect(np[TODAY].m.t).toBe('How was your time with Gran?');
  });

  test('broken dates are dropped when a book loads', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [visit({ end: '2026-12-01' })], events: [{ id: 'e-1', type: 'catch', ids: ['f-ben'], date: '2026-12-01', start: '2026-12-05', what: '' }] }));
    await open(page);
    await page.evaluate(() => persist());
    const s = await saved(page);
    expect(s.plans[0].end).toBeUndefined();
    expect(s.events[0].start).toBeUndefined();
  });
});
