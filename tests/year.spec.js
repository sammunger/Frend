const { test, expect, seed, book, open } = require('./support');

// The year in review card and the review it opens share the look of a friend's profile:
// icon headers, people as emblems, sections as cards.
const names = ['Tom Nguyen', 'Mia Chen', 'Ella Brown', 'Dad', 'Mum', 'Sam Lee', 'Ana Lima', 'Ben Ward', 'Zoe Martin', 'Ruby Hall', 'Jack Green', 'Lily Adams', 'Oscar King', 'Ava Scott'];
const people = () => names.map((name, i) => ({ id: 'f' + i, name, tier: 'close', history: ['2026-0' + (1 + (i % 9)) + '-10'], last: '2026-0' + (1 + (i % 9)) + '-10' }));

test.describe('Your year', () => {
  test('the card shows the people you made time for, and opens the look back', async ({ page }) => {
    await seed(page, book(people(), { meta: { seenIntro: true, seenSetup: true, xmasHide: '2026' } }));
    await open(page);
    const card = page.locator('#yearCard');
    await expect(card.locator('.mk')).toHaveText('Your 2026');
    await expect(card.locator('.mq')).toHaveText('A look back at the people you made time for.');
    await expect(card.locator('.xe')).toHaveCount(6);
    await expect(card.locator('.xmore')).toHaveText('+8');
    await expect(card.locator('.xem')).toHaveAttribute('aria-label', '14 friends you made time for');
    await card.getByRole('button', { name: 'Look back' }).click();
    await expect(page.locator('#yTitle')).toHaveText('Your 2026 in friendships');
  });

  test('the look back is a set of cards, each with its own icon', async ({ page }) => {
    await seed(page, book(people(), { meta: { seenIntro: true, seenSetup: true, xmasHide: '2026' } }));
    await open(page);
    await page.locator('#yearCard [data-act="year"]').click();
    const secs = page.locator('#yBody .gsec');
    await expect(secs.locator('h3')).toHaveText(['Time together', 'Who made your year better?']);
    for (let i = 0; i < 2; i++) await expect(secs.nth(i).locator('.gic svg')).toBeVisible();
    const together = secs.first();
    await expect(together).toContainText('You made time for 14 friends this year.');
    await expect(together.locator('.pkc')).toHaveCount(12);
    await together.getByRole('button', { name: 'All 14 friends' }).click();
    await expect(page.locator('#yBody .gsec').first().locator('.pkc')).toHaveCount(14);
    await expect(page.locator('#yBody .gsec').first().locator('.pkc .av').first()).toBeVisible();
  });

  test('a name in Who made your year better starts a thank you', async ({ page }) => {
    await seed(page, book(people(), { meta: { seenIntro: true, seenSetup: true, xmasHide: '2026' } }));
    await open(page);
    await page.locator('#yearCard [data-act="year"]').click();
    await page.locator('#yBody [data-ythx="f0"]').click();
    await expect(page.locator('#mveil')).toBeVisible();
    await expect(page.locator('#mText')).toHaveValue(/^Hey Tom, as the year wraps up/);
  });
});
