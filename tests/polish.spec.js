const base = require('@playwright/test');
const { test, expect, seed, book, open, saved, toast, guard, BOOK, TODAY } = require('./support');
const fs = require('fs');
const path = require('path');

// The finishing touches that make Frend feel like a real iPhone app.
const people = () => [
  { id: 'f-hannah', name: 'Hannah Lee', tier: 'close', place: 'Brisbane' },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'close', place: 'Brisbane' },
  { id: 'f-gus', name: 'Gus Hart', tier: 'close', mode: 'memory' },
];
const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const coarse = () => {
  const real = window.matchMedia.bind(window);
  window.matchMedia = q => /pointer:\s*coarse/.test(q) ? { matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : real(q);
};

test.describe('Launch screens', () => {
  test('every iPhone size has a light and dark launch screen that exists', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    const links = await page.locator('link[rel="apple-touch-startup-image"]').evaluateAll(ls => ls.map(l => [l.getAttribute('href'), l.media]));
    expect(links.length).toBe(24);
    expect(links.filter(([, m]) => m.includes('dark')).length).toBe(12);
    for (const [href] of links) expect(fs.existsSync(path.join(__dirname, '..', href)), href).toBe(true);
  });
});

test.describe('Tell a friend', () => {
  test('opens the share sheet with a warm note and the link', async ({ page }) => {
    await page.addInitScript(() => { window.__shared = null; navigator.share = async d => { window.__shared = d; }; });
    await seed(page, book(people()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.getByRole('button', { name: /Tell a friend about Frend/ }).click();
    const shared = await page.evaluate(() => window.__shared);
    expect(shared.url).toBe('https://sammunger.github.io/Frend/');
    expect(shared.text).toContain('Frend');
  });

  test('without a share sheet, copies the link instead', async ({ page }) => {
    await page.addInitScript(() => { delete Navigator.prototype.share; window.__copied = ''; navigator.clipboard.writeText = async t => { window.__copied = t; }; });
    await seed(page, book(people()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.getByRole('button', { name: /Tell a friend about Frend/ }).click();
    await expect(toast(page)).toHaveText('Link copied. Paste it to a friend.');
    expect(await page.evaluate(() => window.__copied)).toContain('https://sammunger.github.io/Frend/');
  });
});

test.describe('Backups through the share sheet', () => {
  test('on a phone, a backup goes to the share sheet as a file', async ({ page }) => {
    await page.addInitScript(coarse);
    await page.addInitScript(() => { window.__files = null; navigator.canShare = () => true; navigator.share = async d => { window.__files = d.files.map(f => f.name); }; });
    await seed(page, book(people()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.locator('button.item[data-act="data"]').click();
    await page.locator('#bkSave').click();
    await expect(toast(page)).toHaveText('Backup saved.');
    expect(await page.evaluate(() => window.__files)).toEqual([`Frend backup ${TODAY}.json`]);
  });

  test('closing the share sheet doesn’t count as a backup', async ({ page }) => {
    await page.addInitScript(coarse);
    await page.addInitScript(() => { navigator.canShare = () => true; navigator.share = async () => { throw new DOMException('Cancelled', 'AbortError'); }; });
    await seed(page, book(people()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.locator('button.item[data-act="data"]').click();
    await page.locator('#bkSave').click();
    await page.waitForTimeout(300);
    await expect(toast(page)).toBeHidden();
    expect((await saved(page)).meta.lastBackup).toBeUndefined();
  });
});

test.describe('First visit from a link', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });

  test('shows what Frend is, with pictures, and how to add it to the Home Screen', async ({ page }) => {
    await seed(page, book(people()));
    await page.goto('index.html');
    const land = page.locator('#safari');
    await expect(land).toBeVisible();
    await expect(land.locator('#lName')).toHaveText('Frend');
    await expect(land.locator('.lshots img')).toHaveCount(3);
    await expect(land.locator('.linstall')).toContainText('Add Frend to your Home Screen');
    const box = await land.locator('.land').boundingBox();
    expect(box.width).toBeLessThanOrEqual(page.viewportSize().width);
    await land.getByRole('button', { name: 'Continue in the browser' }).click();
    await expect(land).toBeHidden();
    await expect(page.locator('#addBtn')).toBeVisible();
  });
});

test.describe('Text size', () => {
  test('text follows the root size, so larger iPhone text makes Frend larger', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
    expect(await size()).toBe(17);
    await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
    expect(await size()).toBe(23);
  });

  test('at a large size, the log sheet and a profile still fit the screen', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.evaluate(() => { document.documentElement.style.fontSize = '28px'; });
    const fits = sel => page.locator(sel).evaluate(el => el.scrollWidth <= el.clientWidth + 1);
    await page.getByRole('button', { name: 'Friends' }).first().click();
    await page.locator('#flist [data-act="open"]').first().click();
    expect(await fits('#sheet')).toBe(true);
    await page.keyboard.press('Escape');
    await page.evaluate(() => openLog('catch', []));
    expect(await fits('#lveil .sheet')).toBe(true);
  });
});

test.describe('Switches', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('the selected pill glides to the new choice, then tidies up', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.getByRole('button', { name: 'Friends' }).first().click();
    await page.locator('.seg button[data-fv="circles"]').click();
    await expect(page.locator('.seg .segGhost')).toHaveCount(1);
    await expect(page.locator('.seg .segGhost')).toHaveCount(0);
    await expect(page.locator('.seg button[data-fv="circles"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.seg .segIn')).toHaveCount(0);
  });
});

test.describe('Quick actions on a friend', () => {
  const hold = async (page, loc, ms = 700) => {
    const b = await loc.boundingBox();
    await page.mouse.move(b.x + 40, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };

  test('holding a friend shows quick actions, not their profile', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.getByRole('button', { name: 'Friends' }).first().click();
    await hold(page, page.locator('#flist [data-act="open"][data-id="f-hannah"]'));
    const menu = page.getByRole('menu', { name: 'Quick actions for Hannah Lee' });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveText(['Message', 'Caught up today', 'Checked in today', 'Plan a catch-up', 'Edit details']);
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await expect(page.locator('#veil')).toBeHidden();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Caught up today' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.locator('#flist [data-id="f-hannah"]')).toBeFocused();
  });

  test('a quick tap still opens the profile, and moving cancels the hold', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.getByRole('button', { name: 'Friends' }).first().click();
    const row = page.locator('#flist [data-act="open"][data-id="f-tom"]');
    const b = await row.boundingBox();
    await page.mouse.move(b.x + 40, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 40, b.y + b.height / 2 + 30, { steps: 4 });
    await page.waitForTimeout(700);
    await page.mouse.up();
    await expect(page.locator('#qa')).toHaveCount(0);
    if (await page.locator('#veil').isVisible()) { await page.keyboard.press('Escape'); await expect(page.locator('#veil')).toBeHidden(); }
    await row.click();
    await expect(page.locator('#sTitle')).toHaveText('Tom Nguyen');
  });

  test('Caught up today notes it straight away, with Undo', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.getByRole('button', { name: 'Friends' }).first().click();
    await page.locator('#flist [data-id="f-tom"]').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Caught up today' }).click();
    await expect(toast(page)).toContainText('Caught up with Tom.');
    expect((await saved(page)).friends.find(f => f.id === 'f-tom').last).toBe(TODAY);
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    expect((await saved(page)).friends.find(f => f.id === 'f-tom').last).toBeFalsy();
  });

  test('Edit details opens their profile ready to edit', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.getByRole('button', { name: 'Friends' }).first().click();
    await page.locator('#flist [data-id="f-hannah"]').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Edit details' }).click();
    await expect(page.locator('#sTitle')).toHaveText('Hannah Lee');
    await expect(page.locator('#fEditor')).toBeVisible();
    await expect(page.locator('#caughtBox')).toBeHidden();
  });

  test('someone in memory only offers their profile and details', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.getByRole('button', { name: 'Friends' }).first().click();
    await page.locator('#flist [data-id="f-gus"]').click({ button: 'right' });
    await expect(page.getByRole('menuitem')).toHaveText(['Open profile', 'Edit details']);
  });
});

