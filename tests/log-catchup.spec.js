const { test, expect, seed, book, saved, open, toast, TODAY } = require('./support');

const friends = () => [
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', met: 'Uni' },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good', last: '2026-09-01', history: ['2026-09-01'] },
];

async function openLog(page) {
  await page.locator('#addBtn').click();
  await page.locator('.qopt[data-q="catch"]').click();
  const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
  await expect(sheet).toBeVisible();
  return sheet;
}

test.describe('Logging a catch-up', () => {
  test.beforeEach(async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
  });

  test('log a catch-up with two friends from the + button', async ({ page }) => {
    const sheet = await openLog(page);
    await sheet.locator('#lWho .pkc', { hasText: 'Priya Shah' }).click();
    await sheet.locator('#lWho .pkc', { hasText: 'Tom Nguyen' }).click();
    await expect(sheet.locator('#lWho .tok')).toHaveCount(2);
    await sheet.locator('#lWhat').fill('Dumplings in Sunnybank');
    await sheet.locator('#lSave').click();

    await expect(sheet).toBeHidden();
    await expect(toast(page)).toContainText('Caught up with');

    const data = await saved(page);
    for (const id of ['f-priya', 'f-tom']) {
      const f = data.friends.find(x => x.id === id);
      expect(f.last).toBe(TODAY);
      expect(f.history).toContain(TODAY);
    }
    // Tom's earlier catch-up is kept.
    expect(data.friends.find(x => x.id === 'f-tom').history).toEqual(['2026-09-01', TODAY]);
    expect(data.events).toEqual([
      expect.objectContaining({ type: 'catch', date: TODAY, ids: ['f-priya', 'f-tom'], what: 'Dumplings in Sunnybank' }),
    ]);

    // It shows on the Timeline, and is still there after reopening Frend.
    await page.reload();
    await page.locator('.tab[data-v="timeline"]').click();
    await expect(page.getByText('Dumplings in Sunnybank').first()).toBeVisible();
  });

  test('log a catch-up for yesterday', async ({ page }) => {
    const sheet = await openLog(page);
    await sheet.locator('#lWho .pkc', { hasText: 'Priya Shah' }).click();
    await sheet.locator('#lWhen').getByRole('button', { name: 'Yesterday' }).click();
    await sheet.locator('#lSave').click();
    await expect(sheet).toBeHidden();

    const priya = (await saved(page)).friends.find(x => x.id === 'f-priya');
    expect(priya.last).toBe('2026-12-07');
  });

  test('something new learned while logging is saved to the friend', async ({ page }) => {
    const sheet = await openLog(page);
    await sheet.locator('#lWho .pkc', { hasText: 'Priya Shah' }).click();
    await sheet.locator('#lText').fill('Training for a half marathon');
    await sheet.locator('#lAdd').click();
    await sheet.locator('#lSave').click();
    await expect(toast(page)).toContainText('Saved what you learned.');

    const priya = (await saved(page)).friends.find(x => x.id === 'f-priya');
    const everything = JSON.stringify(priya);
    expect(everything).toContain('Training for a half marathon');
  });

  test('Frend asks who you caught up with before saving', async ({ page }) => {
    const sheet = await openLog(page);
    await sheet.locator('#lSave').click();
    await expect(toast(page)).toContainText('Pick who you caught up with.');
    await expect(sheet).toBeVisible();
    expect((await saved(page)).events).toEqual([]);
  });

  test('tap Caught up on a friend’s page', async ({ page }) => {
    await page.locator('.tab[data-v="friends"]').click();
    await page.locator('#friends').getByText('Tom Nguyen').first().click();
    const sheet = page.locator('#sheet');
    await expect(sheet.locator('#sTitle')).toHaveText('Tom Nguyen');
    await expect(sheet.locator('#caughtText')).toContainText('Last caught up');
    await sheet.locator('#caughtToday').click();
    await expect(sheet.locator('#caughtText')).toContainText('Last caught up today');

    await expect.poll(async () => (await saved(page)).friends.find(x => x.id === 'f-tom').last).toBe(TODAY);
  });

  test('a friend’s page only says what has happened', async ({ page }) => {
    await page.locator('.tab[data-v="friends"]').click();
    await page.locator('#friends').getByText('Priya Shah').first().click();
    const sheet = page.locator('#sheet');
    await expect(sheet.locator('#sTitle')).toHaveText('Priya Shah');
    // Nothing noted yet, so there's no line about it.
    await expect(sheet.locator('#caughtText')).toBeHidden();
    await expect(sheet).not.toContainText('No catch-ups noted yet');
    await sheet.locator('#reachToday').click();
    await expect(sheet.locator('#caughtText')).toHaveText('Last checked in today.');
  });

  test('on a friend’s page, the day comes first and starts on today', async ({ page }) => {
    await page.locator('.tab[data-v="friends"]').click();
    await page.locator('#friends').getByText('Tom Nguyen').first().click();
    const sheet = page.locator('#sheet');
    const when = sheet.locator('#caughtDate'), rel = sheet.locator('#caughtRel');
    await expect(when).toHaveValue(TODAY);
    await expect(rel).toHaveText('Today');
    // The day sits above the buttons, so it reads in order: when, then what happened.
    const [dy, by] = await Promise.all([when.boundingBox(), sheet.locator('#reachToday').boundingBox()]);
    expect(dy.y).toBeLessThan(by.y);

    // Beside the date, the day is said plainly.
    const pick = async d => { await when.fill(d); await when.dispatchEvent('change'); };
    await pick('2026-12-07');
    await expect(rel).toHaveText('Yesterday');
    await pick('2026-11-20');
    await expect(rel).toHaveText(/weeks ago/);
    await pick('2026-12-05');
    await expect(rel).toHaveText('Saturday');
    await sheet.locator('#reachToday').click();
    await expect.poll(async () => (await saved(page)).friends.find(x => x.id === 'f-tom').lastReach).toBe('2026-12-05');
    // Ready for the next one: back to today.
    await expect(when).toHaveValue(TODAY);
    await expect(rel).toHaveText('Today');
  });
});
