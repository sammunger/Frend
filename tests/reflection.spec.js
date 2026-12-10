const { test, expect, seed, book, open, saved } = require('./support');

// Today's reflection lives in the greeting: every day, never a card.
// With this salt the days fall on known questions (the order is fixed per book):
//   Fri 4 Dec  "Who might be carrying more than they let on?"   brings to mind someone having a tough time
//   Tue 8 Dec  "What’s a favourite memory with a friend? …"      a message straight away
//   Wed 9 Dec  "Who’s been generous with their time …?"         a thank-you, so it asks what you appreciate first
const SALT = { seenIntro: true, seenSetup: true, salt: 'test-salt' };
const at = (page, day) => page.clock.setFixedTime(new Date(day + 'T10:00:00+10:00'));
const people = () => [
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'close' },
  { id: 'f-mia', name: 'Mia Chen', tier: 'good', tough: { since: '2026-12-01', until: '2026-12-29', note: 'Dad is unwell' } },
  { id: 'f-gus', name: 'Gus Hart', tier: 'close', mode: 'memory' },
];

test.describe('Today’s reflection', () => {
  test('asks today’s question in the greeting, on any day, with no card', async ({ page }) => {
    await at(page, '2026-12-08');
    await seed(page, book(people(), { meta: SALT }));
    await open(page);
    await expect(page.locator('#greetQ')).toHaveText('What’s a favourite memory with a friend? Who was there?');
    await expect(page.locator('#greetSub')).toBeHidden();
    await expect(page.locator('#reflectSec')).toHaveCount(0);
    await expect(page.locator('#greetPick')).toBeHidden();
  });

  test('tapping it brings the right people to mind first, never someone you’ve lost', async ({ page }) => {
    await at(page, '2026-12-04');
    await seed(page, book(people(), { meta: SALT }));
    await open(page);
    await expect(page.locator('#greetQ')).toContainText('carrying more than they let on');
    await page.locator('#greetQ').click();
    await expect(page.locator('#greetQ')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#greetPick')).toContainText('A short message often means more than we expect.');
    await expect(page.locator('#reflectChips .pkc')).toHaveText(['Mia Chen', 'Tom Nguyen']);
  });

  test('picking someone starts a message, then the greeting quietly notes it', async ({ page }) => {
    await at(page, '2026-12-08');
    await seed(page, book(people(), { meta: SALT }));
    await open(page);
    await page.locator('#greetQ').click();
    await page.locator('#reflectChips .pkc', { hasText: 'Tom Nguyen' }).click();
    await expect(page.locator('#mveil')).toBeVisible();
    await expect(page.locator('#mText')).toHaveValue(/^Hey Tom!/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#greetSub')).toHaveText('You thought of Tom today.');
    await expect(page.locator('#greetQ')).toBeHidden();
  });

  test('a thank-you asks what you appreciate, and keeps it on their profile', async ({ page }) => {
    await at(page, '2026-12-09');
    await seed(page, book(people(), { meta: SALT }));
    await open(page);
    await page.locator('#greetQ').click();
    await page.locator('#reflectChips .pkc', { hasText: 'Tom Nguyen' }).click();
    await expect(page.locator('#gpThanksL')).toHaveText('What do you appreciate about Tom?');
    await expect(page.locator('#gpThanksIn')).toBeFocused();
    await page.locator('#gpThanksIn').fill('Always makes time for me');
    await page.locator('#gpSave').click();
    await expect(page.locator('#mveil')).toBeVisible();
    const tom = (await saved(page)).friends.find(f => f.id === 'f-tom');
    expect(tom.thanks.map(t => t.text)).toEqual(['Always makes time for me']);
  });

  test('a thank-you can skip straight to the message', async ({ page }) => {
    await at(page, '2026-12-09');
    await seed(page, book(people(), { meta: SALT }));
    await open(page);
    await page.locator('#greetQ').click();
    await page.locator('#reflectChips .pkc', { hasText: 'Tom Nguyen' }).click();
    await page.locator('#gpSkip').click();
    await expect(page.locator('#mveil')).toBeVisible();
    expect((await saved(page)).friends.find(f => f.id === 'f-tom').thanks).toEqual([]);
  });

  test('with no friends yet, the greeting stays simple', async ({ page }) => {
    await seed(page, book([], { meta: SALT }));
    await open(page);
    await expect(page.locator('#greetQ')).toBeHidden();
    await expect(page.locator('#greetSub')).toHaveText('Who’s on your mind today?');
  });
});
