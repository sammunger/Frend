const { test, expect, seed, book, saved, open, toast, TODAY } = require('./support');

// Suggestions check across every kind of contact and plan, and move on the moment
// something you log means you're already in touch.
const people = () => [
  { id: 'f-ben', name: 'Ben Ward', tier: 'close', lastReach: '2026-10-01', reaches: ['2026-10-01'] },
  { id: 'f-evan', name: 'Evan Cole', tier: 'close', lastReach: '2026-11-10', reaches: ['2026-11-10'] },
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', lastReach: '2026-11-28', reaches: ['2026-11-28'] },
];
const daily = (more = {}) => ({ seenIntro: true, seenSetup: true, settings: { checkin: 'daily', focus: 'off' }, ...more });
const picked = cur => ({ day: { date: TODAY, order: ['f-ben', 'f-evan', 'f-priya'], i: 0, cur } });
const logFor = async (page, type, id, date) => {
  await page.evaluate(([t, i, d]) => openLog(t, [i], d), [type, id, date]);
  await page.locator('#lSave').click();
};
const ciName = page => page.locator('#ci h3');

test.describe('Today’s check-in checks across catch-ups and check-ins', () => {
  test('a catch-up planned for yesterday keeps them out of today’s check-in', async ({ page }) => {
    await seed(page, book(people(), { meta: daily(), plans: [{ id: 'pl-1', ids: ['f-ben'], date: '2026-12-07', what: '' }] }));
    await open(page);
    await expect(ciName(page)).toHaveText('Evan Cole');
  });

  test('so does a catch-up planned for the next few days', async ({ page }) => {
    await seed(page, book(people(), { meta: daily(), plans: [{ id: 'pl-1', ids: ['f-ben'], date: '2026-12-10', what: '' }] }));
    await open(page);
    await expect(ciName(page)).toHaveText('Evan Cole');
  });

  test('recording yesterday’s catch-up moves today’s check-in on, and says so', async ({ page }) => {
    await seed(page, book(people(), { meta: daily(picked('f-ben')) }));
    await open(page);
    await expect(ciName(page)).toHaveText('Ben Ward');
    await logFor(page, 'catch', 'f-ben', '2026-12-07');
    await expect(toast(page)).toHaveText(/Caught up with Ben W?\.? ?on Mon 7 Dec\. Today’s check-in is now Evan/);
    await expect(ciName(page)).toHaveText('Evan Cole');
    expect((await saved(page)).meta.day.cur).toBe('f-evan');
  });

  test('a check-in logged for two days ago moves today’s check-in on straight away', async ({ page }) => {
    await seed(page, book(people(), { meta: daily(picked('f-evan')) }));
    await open(page);
    await expect(ciName(page)).toHaveText('Evan Cole');
    await logFor(page, 'reach', 'f-evan', '2026-12-06');
    await expect(toast(page)).toContainText('Today’s check-in is now Priya');
    await expect(ciName(page)).toHaveText('Priya Shah');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(ciName(page)).toHaveText('Evan Cole');
  });

  test('a check-in logged for today still counts as today’s check-in', async ({ page }) => {
    await seed(page, book(people(), { meta: daily(picked('f-evan')) }));
    await open(page);
    await logFor(page, 'reach', 'f-evan', TODAY);
    await expect(page.locator('#ci .done h3')).toHaveText('Evan');
    expect((await saved(page)).meta.ciDone).toBe(TODAY);
  });

  test('an old check-in, logged for months ago, leaves today alone', async ({ page }) => {
    await seed(page, book(people(), { meta: daily(picked('f-evan')) }));
    await open(page);
    await logFor(page, 'reach', 'f-evan', '2026-09-01');
    await expect(toast(page)).not.toContainText('Today’s check-in is now');
    await expect(ciName(page)).toHaveText('Evan Cole');
  });

  test('someone with something timely, like a birthday tomorrow, still comes up after a recent catch-up', async ({ page }) => {
    const ps = people();
    Object.assign(ps[2], { birthday: '12-09', last: '2026-12-04', history: ['2026-12-04'] });
    await seed(page, book(ps, { meta: daily(picked('f-priya')) }));
    await open(page);
    await expect(ciName(page)).toHaveText('Priya Shah');
  });

  test('with two a day, the friend waiting in the corner is checked too', async ({ page }) => {
    await seed(page, book(people(), { meta: { ...daily(), settings: { checkin: 'twice', focus: 'off' }, day: { date: TODAY, order: ['f-ben', 'f-evan', 'f-priya'], i: 0, cur: 'f-ben', set: ['f-ben', 'f-evan'] } } }));
    await open(page);
    await expect(page.locator('#ci [data-act="ciswap"]')).toHaveAttribute('data-id', 'f-evan');
    await logFor(page, 'reach', 'f-evan', '2026-12-07');
    await expect(ciName(page)).toHaveText('Ben Ward');
    await expect(page.locator('#ci [data-act="ciswap"]')).toHaveAttribute('data-id', 'f-priya');
  });
});

test.describe('This week’s catch-up moves on too', () => {
  test('a catch-up logged for just before the week began passes the turn on', async ({ page }) => {
    const ps = [
      { id: 'f-ben', name: 'Ben Ward', tier: 'close', last: '2026-08-01', history: ['2026-08-01'] },
      { id: 'f-evan', name: 'Evan Cole', tier: 'close', last: '2026-09-01', history: ['2026-09-01'] },
    ];
    await seed(page, book(ps, { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'off', focus: 'week' } } }));
    await open(page);
    const card = page.locator('#think');
    await expect(card.locator('h3')).toContainText('Ben');
    await logFor(page, 'catch', 'f-ben', '2026-12-06');
    await expect(toast(page)).toContainText('This week’s catch-up is now Evan');
    await expect(card.locator('h3')).toContainText('Evan');
  });

  test('a catch-up this week still counts as done', async ({ page }) => {
    const ps = [
      { id: 'f-ben', name: 'Ben Ward', tier: 'close', last: '2026-08-01', history: ['2026-08-01'] },
      { id: 'f-evan', name: 'Evan Cole', tier: 'close', last: '2026-09-01', history: ['2026-09-01'] },
    ];
    await seed(page, book(ps, { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'off', focus: 'week' } } }));
    await open(page);
    await logFor(page, 'catch', 'f-ben', '2026-12-07');
    await expect(toast(page)).not.toContainText('is now');
    await expect(page.locator('#think')).toContainText('Ben');
  });
});
