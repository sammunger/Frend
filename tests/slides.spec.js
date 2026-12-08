const { test, expect, seed, book, open } = require('./support');

// These tests watch the page slide itself, so motion is left on.
test.use({ reducedMotion: 'no-preference' });

const friends = () => ['Priya Shah', 'Tom Nguyen', 'Ella Brown', 'Liam Wilson'].map((name, i) => ({ id: 'f' + i, name, tier: 'good' }));
const events = () => Array.from({ length: 60 }, (_, i) => ({
  id: 'e' + i, type: i % 3 ? 'catch' : 'reach', ids: ['f' + (i % 4)], what: 'Coffee and a walk',
  date: new Date(Date.UTC(2026, 11, 7) - i * 4 * 864e5).toISOString().slice(0, 10),
}));
const bdays = () => friends().map((f, i) => ({ ...f, birthday: '0' + (i + 1) + '-15' }));

test.describe('Sliding between pages', () => {
  test('the Timeline arrives showing today and is not redrawn as it lands', async ({ page }) => {
    await seed(page, book(bdays(), { events: events() }));
    await open(page);
    await page.locator('.tab[data-v="timeline"]').click();
    // mid-slide: already drawn, and already scrolled to today
    await page.waitForTimeout(120);
    const first = await page.evaluate(() => { window.__tl = document.querySelector('#tlList li'); return document.getElementById('tlBox').scrollTop; });
    expect(first).toBeGreaterThan(0);
    await expect(page.locator('#timeline')).not.toHaveClass(/pg-peek/);
    const after = await page.evaluate(() => ({ same: window.__tl === document.querySelector('#tlList li'), top: document.getElementById('tlBox').scrollTop }));
    expect(after.same).toBe(true);
    expect(Math.abs(after.top - first)).toBeLessThan(2);
    const box = await page.locator('#tlBox').boundingBox(), now = await page.locator('#tlNow').boundingBox();
    expect(now.y).toBeGreaterThan(box.y);
    expect(now.y).toBeLessThan(box.y + box.height);
  });

  test('Friends, Timeline and Home each come back as they should after a slide', async ({ page }) => {
    await seed(page, book(friends(), { events: events() }));
    await open(page);
    for (const v of ['friends', 'timeline', 'friends', 'home']) {
      await page.locator('.tab[data-v="' + v + '"]').click();
      await expect(page.locator('#' + v)).toBeVisible();
      await expect(page.locator('.pg-move')).toHaveCount(0);
    }
    await expect(page.locator('#greetSub')).toHaveText('Who’s on your mind today?');
    await page.locator('.tab[data-v="friends"]').click();
    await expect(page.locator('#flist .item')).toHaveCount(4);
  });
});
