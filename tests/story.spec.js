const { test, expect, seed, book, saved, open, toast } = require('./support');

const friends = () => [
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'close', met: 'Uni', last: '2026-12-02', history: ['2025-12-09', '2026-12-02'] },
  { id: 'f-priya', name: 'Priya Shah', tier: 'good', reaches: ['2026-12-03'], lastReach: '2026-12-03' },
  { id: 'f-mia', name: 'Mia Chen', tier: 'wider', last: '2026-10-01', history: ['2026-10-01'] },
];
const events = () => [{ id: 'e-old', type: 'catch', ids: ['f-tom'], date: '2025-12-09', what: 'Coastal walk to Burleigh' }];

async function openTom(page) {
  await page.locator('.tab[data-v="friends"]').click();
  await page.locator('#flist .item', { hasText: 'Tom Nguyen' }).click();
  const sheet = page.locator('#sheet');
  await expect(sheet.locator('#sTitle')).toHaveText('Tom Nguyen');
  return sheet;
}

test.describe('Your story together', () => {
  test('a friend’s page carries their colour and emblem', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    const sheet = await openTom(page);
    await expect(sheet).toHaveClass(/fc/);
    await expect(sheet.locator('#sEm svg')).toBeVisible();
  });

  test('the Story tab begins with how it started, and marks each year', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    const sheet = await openTom(page);
    await sheet.locator('#fTimeTab').click();
    await expect(sheet.locator('#fStory h3')).toHaveText('You and Tom');
    await expect(sheet.locator('#fStory')).toContainText('You know each other from Uni.');
    await expect(sheet.locator('#fStory')).toContainText('Your first catch-up in Frend was on Tue 9 Dec 2025.');
    await expect(sheet.locator('#fTlList .tly')).toHaveText('2026');
  });
});

test.describe('On this day, rarely', () => {
  test('a moment from this week last year shows once, and Not now puts it away for the week', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    const card = page.locator('#otdCard');
    await page.evaluate(() => { document.getElementById('also').classList.add('all'); });
    await expect(card).toContainText('A year ago this week');
    await expect(card).toContainText('You and Tom: coastal walk to Burleigh.');
    await card.locator('[data-act="otdHide"]').click();
    await expect(page.locator('#otdSec')).toBeHidden();
    await page.reload();
    await expect(page.locator('#otdSec')).toBeHidden();
  });

  test('it can be turned off for one person', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    await page.evaluate(() => { document.getElementById('also').classList.add('all'); });
    await page.locator('#otdCard [data-act="otdNo"]').click();
    await expect(toast(page)).toContainText('won’t bring up past moments with Tom');
    expect((await saved(page)).meta.otd.hide).toEqual(['f-tom']);
  });

  test('it can be turned off in Settings', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.locator('#setOtd').uncheck();
    expect((await saved(page)).meta.otd.off).toBe(true);
    await expect(page.locator('#otdSec')).toBeHidden();
  });

  test('notes never resurface, only shared moments', async ({ page }) => {
    const fr = friends(); fr[0].notes = [{ id: 'n1', text: 'Their dad was unwell', date: '2025-12-08' }];
    await seed(page, book(fr));
    await open(page);
    await expect(page.locator('#otdSec')).toBeHidden();
  });
});

test.describe('A sky that remembers', () => {
  test('at night, one warm star for each friend you were in touch with this month', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-08T21:00:00+10:00'));
    await seed(page, book(friends()));
    await open(page);
    // Tom caught up and Priya checked in this month; Mia was in October.
    await expect(page.locator('#think .ridge circle.mine')).toHaveCount(2);
  });
});