test.describe('About Frend', () => {
  test('shows the version, what’s new, privacy in plain words, feedback and credits', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.locator('.gear[data-act="settings"]').click();
    await page.getByRole('button', { name: /About Frend/ }).click();
    const about = page.getByRole('dialog', { name: 'Frend', exact: true });
    const v = await page.evaluate(() => APP_VERSION);
    await expect(about.locator('#aVer')).toHaveText('Version ' + v);
    await expect(about.locator('#aNew li').first()).toBeVisible();
    await expect(about.getByRole('heading', { name: 'Privacy, in plain words' })).toBeVisible();
    await expect(about).toContainText('Never names or notes.');
    await expect(about.getByRole('link', { name: 'Share an idea or report a problem' })).toHaveAttribute('href', 'https://github.com/sammunger/Frend/issues');
    await expect(about).toContainText('SIL Open Font License');
    await expect(about.locator('#aDiag')).toBeHidden();
  });

  test('after an update, a quiet note offers what’s new, once', async ({ page }) => {
    const top = SRC.match(/const WHATSNEW=\[\s*\{v:'(\d+)'/)[1];
    await page.route(/index\.html$/, r => r.fulfill({ contentType: 'text/html', body: SRC.replace(/const APP_VERSION='\d+';/, `const APP_VERSION='${top}';`) }));
    await page.route(/version\.json/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ v: top }) }));
    await seed(page, book(people()), { 'frend-seen-v': String(Number(top) - 1) });
    await open(page);
    await expect(toast(page)).toContainText('Frend has been updated.');
    await toast(page).getByRole('button', { name: 'See what’s new' }).click();
    await expect(page.locator('#aNewH')).toBeVisible();
    await expect(page.locator('#aNew')).toContainText('In this version');
    expect(await page.evaluate(() => localStorage.getItem('frend-seen-v'))).toBe(top);
  });

  test('a new install doesn’t get the update note', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.waitForTimeout(2000);
    await expect(toast(page)).toBeHidden();
  });
});

