const { test, expect, seed, book, open, saved, toast, TODAY } = require('./support');

// Hard days, the little things about a friend, and a search that knows what you've noted.
const people = () => [
  { id: 'f-hannah', name: 'Hannah Lee', tier: 'close', place: 'Brisbane', met: 'Church', interests: ['Bouldering'],
    days: [{ id: 'd-mum', text: 'Anniversary of her mum’s passing', date: '2024-12-10', yearly: true, hard: true }] },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'close', place: 'Melbourne', met: 'Uni', interests: ['Golf'],
    people: [{ id: 'p-1', text: 'Sarah, his wife' }, { id: 'p-2', text: 'Max the kelpie' }],
    know: [{ id: 'k-1', text: 'Flat white, no sugar' }],
    notes: [{ id: 'n-1', text: 'Started a new job at the council', date: '2026-12-01' }] },
  { id: 'f-jose', name: 'José Martínez', tier: 'good', place: 'Brisbane', met: 'Work' },
];
const friend = async (page, id) => (await saved(page)).friends.find(f => f.id === id);
const openProfile = async (page, name) => {
  await page.getByRole('button', { name: 'Friends' }).first().click();
  await page.locator('#flist .item', { hasText: name }).first().click();
  await expect(page.locator('#sTitle')).toHaveText(name);
};

test.describe('Hard days', () => {
  test('words like funeral tick "A hard day" for you, and you can untick it', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await openProfile(page, 'José Martínez');
    await page.locator('#pEdit').click();
    await page.locator('#dayText').fill('His dad’s funeral');
    await expect(page.locator('#dayHard')).toBeChecked();
    await page.locator('#dayDate').fill('2026-12-11');
    await page.locator('[data-add="days"]').click();
    await expect(page.locator('#dayList')).toContainText('a hard day');
    await page.locator('#dayText').fill('Passing out parade');
    await expect(page.locator('#dayHard')).not.toBeChecked();
    await page.locator('#dayHard').check();
    await page.locator('#dayText').fill('Passing out parade at Kapooka');
    await expect(page.locator('#dayHard')).toBeChecked();
    await page.locator('#dayHard').uncheck();
    await page.locator('#dayDate').fill('2026-12-20');
    await page.locator('[data-add="days"]').click();
    await page.waitForTimeout(700);
    const days = (await friend(page, 'f-jose')).days;
    expect(days.map(d => [d.text, d.hard])).toEqual([['His dad’s funeral', true], ['Passing out parade at Kapooka', false]]);
  });

  test('a hard day gets gentle words, a soft dot and no "How did it go?"', async ({ page }) => {
    const ps = people();
    ps[0].days.push({ id: 'd-int', text: 'Job interview', date: '2026-12-07' });
    ps[2].days = [{ id: 'd-fun', text: 'Funeral', date: '2026-12-07', hard: true }];
    await seed(page, book(ps));
    await open(page);
    const spark = await page.evaluate(() => JSON.parse(localStorage.getItem('tend-book-v1')).friends.map(f => sparkFor(f).text));
    expect(spark[0]).toContain('Job interview was yesterday. Ask how it went.');
    expect(spark[2]).not.toContain('how it went');
    expect(await page.evaluate(() => sparkFor(JSON.parse(localStorage.getItem('tend-book-v1')).friends[0]).text)).not.toContain('Anniversary');

    await openProfile(page, 'Hannah Lee');
    await expect(page.locator('#fGlance')).toContainText('In 2 days · Thu 10 Dec · go gently');
    await page.locator('#msgBtn').click();
    await page.locator('#mChips').selectOption('bigday');
    await page.locator('#mOpts select[data-opt="day"]').selectOption('d-mum');
    await expect(page.locator('#mText')).toHaveValue('Hey Hannah, I know this week might be a hard one. Thinking of you, and no need to reply.');
  });

  test('on the timeline it reads "A hard day", with a soft lavender dot', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await page.getByRole('button', { name: 'Timeline' }).first().click();
    const row = page.locator('#tlList .tle', { hasText: 'Anniversary of her mum’s passing' }).first();
    await expect(row).toContainText('A hard day for Hannah');
    await expect(row).toHaveClass(/k-hard/);
  });
});

