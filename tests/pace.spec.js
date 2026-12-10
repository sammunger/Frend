const { test, expect, seed, book, open } = require('./support');

const friends = () => Array.from({ length: 12 }, (_, i) => ({ id: 'f' + i, name: 'Friend ' + (i + 1), tier: i < 3 ? 'close' : 'good' }));

test.describe('Pace', () => {
  test('both menus say Auto, and the caption says what Auto is doing', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await expect(page.locator('#setFocus option[value="auto"]')).toHaveText('Auto');
    await expect(page.locator('#setCi option[value="auto"]')).toHaveText('Auto');
    const why = page.locator('#paceWhy');
    await expect(why).toContainText('Auto suits the pace to your 12');
    await expect(why).toContainText(/Right now that’s (one|two|three) catch-ups? a (week|fortnight|month) and .*check-in/);
    await expect(why).not.toContainText('Recommended');
  });
});
