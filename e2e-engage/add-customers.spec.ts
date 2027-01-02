import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * A shop brings its customers from a file (LW-03), with a real server, database and job queue behind it: the address that
 * was asked for opens after signing in, a file as a Turkish Excel saves it is read and matched, the numbers are shown
 * before anything is written, and they are what happens. LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const SHOTS = process.env.LUCY_SHOTS;

async function openAndSignIn(page: Page, address: string): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto(address);
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('engage-frame')).toBeVisible({ timeout: 30_000 });
}

/** The page itself must not scroll sideways. A wide table may, inside its own box. */
async function checkFits(page: Page, where: string): Promise<void> {
  const wider = await page.evaluate(() => {
    const main = document.querySelector('#main-content')!;
    return { page: document.documentElement.scrollWidth - window.innerWidth, main: main.scrollWidth - main.clientWidth };
  });
  expect(wider, where).toEqual({ page: 0, main: 0 });
}
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
async function checkAccess(page: Page, part: string): Promise<void> {
  await page.waitForTimeout(500); // the entrance animation changes the colors for a moment
  const { violations } = await new AxeBuilder({ page }).include(part).exclude('.lw-old').analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** What a Turkish Excel writes: semicolons, the old Windows letters, the day first. */
const LETTERS: Record<string, number> = { İ: 0xdd, ı: 0xfd, Ş: 0xde, ş: 0xfe, Ğ: 0xd0, ğ: 0xf0 };
const excel = (rows: string[]): Buffer => Buffer.from([...rows.join('\r\n')].map((c) => LETTERS[c] ?? c.charCodeAt(0)));
const HEADER = 'Üye No;Adı;Soyadı;E-posta;E-posta İzni;İzin Tarihi;Şehir;Not';
const list = (x: string): string[] => [
  HEADER,
  `1;Işıl;Şahin;isil-${x}@example.com;Evet;14.03.2026;İzmir;gizli not`,
  `2;Mert;Polat;mert-${x}@example.com;Evet;02.05.2026;Ankara;`,
  `3;Ece;Tekin;ece-${x}@example.com;Hayır;;Bursa;`,
  `4;Onur;Acar;onur-${x}@example.com;Evet;;İzmir;`,
  `5;Selin;Kurt;selin-${x}@;Evet;09.07.2026;Adana;`,
  `6;Işıl;Şahin;ISIL-${x}@example.com;Hayır;;İzmir;`,
  `7;İpek;Sezer;ipek-${x}@example.com;belki;;İstanbul;`,
];

test('a shop adds its customers from a file', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sent: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/engage/imports')) sent.push(r.postData() ?? ''); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAndSignIn(page, '/marketing?look=new&section=customers');
  await expect(page).toHaveURL(/section=customers$/);

  await page.getByTestId('new-customer').click();
  await expect(page.getByTestId('add-people')).toBeVisible();
  await shot(page, 'add-1440-dialog');
  await checkAccess(page, '.lw-dialog');
  await page.getByTestId('add-file').click();
  await expect(page).toHaveURL(/section=customers-add$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Add your customers' })).toBeFocused();
  await shot(page, 'add-1440-choose');
  await checkAccess(page, '.lw');

  await page.getByTestId('list-file').setInputFiles({ name: 'musteriler.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from([0x50, 0x4b, 3, 4, 0, 0]) });
  await expect(page.getByTestId('list-problem')).toContainText('save it as CSV');

  const x = `${Date.now()}`;
  const file = { name: 'musteriler.csv', mimeType: 'text/csv', buffer: excel(list(x)) };
  await page.getByTestId('list-file').setInputFiles(file);
  await expect(page.getByRole('heading', { level: 1, name: '7 rows. Did I read them right?' })).toBeFocused();
  await expect(page.getByTestId('column-email')).toHaveValue('3');
  await expect(page.getByTestId('column-name')).toHaveValue('1+2');
  await expect(page.getByTestId('column-yes')).toHaveValue('4');
  await expect(page.getByTestId('column-when')).toHaveValue('5');
  await expect(page.getByTestId('day-hint')).toHaveText('I read “14.03.2026” as 14 March 2026.');

  await expect(page.getByTestId('outcome-emailable').locator('b')).toHaveText('2');
  await expect(page.getByTestId('outcome-silent')).toContainText('3are added, but get no emails');
  await expect(page.getByTestId('outcome-silent')).toContainText('1 yes has no date I can read.');
  await expect(page.getByTestId('outcome-silent')).toContainText('1 answer is not clear to me, such as “belki”.');
  await expect(page.getByTestId('outcome-repeated').locator('b')).toHaveText('1');
  await expect(page.getByTestId('outcome-left-out')).toContainText('row 6.');
  await expect(page.getByTestId('list-add')).toBeDisabled();
  await expect(page.getByTestId('list-missing')).toHaveText('Choose where they said yes first.');
  await page.getByLabel('At checkout in our shop').check();
  await expect(page.getByTestId('list-add')).toHaveText('Add 5 people');
  await checkFits(page, 'match');
  await shot(page, 'add-1440-match');
  await checkAccess(page, '.lw');

  await page.getByTestId('list-add').click();
  await expect(page.getByTestId('list-done')).toHaveText('5 people are in. 2 of them get your emails.');
  await expect(page).toHaveURL(/section=customers$/);
  const row = page.getByTestId('people').getByRole('button').filter({ hasText: `isil-${x}@example.com` });
  await expect(row).toContainText('Işıl Şahin');
  await expect(row).toContainText('Said yes to emails');
  await expect(row).not.toContainText('list_');
  await shot(page, 'add-1440-done');

  // Only the chosen columns ever left the browser.
  expect(sent.length).toBeGreaterThan(1);
  for (const body of sent) expect(body).not.toMatch(/gizli|Ankara|zmir|belki/);

  // The same file again: nobody twice.
  await page.goto('/marketing?section=customers-add');
  await page.getByTestId('list-file').setInputFiles(file);
  await expect(page.getByTestId('outcome-known')).toContainText('5of them are already here');
  await page.getByLabel('Somewhere else').check();
  await expect(page.getByTestId('list-missing')).toHaveText('Write where they said yes first.');
  await page.getByTestId('list-elsewhere').fill('At the book fair');
  await page.getByTestId('list-add').click();
  await expect(page.getByTestId('list-done')).toHaveText('5 people are up to date. 2 of them get your emails.');
  expect(errors).toEqual([]);
});

for (const [width, height] of [[1024, 768], [390, 844], [320, 640]] as const) {
  test(`the same at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openAndSignIn(page, '/marketing?look=new&section=customers-add');
    await checkFits(page, 'choose');
    await shot(page, `add-${width}-choose`);
    const x = `${width}-${Date.now()}`;
    await page.getByTestId('list-file').setInputFiles({ name: 'musteriler.csv', mimeType: 'text/csv', buffer: excel(list(x)) });
    await expect(page.getByTestId('outcome-emailable').locator('b')).toHaveText('2');
    await checkFits(page, 'match');
    await shot(page, `add-${width}-match`);
    await page.getByTestId('list-outcome').scrollIntoViewIfNeeded();
    await shot(page, `add-${width}-numbers`);
    await checkAccess(page, '.lw');
    // One day for everybody, when the file has none.
    await page.getByTestId('column-when').selectOption({ label: 'Not in this file' });
    await expect(page.getByTestId('outcome-emailable').locator('b')).toHaveText('0');
    await page.getByTestId('list-day').fill('2026-05-01');
    await expect(page.getByTestId('outcome-emailable').locator('b')).toHaveText('3');
    await page.getByLabel('On paper, in the shop').check();
    await checkFits(page, 'one day');
    await page.getByTestId('list-add').scrollIntoViewIfNeeded();
    await shot(page, `add-${width}-day`);
    await page.getByTestId('list-add').click();
    await expect(page.getByTestId('list-done')).toHaveText('5 people are in. 3 of them get your emails.');
    await checkFits(page, 'done');
    await shot(page, `add-${width}-done`);
  });
}
