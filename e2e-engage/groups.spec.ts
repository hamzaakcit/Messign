import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * Groups of people (LW-05) with a real server and database behind them: the ones every shop has, making one in a sentence
 * while it counts, the people in it, writing to it, changing and deleting it.
 * LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const SHOTS = process.env.LUCY_SHOTS;

async function openGroups(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/marketing?look=new&section=segments');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('group-ready-everyone')).toBeVisible({ timeout: 30_000 });
}
/** Neither the page nor the open dialog scrolls sideways, and nothing in a card or the dialog is cut off. */
async function checkFits(page: Page, where: string): Promise<void> {
  const wider = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    parts: [...document.querySelectorAll('#main-content, .lw-dialog, .lw-group')].map((e) => e.scrollWidth - e.clientWidth).filter((w) => w > 0),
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
const card = (page: Page, name: string): Locator => page.locator('.lw-group').filter({ has: page.getByRole('heading', { name, exact: true }) });
/** "1 of 3 get your emails" as numbers. */
async function numbers(where: Locator): Promise<[emails: number, people: number]> {
  const [, emails, people] = /([\d,]+)\s*of ([\d,]+)/.exec((await where.getByRole('link').textContent()) ?? '') ?? [];
  return [Number(emails), Number(people)];
}

test('makes a group in a sentence, sees its people, writes to it, changes and deletes it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGroups(page);
  // Everybody is in exactly one of the three groups about orders.
  const [, everyone] = await numbers(card(page, 'Everyone'));
  const parts = await Promise.all(['Bought in the last six months', 'Have not bought for six months', 'Never bought anything'].map(async (n) => (await numbers(card(page, n)))[1]));
  expect(parts.reduce((a, b) => a + b, 0)).toBe(everyone);
  expect(parts.every((n) => n > 0)).toBe(true);
  await shot(page, 'groups-1440');
  await checkAccess(page, '.lw');

  const name = `Good customers ${Date.now()}`;
  await page.getByTestId('make-group').click();
  await page.getByTestId('group-when').selectOption('180');
  await expect(page.getByTestId('group-name')).toHaveValue('Bought twice or more in the last 6 months');
  await page.getByTestId('group-spent').selectOption('2500');
  await expect(page.getByTestId('group-count')).toContainText('of 5 people get your emails');
  await shot(page, 'groups-1440-make');
  await checkAccess(page, '.lw-dialog');
  await page.getByTestId('group-name').fill(name);
  await page.getByTestId('group-save').click();
  await expect(page.getByTestId('group-done')).toHaveText(`“${name}” is saved.`);
  await expect(page.getByTestId('make-group')).toBeFocused();
  expect(await numbers(card(page, name))).toEqual([4, 5]);

  await card(page, name).getByRole('link').click();
  await expect(page).toHaveURL(/section=customers&group=[0-9a-f-]+$/);
  await expect(page.getByTestId('reach')).toContainText(`4 of 5 people in “${name}” can get your emails`);
  await expect(page.getByTestId('people').getByRole('button')).toHaveCount(5);
  await shot(page, 'groups-1440-people');
  await checkAccess(page, '.lw');
  await page.getByTestId('part-ask').click();
  await expect(page.getByTestId('people').getByRole('button')).toHaveCount(1);
  await expect(page.getByTestId('people')).toContainText('Mert Aydın');
  await page.getByTestId('people').getByRole('button').click();
  await expect(page.getByTestId('person')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('person'), 'the address keeps the group and the person').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('people-found')).toContainText(`5 people in “${name}”`);
  await page.getByTestId('view-segments').click();

  await card(page, name).getByRole('button', { name: /^Write to/ }).click();
  await expect(page.getByTestId('campaign-segment').locator('option:checked')).toContainText(name);
  await page.goBack();
  await expect(card(page, name)).toBeVisible();

  await card(page, name).getByRole('button', { name: /^Change/ }).click();
  await expect(page.getByTestId('group-spent')).toHaveValue('2500');
  await page.getByTestId('group-times').selectOption('5');
  await expect(page.getByTestId('group-count')).toContainText('Nobody fits right now');
  await expect(page.getByTestId('group-save-write')).toBeDisabled();
  await page.getByTestId('group-save').click();
  await expect(card(page, name)).toContainText('Nobody right now');

  await card(page, name).getByRole('button', { name: /^Delete/ }).click();
  await shot(page, 'groups-1440-delete');
  await checkAccess(page, '.lw-dialog');
  await page.getByTestId('group-delete-yes').click();
  await expect(page.getByTestId('group-done')).toContainText('is deleted');
  await expect(card(page, name)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a group that every shop has can be written to', async ({ page }) => {
  await openGroups(page);
  await page.getByTestId('group-write-ready-quiet').click();
  await expect(page.getByTestId('campaign-segment').locator('option:checked')).toContainText('Have not bought for six months');
});

