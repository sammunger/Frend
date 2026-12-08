const fs = require('fs');
const path = require('path');
const { test, expect, seed, book, saved, open, toast, openYourData, fakeBackupServer, TODAY } = require('./support');

const FILE = path.join(__dirname, 'fixtures', 'backup-v52.json');
const friends = () => [
  { id: 'f-priya', name: 'Priya Shah', tier: 'close', notes: [{ id: 'n1', text: 'Loves Korean food', date: '2026-11-02' }] },
  { id: 'f-tom', name: 'Tom Nguyen', tier: 'good', last: '2026-09-01', history: ['2026-09-01'] },
];

test.describe('Backup to a file and restore', () => {
  test('a saved backup file restores everything on a new phone', async ({ page, newPhone }, testInfo) => {
    await seed(page, book(friends()));
    await open(page);
    const data = await openYourData(page);
    await expect(data.locator('#dWhere')).toContainText('2 friends');

    const [download] = await Promise.all([page.waitForEvent('download'), data.locator('#bkSave').click()]);
    expect(download.suggestedFilename()).toBe(`Frend backup ${TODAY}.json`);
    await expect(toast(page)).toContainText('Backup saved.');
    const file = testInfo.outputPath('backup.json');
    await download.saveAs(file);

    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(backup).toMatchObject({ app: 'frend', version: 1 });
    expect(backup.data.friends.map(f => f.name)).toEqual(['Priya Shah', 'Tom Nguyen']);
    expect((await saved(page)).meta.lastBackup).toBe(TODAY);

    // A new phone: skip the welcome tour straight to "Restore a backup".
    await newPhone.goto('index.html');
    const tour = newPhone.getByRole('dialog', { name: 'Welcome to Frend' });
    await tour.getByRole('button', { name: 'Skip' }).click();
    await tour.getByRole('button', { name: 'Restore a backup' }).click();
    const sheet = newPhone.getByRole('dialog', { name: 'Your data' });
    await sheet.locator('#rsFile').setInputFiles(file);
    await expect(toast(newPhone)).toContainText('Backup loaded. Tap Restore.');
    await sheet.locator('#rsBtn').click();
    await expect(toast(newPhone)).toContainText('Restored 2 friends.');
    await expect(sheet).toBeHidden();

    const restored = await saved(newPhone);
    expect(restored.friends.map(f => f.name)).toEqual(['Priya Shah', 'Tom Nguyen']);
    expect(restored.friends[0].notes[0].text).toBe('Loves Korean food');
    expect(restored.friends[1].history).toEqual(['2026-09-01']);
  });

  test('restoring over existing friends asks for a second tap', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    const data = await openYourData(page);
    await data.locator('#rsText').fill(fs.readFileSync(FILE, 'utf8'));

    await data.locator('#rsBtn').click();
    await expect(data.locator('#rsBtn')).toHaveText('Tap again to replace');
    expect((await saved(page)).friends.map(f => f.name)).toEqual(['Priya Shah', 'Tom Nguyen']);

    await data.locator('#rsBtn').click();
    await expect(toast(page)).toContainText('Restored 2 friends.');
    const after = await saved(page);
    expect(after.friends.map(f => f.name)).toEqual(['Jess Taylor', 'Sam Ortiz']);
    expect(after.friends[0].ideas[0].text).toBe('Parkrun then coffee');
    expect(after.events).toHaveLength(1);
  });

  test('text that is not a backup is turned away and nothing changes', async ({ page }) => {
    await seed(page, book(friends()));
    await open(page);
    const data = await openYourData(page);
    for (const junk of ['hello', '{"friends":"nope"}', '[]']) {
      await data.locator('#rsText').fill(junk);
      await data.locator('#rsBtn').click();
      await expect(toast(page)).toContainText('That does not look like a Frend backup.');
    }
    expect((await saved(page)).friends.map(f => f.name)).toEqual(['Priya Shah', 'Tom Nguyen']);
  });
});

test.describe('Automatic encrypted backup', () => {
  const NAME = 'priya@example.com';
  const PASS = 'correct horse battery';

  test('turn it on, then find and restore it on a new phone', async ({ page, newPhone }) => {
    const server = fakeBackupServer();
    await server.attach(page);
    await seed(page, book(friends()));
    await open(page);

    const data = await openYourData(page);
    await expect(data.locator('#clState')).toHaveText('Off.');
    await data.locator('#clOn').click();
    await data.locator('#clName').fill(NAME);
    await data.locator('#clPass').fill(PASS);
    await data.locator('#clPass2').fill(PASS);
    await data.locator('#clGo').click();
    await expect(toast(page)).toContainText('Automatic backup is on.', { timeout: 15_000 });
    await expect(data.locator('#clState')).toContainText('On. Last saved today');

    // The server holds one backup and can't read it: no names, no notes, no passphrase.
    expect(server.store.size).toBe(1);
    const sentToServer = JSON.stringify(server.calls);
    for (const secret of ['Priya', 'Korean', 'Tom', PASS, NAME]) expect(sentToServer).not.toContain(secret);

    // A new phone finds it with the same name and passphrase.
    await server.attach(newPhone);
    await newPhone.goto('index.html');
    const tour = newPhone.getByRole('dialog', { name: 'Welcome to Frend' });
    await tour.getByRole('button', { name: 'Skip' }).click();
    await tour.getByRole('button', { name: 'Restore a backup' }).click();
    const sheet = newPhone.getByRole('dialog', { name: 'Your data' });
    await sheet.locator('#clRestore').click();
    await sheet.locator('#clName').fill(NAME);

    // The wrong passphrase finds nothing.
    await sheet.locator('#clPass').fill('not my passphrase');
    await sheet.locator('#clGo').click();
    await expect(toast(newPhone)).toContainText('No backup found for that name and passphrase.', { timeout: 15_000 });

    await sheet.locator('#clPass').fill(PASS);
    await sheet.locator('#clGo').click();
    await expect(sheet.locator('#clFound')).toContainText('with 2 friends', { timeout: 15_000 });
    await expect(sheet.locator('#clGo')).toHaveText('Restore it');
    await sheet.locator('#clGo').click();
    await expect(toast(newPhone)).toContainText('Welcome back. Restored 2 friends.');

    const restored = await saved(newPhone);
    expect(restored.friends.map(f => f.name)).toEqual(['Priya Shah', 'Tom Nguyen']);
    expect(restored.friends[0].notes[0].text).toBe('Loves Korean food');
  });
});
