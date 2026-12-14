const { test, expect, seed, book, open, saved, toast } = require('./support');

const tom = () => ({
  id: 'f-tom', name: 'Tom Nguyen', tier: 'close', met: 'Uni', birthday: '12-20',
  interests: ['Golf', 'Coffee'],
  notes: [
    { text: 'Allergic to peanuts', date: '2026-03-02' },
    { text: 'Started a new job at the council', date: '2026-11-20' },
    { text: 'Sister Ella moved to Perth', date: '2026-10-05' },
  ],
  news: [{ text: 'Got engaged', date: '2026-12-01' }],
  ideas: [{ text: 'Try the new ramen place', done: null }, { text: 'Old idea', done: '2026-10-01' }],
  gift: 'Golf balls\nA good coffee grinder',
  history: ['2026-11-01'], last: '2026-11-01',
});

async function openFriend(page, name) {
  await page.locator('.tab[data-v="friends"]').click();
  await page.locator('#flist').getByText(name).click();
  return page.locator('#veil');
}
const sectionNamed = (sheet, title) => sheet.locator('#fGlance .gsec', { has: sheet.page().locator('h3', { hasText: title }) });

// A friend's page is their profile. The pencil turns it into edit mode; Add a note is the one way to add what you notice.
test.describe('A friend’s profile', () => {
  test('opens as their profile, with the quick check-in on top', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await expect(sheet.locator('#pEdit')).toHaveAttribute('aria-pressed', 'false');
    await expect(sheet.locator('#pEdit')).toHaveAccessibleName('Edit Tom’s profile');
    await expect(sheet.locator('#caughtDate')).toBeVisible();
    await expect(sheet.locator('#pAddBtn')).toHaveText('Add a note');
    await expect(sheet.locator('#fTime')).toBeVisible();
    await expect(sheet.locator('#fEditor')).toBeHidden();
    await expect(sheet.locator('#delBtn')).toBeHidden();
    await expect(sheet.locator('[data-ftab]')).toHaveCount(0);
  });

  test('gathers what’s happening, notes, interests, ideas and gifts', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    const glance = sheet.locator('#fGlance');
    await expect(glance.locator('.gsec h3')).toHaveText(['Right now', 'Worth remembering', 'Tom loves', 'Ideas for next time', 'Gift ideas']);
    await expect(sectionNamed(sheet, 'Right now')).toContainText('Got engaged');
    await expect(sectionNamed(sheet, 'Right now')).toContainText('Birthday in 12 days');
    // Newest notes first.
    await expect(sectionNamed(sheet, 'Worth remembering').locator('li b')).toHaveText([
      'Started a new job at the council', 'Sister Ella moved to Perth', 'Allergic to peanuts',
    ]);
    await expect(glance).not.toContainText('Old idea');
    await expect(sheet.locator('#fTlH')).toHaveText('Your time together');
  });

  test('more than four notes open in place', async ({ page }) => {
    const f = tom();
    f.notes = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((text, i) => ({ text, date: '2026-0' + (i + 1) + '-01' }));
    await seed(page, book([f]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    const notes = sectionNamed(sheet, 'Worth remembering');
    await expect(notes.locator('li')).toHaveCount(4);
    await notes.getByRole('button', { name: 'All 6 notes' }).click();
    await expect(notes.locator('li')).toHaveCount(6);
    await expect(sheet.locator('#fEditor')).toBeHidden();
  });

  test('Add a note adds what you notice, of any kind, without leaving the profile', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await sheet.locator('#pAddBtn').click();
    await expect(sheet.locator('#pKind')).toHaveValue('note');
    await expect(sheet.locator('#pText')).toBeFocused();
    await sheet.locator('#pText').fill('Loves a sunrise round');
    await sheet.locator('#pText').press('Enter');
    await expect(toast(page)).toContainText('Added to Tom’s profile.');
    await expect(sheet.locator('#pAdd')).toBeHidden();
    await expect(sectionNamed(sheet, 'Worth remembering').locator('li b').first()).toHaveText('Loves a sunrise round');

    await sheet.locator('#pAddBtn').click();
    await sheet.locator('#pKind').selectOption('gift');
    await sheet.locator('#pText').fill('A new putter');
    await sheet.locator('#pAddGo').click();
    await expect(sectionNamed(sheet, 'Gift ideas')).toContainText('A new putter');
    const [saved1] = (await saved(page)).friends;
    expect(saved1.notes.map(n => n.text)).toContain('Loves a sunrise round');
    expect(saved1.gift).toBe('Golf balls\nA good coffee grinder\nA new putter');
  });

  test('the pencil turns the whole page into edit mode, and back', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await sheet.locator('#pEdit').click();
    await expect(sheet.locator('#pEdit')).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.locator('#pEdit')).toHaveAccessibleName('Done editing');
    for (const id of ['#fName', '#fTier', '#noteList', '#ideaList', '#fGift', '#delBtn']) await expect(sheet.locator(id)).toBeVisible();
    await expect(sheet.locator('#caughtBox')).toBeHidden();
    await expect(sheet.locator('#pAddBtn')).toBeHidden();
    await expect(sheet.locator('#fTime')).toBeHidden();

    await sheet.locator('#fName').fill('Tommy Nguyen');
    await sheet.locator('#pEdit').click();
    await expect(sheet.locator('#sTitle')).toHaveText('Tommy Nguyen');
    await expect(sheet.locator('#fTime')).toBeVisible();
    await expect(sheet.locator('#caughtBox')).toBeVisible();
    expect((await saved(page)).friends[0].name).toBe('Tommy Nguyen');
  });

  test('Done in edit mode goes back to the profile; Done on the profile closes it', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await sheet.locator('#pEdit').click();
    await sheet.locator('#fSubmit').click();
    await expect(sheet.locator('#fTime')).toBeVisible();
    await expect(sheet).toBeVisible();
    await sheet.locator('#fSubmit').click();
    await expect(sheet).toBeHidden();
  });

  test('a new friend gets a gentle invite that opens Add a note', async ({ page }) => {
    await seed(page, book([{ id: 'f-ana', name: 'Ana Lima', tier: 'good' }]));
    await open(page);
    const sheet = await openFriend(page, 'Ana Lima');
    const glance = sheet.locator('#fGlance');
    await expect(glance.locator('.gsec')).toHaveCount(0);
    await expect(glance.locator('.ginvite')).toContainText('What’s happening for Ana, the people in their life, what they love and ideas for next time will gather here.');
    await glance.getByRole('button', { name: 'Add a note' }).click();
    await expect(sheet.locator('#pAdd')).toBeVisible();
    await expect(sheet.locator('#pText')).toBeFocused();
  });

  test('adding a friend goes straight to the details, with no profile yet', async ({ page }) => {
    await seed(page, book());
    await open(page);
    await page.locator('#addBtn').click();
    await page.locator('.qopt[data-q="friend"]').click();
    const sheet = page.locator('#sheet');
    await expect(sheet.locator('#fName')).toBeVisible();
    await expect(sheet.locator('#pEdit')).toBeHidden();
    await expect(sheet.locator('#pAddBtn')).toBeHidden();
    await expect(sheet.locator('#fTime')).toBeHidden();
  });

  test('under the name: where they live, how you know each other, their circles and birthday', async ({ page }) => {
    const ana = { id: 'f-ana', name: 'Ana Lima', tier: 'good', met: 'Uni', place: 'Brisbane' };
    const f = Object.assign(tom(), { place: 'Brisbane' });
    await seed(page, book([f, ana], { circles: [{ id: 'c-golf', name: 'Golf crew', members: ['f-tom', 'f-ana'], ideas: [], last: null }] }));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    const facts = sheet.locator('#pFacts li');
    await expect(facts).toHaveText(['Brisbane', 'Through Uni', 'Golf crew', '20 December']);
    const labels = await sheet.locator('#pFacts [role="img"]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
    expect(labels).toEqual(['Lives in', 'How you know each other', 'Circles', 'Birthday']);
    await expect(sheet.locator('#sSub')).toHaveText('Close friend');
    // Circles Frend makes from where people live or how you know them would only repeat the line.
    await expect(sheet.locator('#pFacts')).not.toContainText('Friends in');
    await sheet.locator('#pFacts').getByRole('button', { name: 'Golf crew' }).click();
    await expect(page.locator('#cTitle')).toHaveText('Golf crew');
  });

  test('every section has its own icon, and the facts step aside while editing', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    const secs = sheet.locator('#fGlance .gsec');
    const n = await secs.count();
    for (let i = 0; i < n; i++) await expect(secs.nth(i).locator('.gic svg')).toBeVisible();
    await expect(sheet.locator('#fTlH .gic svg')).toBeVisible();
    await sheet.locator('#pEdit').click();
    await expect(sheet.locator('#pFacts')).toBeHidden();
    await sheet.locator('#pEdit').click();
    await expect(sheet.locator('#pFacts')).toBeVisible();
  });

  test('closing from edit mode saves the edits and closes', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await sheet.locator('#pEdit').click();
    await sheet.locator('#fName').fill('Tommy Nguyen');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    expect((await saved(page)).friends[0].name).toBe('Tommy Nguyen');
  });

  test('the closeness field asks how close you would like to be', async ({ page }) => {
    await seed(page, book([tom()]));
    await open(page);
    const sheet = await openFriend(page, 'Tom Nguyen');
    await sheet.locator('#pEdit').click();
    await expect(sheet.getByLabel('How close would you like to be?')).toBeVisible();
  });
});
