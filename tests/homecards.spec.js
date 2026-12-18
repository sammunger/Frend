const { test, expect, seed, book, saved, open } = require('./support');

// The smaller Home cards share one shape: a tint, an icon and a short title, one line, faces, one clear button.
const f = (id, name, more = {}) => ({ id, name, tier: 'close', ...more });
const people = () => [
  f('f-tom', 'Tom Nguyen', { last: '2026-09-01', history: ['2026-09-01'] }),
  f('f-ben', 'Ben Ward', { last: '2026-08-01', history: ['2026-08-01'] }),
  f('f-mia', 'Mia Chen', { last: '2026-07-01', history: ['2026-07-01'] }),
  f('f-cy', 'Cy Park', { last: '2026-06-01', history: ['2026-06-01'] }),
  f('f-di', 'Di Moss', { last: '2026-05-01', history: ['2026-05-01'] }),
];
const meta = (more = {}) => ({ seenIntro: true, seenSetup: true, ...more });
const all = page => page.evaluate(() => document.getElementById('also').classList.add('all'));

test.describe('Home cards', () => {
  test('How did it go? names the plan, shows who, and asks one question', async ({ page }) => {
    await seed(page, book(people(), { meta: meta(), plans: [{ id: 'p-1', ids: ['f-tom'], date: '2026-12-07', time: '', what: 'Coffee' }] }));
    await open(page);
    await all(page);
    const card = page.locator('#planCard');
    await expect(card.locator('h3')).toHaveText('Coffee with Tom');
    await expect(card.locator('.bdk')).toHaveText('Mon 7 Dec');
    await expect(card.locator('.kq')).toContainText('Did it go ahead?');
    await expect(card.locator('.xe[data-id=f-tom]')).toBeVisible();
    await card.locator('[data-act=planYes]').click();
    await expect(page.locator('#lSave')).toBeVisible();
  });

  test('moving soon shows three faces to plan with, everyone on +2, and a farewell for all', async ({ page }) => {
    await seed(page, book(people(), { meta: meta({ move: { city: 'Melbourne', date: '2026-12-30', applied: false } }) }));
    await open(page);
    await all(page);
    const card = page.locator('#moveCard');
    await expect(card.locator('h3')).toHaveText('Moving to Melbourne');
    await expect(card.locator('.bdk')).toHaveText('Wed 30 Dec · in 22 days');
    await expect(card.locator('.bdi')).toHaveCount(3);
    await card.locator('[data-act=mvMore]').click();
    await expect(card.locator('.bdi')).toHaveCount(5);
    await card.locator('[data-act=mvFarewell]').click();
    await expect(page.locator('#lWhat')).toHaveValue('Farewell before the move');
    await expect(page.locator('#lWho .tok, #lWho [data-id]')).not.toHaveCount(0);
  });

  test('a regular catch-up shows faces, and tapping one marks them as missing it', async ({ page }) => {
    const circle = { id: 'c-1', name: 'Church', members: ['f-tom', 'f-ben', 'f-mia'], sched: { every: 7, day: 0 } };
    await seed(page, book(people(), { meta: meta(), circles: [circle] }));
    await open(page);
    const faces = page.locator('#regs .rfaces .bdi');
    await expect(faces).toHaveCount(3);
    await expect(page.locator('#regs [data-rsave]')).toHaveText('Everyone was there');
    await faces.nth(1).click();
    await expect(faces.nth(1)).toHaveAttribute('aria-pressed', 'false');
    await expect(faces.nth(1)).toContainText('Missed');
    await expect(page.locator('#regs [data-rsave]')).toHaveText('Save (2 there)');
  });

  test('after a regular catch-up, the one who missed it gets a message button', async ({ page }) => {
    const circle = { id: 'c-1', name: 'Church', members: ['f-tom', 'f-ben', 'f-mia'], sched: { every: 7, day: 0 },
      sessions: { '2026-12-06': { there: ['f-tom', 'f-mia'], missed: ['f-ben'], followed: [] } } };
    await seed(page, book(people(), { meta: meta(), circles: [circle] }));
    await open(page);
    const card = page.locator('#regs .regf');
    await expect(card.locator('h3')).toHaveText('Missed at church');
    await expect(card.locator('[data-rmsg]')).toHaveText('Message Ben');
    await card.locator('[data-rdone]').click();
    const s = await saved(page);
    expect(s.circles[0].sessions['2026-12-06'].followed).toEqual(['f-ben']);
  });

  test('every small card has a tint, an icon and a title', async ({ page }) => {
    await seed(page, book(people(), { meta: meta({ move: { city: 'Melbourne', date: '2026-12-30', applied: false } }),
      plans: [{ id: 'p-1', ids: ['f-tom'], date: '2026-12-07', time: '', what: '' }] }));
    await open(page);
    await all(page);
    for (const id of ['#planCard', '#moveCard']) {
      const card = page.locator(id);
      await expect(card).toHaveClass(/\bxc\b/);
      await expect(card.locator('.gh .gic svg')).toHaveCount(1);
      await expect(card.locator('.gh h3')).not.toBeEmpty();
      await expect(card.locator('svg.xart')).toHaveCount(1);
    }
  });
});