base.test.describe('Safety net', () => {
  base.test('if Frend breaks while opening, a calm screen offers a way out and a backup', async ({ page }) => {
    await guard(page);
    await page.route(/index\.html$/, r => r.fulfill({ contentType: 'text/html', body: SRC.replace('window.__frendOK=true;', 'brokenThing.go();window.__frendOK=true;') }));
    await seed(page, book(people()));
    await page.goto('index.html');
    const rescue = page.getByRole('alertdialog', { name: 'Something went wrong' });
    await expect(rescue).toBeVisible();
    await expect(rescue).toContainText('Your friends are still saved on this phone.');
    await expect(rescue.getByRole('button', { name: 'Try again' })).toBeFocused();
    const [download] = await Promise.all([page.waitForEvent('download'), rescue.getByRole('button', { name: 'Save a backup' }).click()]);
    expect(download.suggestedFilename()).toBe(`Frend backup ${TODAY}.json`);
    const kept = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    expect(kept.app).toBe('frend');
    expect(kept.data.friends.map(f => f.name)).toContain('Hannah Lee');
  });

  base.test('with a Face ID lock, the rescue screen doesn’t offer the backup', async ({ page }) => {
    await guard(page);
    await page.route(/index\.html$/, r => r.fulfill({ contentType: 'text/html', body: SRC.replace('window.__frendOK=true;', 'brokenThing.go();window.__frendOK=true;') }));
    await seed(page, book(people()), { 'frend-lock': '{"id":"x"}' });
    await page.goto('index.html');
    await base.expect(page.locator('#rescue')).toBeVisible();
    await base.expect(page.locator('#rescueSave')).toBeHidden();
  });

  base.test('a slip after opening gets a gentle note and shows in About', async ({ page }) => {
    const errors = await guard(page);
    await seed(page, book(people()));
    await open(page);
    await page.evaluate(() => document.querySelector('.gear[data-act="settings"]').addEventListener('click', () => { missing.call(); }, { once: true }));
    await page.locator('.gear[data-act="settings"]').click();
    await base.expect(toast(page)).toHaveText('Sorry, that didn’t work. Your friends are safe.');
    await base.expect(page.locator('#rescue')).toBeHidden();
    await page.getByRole('button', { name: /About Frend/ }).click();
    await base.expect(page.locator('#aDiag')).toBeVisible();
    await page.locator('#aDiag summary').click();
    await base.expect(page.locator('#aDiagTxt')).toContainText('missing is not defined');
    base.expect(errors.length).toBe(1);
  });
});