for (const [width, height] of [[1024, 768], [390, 844], [320, 640]] as const) {
  test(`fits at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openGroups(page);
    await checkFits(page, 'cards');
    await shot(page, `groups-${width}`);
    await checkAccess(page, '.lw');
    await page.getByTestId('make-group').click();
    await expect(page.getByTestId('group-count')).toContainText('get your emails');
    await page.getByTestId('group-when').selectOption('-365');
    await page.getByTestId('group-spent').selectOption('10000');
    await expect(page.getByTestId('group-count'), 'the number is pale only while it is counted again').not.toHaveClass(/lw-size-old/);
    await checkFits(page, 'make a group');
    await shot(page, `groups-${width}-make`);
    await checkAccess(page, '.lw-dialog');
    await page.getByTestId('group-save').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('group-save')).toBeInViewport();
    // The longest name there can be, on the card and in the list of its people.
    const name = `Kahramanmaraş'taki ${'çok-uzun-isimli-'.repeat(4)}müşteriler ${Date.now()}`;
    await page.getByTestId('group-times').selectOption('1');
    await page.getByTestId('group-when').selectOption('any');
    await page.getByTestId('group-spent').selectOption('0');
    await page.getByTestId('group-name').fill(name);
    await page.getByTestId('group-save').click();
    await expect(card(page, name)).toBeVisible();
    await checkFits(page, 'a long name');
    await card(page, name).scrollIntoViewIfNeeded();
    await shot(page, `groups-${width}-long`);
    await card(page, name).getByRole('link').click();
    await expect(page.getByTestId('people')).toBeVisible();
    await checkFits(page, 'the people of a group');
    await shot(page, `groups-${width}-people`);
    await page.goBack();
    await card(page, name).getByRole('button', { name: /^Delete/ }).click();
    await checkFits(page, 'delete');
    await page.getByTestId('group-delete-yes').click();
    await expect(card(page, name)).toHaveCount(0);
  });
}

test('a shop whose store sends no orders yet, and one with nobody', async ({ page }) => {
  let empty = false;
  await page.route('**/api/engage/segments/groups', (r) => r.fulfill({ json: {
    hasOrders: false, currency: null,
    groups: [{ ref: 'ready-everyone', name: 'Everyone', ready: true, definition: { where: { field: 'orders.count', op: 'gte', value: 0 } }, count: empty ? 0 : 2684, emailable: empty ? 0 : 2310, faces: [], usedBy: [] }],
  } }));
  await openGroups(page);
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId('groups-no-orders')).toBeVisible();
    await checkFits(page, `no orders at ${width}`);
    await shot(page, `groups-${width}-no-orders`);
  }
  await checkAccess(page, '.lw');
  empty = true;
  await page.reload();
  await expect(page.getByTestId('groups-nobody')).toBeVisible();
  await checkFits(page, 'nobody');
  await shot(page, 'groups-320-nobody');
});
