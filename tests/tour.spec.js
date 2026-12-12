const { test, expect, seed, book, saved, open, toast, fakeBackupServer } = require('./support');

const tourOf = page => page.getByRole('dialog', { name: 'Welcome to Frend' });
const setupOf = page => page.getByRole('dialog', { name: 'Set up Frend' });
const coachOf = page => page.getByRole('dialog', { name: 'A quick look around' });

/** Skip the look around that comes before setup. */
async function skipCoach(page) {
  await expect(coachOf(page)).toBeVisible();
  await coachOf(page).getByRole('button', { name: 'Skip' }).click();
  await expect(coachOf(page)).toBeHidden();
}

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
  test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' });
  test('each picture plays when its page comes into view', async ({ page }) => {
    await page.goto('index.html');
    const pages = tourOf(page).locator('#introPages > .ipage');
    await expect(pages.nth(0)).toHaveClass(/\bon\b/);
    await tourOf(page).locator('#introNext').click();
    await expect(pages.nth(1)).toHaveClass(/\bon\b/);
    await expect(pages.nth(0)).not.toHaveClass(/\bon\b/);
    // The rhythms rings are moving: friends orbit, closest quickest.
    const orbit = await pages.nth(1).locator('.irings i').first().evaluate(e => getComputedStyle(e).animationName);
    expect(orbit).toContain('iOrbit');
    await tourOf(page).locator('#introNext').click();
    await expect(pages.nth(2).locator('.b2')).toBeVisible();
    await expect(pages.nth(2).locator('.b2')).toHaveCSS('opacity', '1', { timeout: 4000 });
  });
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });
    test('every picture shows straight away, with nothing moving', async ({ page }) => {
      await page.goto('index.html');
      await tourOf(page).locator('#introNext').click();
      await tourOf(page).locator('#introNext').click();
      const b2 = tourOf(page).locator('#introPages > .ipage').nth(2).locator('.b2');
      await expect(b2).toHaveCSS('opacity', '1');
      await expect(b2).toHaveCSS('animation-name', 'none');
      await expect(tourOf(page).locator('.btype')).toBeHidden();
    });
  });

  test('walks through the why and the app, then asks who matters', async ({ page }) => {
    await page.goto('index.html');
    const tour = tourOf(page);
    await expect(tour).toBeVisible();
    const headings = [
      'Be the friend you want to be.',
      'Different friends, different rhythms.',
      'The little things, remembered.',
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

  test('the why stays short and plain', async ({ page }) => {
    await page.goto('index.html');
    const text = await tourOf(page).locator('#introPages').innerText();
    expect(text).toMatch(/Choose how close you’d like to be with each friend and Frend sets a gentle pace/);
    expect(text).toContain('Then Frend shows you around.');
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
    await skipCoach(page);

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
    await skipCoach(page);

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
    await expect(coachOf(page)).toBeHidden();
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
    await expect(coachOf(page)).toBeHidden();
  });

  test('the tour from Why Frend offers a setup check', async ({ page }) => {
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

  test('Show me around from Why Frend walks the real Home, then returns', async ({ page }) => {
    await seed(page, book([
      { id: 'a', name: 'Priya Shah', tier: 'inner' },
      { id: 'b', name: 'Tom Nguyen', tier: 'close' },
      { id: 'c', name: 'Mia Lee', tier: 'good' },
    ]));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.locator('button.item[data-act="about"]').click();
    await page.locator('#aveil').getByRole('button', { name: 'Take the tour' }).click();
    const tour = tourOf(page);
    await tour.getByRole('button', { name: 'Skip' }).click();
    await tour.getByRole('button', { name: 'Show me around' }).click();
    await expect(tour).toBeHidden();

    const coach = coachOf(page);
    await expect(coach).toBeVisible();
    const seen = [];
    for (let i = 0; i < 8; i++) {
      seen.push(await coach.locator('#coK').innerText());
      // The spotlight sits over the real element on screen.
      const hole = await page.locator('#coHole').boundingBox();
      expect(hole.width).toBeGreaterThan(20);
      if ((await coach.locator('#coNext').innerText()) === 'Done') break;
      await coach.locator('#coNext').click();
    }
    expect(seen).toEqual(expect.arrayContaining(['The + button', 'Friends', 'Timeline', 'Settings']));
    expect(seen.some(k => /check-in|catch-up/.test(k))).toBe(true);
    await expect(coach.locator('#coN')).toHaveText(`${seen.length} of ${seen.length}`);
    await coach.locator('#coNext').click();
    await expect(coach).toBeHidden();
    await expect(setupOf(page)).toBeHidden();
    await page.locator('#addBtn').click();
    await expect(page.locator('#qveil')).toBeVisible();
  });

  test('after the first friends, the look around comes before setup', async ({ page }) => {
    await page.goto('index.html');
    await tourOf(page).getByRole('button', { name: 'Skip' }).click();
    await tourOf(page).getByRole('button', { name: 'Jump start' }).click();
    await jumpStart(page);
    const coach = coachOf(page);
    await expect(coach).toBeVisible();
    await expect(setupOf(page)).toBeHidden();
    while ((await coach.locator('#coNext').innerText()) === 'Next' && await coach.locator('#coSkip').isVisible()) await coach.locator('#coNext').click();
    await coach.locator('#coNext').click();
    await expect(coach).toBeHidden();
    await expect(setupOf(page)).toBeVisible();
  });
});
