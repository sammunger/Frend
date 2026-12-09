const { test, expect, seed, book, open } = require('./support');

// Home ends with the week ahead: the next seven days, drawn like the Timeline,
// with the one thing worth thinking about now (a gift, a booking).
const friends = () => [
  { id: 'f-josh', name: 'Josh Taylor', tier: 'close', birthday: '12-12', gift: 'Good olive oil' },
  { id: 'f-ella', name: 'Ella Brown', tier: 'good', birthday: '12-15' },
  { id: 'f-mia', name: 'Mia Chen', tier: 'good', birthday: '12-30' },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good', days: [{ id: 'd1', text: 'Job interview', date: '2026-12-11', yearly: false }] },
];
const plans = () => [{ id: 'p1', ids: ['f-tom'], date: '2026-12-13', time: '18:30', what: 'Dinner at the Thai place' }];

test.describe('The week ahead', () => {
  test('shows the next seven days like the Timeline, with gift ideas', async ({ page }) => {
    await seed(page, book(friends(), { plans: plans() }));
    await open(page);
    const week = page.locator('#bdaySec');
    await expect(week.locator('h2')).toHaveText('The week ahead');
    const rows = week.locator('#bdays .tle');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('Job interview');
    await expect(week).toContainText('Gift idea: Good olive oil');
    await expect(week).toContainText('Ella’s birthday');
    await expect(week).toContainText('Any gift ideas?');
    await expect(week).toContainText('Dinner at the Thai place');
    // Further off than a week isn't on Home; it's on the Timeline.
    await expect(week).not.toContainText('Mia');
    await week.locator('[data-act="seeTl"]').click();
    await expect(page.locator('.tab[data-v="timeline"]')).toHaveAttribute('aria-current', 'page');
  });

  test('a birthday row opens their gift ideas', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    await page.locator('#bdays .tle', { hasText: 'Ella’s birthday' }).click();
    const sheet = page.locator('#sheet');
    await expect(sheet.locator('#sTitle')).toHaveText('Ella Brown');
    await expect(sheet.locator('[data-ftab="notes"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.locator('#fGift')).toBeInViewport();
  });

  test('a quiet week says so, and offers to plan something', async ({ page }) => {
    await seed(page, book([{ id: 'f-tom', name: 'Tom Nguyen', tier: 'good' }]));
    await open(page);
    const week = page.locator('#bdaySec');
    await expect(week).toContainText('A quiet week ahead.');
    await expect(week.locator('[data-act="newPlan"]')).toBeVisible();
  });
});
