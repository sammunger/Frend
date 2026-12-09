// People who installed an early Frend still have data in the old shape. These tests open that data
// in today's Frend and check nothing is lost, nothing breaks, and the old fields are carried forward.
const fs = require('fs');
const path = require('path');
const { test, expect, seed, saved, open, toast, openYourData, TODAY } = require('./support');

const load = name => {
  const o = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8'));
  delete o._about;
  return o;
};

test.describe('Upgrading from the first release', () => {
  test.beforeEach(async ({ page }) => {
    await seed(page, load('book-v1-first-release.json'));
    await open(page);
  });

  test('opens straight to Home with every friend, and no welcome tour', async ({ page }) => {
    await expect(page.getByRole('dialog', { name: 'Welcome to Frend' })).toBeHidden();
    await page.locator('.tab[data-v="friends"]').click();
    for (const name of ['Mia Chen', 'Raj Patel', 'Lou Brennan', 'Kit Moana', 'Ed Fox']) {
      await expect(page.locator('#friends').getByText(name).first()).toBeVisible();
    }
  });

  test('a friend’s notes, ideas, big days and closeness carry over', async ({ page }) => {
    await page.locator('.tab[data-v="friends"]').click();
    await page.locator('#friends').getByText('Mia Chen').first().click();
    const sheet = page.locator('#sheet');
    await expect(sheet.locator('#sTitle')).toHaveText('Mia Chen');
    await sheet.locator('[data-ftab="time"]').click();
    await expect(sheet.locator('#fTlList')).toContainText('Caught up');
    await sheet.locator('[data-ftab="notes"]').click();
    await expect(sheet.locator('#noteList')).toContainText('Starting a pottery course');
    await expect(sheet.locator('#ideaList')).toContainText('Dinner at the Thai place');
    await expect(sheet.locator('#dayList')).toContainText('Thesis hand-in');
    await expect(sheet.locator('#thanksList')).toContainText('Always remembers my family');
    await sheet.locator('[data-ftab="about"]').click();
    // A weekly rhythm becomes the closest tier.
    await expect(sheet.locator('#fTier')).toHaveValue('inner');
    await expect(sheet.locator('#fGift')).toHaveValue('Good olive oil');
  });

  test('the first save writes the new shape without losing anything', async ({ page }) => {
    // Any change saves the whole book; logging a catch-up is the most common one.
    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="catch"]').click();
    await page.locator('#lWho .pkc', { hasText: 'Raj Patel' }).click();
    await page.locator('#lSave').click();
    await expect(toast(page)).toContainText('Caught up with');

    const data = await saved(page);
    const by = Object.fromEntries(data.friends.map(f => [f.id, f]));
    expect(Object.keys(by).sort()).toEqual(['o-ed', 'o-kit', 'o-lou', 'o-mia', 'o-raj']);

    // Rhythms in days become tiers.
    expect(by['o-mia'].tier).toBe('inner'); // 7 days
    expect(by['o-raj'].tier).toBe('close'); // 30 days
    expect(by['o-lou'].tier).toBe('good'); // no rhythm
    expect(by['o-ed'].tier).toBe('good'); // 60 days
    expect(by['o-kit'].tier).toBe('wider'); // 180 days

    // New fields are filled in, old ones kept.
    for (const f of data.friends) {
      for (const k of ['interests', 'reaches', 'theirs', 'news']) expect(Array.isArray(f[k]), `${f.name}.${k}`).toBe(true);
    }
    expect(by['o-mia'].history).toEqual(['2026-10-02', '2026-11-28']);
    expect(by['o-mia'].birthday).toBe('12-24');
    expect(by['o-lou'].birthday).toBe('02-29');
    expect(by['o-raj'].last).toBe(TODAY);
    expect(Array.isArray(data.plans) && Array.isArray(data.events)).toBe(true);

    // Old automatic circles: one with history is kept as your own circle, the empty one is remade the new way (split by town).
    const uni = data.circles.find(c => c.id === 'auto-met-uni');
    expect(uni.auto).toBeUndefined();
    expect(uni.members.sort()).toEqual(['o-mia', 'o-raj']);
    expect(uni.ideas[0].text).toBe('Trivia night');
    const church = data.circles.filter(c => c.name === 'Church');
    expect(church).toHaveLength(1);
    expect(church[0].auto).toEqual({ type: 'met', key: 'church', place: '' });
    // A circle you made yourself is untouched.
    expect(data.circles.find(c => c.id === 'c-book').members).toEqual(['o-mia', 'o-lou']);
  });

  test('every tab opens without errors', async ({ page }) => {
    for (const v of ['friends', 'timeline', 'home']) {
      await page.locator(`.tab[data-v="${v}"]`).click();
      await expect(page.locator(`.tab[data-v="${v}"]`)).toHaveAttribute('aria-current', 'page');
    }
    // Errors are checked when the test ends.
  });
});

test.describe('Upgrading from mid-2026 data with trips', () => {
  test('finished trips are tidied away and upcoming ones kept', async ({ page }) => {
    await seed(page, load('book-v20-trips.json'));
    await open(page);
    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="catch"]').click();
    await page.locator('#lWho .pkc', { hasText: 'Ana Lima' }).click();
    await page.locator('#lSave').click();
    await expect(toast(page)).toContainText('Caught up with');

    const data = await saved(page);
    expect(data.trips.map(t => t.id)).toEqual(['tr-soon']);
    expect(data.trips[0].told).toEqual([]);
    expect(data.friends[0]).toMatchObject({ name: 'Ana Lima', tier: 'close', interests: ['Coffee'] });
  });
});

test.describe('Restoring an old backup', () => {
  test('a backup file from the first release restores into today’s Frend', async ({ page }) => {
    await page.goto('index.html');
    const tour = page.getByRole('dialog', { name: 'Welcome to Frend' });
    await tour.getByRole('button', { name: 'Skip' }).click();
    await tour.getByRole('button', { name: 'Restore a backup' }).click();
    const data = page.getByRole('dialog', { name: 'Your data' });
    const old = { app: 'frend', version: 1, exported: '2026-12-03T08:00:00.000Z', data: load('book-v1-first-release.json') };
    await data.locator('#rsText').fill(JSON.stringify(old));
    await data.locator('#rsBtn').click();
    await expect(toast(page)).toContainText('Restored 5 friends.');

    const after = await saved(page);
    expect(after.friends.find(f => f.id === 'o-kit').tier).toBe('wider');
    expect(after.friends.find(f => f.id === 'o-mia').notes[0].text).toBe('Starting a pottery course');
  });

  test('a bare book without the backup wrapper also restores', async ({ page }) => {
    await page.goto('index.html');
    await page.getByRole('dialog', { name: 'Welcome to Frend' }).getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('dialog', { name: 'Welcome to Frend' }).getByRole('button', { name: 'Restore a backup' }).click();
    const data = page.getByRole('dialog', { name: 'Your data' });
    await data.locator('#rsText').fill(JSON.stringify(load('book-v20-trips.json')));
    await data.locator('#rsBtn').click();
    await expect(toast(page)).toContainText('Restored 1 friend.');
  });
});
