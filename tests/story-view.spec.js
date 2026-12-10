const { test, expect, seed, book, open } = require('./support');

const tom = () => ({
  id: 'f-tom', name: 'Tom Nguyen', tier: 'close', met: 'Uni', birthday: '12-20',
  interests: ['Golf', 'Coffee'],
  notes: [
    { text: 'Allergic to peanuts', date: '2026-03-02' },
    { text: 'Started a new job at the council', date: '2026-11-20' },
    { text: 'Sister Ella moved to Perth', date: '2026-10-05' },
  ],
  news: [{ text: 'Got engaged', date: '2026-12-01' }],
  ideas: [{ text: 'Try the new ramen place', done: false }, { text: 'Old idea', done: '2026-10-01' }],
  gift: 'Golf balls\nA good coffee grinder',
  history: ['2026-11-01'], last: '2026-11-01',
});

async function openFriend(page, name) {
  await page.locator('.tab[data-v="friends"]').click();
  await page.locator('#flist').getByText(name).click();
  return page.locator('#veil');
}

// A friend's page opens on their Story: what's happening, the little things, and your time together.
// Notes and Details are where you add and change things.
test.describe('A friend’s Story', () => {
  test('is the first thing you see, with the quick check-in still on top', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await expect(sheet.locator('[data-ftab]')).toHaveText(['Story', 'Notes', 'Details']);
    await expect(sheet.locator('[data-ftab="time"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.locator('#caughtDate')).toBeVisible();
    await expect(sheet.locator('#fTime')).toBeVisible();
  });

  test('gathers what’s happening, notes, interests, ideas and gifts', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    const glance = sheet.locator('#fGlance');
    await expect(glance.locator('.gsec h3')).toHaveText(['Right now', 'Worth remembering', 'Tom loves', 'Ideas for next time', 'Gift ideas']);
    await expect(glance.locator('.gsec').first()).toContainText('Got engaged');
    await expect(glance.locator('.gsec').first()).toContainText('Birthday in 12 days');
    // Newest notes first.
    await expect(glance.locator('.gsec').nth(1).locator('li b')).toHaveText([
      'Started a new job at the council', 'Sister Ella moved to Perth', 'Allergic to peanuts',
    ]);
    await expect(glance).not.toContainText('Old idea');
    await expect(sheet.locator('#fTlH')).toHaveText('Your time together');
  });

  test('a pencil takes you to the place to add or change it', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await sheet.getByRole('button', { name: 'Edit worth remembering' }).click();
    await expect(sheet.locator('[data-ftab="notes"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.locator('#noteIn')).toBeInViewport();
    await sheet.locator('#noteIn').fill('Loves a sunrise round');
    await sheet.locator('#noteIn').press('Enter');
    await sheet.locator('[data-ftab="time"]').click();
    await expect(sheet.locator('#fGlance .gsec').nth(1).locator('li b').first()).toHaveText('Loves a sunrise round');
  });

  test('a new friend gets a gentle invite instead of empty sections', async ({ page }) => {
    await seed(page, book([{ id: 'f-ana', name: 'Ana Lima', tier: 'good' }]));
    await open(page);
    const sheet = await openFriend(page, 'Ana Lima');
    const glance = sheet.locator('#fGlance');
    await expect(glance.locator('.gsec')).toHaveCount(0);
    await expect(glance.locator('.ginvite')).toContainText('The little things about Ana will gather here');
    await glance.getByRole('button', { name: 'Add a note' }).click();
    await expect(sheet.locator('[data-ftab="notes"]')).toHaveAttribute('aria-pressed', 'true');
  });
});
