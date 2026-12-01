import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

/**
 * Focus and hash after a language is chosen in the selector, on the production build with the real locale chunks.
 * A valid hash keeps focus on its section; without one, the page content takes focus. A stale request cannot move focus,
 * and a failing chunk reloads the page once before the alert waits for the visitor.
 */

const ASSETS = resolve(process.cwd(), 'client/dist/assets');
function chunkFor(mark: string): string {
  const file = readdirSync(ASSETS)
    .filter((name) => name.endsWith('.js'))
    .find((name) => readFileSync(join(ASSETS, name), 'utf8').includes(mark));
  if (!file) throw new Error(`No built chunk contains "${mark}"`);
  return file;
}
const AR_CHUNK = chunkFor('رسائل العملاء، تُعتمد قبل تشغيلها.');

const activeId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? '');

async function chooseLanguage(page: Page, label: string, value: string): Promise<void> {
  const select = page.getByLabel(label).first();
  await select.focus();
  await select.selectOption(value);
}

test('after a switch to French from /en/engage#approval, the approval section keeps focus and the hash', async ({ page }) => {
  await page.goto('/en/engage#approval');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => activeId(page)).toBe('approval');

  await chooseLanguage(page, 'Language', 'fr');
  await expect(page.getByRole('heading', { level: 1, name: 'Du contexte à un envoi maîtrisé.' })).toBeVisible();
  await expect.poll(() => activeId(page)).toBe('approval');
  await expect(page).toHaveURL(/\/fr\/engage#approval$/);
  // The section scrolls to the top of the viewport (a smooth scroll, so the position is polled, not read once).
  await expect
    .poll(() => page.locator('#approval').evaluate((node) => Math.round(node.getBoundingClientRect().top)), { timeout: 5_000 })
    .toBeLessThan(200);
});

test('a direct load of /fr/engage#approval focuses the approval section', async ({ page }) => {
  await page.goto('/fr/engage#approval');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => activeId(page)).toBe('approval');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('fr');
});

test('without a hash, a switch to French moves focus to the page content', async ({ page }) => {
  await page.goto('/en/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await chooseLanguage(page, 'Language', 'fr');
  await expect(page.getByRole('heading', { level: 1, name: 'Du contexte à un envoi maîtrisé.' })).toBeVisible();
  await expect.poll(() => activeId(page)).toBe('content');
});

test('a switch to Arabic from /en/engage#approval sets right-to-left before the destination is shown', async ({ page }) => {
  await page.goto('/en/engage#approval');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await chooseLanguage(page, 'Language', 'ar');
  await expect(page.getByRole('heading', { level: 1, name: 'من السياق إلى إرسال مُضبوط.' })).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['ar', 'rtl']);
  await expect.poll(() => activeId(page)).toBe('approval');
  await expect(page).toHaveURL(/\/ar\/engage#approval$/);
});

test('going back from a failed Arabic switch does not move focus into the page that replaced it', async ({ page }) => {
  await page.route(`**/assets/${AR_CHUNK}`, async (route) => route.abort('failed'));
  await page.goto('/en/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await chooseLanguage(page, 'Language', 'ar');
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 });
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/engage$/);
  await expect(page.getByRole('heading', { level: 1, name: 'From context to a controlled send.' })).toBeVisible();
  // No focus request from the failed switch is left to take focus here.
  expect(await activeId(page)).not.toBe('content');
});

test('a failing Arabic chunk reloads the page once, then shows the alert and stops asking', async ({ page }) => {
  let requests = 0;
  await page.route(`**/assets/${AR_CHUNK}`, async (route) => {
    requests += 1;
    await route.abort('failed');
  });
  await page.goto('/en/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  let pageLoads = 0;
  page.on('load', () => {
    pageLoads += 1;
  });
  await chooseLanguage(page, 'Language', 'ar');
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 20_000 });
  // The first failure reloads once; the second failure shows the alert. Nothing after that asks again.
  expect(pageLoads).toBe(1);
  const atAlert = requests;
  await page.waitForTimeout(2500);
  expect(requests).toBe(atAlert);
  expect(pageLoads).toBe(1);
  await expect(page.getByRole('alert')).toBeVisible();
});
