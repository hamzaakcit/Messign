import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * The people of a shop, and one person (LW-04), with a real server and database behind them: who gets the emails, what
 * somebody got and why they did not get the rest, and stopping emails to one person for good.
 * LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string; sentCustomer: string; blockedCustomer: string }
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
/** Neither the page nor the open panel scrolls sideways, and nothing in the panel is cut off. */
async function checkFits(page: Page, where: string): Promise<void> {
  const wider = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    parts: [...document.querySelectorAll('#main-content, .lw-side, .lw-dialog')].map((e) => e.scrollWidth - e.clientWidth).filter((w) => w > 0),
  }));
  expect(wider, where).toEqual({ page: 0, parts: [] });
}
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
async function checkAccess(page: Page, part: string): Promise<void> {
  await page.waitForTimeout(500); // the entrance animation changes the colors for a moment
  const { violations } = await new AxeBuilder({ page }).include(part).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
const people = (page: Page): Locator => page.getByTestId('people').getByRole('button');
async function find(page: Page, q: string): Promise<Locator> {
  await page.getByLabel('Look for a person').fill(q);
  await expect(page.getByTestId('people-found')).toHaveText(`1 person matches “${q}”`);
  return people(page);
}
async function addOne(page: Page, name: string, email: string): Promise<void> {
  await page.getByTestId('new-customer').click();
  await page.getByTestId('add-one').click();
  await page.getByTestId('one-name').fill(name);
  await page.getByTestId('one-email').fill(email);
  await page.getByTestId('one-yes').check();
  await page.getByTestId('one-where').fill('Paper form in the shop, 12 March');
}

test('what somebody got, and why somebody else did not get it', async ({ page }) => {
  const s = seed();
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAndSignIn(page, '/marketing?look=new&section=customers');
  await expect(page.getByTestId('reach')).toContainText('can get your emails');
  await shot(page, 'people-1440');
  await checkAccess(page, '.lw');

  const row = await find(page, s.sentCustomer);
  await row.click();
  await expect(page).toHaveURL(/section=customers&person=[0-9a-f-]+$/);
  await expect(page.getByTestId('person-status')).toContainText('Said yes to emails');
  await expect(page.getByTestId('story')).toContainText(/Got “|Was sent “/);
  await expect(page.getByTestId('story')).toContainText('Filled their cart');
  await shot(page, 'people-1440-sent');
  await checkAccess(page, '.lw-side');
  await checkFits(page, 'one person');

  await page.goBack();
  await expect(page.getByTestId('person')).toHaveCount(0);
  await expect(page).toHaveURL(/section=customers$/);
  await expect(page.getByLabel('Look for a person'), 'the list is as it was').toHaveValue(s.sentCustomer);
  await expect(row, 'the keyboard goes on where it was').toBeFocused();

  await (await find(page, s.blockedCustomer)).click();
  await expect(page.getByTestId('person-status')).toContainText('Has not said yes');
  await expect(page.getByTestId('story')).toContainText(/Did not get .*They had not said yes to emails/);
  await shot(page, 'people-1440-blocked');
});

test('stopping emails to one person, for good', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAndSignIn(page, '/marketing?look=new&section=customers');
  const email = `defne-${Date.now()}@example.com`;
  await addOne(page, 'Defne Öztürk', email);
  await shot(page, 'people-1440-add');
  await checkAccess(page, '.lw-dialog');
  await page.getByTestId('one-add').click();
  await expect(page.getByRole('heading', { name: 'Defne Öztürk' })).toBeVisible();
  await expect(page.getByTestId('person-status')).toContainText('They said yes today. You wrote: Paper form in the shop, 12 March.');

  await page.getByTestId('person-stop').click();
  await expect(page.getByRole('heading', { name: 'Stop emailing Defne Öztürk?' })).toBeFocused();
  await shot(page, 'people-1440-stop');
  await checkAccess(page, '.lw-side');
  await page.getByTestId('person-stop-yes').click();
  await expect(page.getByTestId('person-status')).toContainText('You stopped it today.');
  await expect(page.getByTestId('person-stop')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('person-status'), 'it stays, and the address still opens the person').toContainText('You stopped it today.');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/section=customers$/);
  // Found by a name without its Turkish letters, and only among the people who get no emails.
  await page.getByTestId('part-no').click();
  await page.getByLabel('Look for a person').fill(`ozturk`);
  await expect(people(page).filter({ hasText: email })).toContainText('Gets no emails');
  await page.getByTestId('part-yes').click();
  await expect(people(page).filter({ hasText: email })).toHaveCount(0);

  // Deleting asks for the address, because there is no customer number.
  await page.getByTestId('part-no').click();
  await people(page).filter({ hasText: email }).click();
  await page.getByText('They asked about their data').click();
  await page.getByTestId('person-delete').click();
  await expect(page.getByTestId('person-delete-yes')).toBeDisabled();
  await page.getByTestId('person-delete-word').fill(email);
  await shot(page, 'people-1440-delete');
  await checkAccess(page, '.lw-side');
  await page.getByTestId('person-delete-yes').click();
  await expect(page.getByTestId('person-deleted')).toContainText('was deleted today');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(people(page).filter({ hasText: email })).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [width, height] of [[1024, 768], [390, 844], [320, 640]] as const) {
  test(`fits at ${width} wide`, async ({ page }) => {
    const s = seed();
    await page.setViewportSize({ width, height });
    await openAndSignIn(page, '/marketing?look=new&section=customers');
    await expect(people(page).first()).toBeVisible();
    await checkFits(page, 'list');
    await shot(page, `people-${width}`);
    await checkAccess(page, '.lw');
    await page.getByTestId('part-ask').click();
    await expect(page.getByTestId('people-found')).toContainText('not said yes');
    await page.getByTestId('people-found').scrollIntoViewIfNeeded();
    await shot(page, `people-${width}-part`);
    await page.getByRole('button', { name: 'Show everyone' }).click();
    await (await find(page, s.sentCustomer)).click();
    await expect(page.getByTestId('story')).toBeVisible();
    await checkFits(page, 'one person');
    await shot(page, `people-${width}-person`);
    await checkAccess(page, '.lw-side');
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByLabel('Look for a person').fill('');
    const long = `bir-cok-uzun-adres-${width}-${Date.now()}@cok-uzun-bir-alan-adi.example.com`;
    await addOne(page, 'Abdurrahman Müslüm Karahasanoğlu-Büyükçekmeceli', long);
    await page.getByText('Phone, WhatsApp and customer number').click();
    await page.getByTestId('one-number').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('one-number')).toBeInViewport();
    await checkFits(page, 'add one person');
    await shot(page, `people-${width}-add`);
    await page.getByTestId('one-add').click();
    await page.getByTestId('person-stop').click();
    await checkFits(page, 'stop');
    await shot(page, `people-${width}-stop`);
  });
}

test('a shop with nobody yet', async ({ page }) => {
  await page.route('**/api/engage/profiles/counts', (r) => r.fulfill({ json: { all: 0, yes: 0, ask: 0, no: 0, none: 0 } }));
  await openAndSignIn(page, '/marketing?look=new&section=customers');
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId('nobody-yet')).toBeVisible();
    await checkFits(page, `nobody at ${width}`);
    await shot(page, `people-${width}-nobody`);
  }
  await checkAccess(page, '.lw');
});
