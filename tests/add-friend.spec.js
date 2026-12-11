const { test, expect, seed, book, saved, open, toast } = require('./support');

test.describe('Adding a friend', () => {
  test('a first-time visitor can add a friend from the welcome tour', async ({ page }) => {
    await page.goto('index.html');
    const tour = page.getByRole('dialog', { name: 'Welcome to Frend' });
    await expect(tour).toBeVisible();
    await tour.getByRole('button', { name: 'Skip' }).click();
    await tour.getByRole('button', { name: 'Add one friend' }).click();
    await expect(tour).toBeHidden();

    const sheet = page.locator('#sheet');
    await expect(sheet.locator('#sTitle')).toHaveText('Add a friend');
    await sheet.locator('#fName').fill('Priya Shah');
    await sheet.locator('#fDay').selectOption('14');
    await sheet.locator('#fMon').selectOption('03');
    await sheet.locator('#fMet').fill('Uni');
    await sheet.locator('#fSubmit').click();

    await expect(toast(page)).toContainText('Priya added.');
    await expect(page.locator('#veil')).toBeHidden();

    const data = await saved(page);
    expect(data.meta.seenIntro).toBe(true);
    expect(data.friends).toHaveLength(1);
    expect(data.friends[0]).toMatchObject({ name: 'Priya Shah', birthday: '03-14', met: 'Uni' });

    // Still there after closing and reopening, and the tour does not come back.
    await page.reload();
    await expect(page.getByRole('dialog', { name: 'Welcome to Frend' })).toBeHidden();
    await page.locator('.tab[data-v="friends"]').click();
    await expect(page.locator('#friends').getByText('Priya Shah').first()).toBeVisible();
  });

  test('notes and interests typed in before saving are kept', async ({ page }) => {
    await seed(page, book());
    await open(page);
    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="friend"]').click();

    const sheet = page.locator('#sheet');
    await sheet.locator('#fName').fill('Tom Nguyen');
    await sheet.locator('#noteIn').fill('Started a new job at the hospital');
    await sheet.locator('#intIn').fill('Bouldering');
    await sheet.locator('#fSubmit').click();
    await expect(toast(page)).toContainText('Tom added.');

    const [tom] = (await saved(page)).friends;
    expect(tom.notes.map(n => n.text)).toEqual(['Started a new job at the hospital']);
    expect(tom.interests.join(' ')).toMatch(/bouldering/i);
  });

  test('a friend needs a name', async ({ page }) => {
    await seed(page, book());
    await open(page);
    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="friend"]').click();
    await page.locator('#fSubmit').click();

    await expect(toast(page)).toContainText('Add their name first.');
    await expect(page.locator('#veil')).toBeVisible();
    expect((await saved(page)).friends).toHaveLength(0);
  });

  test('two friends known the same way make a circle', async ({ page }) => {
    await seed(page, book([{ id: 'f-ana', name: 'Ana Lima', met: 'Netball', tier: 'close' }]));
    await open(page);
    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="friend"]').click();
    await page.locator('#fName').fill('Bec Hall');
    await page.locator('#fMet').fill('Netball');
    await page.locator('#fSubmit').click();

    await expect(toast(page)).toContainText('Bec added. New circle made for you.');
    const data = await saved(page);
    expect(data.circles).toHaveLength(1);
    expect(data.circles[0].name).toBe('Netball');
  });

  test('the + menu leaves new circles to the Circles page', async ({ page }) => {
    await seed(page, book());
    await open(page);
    await page.locator('#addBtn').click();
    await expect(page.locator('#qveil .qopt[data-q="circle"]')).toHaveCount(0);
    await expect(page.locator('#qveil .qopt')).toHaveCount(6);
    await page.keyboard.press('Escape');
    await page.locator('.tab[data-v="friends"]').click();
    await page.getByRole('button', { name: 'Circles' }).click();
    await page.locator('[data-act="newCircle"]').click();
    await expect(page.locator('#cTitle')).toHaveText('New circle');
  });
});
