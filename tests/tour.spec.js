const { test, expect, seed, book, saved, open, toast, fakeBackupServer } = require('./support');

const tourOf = page => page.getByRole('dialog', { name: 'Welcome to Frend' });
const setupOf = page => page.getByRole('dialog', { name: 'Set up Frend' });

/** Add two friends through Jump start, typing names. */
async function jumpStart(page) {
  const sheet = page.locator('#jveil');
  await sheet.locator('[data-j="type"]').click();
  for (const name of ['Priya Shah', 'Tom Nguyen']) {
    await sheet.locator('#jName').fill(name);
    await sheet.locator('#jAdd').click();
  }
  await sheet.locator('#jNext').click(); // close friends
  await sheet.locator('#jNext').click(); // how you know them
  await sheet.locator('#jNext').click(); // review
  await sheet.locator('#jNext').click(); // add
  await expect(toast(page)).toContainText('2 friends added.');
}

test.describe('Welcome tour', () => {
  test('walks through the why and the app, then asks who matters', async ({ page }) => {
    await page.goto('index.html');
    const tour = tourOf(page);
    await expect(tour).toBeVisible();
    const headings = [
      'Be the friend you want to be.',
      'Different friends, different rhythms.',
      'Check-ins and catch-ups.',
      'Seen someone? Tap +.',
      'The little things, remembered.',
      'Everything in its place.',
      'Prompts, not pressure.',
      'Who matters to you?',
    ];
    await expect(tour.locator('#introDots button')).toHaveCount(headings.length);
    for (const [i, h] of headings.entries()) {
      await expect(tour.locator('#introDots button').nth(i)).toHaveAttribute('aria-current', 'true');
      await expect(tour.getByRole('heading', { name: h })).toBeInViewport();
      if (i < headings.length - 1) await tour.locator('#introNext').click();
    }
    await expect(tour.locator('#introNext')).toBeHidden();
    await expect(tour.getByRole('button', { name: 'Jump start' })).toBeVisible();
    await expect(tour.getByRole('button', { name: 'Back to my people' })).toBeHidden();
  });

  test('the easily mixed up parts are explained', async ({ page }) => {
    await page.goto('index.html');
    const text = await tourOf(page).locator('#introPages').innerText();
    expect(text).toContain('A check-in is a quick hello');
    expect(text).toContain('A catch-up is real time together');
    expect(text).toMatch(/Choose how close each friend is and Frend sets a gentle pace/);
    expect(text).not.toMatch(/—/);
  });

  test('Look around first leaves Home empty with no setup yet', async ({ page }) => {
    await page.goto('index.html');
    await tourOf(page).getByRole('button', { name: 'Skip' }).click();
    await tourOf(page).getByRole('button', { name: 'Look around first' }).click();
    await expect(tourOf(page)).toBeHidden();
    await expect(setupOf(page)).toBeHidden();
    expect((await saved(page)).meta.seenSetup).toBeFalsy();
  });
});

test.describe('First setup', () => {
  test('follows Jump start: turn on backup, then Face ID is offered, then done', async ({ page }) => {
    const server = fakeBackupServer();
    await server.attach(page);
    await page.goto('index.html');
    await tourOf(page).getByRole('button', { name: 'Skip' }).click();
    await tourOf(page).getByRole('button', { name: 'Jump start' }).click();
    await jumpStart(page);

    const setup = setupOf(page);
    await expect(setup).toBeVisible();
    await expect(setup.getByRole('heading', { name: 'Keep them safe.' })).toBeInViewport();
    await expect(setup.locator('#suIos')).toBeHidden();

    // Before backup, Face ID points back to it.
    await setup.locator('#suNext').click();
    await expect(setup.getByRole('heading', { name: 'Nudges and privacy.' })).toBeInViewport();
    await expect(setup.locator('#suLkGo')).toBeHidden();
    await setup.locator('#suLkBk').click();
    await expect(setup.getByRole('heading', { name: 'Keep them safe.' })).toBeInViewport();

    await setup.locator('#suName').fill('priya@example.com');
    await setup.locator('#suPass').fill('correct horse battery');
    await setup.locator('#suPass2').fill('correct horse');
    await setup.locator('#suBkGo').click();
    await expect(toast(page)).toContainText('The two passphrases don’t match.');
    await setup.locator('#suPass2').fill('correct horse battery');
    await setup.locator('#suBkGo').click();
    await expect(toast(page)).toContainText('Automatic backup is on.', { timeout: 15_000 });
    await expect(setup.locator('#suBkState')).toHaveText('Automatic backup is on.');
    await expect(setup.locator('#suBkForm')).toBeHidden();
    expect(server.store.size).toBe(1);

    await setup.locator('#suNext').click();
    await expect(setup.locator('#suLkGo')).toBeVisible();
    await expect(setup.locator('#suLkBk')).toBeHidden();
    await expect(setup.locator('#suNext')).toHaveText('Done');
    await setup.locator('#suNext').click();
    await expect(setup).toBeHidden();

    expect((await saved(page)).meta.seenSetup).toBe(true);
    await page.reload();
    await expect(setupOf(page)).toBeHidden();
    await expect(tourOf(page)).toBeHidden();
  });

  test('Not now closes it, and adding more friends doesn’t bring it back', async ({ page }) => {
    await page.goto('index.html');
    await tourOf(page).getByRole('button', { name: 'Skip' }).click();
    await tourOf(page).getByRole('button', { name: 'Add one friend' }).click();
    await page.locator('#fName').fill('Priya Shah');
    await page.locator('#fSubmit').click();

    const setup = setupOf(page);
    await expect(setup).toBeVisible();
    await setup.getByRole('button', { name: 'Not now' }).click();
    await expect(setup).toBeHidden();

    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="friend"]').click();
    await page.locator('#fName').fill('Tom Nguyen');
    await page.locator('#fSubmit').click();
    await expect(toast(page)).toContainText('Tom added.');
    await page.waitForTimeout(800);
    await expect(setup).toBeHidden();
  });

  test('people who already use Frend never get it on their own', async ({ page }) => {
    await seed(page, { ...book([{ id: 'a', name: 'Priya Shah', tier: 'close' }]), meta: { seenIntro: true } });
    await open(page);
    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="friend"]').click();
    await page.locator('#fName').fill('Tom Nguyen');
    await page.locator('#fSubmit').click();
    await expect(toast(page)).toContainText('Tom added.');
    await page.waitForTimeout(800);
    await expect(setupOf(page)).toBeHidden();
  });

  test('the tour from Why Frend ends with a way back and a setup check', async ({ page }) => {
    await seed(page, book([{ id: 'a', name: 'Priya Shah', tier: 'close' }]));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.locator('button.item[data-act="about"]').click();
    await page.locator('#aveil').getByRole('button', { name: 'Take the tour' }).click();

    const tour = tourOf(page);
    await expect(tour).toBeVisible();
    await tour.getByRole('button', { name: 'Skip' }).click();
    await expect(tour.getByRole('button', { name: 'Jump start' })).toBeHidden();
    await tour.getByRole('button', { name: 'Check my setup' }).click();
    await expect(tour).toBeHidden();
    const setup = setupOf(page);
    await expect(setup).toBeVisible();
    await expect(setup.locator('#suBkForm')).toBeVisible();
    await setup.getByRole('button', { name: 'Not now' }).click();
    await expect(setup).toBeHidden();
  });
});
