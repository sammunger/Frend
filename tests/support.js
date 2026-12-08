// Shared set-up for Frend's browser tests.
const base = require('@playwright/test');
const { expect } = base;

const BOOK = 'tend-book-v1';
// A fixed "today" so dates, birthdays and the Home art never drift: Tue 8 Dec 2026, mid-morning in Brisbane.
const NOW = new Date('2026-12-08T10:00:00+10:00');
const TODAY = '2026-12-08';
const WORKER = 'https://frend-nudges.samjmunger.workers.dev';

/** Freeze the date, keep Frend off the internet, and note any script error. Returns the list of errors. */
async function guard(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.setFixedTime(NOW);
  await page.route(url => !/^http:\/\/127\.0\.0\.1:\d+\//.test(url.href), route => route.abort());
  return errors;
}

const test = base.test.extend({
  // Every test gets a guarded page and fails on any script error.
  page: async ({ page }, use) => {
    const errors = await guard(page);
    await use(page);
    expect(errors, 'script errors on the page').toEqual([]);
  },
  // A second phone: a fresh browser with nothing saved, set up the same way.
  newPhone: async ({ browser }, use) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const errors = await guard(page);
    await use(page);
    expect(errors, 'script errors on the second phone').toEqual([]);
    await ctx.close();
  },
});

/**
 * Stands in for the backup part of the frend-nudges worker, keeping backups in memory.
 * Call it on each page that should reach the same pretend server.
 */
function fakeBackupServer() {
  const store = new Map();
  const calls = [];
  let clock = Date.parse('2026-12-08T00:00:00Z');
  const handler = async route => {
    const path = new URL(route.request().url()).pathname;
    const b = route.request().postDataJSON() || {};
    calls.push({ path, body: b });
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    if (!/^[a-f0-9]{64}$/.test(b.k || '')) return json({ error: 'bad key' }, 400);
    if (path === '/backup/put') { const at = ++clock; store.set(b.k, { data: b.data, at }); return json({ ok: true, at }); }
    if (path === '/backup/get') { const r = store.get(b.k); return r ? json({ ok: true, data: r.data, at: r.at }) : json({ error: 'not found' }, 404); }
    if (path === '/backup/del') { store.delete(b.k); return json({ ok: true }); }
    return json({ error: 'not found' }, 404);
  };
  return { store, calls, attach: page => page.route(WORKER + '/backup/**', handler) };
}

/** Put saved data in place before Frend first loads, as if it had been there all along. Later reloads keep whatever Frend saved. */
async function seed(page, book, extra = {}) {
  await page.addInitScript(([key, raw, more]) => {
    if (sessionStorage.getItem('frend-test-seeded')) return;
    sessionStorage.setItem('frend-test-seeded', '1');
    if (raw !== null) localStorage.setItem(key, raw);
    for (const [k, v] of Object.entries(more)) localStorage.setItem(k, v);
  }, [BOOK, book === null ? null : JSON.stringify(book), extra]);
}

/** A minimal saved book with the welcome tour and first setup already seen. */
function book(friends = [], more = {}) {
  return { friends, circles: [], meta: { seenIntro: true, seenSetup: true }, plans: [], events: [], updated: 1, ...more };
}

/** What Frend has saved on this device. */
async function saved(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), BOOK);
}

async function open(page) {
  await page.goto('index.html');
  await expect(page.locator('#addBtn')).toBeVisible();
}

const toast = page => page.locator('#toast');

/** Open Your data from Settings. */
async function openYourData(page) {
  await page.locator('.gear[data-act="settings"]').click();
  await page.locator('button.item[data-act="data"]').click();
  await expect(page.getByRole('dialog', { name: 'Your data' })).toBeVisible();
  return page.getByRole('dialog', { name: 'Your data' });
}

module.exports = { test, guard, fakeBackupServer, expect, seed, book, saved, open, toast, openYourData, BOOK, TODAY, WORKER };
