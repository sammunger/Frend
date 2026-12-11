const { test, expect, seed, book, open, saved } = require('./support');

// Found in a bug sweep: odd data from old or hand-edited backups, narrow screens, double taps, late nights.
test.describe('Robustness', () => {
  test('an old or hand-edited backup still opens every profile', async ({ page }) => {
    const odd = [
      { id: 'a', name: 'Ana', tier: 'close', news: [{ text: 'news with no date' }], notes: [{ text: 'note with no date' }, 'a plain string note'] },
      { id: 'b', name: 'Ben', tier: 'banana', interests: 'golf, coffee', birthday: '02-30', history: ['2026-13-40', '2026-11-02'], last: 'soon' },
      { id: 'c', name: 'Cal', days: [{ text: 'Big day', date: 'not-a-date' }], gift: ['Socks', 'Book'] },
    ];
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await seed(page, book(odd, { events: [{ id: 'e1', type: 'catch', ids: ['a'] }, { id: 'e2', type: 'catch', ids: ['b'], date: '2026-11-04' }] }));
    await open(page);
    for (const name of ['Ana', 'Ben', 'Cal']) {
      await page.locator('.tab[data-v="friends"]').click();
      await page.locator('#flist').getByText(name, { exact: true }).click();
      await expect(page.locator('#sTitle')).toHaveText(name);
      await page.locator('#pEdit').click();
      await expect(page.locator('#fName')).toHaveValue(name);
      await page.keyboard.press('Escape');
      await expect(page.locator('#veil')).toBeHidden();
    }
    expect(errors).toEqual([]);
    const S = await saved(page);
    const [a, b, c] = ['a', 'b', 'c'].map(id => S.friends.find(f => f.id === id));
    expect(a.notes.map(n => n.text)).toEqual(['note with no date', 'a plain string note']);
    expect(a.news).toEqual([]);
    expect(b.interests).toEqual(['golf', 'coffee']);
    expect(b.birthday).toBe('');
    expect(b.history).toEqual(['2026-11-02']);
    expect(b.last).toBeNull();
    expect(c.days).toEqual([]);
    expect(c.gift).toBe('Socks\nBook');
    expect(S.events.map(e => e.id)).toEqual(['e2']);
  });

  test('a quick double tap on Caught up opens the sheet and leaves it open', async ({ page }) => {
    await seed(page, book([{ id: 'a', name: 'Ana Lima', tier: 'close' }, { id: 'b', name: 'Ben Ward', tier: 'close' }]));
    await open(page);
    await page.locator('#think [data-act="caught"]').dblclick();
    await expect(page.locator('#lveil')).toBeVisible();
    await page.waitForTimeout(600);
    await page.mouse.click(5, 5);
    await expect(page.locator('#lveil')).toBeHidden();
  });

  test('a double tap on Save logs the catch-up once', async ({ page }) => {
    await seed(page, book([{ id: 'a', name: 'Ana Lima', tier: 'close' }, { id: 'b', name: 'Ben Ward', tier: 'close' }]));
    await open(page);
    await page.locator('#think [data-act="caught"]').click();
    await page.locator('#lSave').dblclick();
    await expect(page.locator('#lveil')).toBeHidden();
    const S = await saved(page);
    expect(S.events.filter(e => e.type === 'catch')).toHaveLength(1);
  });

  test.describe('on a small phone', () => {
    test.use({ viewport: { width: 320, height: 568 } });
    test('the log sheet fits the screen', async ({ page }) => {
      await seed(page, book([{ id: 'a', name: 'Ana Lima', tier: 'close' }, { id: 'b', name: 'Ben Ward', tier: 'close' }]));
      await open(page);
      await page.locator('#think [data-act="caught"]').click();
      const sheet = page.locator('#lveil .sheet');
      await expect(sheet).toBeVisible();
      const over = await sheet.evaluate(e => e.scrollWidth - e.clientWidth);
      expect(over).toBeLessThanOrEqual(1);
    });
  });

  test('just after midnight the greeting says hello, not good morning', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-08T00:20:00+10:00'));
    await seed(page, book([{ id: 'a', name: 'Ana Lima', tier: 'close' }]));
    await open(page);
    await expect(page.locator('#greet')).toHaveText('Hello!');
  });
});
