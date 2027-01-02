import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * The new look of the Lucy page (ADR-062) with a real server behind it: it is off until this browser asks for it, all six
 * places open with their own address, Back works, nothing is wider than the screen on a computer, a tablet or a phone, and
 * the new parts pass the automatic accessibility check. LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const SHOTS = process.env.LUCY_SHOTS;

/** `behind` are pages that a link of the place opens, with a way back instead of a switch. */
const PLACES: ReadonlyArray<{ id: string; title: string; views: readonly string[]; behind?: ReadonlyArray<readonly [view: string, title: string]> }> = [
  { id: 'campaigns', title: 'Campaigns', views: [], behind: [['journeys', 'Automatic messages'], ['site-popups', 'Pop-ups and notifications'], ['templates', 'Email designs']] },
  { id: 'customers', title: 'Customers', views: ['customers', 'segments'] },
  { id: 'results', title: 'Results', views: [] },
  { id: 'brand', title: 'Brand', views: [] },
  { id: 'settings', title: 'Settings', views: [] },
];

async function signIn(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/login');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/marketing$/, { timeout: 30_000 });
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

/** Opens every part of a page from its switch, and checks each one. */
async function openParts(page: Page, place: (typeof PLACES)[number], width: number): Promise<void> {
  for (const view of place.views) {
    await page.getByTestId(`view-${view}`).click();
    await expect(page.getByTestId(`view-${view}`)).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveURL(new RegExp(`section=${view}$`));
    await checkFits(page, `${view} at ${width}`);
    await shot(page, `${width}-${view}`);
  }
  if (place.views.length) return;
  await checkFits(page, `${place.id} at ${width}`);
  await shot(page, `${width}-${place.id}`);
  for (const [view, title] of place.behind ?? []) {
    await page.getByTestId(`view-${view}`).click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`section=${view}$`));
    await checkFits(page, `${view} at ${width}`);
    await shot(page, `${width}-${view}`);
    await page.getByRole('main').getByRole('link', { name: place.title, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: place.title })).toBeVisible();
  }
}

test('the new look: off by default, six places with an address each, on a computer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await expect(page.getByTestId('engage-hub')).toBeVisible();

  await page.goto('/marketing?look=new');
  await expect(page.getByTestId('engage-frame')).toBeVisible();
  await expect(page).toHaveURL(/\/marketing$/);
  await expect(page.getByTestId('engage-hub')).toHaveCount(0);
  await expect(page.getByTestId('sidebar-logout')).toHaveCount(0);
  await expect(page.getByText('What do you want to make?')).toBeVisible();
  await checkFits(page, 'home');
  await shot(page, '1440-home');

  for (const place of PLACES) {
    await page.getByTestId(`menu-${place.id}`).click();
    await expect(page.getByRole('heading', { level: 1, name: place.title })).toBeFocused();
    await openParts(page, place, 1440);
  }

  // A reload keeps the look and the place. Back goes to the place before.
  await page.reload();
  await expect(page.getByTestId('account-page')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Brand' })).toBeVisible();

  // An editor opens over the page and closes back to the list.
  await page.getByTestId('menu-lucy').click();
  await page.getByTestId('make-send').click();
  await expect(page.getByTestId('hub-panel')).toBeVisible();
  await shot(page, '1440-panel');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('hub-panel')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible();

  // And the way back.
  await page.getByTestId('menu-me').click();
  await page.getByTestId('account-old-look').click();
  await expect(page.getByTestId('engage-hub')).toBeVisible();
  await expect(page.getByTestId('sidebar-logout')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [name, width, height] of [['phone', 390, 844], ['small phone', 320, 640], ['tablet', 1024, 768]] as const) {
  test(`the new look on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signIn(page);
    await page.goto('/marketing?look=new');
    await expect(page.getByText('What do you want to make?')).toBeVisible();
    await checkFits(page, 'home');
    await shot(page, `${width}-home`);
    const phone = width <= 760;
    for (const place of PLACES) {
      if (phone && (place.id === 'brand' || place.id === 'settings')) {
        await page.getByTestId('bar-more').click();
        await shot(page, `${width}-more`);
        await page.getByTestId(`more-${place.id}`).click();
        await expect(page.getByTestId(`more-${place.id}`)).toBeHidden();
      } else await page.getByTestId(`${phone ? 'bar' : 'menu'}-${place.id}`).click();
      await expect(page.getByRole('heading', { level: 1, name: place.title })).toBeVisible();
      await openParts(page, place, width);
    }
  });
}

test('the new parts pass the automatic accessibility check', async ({ page }) => {
  await signIn(page);
  await page.goto('/marketing?look=new');
  for (const [width, section] of [[1440, ''], [1440, '?section=account'], [1440, '?section=customers'], [390, ''], [390, '?section=customers']] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/marketing${section}`);
    await expect(page.getByTestId('engage-frame')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(500); // the entrance animation changes the colors for a moment
    const { violations } = await new AxeBuilder({ page }).include('.lw').exclude('.lw-old').analyze();
    expect(violations.map((v) => `${width}${section}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  }
});
