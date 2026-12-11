const { test, expect, seed, book, open, saved } = require('./support');

// The Christmas card shows who's on your list as emblems, ticked once sorted. No crossing out, no counts on screen.
const people = () => ['Tom Nguyen', 'Mia Chen', 'Ella Brown', 'Dad', 'Mum', 'Sam Lee', 'Ana Lima', 'Ben Ward']
  .map((name, i) => ({ id: 'f' + i, name, tier: 'close', gift: i === 1 ? 'A good olive oil\nBooks' : '' }));
const list = (sorted) => ({ 2026: Object.fromEntries(people().slice(0, 7).map((f, i) => [f.id, { how: i === 1 ? 'gift' : 'message', done: i < sorted }])) });

test.describe('Christmas', () => {
  test('the card shows the people on your list, ticked once sorted', async ({ page }) => {
    await seed(page, book(people(), { xmas: list(2) }));
    await open(page);
    const card = page.locator('#xmasCard');
    await expect(card.locator('h3')).toHaveText('Christmas');
    await expect(card.locator('.gic svg')).toBeVisible();
    await expect(card.locator('.xe')).toHaveCount(6);
    await expect(card.locator('.xe.on')).toHaveCount(2);
    await expect(card.locator('.xmore')).toHaveText('+1');
    await expect(card.locator('.xem')).toHaveAttribute('aria-label', '2 of 7 sorted');
    await expect(card).not.toContainText('sorted on your Christmas list');
  });

  test('with everyone sorted, it says so', async ({ page }) => {
    await seed(page, book(people(), { xmas: list(7) }));
    await open(page);
    await expect(page.locator('#xmasCard')).toContainText('All sorted. Merry Christmas!');
  });

  test('with no list yet, it asks who you’d love to send something to', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await expect(page.locator('#xmasCard')).toContainText('Who would you love to send a message, card or gift to this year?');
    await expect(page.locator('#xmasCard [data-act="xmas"]')).toHaveText('Start a list');
  });

  test('the list ticks people off and switches between message, card and gift', async ({ page }) => {
    await seed(page, book(people(), { xmas: list(0) }));
    await open(page);
    await page.locator('#xmasCard [data-act="xmas"]').click();
    const row = page.locator('#xList .xrow').filter({ hasText: 'Tom Nguyen' });
    await row.getByRole('button', { name: 'Card' }).click();
    await expect(row.getByRole('button', { name: 'Card' })).toHaveAttribute('aria-pressed', 'true');
    await row.getByRole('checkbox', { name: 'Sorted for Tom Nguyen' }).check();
    await expect(row).toHaveClass(/done/);
    await expect(row.locator('.n')).not.toHaveCSS('text-decoration-line', 'line-through');
    // Once sorted, the row just says how, rather than keeping the switch.
    await expect(row.locator('.xhow')).toHaveText('By card');
    await expect(row.locator('.xseg')).toHaveCount(0);
    const x = (await saved(page)).xmas['2026'].f0;
    expect(x).toEqual({ how: 'card', done: true });
    // Choosing a gift shows the gift ideas already saved for them.
    await expect(page.locator('#xList .xrow').filter({ hasText: 'Mia Chen' }).locator('.xg span')).toHaveText(['A good olive oil', 'Books']);
  });
});
