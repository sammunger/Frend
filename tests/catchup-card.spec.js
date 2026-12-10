const { test, expect, seed, book, open } = require('./support');

const friends = () => [
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', met: 'Uni', interests: ['Golf'] },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good', last: '2026-09-01', history: ['2026-09-01'] },
];

// The catch-up card is the name, one short idea and two actions: Caught up and Plan it.
// Notes are a tap on the name away; ideas live in Plan it.
test.describe('This week’s catch-up card', () => {
  test('is the name, a short idea and two actions', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    const card = page.locator('#think');
    await expect(card.locator('.row .btn')).toHaveText(['Caught up', 'Plan it']);
    await expect(card.locator('.ftip')).toHaveText(/^(Maybe|How about) .+\?$/);
    for (const gone of ['Before you catch up', 'Make time before', 'Also this week'])
      await expect(card).not.toContainText(gone);
  });

  test('the idea comes from what they love', async ({ page }) => {
    await seed(page, book([friends()[0]]));
    await open(page);
    await expect(page.locator('#think .ftip')).toHaveText(/a game of golf\?$/);
  });

  test('Plan it offers their ideas, and more', async ({ page }) => {
    await seed(page, book([friends()[0]]));
    await open(page);
    await page.locator('#think [data-act="plan"]').click();
    const ideas = page.locator('#lWhatIdeas');
    await ideas.getByRole('button', { name: 'A game of golf' }).click();
    await expect(page.locator('#lWhat')).toHaveValue('A game of golf');
    await ideas.getByRole('button', { name: /More ideas/ }).click();
    await expect(page.locator('#iveil')).toBeVisible();
  });

  test('others due this week show as emblems in the corner, and swap in with a tap', async ({ page }) => {
    const fr = [...friends(), { id: 'f-ana', name: 'Ana Lima', tier: 'close' }];
    await seed(page, book(fr, { meta: { seenIntro: true, seenSetup: true, settings: { focus: 'week2' } } }));
    await open(page);
    const card = page.locator('#think');
    const first = (await card.locator('h3 .hname').innerText()).trim();
    const other = card.locator('.ctools .emb').first();
    await expect(other).toBeVisible();
    const name = (await other.getAttribute('title')).trim();
    await other.click();
    await expect(card.locator('h3 .hname')).toContainText(name);
    await expect(card.locator('h3 .hname')).not.toHaveText(first);
  });

  test('when you were last together is said gently, never as a growing count', async ({ page }) => {
    const fr = [
      { id: 'f-tom', name: 'Tom Nguyen', tier: 'close', last: '2026-09-01', history: ['2026-09-01'] },
    ];
    await seed(page, book(fr));
    await open(page);
    const since = page.locator('#think .since');
    await expect(since).toHaveText('Last together in September.');
    await expect(page.locator('#think')).not.toContainText(/months? ago|weeks? ago|No catch-ups/);
  });

  test('with nothing noted yet, it’s your first catch-up in Frend', async ({ page }) => {
    await seed(page, book([{ id: 'f-ana', name: 'Ana Lima', tier: 'close' }]));
    await open(page);
    await expect(page.locator('#think h3')).toContainText('Ana');
    await expect(page.locator('#think .since')).toHaveText('Your first catch-up in Frend.');
  });
});

