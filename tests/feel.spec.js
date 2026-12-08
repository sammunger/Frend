const { test, expect, seed, book, saved, open } = require('./support');

const friends = () => [
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', met: 'Uni' },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good', last: '2026-09-01', history: ['2026-09-01'] },
];

// Count the taps Frend asks for, without a real phone.
async function countTaps(page) {
  await page.addInitScript(() => { window.__taps = []; navigator.vibrate = p => { window.__taps.push(p); return true; }; });
}

test.describe('How Frend feels', () => {
  test('the fonts come with the app, so headings never fall back offline', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    const ok = await page.evaluate(async () => {
      await document.fonts.load('600 40px Fraunces');
      await document.fonts.load('800 17px Nunito');
      return document.fonts.check('600 40px Fraunces') && document.fonts.check('800 17px Nunito');
    });
    expect(ok).toBe(true);
  });

  test('gentle taps are on and soft sounds are off, and both can be changed', async ({ page }) => {
    await countTaps(page);
    await seed(page, book(friends()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    const taps = page.locator('#setTaps'), sounds = page.locator('#setSounds');
    await expect(taps).toBeChecked();
    await expect(sounds).not.toBeChecked();
    await sounds.check();
    await taps.uncheck();
    const s = (await saved(page)).meta.settings;
    expect(s.sounds).toBe('on');
    expect(s.taps).toBe('off');
  });

  test('with Reduce Motion on, noting a catch-up stays still and silent', async ({ page }) => {
    await countTaps(page);
    await seed(page, book(friends()));
    await open(page);
    await page.locator('#think [data-act="caught"]').click();
    const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
    await sheet.locator('#lSave').click();
    await expect(sheet).toBeHidden();
    // Reduce Motion is on in these tests, so taps stay off.
    expect(await page.evaluate(() => window.__taps.length)).toBe(0);
  });
});

test.describe('With motion on', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('after a catch-up the Home sky answers once, with a double tap', async ({ page }) => {
    await countTaps(page);
    await seed(page, book(friends()));
    await open(page);
    await page.locator('#think [data-act="caught"]').click();
    const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
    await expect(sheet).toBeVisible();
    await sheet.locator('#lSave').click();
    await expect(page.locator('#think')).toHaveClass(/cheer/);
    expect(await page.evaluate(() => window.__taps)).toEqual([[10, 80, 16]]);
    await expect(page.locator('#think')).not.toHaveClass(/cheer/, { timeout: 4000 });
  });
});
