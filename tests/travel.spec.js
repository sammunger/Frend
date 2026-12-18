const { test, expect, seed, book, saved, open } = require('./support');

// The travel card: the place, when, and a short row of faces, like the Birthdays card.
const AD = { lat: -34.93, lon: 138.6, cc: 'AU', admin: 'South Australia', country: 'Australia', label: 'Adelaide' };
const BNE = { lat: -27.47, lon: 153.03, cc: 'AU', admin: 'Queensland', country: 'Australia', label: 'Brisbane' };
const there = (id, name, more = {}) => ({ id, name, tier: 'close', place: 'Adelaide', geo: AD, ...more });
const people = () => [
  there('f-ann', 'Ann Lee'), there('f-bo', 'Bo Ray'), there('f-cy', 'Cy Park'),
  there('f-di', 'Di Moss'), there('f-ed', 'Ed Shaw'),
];
const meta = { seenIntro: true, seenSetup: true, travel: { home: 'Brisbane', homeGeo: BNE } };
const trip = (over = {}) => ({ id: 't-1', place: 'Adelaide', geo: AD, start: '2026-12-11', end: '2026-12-14', told: ['f-ann'], ...over });
const card = page => page.locator('#tvCard');

test.describe('The travel card', () => {
  test('shows the place, when, three faces and how many more, and stays short', async ({ page }) => {
    await seed(page, book(people(), { meta, trips: [trip()] }));
    await open(page);
    await expect(card(page).locator('h3')).toHaveText('Adelaide');
    await expect(card(page).locator('.bdk')).toHaveText('Fri 11 to Mon 14 Dec · in 3 days');
    await expect(card(page).locator('.bdi')).toHaveCount(3);
    await expect(card(page).locator('[data-act=tvMore]')).toHaveText('+2');
    await expect(card(page).locator('[data-act=tvAll]')).toHaveText('Let everyone know');
    // Those not yet told come first.
    await expect(card(page).locator('.bdi').first()).not.toContainText('Told');
    const box = await card(page).boundingBox();
    expect(box.height).toBeLessThan(340);
  });

  test('+2 shows everyone, and the one already told says so', async ({ page }) => {
    await seed(page, book(people(), { meta, trips: [trip()] }));
    await open(page);
    await card(page).locator('[data-act=tvMore]').click();
    await expect(card(page).locator('.bdi')).toHaveCount(5);
    await expect(card(page).locator('[data-act=tvMore]')).toHaveCount(0);
    await expect(card(page).locator('.bdi[data-id=f-ann]')).toContainText('Told');
  });

  test('tapping a face opens a message to them', async ({ page }) => {
    await seed(page, book(people(), { meta, trips: [trip()] }));
    await open(page);
    await card(page).locator('.bdi[data-id=f-bo]').click();
    await expect(page.locator('#mTitle')).toHaveText('A message for Bo');
  });

  test('while there it says until when, and one friend gets their own button', async ({ page }) => {
    await seed(page, book(people().slice(0, 1), { meta, trips: [trip({ start: '2026-12-06', told: [] })] }));
    await open(page);
    await expect(card(page).locator('.bdk')).toHaveText('You’re here until Mon 14 Dec');
    await expect(card(page).locator('[data-act=tvAll]')).toHaveCount(0);
    await expect(card(page).locator('button.btn[data-act=tvMsg]')).toHaveText('Message Ann');
  });

  test('not now hides it for this stage of the trip', async ({ page }) => {
    await seed(page, book(people(), { meta, trips: [trip()] }));
    await open(page);
    await card(page).locator('[data-act=tvHide]').click();
    await expect(page.locator('#travelSec')).toBeHidden();
    expect(Object.keys((await saved(page)).meta.tvHide)).toEqual(['t-1:soon']);
  });
});
