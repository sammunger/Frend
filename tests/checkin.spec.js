const { test, expect, seed, book, saved, open, toast, TODAY } = require('./support');

const more = () => ['Priya Shah', 'Tom Nguyen', 'Ana Lima', 'Ben Ward', 'Zoe Martin', 'Ruby Hall', 'Jack Green'].map((name, i) => ({ id: 'm' + i, name, tier: 'good' }));
const friends = () => [
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', met: 'Uni' },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good' },
  { id: 'f-ana', name: 'Ana Lima', tier: 'good' },
];

test.describe('Today’s check-in, in two steps', () => {
  test('Checked in is noted straight away, and anything new can be added later', async ({ page }) => {
    await seed(page, book(friends(), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'daily' } } }));
    await open(page);
    const card = page.locator('#ci');
    const who = (await card.locator('h3').innerText()).trim();
    await card.locator('[data-act="reached"]').click();

    // No sheet asks "Anything new?" before they've had a chance to reply.
    await expect(page.locator('#lveil')).toBeHidden();
    await expect(toast(page)).toContainText('Checked in with');
    // Done: the name with a tick, a small way to check in with someone else, and nothing more to read.
    await expect(card.locator('.done h3')).toHaveText(who.split(' ')[0]);
    await expect(card.getByRole('img', { name: 'Checked in' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Check in with someone else' })).toBeVisible();
    await expect(card).not.toContainText('Heard back');
    const data = await saved(page);
    const f = data.friends.find(x => x.name === who);
    expect(f.lastReach).toBe(TODAY);
    expect(data.events).toEqual([expect.objectContaining({ type: 'reach', ids: [f.id], date: TODAY })]);
    expect(data.meta.ciDone).toBe(TODAY);

    // Later that day, after hearing back, the field is still on the card.
    await page.reload();
    const first = who.split(' ')[0];
    await expect(card).toContainText('Anything new from ' + first + '?');
    await card.locator('#ciNewKind').selectOption('news');
    await card.locator('#ciNewText').fill('Got the job');
    await card.locator('[data-act="ciNewAdd"]').click();
    await expect(toast(page)).toContainText('Saved to ' + first);
    await expect(card.locator('.litems')).toContainText('Got the job');
    const g = (await saved(page)).friends.find(x => x.id === f.id);
    expect(g.news).toEqual([expect.objectContaining({ text: 'Got the job', date: TODAY })]);
  });

  test('the field quietly goes the next day', async ({ page }) => {
    const fr = friends();
    fr[0].lastReach = '2026-12-07'; fr[0].reaches = ['2026-12-07'];
    await seed(page, book(fr, { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'daily' }, ciDone: '2026-12-07', ciWho: 'f-priya', ciLog: { date: '2026-12-07', ids: ['f-priya'] } } }));
    await open(page);
    await expect(page.locator('#ci [data-act="reached"]')).toBeVisible();
    await expect(page.locator('#ci .cinew, #ci .ciopen')).toHaveCount(0);
  });

  test('with two a day, the first person’s field waits behind a quiet button', async ({ page }) => {
    await seed(page, book(friends(), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'twice' } } }));
    await open(page);
    const card = page.locator('#ci');
    const who = (await card.locator('h3').innerText()).trim();
    await card.locator('[data-act="reached"]').click();
    await expect(card.locator('h3')).not.toHaveText(who);
    const btn = card.locator('[data-act="ciNewOpen"]');
    await expect(btn).toHaveText('Anything new from ' + who.split(' ')[0] + '?');
    await btn.click();
    await expect(card.locator('#ciNewText')).toBeFocused();
    await card.locator('#ciNewText').fill('Training for a half marathon');
    await card.locator('#ciNewText').press('Enter');
    const f = (await saved(page)).friends.find(x => x.name === who);
    expect(JSON.stringify(f.notes)).toContain('Training for a half marathon');
  });

  test('with two a day, the other person shows as an emblem in the corner, like the catch-up card', async ({ page }) => {
    await seed(page, book(friends(), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'twice' } } }));
    await open(page);
    const card = page.locator('#ci');
    await expect(card.locator('.lbl')).toHaveText(/^Today’s check-ins/);
    await expect(card.locator('.lbl')).not.toContainText('of 2');
    const other = card.locator('.ctools .emb');
    await expect(other).toHaveCount(1);
    const name = (await other.getAttribute('title')).trim();
    await other.click();
    await expect(card.locator('h3 .hname')).toContainText(name);
    // Once one is done, the last one has no one else to show.
    await card.locator('[data-act="reached"]').click();
    await expect(card.locator('.ctools .emb')).toHaveCount(0);
  });

  test('tapping the emblem swaps who’s in front, and tapping again swaps back', async ({ page }) => {
    await seed(page, book(more(), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'twice' } } }));
    await open(page);
    const card = page.locator('#ci'), front = card.locator('h3 .hname'), emb = card.locator('.ctools .emb');
    const a = (await front.innerText()).trim(), b = (await emb.getAttribute('title')).trim();
    await emb.click();
    await expect(front).toContainText(b);
    await expect(emb).toHaveAttribute('title', a.split(' ')[0]);
    await emb.click();
    await expect(front).toContainText(a);
    await expect(emb).toHaveAttribute('title', b);
  });

  test('shuffle replaces only the friend in front; the one in the corner stays', async ({ page }) => {
    await seed(page, book(more(), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'twice' } } }));
    await open(page);
    const card = page.locator('#ci'), front = card.locator('h3 .hname'), emb = card.locator('.ctools .emb');
    const a = (await front.innerText()).trim(), b = (await emb.getAttribute('title')).trim();
    await card.getByRole('button', { name: 'Someone else' }).click();
    const c = (await front.innerText()).trim();
    expect(c).not.toBe(a);
    expect(c.split(' ')[0]).not.toBe(b);
    await expect(emb).toHaveAttribute('title', b);
    // Swapping still works with the new friend, and shuffling again replaces whoever is in front.
    await emb.click();
    await expect(front).toContainText(b);
    await expect(emb).toHaveAttribute('title', c.split(' ')[0]);
    await card.getByRole('button', { name: 'Someone else' }).click();
    await expect(emb).toHaveAttribute('title', c.split(' ')[0]);
    await expect(front).not.toContainText(b);
  });

  test('after checking in with the one in front, the one in the corner comes forward', async ({ page }) => {
    await seed(page, book(more(), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'twice' } } }));
    await open(page);
    const card = page.locator('#ci'), emb = card.locator('.ctools .emb');
    const b = (await emb.getAttribute('title')).trim();
    await card.locator('[data-act="reached"]').click();
    await expect(card.locator('h3 .hname')).toContainText(b);
    await expect(emb).toHaveCount(0);
  });

  test('with one a day, there are no emblems', async ({ page }) => {
    await seed(page, book(friends(), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'daily' } } }));
    await open(page);
    await expect(page.locator('#ci .ctools .emb')).toHaveCount(0);
  });

  test('the title doesn’t say how you know them', async ({ page }) => {
    await seed(page, book([{ id: 'f-priya', name: 'Priya Shah', tier: 'close', met: 'Uni' }, { id: 'f-tom', name: 'Tom Nguyen', tier: 'good', met: 'Church' }], { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'daily' } } }));
    await open(page);
    const label = page.locator('#ci .lbl');
    await expect(label).toHaveText('Today’s check-in');
  });

  test('says gently when you were last in touch, or that this is the first', async ({ page }) => {
    await seed(page, book(['Tom Nguyen', 'Mia Chen'].map((name, i) => ({ id: 'f-' + i, name, tier: 'close', lastReach: '2026-10-03', reaches: ['2026-10-03'] })), { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'daily' } } }));
    await open(page);
    await expect(page.locator('.ci .since')).toHaveText('Last in touch in October.');
  });

  test('with nothing noted yet, it’s your first check-in in Frend', async ({ page }) => {
    await seed(page, book([{ id: 'f-ana', name: 'Ana Lima', tier: 'close' }, { id: 'f-mia', name: 'Mia Chen', tier: 'close' }], { meta: { seenIntro: true, seenSetup: true, settings: { checkin: 'daily' } } }));
    await open(page);
    await expect(page.locator('.ci .since')).toHaveText('Your first check-in in Frend.');
  });
});

