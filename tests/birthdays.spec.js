const { test, expect, seed, book, open, saved, BOOK } = require('./support');

// A card for birthdays in the next two weeks, in the same style as Christmas: who, and when.
const people = () => [
  { id: 'f-dad', name: 'Dad', tier: 'inner', birthday: '12-08' },
  { id: 'f-carlo', name: 'Carlo Rossi', tier: 'close', birthday: '12-12' },
  { id: 'f-hannah', name: 'Hannah Lee', tier: 'close', birthday: '12-17' },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'close', birthday: '12-20' },
  { id: 'f-mia', name: 'Mia Chen', tier: 'good', birthday: '12-23' },
  { id: 'f-gus', name: 'Gus Hart', tier: 'close', birthday: '12-09', mode: 'memory' },
];

test.describe('Birthdays card', () => {
  test('shows who has a birthday in the next two weeks, soonest first', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    const card = page.locator('#bdCard');
    await expect(card.locator('h3')).toHaveText('Birthdays');
    await expect(card.locator('.gic svg')).toBeVisible();
    await expect(card.locator('.bdi b')).toHaveText(['Dad', 'Carlo', 'Hannah']);
    await expect(card.locator('.bdi .bdw')).toHaveText(['Today', 'Saturday', 'Thu 17']);
    await expect(card.locator('.bdi.on')).toHaveCount(1);
    await expect(card.locator('.xmore')).toHaveText('+1');
    await expect(card).not.toContainText('Mia');
    await expect(card).not.toContainText('Gus');
  });

  test('tapping someone opens their profile', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.locator('#bdCard').getByRole('button', { name: 'Carlo Rossi, Saturday' }).click();
    await expect(page.locator('#sTitle')).toHaveText('Carlo Rossi');
  });

  test('with no birthdays coming up, there’s no card', async ({ page }) => {
    await seed(page, book([{ id: 'f-mia', name: 'Mia Chen', tier: 'good', birthday: '03-02' }]));
    await open(page);
    await expect(page.locator('#bdSec')).toBeHidden();
  });

  test('hiding it lasts until someone new has a birthday coming up', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.locator('#bdCard [data-act="bdHide"]').click();
    await expect(page.locator('#bdSec')).toBeHidden();
    const hidden = (await saved(page)).meta.bdHide;
    expect(hidden).toContain('f-dad@2026-12-08');
    // A new birthday inside the fortnight brings the card back.
    const S = await saved(page);
    S.friends.push({ id: 'f-zoe', name: 'Zoe Martin', tier: 'close', birthday: '12-10' });
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [BOOK, JSON.stringify(S)]);
    await page.reload();
    await expect(page.locator('#bdSec')).toBeVisible();
  });

  test('in December, Christmas comes first on the shelf, then birthdays', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await expect(page.locator('#xmasSec')).toBeVisible();
    const order = await page.locator('#also > section:not([hidden])').evaluateAll(els => els.map(e => e.id));
    expect(order.indexOf('xmasSec')).toBe(0);
    expect(order.indexOf('bdSec')).toBe(1);
  });
});
