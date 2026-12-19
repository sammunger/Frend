const { test, expect, seed, book, saved, open } = require('./support');

// The smaller Home cards share one shape: a tint, an icon and a short title, one line, faces, one clear button.
const f = (id, name, more = {}) => ({ id, name, tier: 'close', ...more });
const people = () => [
  f('f-tom', 'Tom Nguyen', { last: '2026-09-01', history: ['2026-09-01'] }),
  f('f-ben', 'Ben Ward', { last: '2026-08-01', history: ['2026-08-01'] }),
  f('f-mia', 'Mia Chen', { last: '2026-07-01', history: ['2026-07-01'] }),
  f('f-cy', 'Cy Park', { last: '2026-06-01', history: ['2026-06-01'] }),
  f('f-di', 'Di Moss', { last: '2026-05-01', history: ['2026-05-01'] }),
];
const meta = (more = {}) => ({ seenIntro: true, seenSetup: true, ...more });
const all = page => page.evaluate(() => document.getElementById('also').classList.add('all'));

test.describe('Home cards', () => {
  test('How did it go? is a quick question with answers right on the card', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [{ id: 'p-1', ids: ['f-tom'], date: '2026-12-07', time: '', what: 'Coffee' }] }));
    await open(page);
    await all(page);
    const card = page.locator('#planCard');
    await expect(card).toHaveClass(/qcard/);
    await expect(card.locator('.qk')).toContainText('Coffee with Tom · Mon 7 Dec');
    await expect(card.locator('.qq')).toHaveText('Did it go ahead?');
    await expect(card.locator('.qk .xe[data-id=f-tom]')).toBeVisible();
    await card.locator('[data-act=planYes]').click();
    await expect(page.locator('#lSave')).toBeVisible();
  });

  test('one tap on It did notes the catch-up, says thanks and folds away', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [{ id: 'p-1', ids: ['f-tom'], date: '2026-12-07', time: '', what: 'Coffee' }] }));
    await open(page);
    await all(page);
    await page.locator('#planCard [data-act=planQuick]').click();
    await expect(page.locator('#planCard .kthx')).toContainText('Lovely. Noted.');
    await expect(page.locator('#toast')).toContainText('Undo');
    await expect(page.locator('#planSec')).toBeHidden();
    const s = await saved(page);
    expect(s.plans).toEqual([]);
    expect(s.events).toMatchObject([{ type: 'catch', ids: ['f-tom'], date: '2026-12-07', what: 'Coffee' }]);
    expect(s.friends.find(x => x.id === 'f-tom').last).toBe('2026-12-07');
  });

  test('moving soon shows three faces to plan with, everyone on +2, and a farewell for all', async ({ page }) => {
    await seed(page, book(people(), { meta: meta({ move: { city: 'Melbourne', date: '2026-12-30', applied: false } }) }));
    await open(page);
    await all(page);
    const card = page.locator('#moveCard');
    await expect(card.locator('h3')).toHaveText('Moving to Melbourne');
    await expect(card.locator('.bdk')).toHaveText('Wed 30 Dec · in 22 days');
    await expect(card.locator('.bdi')).toHaveCount(3);
    await card.locator('[data-act=mvMore]').click();
    await expect(card.locator('.bdi')).toHaveCount(5);
    await card.locator('[data-act=mvFarewell]').click();
    await expect(page.locator('#lWhat')).toHaveValue('Farewell before the move');
    await expect(page.locator('#lWho .tok, #lWho [data-id]')).not.toHaveCount(0);
  });

  test('a regular catch-up shows faces, and tapping one marks them as missing it', async ({ page }) => {
    const circle = { id: 'c-1', name: 'Church', members: ['f-tom', 'f-ben', 'f-mia'], sched: { every: 7, day: 0 } };
    await seed(page, book(people(), { meta: meta(), circles: [circle] }));
    await open(page);
    const faces = page.locator('#regs .rfaces .bdi');
    await expect(faces).toHaveCount(3);
    await expect(page.locator('#regs [data-rsave]')).toHaveText('Everyone was there');
    await faces.nth(1).click();
    await expect(faces.nth(1)).toHaveAttribute('aria-pressed', 'false');
    await expect(faces.nth(1)).toContainText('Missed');
    await expect(page.locator('#regs [data-rsave]')).toHaveText('Save (2 there)');
  });

  test('after a regular catch-up, the one who missed it gets a message button', async ({ page }) => {
    const circle = { id: 'c-1', name: 'Church', members: ['f-tom', 'f-ben', 'f-mia'], sched: { every: 7, day: 0 },
      sessions: { '2026-12-06': { there: ['f-tom', 'f-mia'], missed: ['f-ben'], followed: [] } } };
    await seed(page, book(people(), { meta: meta(), circles: [circle] }));
    await open(page);
    const card = page.locator('#regs .regf');
    await expect(card.locator('h3')).toHaveText('Missed at church');
    await expect(card.locator('[data-rmsg]')).toHaveText('Message Ben');
    await card.locator('[data-rdone]').click();
    const s = await saved(page);
    expect(s.circles[0].sessions['2026-12-06'].followed).toEqual(['f-ben']);
  });

  test('each family has its own shape', async ({ page }) => {
    await seed(page, book(people(), { meta: meta({ move: { city: 'Melbourne', date: '2026-12-30', applied: false }, firstUse: '2026-10-01' }),
      plans: [{ id: 'p-1', ids: ['f-tom'], date: '2026-12-07', time: '', what: '' }],
      events: [{ id: 'e-1', type: 'catch', ids: ['f-ben'], date: '2025-12-07', what: 'Christmas markets in the rain' }] }));
    await open(page);
    await all(page);
    // people lead with faces, then a title, with the hills
    await expect(page.locator('#moveCard')).toHaveClass(/pcard/);
    await expect(page.locator('#moveCard > .bdp')).toBeVisible();
    await expect(page.locator('#moveCard svg.xart')).toHaveCount(1);
    // a quick question: one big question and a soft question mark
    await expect(page.locator('#planCard .qq')).toBeVisible();
    await expect(page.locator('#planCard .kglyph')).toHaveText('?');
    // a memory: a quote
    await expect(page.locator('#otdCard .mq')).toHaveText('Christmas markets in the rain.');
    await expect(page.locator('#otdCard .kglyph')).toHaveText('\u201c');
    // housekeeping: a slim strip below the week ahead
    await expect(page.locator('#strips #bkCard.strip')).toContainText('Keep your notes safe');
  });

  test('the shelf shows three cards at most, the timely ones first', async ({ page }) => {
    await seed(page, book(people(), { meta: meta({ move: { city: 'Melbourne', date: '2026-12-30', applied: false } }),
      plans: [{ id: 'p-1', ids: ['f-tom'], date: '2026-12-07', time: '', what: '' }],
      events: [{ id: 'e-1', type: 'catch', ids: ['f-ben'], date: '2025-12-07', what: 'Christmas markets' }] }));
    await open(page);
    const shown = await page.evaluate(() => [...document.querySelectorAll('#also>section')].filter(s => !s.hidden && !s.hasAttribute('data-wait')).map(s => s.id));
    expect(shown.length).toBeLessThanOrEqual(3);
    expect(shown).toContain('planSec');
    expect(shown).toContain('moveSec');
    await expect(page.locator('#alsoDots i')).toHaveCount(shown.length);
  });

  test('cards on Home keep one rhythm: 16 between cards, 28 before a section, 8 between strips', async ({ page }) => {
    await seed(page, book(people(), { meta: meta({ firstUse: '2026-10-01', skips: ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07'] }),
      plans: [{ id: 'p-1', ids: ['f-tom'], date: '2026-12-07', time: '', what: '' }] }));
    await open(page);
    const gaps = await page.evaluate(() => {
      const box = el => el.getBoundingClientRect();
      const card = id => { const s = document.getElementById(id); return s && !s.hidden ? s.firstElementChild : null; };
      const shelf = [...document.querySelectorAll('#also>section')].find(s => !s.hidden && !s.hasAttribute('data-wait')).firstElementChild;
      const stack = [card('thinkSec'), card('regSec'), card('ciSec'), shelf].filter(x => x && x.getBoundingClientRect().height);
      const strips = [...document.querySelectorAll('#strips>section')].filter(s => !s.hidden).map(s => s.firstElementChild);
      const dots = document.getElementById('alsoDots'), after = dots.children.length ? dots : shelf;
      return {
        stack: stack.slice(1).map((c, i) => Math.round(box(c).top - box(stack[i]).bottom)),
        toWeek: Math.round(box(document.getElementById('bdaySec')).top - box(after).bottom),
        strips: strips.slice(1).map((s, i) => Math.round(box(s).top - box(strips[i]).bottom)),
      };
    });
    expect(gaps.stack.length).toBeGreaterThan(0);
    for (const g of gaps.stack) expect(g).toBe(16);
    expect(gaps.toWeek).toBe(28);
    expect(gaps.strips.length).toBeGreaterThan(0);
    for (const g of gaps.strips) expect(g).toBe(8);
  });
});
