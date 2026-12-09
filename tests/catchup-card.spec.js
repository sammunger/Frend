const { test, expect, seed, book, open } = require('./support');

const friends = () => [
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', met: 'Uni', interests: ['Coffee'] },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good', last: '2026-09-01', history: ['2026-09-01'] },
];

// The catch-up card has two actions: Caught up and Plan it.
// Notes and ideas sit together under "Before you catch up".
test.describe('This week’s catch-up card', () => {
  test('keeps two actions, with ideas inside "Before you catch up"', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    const card = page.locator('#think');
    await expect(card.locator('.row .btn')).toHaveText(['Caught up', 'Plan it']);
    await expect(card.getByRole('button', { name: 'Catch-up ideas' })).toBeHidden();
    await card.locator('.brief summary').click();
    await card.getByRole('button', { name: 'Catch-up ideas' }).click();
    await expect(page.locator('#iveil')).toBeVisible();
  });
});