test.describe('The little things', () => {
  test('their people and good-to-know details show on the profile', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await openProfile(page, 'Tom Nguyen');
    const sec = page.locator('#fGlance .gsec', { hasText: 'The little things' });
    await expect(sec.locator('.glab')).toHaveText(['Their people', 'Good to know']);
    await expect(sec.locator('.gchips span')).toHaveText(['Sarah, his wife', 'Max the kelpie']);
    await expect(sec.locator('.glist')).toContainText('Flat white, no sugar');
  });

  test('you can add and remove them while editing', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await openProfile(page, 'Hannah Lee');
    await expect(page.locator('#fGlance')).not.toContainText('The little things');
    await page.locator('#pEdit').click();
    await page.locator('#pplIn').fill('Oliver, her son');
    await page.locator('#pplIn').press('Enter');
    await page.locator('#knowIn').fill('Doesn’t drink coffee');
    await page.locator('[data-add="know"]').click();
    await expect(page.locator('#pplList')).toContainText('Oliver, her son');
    await page.waitForTimeout(700);
    let f = await friend(page, 'f-hannah');
    expect(f.people.map(x => x.text)).toEqual(['Oliver, her son']);
    expect(f.know.map(x => x.text)).toEqual(['Doesn’t drink coffee']);
    const del = page.locator('#knowList [data-del="know"]');
    await del.hover(); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up();
    await page.waitForTimeout(700);
    f = await friend(page, 'f-hannah');
    expect(f.know).toEqual([]);
  });

  test('Add a note can save someone in their life', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await openProfile(page, 'Hannah Lee');
    await page.locator('#pAddBtn').click();
    await page.locator('#pKind').selectOption('person');
    await expect(page.locator('#pText')).toHaveAttribute('placeholder', 'Lily, their daughter');
    await page.locator('#pText').fill('Ruby, her new puppy');
    await page.locator('#pAddGo').click();
    await expect(toast(page)).toContainText('Added to Hannah’s profile.');
    await expect(page.locator('#fGlance .gsec', { hasText: 'The little things' }).locator('.gchips')).toContainText('Ruby, her new puppy');
  });

  test('older data without them still opens', async ({ page }) => {
    await seed(page, book([{ id: 'f-old', name: 'Old Friend', notes: ['Likes tea'] }]));
    await open(page);
    await openProfile(page, 'Old Friend');
    expect((await friend(page, 'f-old')).people).toEqual([]);
  });
});

test.describe('Search', () => {
  const search = async (page, q) => {
    await page.getByRole('button', { name: 'Friends' }).first().click();
    await page.locator('#q').fill(q);
  };
  const rows = page => page.locator('#flist .item:not(.qadd)');

  test('finds people by what they love, and says why', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await search(page, 'golf');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first().locator('.s')).toHaveText('Loves Golf');
    await expect(rows(page).first().locator('.s mark')).toHaveText('Golf');
    await expect(page.locator('#flist .qadd')).toHaveCount(0);
  });

  test('finds their people, good-to-know details and notes, by the start of a word', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await search(page, 'kelpie');
    await expect(rows(page).first().locator('.s')).toHaveText('Their people: Max the kelpie');
    await search(page, 'flat white');
    await expect(rows(page).first().locator('.s')).toHaveText('Good to know: Flat white, no sugar');
    await search(page, 'council');
    await expect(rows(page).first().locator('.s')).toHaveText('Noted: Started a new job at the council');
    await search(page, 'art');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first().locator('.n')).toContainText('José Martínez');
  });

  test('two words can match two things, like a place and a circle', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await search(page, 'brisbane church');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first().locator('.s')).toHaveText('Lives in Brisbane · Through Church');
  });

  test('names come first, and accents don’t matter', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await search(page, 'jose');
    await expect(rows(page).first().locator('.n')).toContainText('José Martínez');
    await search(page, 'hannah');
    await expect(rows(page)).toHaveCount(1);
  });

  test('with no match, it offers to add them', async ({ page }) => {
    await seed(page, book(people()));
    await open(page);
    await search(page, 'Priya');
    await expect(rows(page)).toHaveCount(0);
    await expect(page.locator('#flist .qadd')).toContainText('Add Priya');
  });
});
