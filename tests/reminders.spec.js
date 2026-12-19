const { test, expect, seed, book, saved, open, TODAY } = require('./support');

// The evening before a plan, a gentle reminder. And the calendar box starts unticked.
const people = () => [
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'close' },
  { id: 'f-ben', name: 'Ben Ward', tier: 'close' },
  { id: 'f-gran', name: 'Gran Munger', tier: 'inner' },
];
const meta = (more = {}) => ({ seenIntro: true, seenSetup: true, ...more });
const TOMORROW = '2026-12-09';
const evening = page => page.evaluate(d => { const x = nudgePlan()[d]; return x && x.e; }, TODAY);

test.describe('Plan reminders', () => {
  test('the evening before a catch-up, a reminder names it, with the time, and opens their profile', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [{ id: 'p-1', ids: ['f-tom'], date: TOMORROW, time: '10:00', what: 'Coffee' }] }));
    await open(page);
    const e = await evening(page);
    expect(e.t).toBe('Coffee with Tom tomorrow at 10am');
    expect(e.b).toBe('Looking forward to it? Tap for anything you’ve noted about Tom.');
    expect(e.u).toBe('#go=friend&id=f-tom');
    // Names only on the lock screen leaves out what it is.
    expect(e.n.t).toBe('Seeing Tom tomorrow at 10am');
    expect(e.p.t).toBe('A catch-up tomorrow');
  });

  test('a group plan opens the plan itself', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [{ id: 'p-1', ids: ['f-tom', 'f-ben'], date: TOMORROW, time: '', what: '' }] }));
    await open(page);
    const e = await evening(page);
    expect(e.t).toBe('Catch-up with Tom and Ben tomorrow');
    expect(e.u).toBe('#go=plan&id=p-1');
    await page.evaluate(u => nudgeGo(u), e.u);
    await expect(page.locator('#lTitle')).toBeVisible();
    await expect(page.locator('#lDel')).toBeVisible();
  });

  test('a visit starting tomorrow says where you’re off to', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [{ id: 'v-1', ids: ['f-gran'], date: TOMORROW, end: '2026-12-13', time: '', what: '', place: 'Adelaide' }] }));
    await open(page);
    const e = await evening(page);
    expect(e.t).toBe('Your visit with Gran starts tomorrow');
    expect(e.b).toBe('Off to Adelaide. Tap for anything you’ve noted about Gran.');
  });

  test('it stays on in a busy season, and nothing is sent for a plan today or later in the week', async ({ page }) => {
    await seed(page, book(people(), { meta: meta({ busy: { until: '2026-12-31' } }), plans: [
      { id: 'p-1', ids: ['f-tom'], date: TOMORROW, time: '', what: '' },
      { id: 'p-2', ids: ['f-ben'], date: TODAY, time: '', what: '' },
    ] }));
    await open(page);
    const plan = await page.evaluate(() => nudgePlan());
    expect(plan[TODAY].e.t).toBe('Catch-up with Tom tomorrow');
    expect(plan['2026-12-07'] || null).toBeNull();
    expect(plan[TOMORROW].e).toBeNull();
  });

  test('planning a catch-up leaves Add to my calendar unticked', async ({ page }) => {
    await seed(page, book(people(), { meta: meta() }));
    await open(page);
    await page.evaluate(() => openLog('plan', ['f-tom'], '2026-12-10'));
    const box = page.locator('#lCalBox');
    if (await box.isVisible()) await expect(page.locator('#lCal')).not.toBeChecked();
    expect(await page.locator('#lCal').isChecked()).toBe(false);
    await page.locator('#lSave').click();
    expect((await saved(page)).plans).toHaveLength(1);
  });
});
