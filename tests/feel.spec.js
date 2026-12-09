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

  test('with Reduce Motion on, noting a catch-up stays still but still taps', async ({ page }) => {
    await countTaps(page);
    await seed(page, book(friends()));
    await open(page);
    await page.locator('#think [data-act="caught"]').click();
    const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
    await sheet.locator('#lSave').click();
    await expect(sheet).toBeHidden();
    // Reduce Motion is on in these tests: the sky stays still, but a tap isn't motion, so it still comes.
    await expect(page.locator('#think')).not.toHaveClass(/cheer/);
    expect(await page.evaluate(() => window.__taps)).toEqual([[10, 80, 16]]);
  });
});

// An iPhone: no vibrate, so the tap comes from a switch under the finger.
async function asIphone(page) {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'vibrate', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1' });
    localStorage.setItem('frend-safari-ok', '1');
  });
}

test.describe('On an iPhone', () => {
  for (const taps of ['on', 'off']) {
    test(`saving a catch-up toggles the hidden switch only when taps are ${taps}`, async ({ page }) => {
      await asIphone(page);
      const b = book(friends());
      b.meta.settings = Object.assign({}, b.meta.settings, { taps });
      await seed(page, b);
      await open(page);
      await page.locator('#think [data-act="caught"]').click();
      const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
      const sw = page.locator('#lSave > .hapsw input[switch]');
      await expect(sw).toHaveCount(1);
      await expect(sw).not.toBeChecked();
      await sheet.locator('#lSave').click();
      await expect(sheet).toBeHidden();
      // The press still saves, whether or not the switch buzzed.
      expect((await saved(page)).events.length).toBe(1);
      if (taps === 'on') await expect(sw).toBeChecked(); else await expect(sw).not.toBeChecked();
    });
  }

  test('Settings toggles are switches, so iPhone gives its own tap', async ({ page }) => {
    await asIphone(page);
    await seed(page, book(friends()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    for (const id of ['setTaps', 'setSounds', 'setOtd', 'setXmas']) await expect(page.locator('#' + id)).toHaveAttribute('switch', '');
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

test.describe('The small × that clears a field', () => {
  // Where the × sits inside the field: gaps on the right, top and bottom.
  const gaps = (page, field) => page.evaluate(sel => {
    const f = document.querySelector(sel), box = (f.closest('.pk-field') || f).getBoundingClientRect(), x = document.querySelector('.clr').getBoundingClientRect();
    return { right: box.right - x.right, top: x.top - box.top, bottom: box.bottom - x.bottom };
  }, field);

  test('sits centred in the field, as far from the edge as from the top, and clears it', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    await page.locator('#think [data-act="caught"]').click();
    const sheet = page.getByRole('dialog', { name: 'Log a catch-up' });
    for (const sel of ['#lWhat', '.pk-q']) {
      const f = sheet.locator(sel).first();
      await f.focus();
      await f.fill('Sample text');
      const clr = page.locator('.clr');
      await expect(clr).toBeVisible();
      const g = await gaps(page, '#lveil ' + sel);
      expect(Math.abs(g.top - g.bottom)).toBeLessThan(1);
      expect(Math.abs(g.right - g.top)).toBeLessThan(1);
      // The × scrolls with the field rather than floating over the page.
      await page.evaluate(() => { document.querySelector('#lveil .sheet').scrollTop += 40; });
      const g2 = await gaps(page, '#lveil ' + sel);
      expect(Math.abs(g2.top - g.top)).toBeLessThan(1);
      await clr.click();
      await expect(f).toHaveValue('');
      await expect(f).toBeFocused();
      await expect(clr).toBeHidden();
    }
  });
});
