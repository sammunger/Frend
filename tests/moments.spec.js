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
    // 10 am in Brisbane is midnight in London: a moon and their time beside the name, without restating where they live.
    const tz = page.locator('#think .tzm');
    await expect(tz).toHaveText('12:00\u00a0am');
    await expect(tz).toHaveAttribute('aria-label', /12:00.am for them, Tom is probably asleep/);
    await expect(page.locator('#think')).not.toContainText('London');
  });

  test('a friend in the same time zone shows nothing extra', async ({ page }) => {
    const geo = { brisbane: { lat: -27.47, lon: 153.02, cc: 'AU', admin: 'Queensland', country: 'Australia', label: 'Brisbane', tz: 'Australia/Brisbane' } };
    const fr = friends(); fr[0].place = 'Brisbane';
    await seed(page, book(fr, { meta: { seenIntro: true, seenSetup: true, geo } }));
    await open(page);
    await expect(page.locator('#think h3')).toContainText('Tom');
    await expect(page.locator('#think .tzm')).toHaveCount(0);
  });

  test('smaller notices sit side by side on a shelf you can swipe along', async ({ page }) => {
    // Christmas and a missing birthday both want a spot in December.
    await seed(page, book(friends()));
    await open(page);
    const also = page.locator('#also');
    await expect(also).toHaveClass(/shelf/);
    const n = await page.locator('#also > section:not([hidden])').count();
    expect(n).toBeGreaterThan(1);
    await expect(page.locator('#alsoDots i')).toHaveCount(n);
    await expect(page.locator('#alsoDots i').first()).toHaveClass(/on/);
    // the shelf scrolls sideways, the dots follow, and the far hills pan with it
    await also.evaluate(el => el.scrollTo({ left: el.scrollWidth }));
    await expect(page.locator('#alsoDots i').last()).toHaveClass(/on/);
    // one notice left: no shelf, no dots
    await page.evaluate(() => [...document.querySelectorAll('#also > section:not([hidden])')].slice(1).forEach(s => (s.hidden = true)));
    await expect(also).not.toHaveClass(/shelf/);
    await expect(page.locator('#alsoDots i')).toHaveCount(0);
  });
});

test.describe('Seasons and evenings', () => {
  // The hills keep to the day itself: the sun by day, the moon and stars by night. No seasonal decorations.
  for (const when of ['2026-11-12T10:00:00+10:00', '2026-12-09T15:00:00+10:00', '2026-07-10T07:00:00+10:00']) {
    test('the Home hills stay plain on ' + when.slice(0, 10), async ({ page }) => {
      await guard(page);
      await page.clock.setFixedTime(new Date(when));
      await seed(page, book(friends()));
      await open(page);
      await expect(page.locator('#think .ridge .sun')).toBeAttached();
      await expect(page.locator('#think .ridge .season, #think .ridge .lights, #think .ridge .drift')).toHaveCount(0);
    });
  }

  test('after 8 pm the page warms and the greeting quietens', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-08T21:00:00+10:00'));
    // Once you've had today's reflection, the evening greeting is a quiet one.
    await seed(page, book(friends(), { meta: { seenIntro: true, seenSetup: true, reflected: '2026-12-08' } }));
    await open(page);
    await expect(page.locator('html')).toHaveClass(/evening/);
    await expect(page.locator('#greetSub')).toHaveText('A quiet moment to think of someone.');
  });
});
