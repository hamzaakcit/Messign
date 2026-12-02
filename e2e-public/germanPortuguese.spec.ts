import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'fs';
import { basename, join, resolve } from 'path';

/**
 * German and Brazilian Portuguese on the production build, with the real on-demand chunks: which chunk a direct load fetches,
 * that the wrong language never shows first, switching and rapid switching, a failing chunk and its retry, Arabic direction
 * after a German switch, the selector at 320 px, and no product API request.
 */

const ASSETS = resolve(process.cwd(), 'client/dist/assets');
const MARK = {
  de: 'Kundennachrichten, vor dem Versand freigegeben.',
  pt: 'Mensagens para clientes, aprovadas antes de serem executadas.',
  ar: 'رسائل العملاء، تُعتمد قبل تشغيلها.',
} as const;
const ENGLISH_TITLE = 'Customer messages, approved before they run.';

function chunkFor(mark: string): string {
  const file = readdirSync(ASSETS)
    .filter((name) => name.endsWith('.js'))
    .find((name) => readFileSync(join(ASSETS, name), 'utf8').includes(mark));
  if (!file) throw new Error(`No built chunk contains "${mark}"`);
  return file;
}
const CHUNK = { de: chunkFor(MARK.de), pt: chunkFor(MARK.pt), ar: chunkFor(MARK.ar) };
const NEW_CHUNKS = [CHUNK.de, CHUNK.pt];

function trackScripts(page: Page): string[] {
  const names: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('.js')) names.push(basename(url.pathname));
  });
  return names;
}

test('English and workspace visitors fetch neither the German nor the Portuguese chunk', async ({ page }) => {
  const scripts = trackScripts(page);
  await page.goto('/en/');
  await expect(page.getByRole('heading', { level: 1, name: ENGLISH_TITLE })).toBeVisible();
  expect(scripts.filter((name) => NEW_CHUNKS.includes(name))).toEqual([]);
  scripts.length = 0;
  await page.goto('/login');
  await expect(page.getByTestId('login-email')).toBeVisible();
  expect(scripts.filter((name) => NEW_CHUNKS.includes(name))).toEqual([]);
});

test('a direct German load fetches only the German chunk, and shows German from its first frame', async ({ page }) => {
  await page.addInitScript((english: string) => {
    const samples: Array<{ dir: string | null; english: boolean; text: boolean }> = [];
    (window as unknown as { __samples: unknown }).__samples = samples;
    const tick = () => {
      const text = document.body?.textContent ?? '';
      samples.push({ dir: document.documentElement.getAttribute('dir'), english: text.includes(english), text: /\S/.test(text) });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, ENGLISH_TITLE);
  const scripts = trackScripts(page);
  await page.goto('/de/');
  await expect(page.getByRole('heading', { level: 1, name: MARK.de })).toBeVisible();
  expect(scripts.filter((name) => NEW_CHUNKS.includes(name))).toEqual([CHUNK.de]);
  const samples = await page.evaluate(() => (window as unknown as { __samples: Array<{ dir: string | null; english: boolean; text: boolean }> }).__samples);
  expect(samples.filter((sample) => sample.english)).toEqual([]);
  expect(samples.filter((sample) => sample.text).some((sample) => sample.dir === 'ltr')).toBe(true);
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['de', 'ltr']);
});

test('a direct Brazilian Portuguese load fetches only the Portuguese chunk, with pt-BR on the page', async ({ page }) => {
  const scripts = trackScripts(page);
  await page.goto('/pt-br/engage');
  await expect(page.getByRole('heading', { level: 1, name: 'Do contexto a um envio controlado.' })).toBeVisible();
  expect(scripts.filter((name) => NEW_CHUNKS.includes(name))).toEqual([CHUNK.pt]);
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['pt-BR', 'ltr']);
});

test('switching to German and to Brazilian Portuguese keeps the page, the query and the valid hash', async ({ page }) => {
  await page.goto('/en/engage?from=mail#profiles');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').first().selectOption('de');
  await expect(page).toHaveURL(/\/de\/engage\?from=mail#profiles$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Vom Kontext zu einem kontrollierten Versand.' })).toBeVisible();
  await page.getByLabel('Sprache').first().selectOption('pt-BR');
  await expect(page).toHaveURL(/\/pt-br\/engage\?from=mail#profiles$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Do contexto a um envio controlado.' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/de\/engage\?from=mail#profiles$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/engage\?from=mail#profiles$/);
});

test('the selector offers all seven languages, in their own names, and still works at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/de/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const select = page.getByLabel('Sprache').first();
  await expect(select).toBeVisible();
  const names = await select.evaluate((node) => Array.from((node as HTMLSelectElement).options).map((option) => option.textContent));
  expect(names).toEqual(['English', 'Türkçe', 'العربية', 'Español', 'Français', 'Deutsch', 'Português (Brasil)']);
  const box = await select.boundingBox();
  expect(box && box.height >= 36).toBe(true);
  await select.selectOption('pt-BR');
  await expect(page).toHaveURL(/\/pt-br\/$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('the German and Portuguese pages have no horizontal overflow at phone width, and the mobile dialog opens', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ['/de/', '/de/engage', '/de/developers', '/pt-br/', '/pt-br/engage', '/pt-br/developers']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
  }
  await page.goto('/pt-br/engage');
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0);
});

test('a rapid switch to German then Brazilian Portuguese, with a slow German chunk, ends on Portuguese and never shows German', async ({ page }) => {
  await page.route(`**/assets/${CHUNK.de}`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.goto('/en/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').first().selectOption('de');
  await page.getByLabel('Sprache').first().selectOption('pt-BR');
  await expect(page.getByRole('heading', { level: 1, name: 'Do contexto a um envio controlado.' })).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(page).toHaveURL(/\/pt-br\/engage$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Vom Kontext zu einem kontrollierten Versand.' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('pt-BR');
});

test('a failing German chunk shows an alert in German, and Try again loads the page once the connection returns', async ({ page }) => {
  let broken = true;
  await page.route(`**/assets/${CHUNK.de}`, async (route) => {
    if (broken) {
      await route.abort('failed');
      return;
    }
    await route.continue();
  });
  await page.goto('/de/');
  await expect(page.getByRole('alert')).toContainText('Diese Seite konnte nicht geladen werden.', { timeout: 20_000 });
  await expect(page.getByText('This page could not load.')).toHaveCount(0);
  broken = false;
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: MARK.de })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('going from German to Arabic and back restores left-to-right, and Arabic is right-to-left at once', async ({ page }) => {
  await page.goto('/de/');
  await expect(page.getByRole('heading', { level: 1, name: MARK.de })).toBeVisible();
  await page.getByLabel('Sprache').first().selectOption('ar');
  await expect(page.getByRole('heading', { level: 1, name: MARK.ar })).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['ar', 'rtl']);
  await page.getByLabel('اللغة').first().selectOption('de');
  await expect(page.getByRole('heading', { level: 1, name: MARK.de })).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['de', 'ltr']);
});

test('the German decision buttons and the Portuguese copy action make no product API request', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const requests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) requests.push(`${request.method()} ${url.pathname}`);
  });
  await page.goto('/de/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Blockiert: keine Marketing-Einwilligung' }).click();
  await expect(page.getByRole('button', { name: 'Blockiert: keine Marketing-Einwilligung' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/pt-br/developers');
  await page.getByRole('button', { name: 'Copiar requisição' }).click();
  await expect(page.getByRole('status')).toHaveText('O exemplo de requisição foi copiado.');
  expect(requests).toEqual([]);
});
