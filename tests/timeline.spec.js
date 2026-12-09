const { test, expect, seed, book, open, TODAY } = require('./support');

// The main Timeline is the story of time together and life's events.
// Check-ins are small and frequent, so they stay on each friend's own timeline instead.
const friends = () => [
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', history: ['2026-12-01'], last: '2026-12-01', notes: [{ id: 'n1', text: 'Started a pottery class', date: '2026-12-05' }] },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good' },
];
const events = () => [
  { id: 'e1', type: 'reach', ids: ['f-priya'], date: '2026-12-07', what: '' },
  { id: 'e2', type: 'them', ids: ['f-tom'], date: '2026-12-06', what: '' },
  { id: 'e3', type: 'reach', ids: ['f-tom'], date: TODAY, what: '' },
];

test.describe('Timeline', () => {
  test('shows catch-ups and life events, but not check-ins', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    await page.locator('.tab[data-v="timeline"]').click();
    const list = page.locator('#tlList');
    await expect(list).toContainText('Caught up with Priya');
    await expect(list).toContainText('Started a pottery class');
    await expect(list.locator('.k-reach, .k-them')).toHaveCount(0);
    await expect(page.locator('#tlF [data-tlf]')).toHaveText(['All', 'Together', 'Notes']);
  });

  test('a friend’s own timeline still keeps their check-ins', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    await page.locator('.tab[data-v="friends"]').click();
    await page.locator('#flist').getByText('Tom Nguyen').click();
    const sheet = page.locator('#veil');
    await sheet.locator('[data-ftab="time"]').click();
    await expect(sheet.locator('#fTlF [data-tlf="checkins"]')).toBeVisible();
    await expect(sheet.locator('#fTlList .k-reach, #fTlList .k-them').first()).toBeVisible();
  });
});
