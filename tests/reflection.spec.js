const { test, expect, seed, book, open, saved, toast } = require('./support');

// Today's reflection lives in the greeting: every day, never a card.
// With this salt the days fall on known questions (the order is fixed per book):
//   Fri 4 Dec  "Who might be carrying more than they let on?"   brings to mind someone having a tough time
//   Tue 8 Dec  "What’s a favourite memory with a friend? …"      a message straight away
//   Wed 9 Dec  "Who’s been generous with their time …?"         a thank-you question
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
    await expect(page.locator('#reflectChips .pkc')).toHaveText(['Mia Chen', 'Tom Nguyen']);
  });

  test('picking someone puts a quiet line on their timeline, and that’s all', async ({ page }) => {
    await at(page, '2026-12-08');
    await seed(page, book(people(), { meta: SALT }));
    await open(page);
    await page.locator('#greetQ').click();
    await page.locator('#reflectChips .pkc', { hasText: 'Tom Nguyen' }).click();
    await expect(toast(page)).toContainText('Noted on Tom’s timeline.');
    await expect(page.locator('#mveil')).toBeHidden();
    await expect(page.locator('#greetSub')).toHaveText('You thought of Tom today.');
    await expect(page.locator('#greetQ')).toBeHidden();
    await expect(page.locator('#greetMsg')).toHaveCount(0);
    const tom = (await saved(page)).friends.find(f => f.id === 'f-tom');
    expect(tom.reflects.map(x => [x.date, x.text])).toEqual([['2026-12-08', 'What’s a favourite memory with a friend? Who was there?']]);
    expect(tom.notes).toEqual([]);
    expect(tom.reaches).toEqual([]);

    await page.locator('.tab[data-v="friends"]').click();
    await page.locator('#flist').getByText('Tom Nguyen').click();
    const entry = page.locator('#fTlList .tle.k-refl');
    await expect(entry).toContainText('Came to mind');
    await expect(entry).toContainText('What’s a favourite memory with a friend? Who was there?');
  });

  test('thank-you questions work the same way: one tap, nothing to fill in', async ({ page }) => {
    await at(page, '2026-12-09');
    await seed(page, book(people(), { meta: SALT }));
    await open(page);
    await page.locator('#greetQ').click();
    await page.locator('#reflectChips .pkc', { hasText: 'Tom Nguyen' }).click();
    await expect(page.locator('#greetSub')).toHaveText('You thought of Tom today.');
    await expect(page.locator('#mveil')).toBeHidden();
    const tom = (await saved(page)).friends.find(f => f.id === 'f-tom');
    expect(tom.reflects).toHaveLength(1);
    expect(tom.thanks).toEqual([]);
  });

  test('it stays off the main Timeline, and can be removed from theirs', async ({ page }) => {
    const tom = { id: 'f-tom', name: 'Tom Nguyen', tier: 'close', reflects: [{ id: 'r1', date: '2026-12-01', text: 'Who do you miss?' }] };
    await seed(page, book([tom], { meta: SALT }));
    await open(page);
    await page.locator('.tab[data-v="timeline"]').click();
    await expect(page.locator('#tlList')).not.toContainText('came to mind');
    await page.locator('.tab[data-v="friends"]').click();
    await page.locator('#flist').getByText('Tom Nguyen').click();
    await page.locator('#fTlList .tle.k-refl').click();
    await expect(page.locator('#eTitle')).toHaveText('Came to mind');
    // Remove is press-and-hold, like everywhere else.
    await page.locator('#eDel').hover();
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await expect(page.locator('#fTlList .tle.k-refl')).toHaveCount(0);
    expect((await saved(page)).friends[0].reflects).toEqual([]);
  });

  test('with no friends yet, the greeting stays simple', async ({ page }) => {
    await seed(page, book([], { meta: SALT }));
    await open(page);
    await expect(page.locator('#greetQ')).toBeHidden();
    await expect(page.locator('#greetSub')).toHaveText('Who’s on your mind today?');
  });
});
