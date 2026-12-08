const fs = require('fs');
const { test, expect, seed, book, saved, open, toast, openYourData, guard } = require('./support');

// A tiny red square, as if picked from the camera roll.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC', 'base64');
const LONDON = { london: { lat: 51.5, lon: -0.13, cc: 'GB', admin: 'England', country: 'United Kingdom', label: 'London', tz: 'Europe/London' } };

const friends = () => [
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'close', place: 'London', last: '2026-09-01', history: ['2026-09-01'] },
  { id: 'f-priya', name: 'Priya Shah', tier: 'good' },
];

test.describe('Moments worth keeping', () => {
  test('a catch-up can keep one photo, shown on the timeline and saved in backups', async ({ page, newPhone }, testInfo) => {
    await seed(page, book(friends(), { meta: { seenIntro: true, seenSetup: true, geo: LONDON } }));
    await open(page);
    await page.locator('#think [data-act="caught"]').click();
    const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
    await sheet.locator('#lPhotoSlot input[type=file]').setInputFiles({ name: 'walk.png', mimeType: 'image/png', buffer: PNG });
    await expect(sheet.locator('#lPhotoSlot img')).toBeVisible();
    await sheet.locator('#lWhat').fill('Coastal walk');
    await sheet.locator('#lSave').click();
    await expect(sheet).toBeHidden();

    const ev = (await saved(page)).events[0];
    expect(ev.photo).toMatch(/^p/);
    await page.locator('.tab[data-v="timeline"]').click();
    await expect(page.locator('#tlList .tlph')).toHaveCount(1);

    // The photo survives a reload and travels in the backup file.
    await page.reload();
    await page.locator('.tab[data-v="timeline"]').click();
    await expect(page.locator('#tlList .tlph')).toHaveCount(1);
    const data = await openYourData(page);
    const [download] = await Promise.all([page.waitForEvent('download'), data.locator('#bkSave').click()]);
    const file = testInfo.outputPath('backup.json');
    await download.saveAs(file);
    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(Object.keys(backup.photos)).toEqual([ev.photo]);
    expect(backup.photos[ev.photo]).toMatch(/^data:image\/jpeg;base64,/);

    await newPhone.goto('index.html');
    const tour = newPhone.getByRole('dialog', { name: 'Welcome to Frend' });
    await tour.getByRole('button', { name: 'Skip' }).click();
    await tour.getByRole('button', { name: 'Restore a backup' }).click();
    const d2 = newPhone.getByRole('dialog', { name: 'Your data' });
    await d2.locator('#rsFile').setInputFiles(file);
    await d2.locator('#rsBtn').click();
    await expect(toast(newPhone)).toContainText('Restored 2 friends.');
    await newPhone.locator('.tab[data-v="timeline"]').click();
    await expect(newPhone.locator('#tlList .tlph')).toHaveCount(1);
  });

  test('a photo can be removed from a catch-up later', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    await page.locator('#think [data-act="caught"]').click();
    const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
    await sheet.locator('#lPhotoSlot input[type=file]').setInputFiles({ name: 'walk.png', mimeType: 'image/png', buffer: PNG });
    await sheet.locator('#lSave').click();
    await page.locator('.tab[data-v="timeline"]').click();
    await page.locator('#tlList .tle', { has: page.locator('.tlph') }).click();
    const ed = page.getByRole('dialog', { name: 'Catch-up' });
    await ed.locator('#ePhotoSlot .x').click();
    await ed.locator('#eSave').click();
    await expect(page.locator('#tlList .tlph')).toHaveCount(0);
    expect((await saved(page)).events[0].photo).toBeUndefined();
  });
});

test.describe('Small touches on Home', () => {
  test('a friend far away shows the time where they are', async ({ page }) => {
    await seed(page, book(friends(), { meta: { seenIntro: true, seenSetup: true, geo: LONDON } }));
    await open(page);
    // 10 am in Brisbane is midnight in London.
    await expect(page.locator('#think .their')).toHaveText('12:00 am in London, Tom is probably asleep.');
  });

  test('a friend in the same time zone shows nothing extra', async ({ page }) => {
    const geo = { brisbane: { lat: -27.47, lon: 153.02, cc: 'AU', admin: 'Queensland', country: 'Australia', label: 'Brisbane', tz: 'Australia/Brisbane' } };
    const fr = friends(); fr[0].place = 'Brisbane';
    await seed(page, book(fr, { meta: { seenIntro: true, seenSetup: true, geo } }));
    await open(page);
    await expect(page.locator('#think h3')).toContainText('Tom');
    await expect(page.locator('#think .their')).toHaveCount(0);
  });

  test('smaller notices show one at a time, with the rest stacked for later', async ({ page }) => {
    // Christmas and a missing birthday both want a spot in December.
    await seed(page, book(friends()));
    await open(page);
    const shown = page.locator('#also > section:not([hidden])');
    await expect.poll(async () => (await shown.evaluateAll(els => els.filter(e => e.offsetParent).length))).toBe(1);
    await expect(page.locator('#alsoMore')).toHaveText(/more for later/);
    await page.locator('#alsoMore').click();
    await expect.poll(async () => (await shown.evaluateAll(els => els.filter(e => e.offsetParent).length))).toBeGreaterThan(1);
  });
});

test.describe('Seasons and evenings', () => {
  test('November brings jacarandas to the Home hills', async ({ page }) => {
    await guard(page);
    await page.clock.setFixedTime(new Date('2026-11-12T10:00:00+10:00'));
    await seed(page, book(friends()));
    await open(page);
    await expect(page.locator('#think .season circle').first()).toBeAttached();
    expect(await page.locator('#think .season circle[fill="#9b7fd6"]').count()).toBeGreaterThan(5);
  });

  test('after 8 pm the page warms and the greeting quietens', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-08T21:00:00+10:00'));
    await seed(page, book(friends()));
    await open(page);
    await expect(page.locator('html')).toHaveClass(/evening/);
    await expect(page.locator('#greetSub')).toHaveText('A quiet moment to think of someone.');
  });
});
