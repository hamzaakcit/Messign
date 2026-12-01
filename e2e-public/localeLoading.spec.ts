import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'fs';
import { basename, join, resolve } from 'path';

/**
 * Locale catalogs on the production build. Each non-English catalog is its own chunk, so these checks read the real chunk
 * files: which ones a visitor downloads, what a direct load shows before it is ready, and how a slow, failed or rapid
 * switch behaves. Chunks are found by their text in the built output, so a rebuild does not break the test.
 *
 * A failed chunk: the app's stale-chunk guard (src/lib/reloadOnStaleChunk.ts) reloads the page once on the first
 * preload error. A second failure within its window shows the page's own alert, with a retry. The checks below follow that.
 */

const ASSETS = resolve(process.cwd(), 'client/dist/assets');
const MARK = {
  tr: 'Müşteri mesajları, gönderilmeden önce onaylanır.',
  ar: 'رسائل العملاء، تُعتمد قبل تشغيلها.',
  es: 'Mensajes a clientes, aprobados antes de ejecutarse.',
  fr: 'Des messages clients, approuvés avant leur envoi.',
} as const;
const ENGLISH_TITLE = 'Customer messages, approved before they run.';
const ENGLISH_STATUS = 'Loading this page…';

function chunkFor(mark: string): string {
  const file = readdirSync(ASSETS)
    .filter((name) => name.endsWith('.js'))
    .find((name) => readFileSync(join(ASSETS, name), 'utf8').includes(mark));
  if (!file) throw new Error(`No built chunk contains "${mark}"`);
  return file;
}

const CHUNK = { tr: chunkFor(MARK.tr), ar: chunkFor(MARK.ar), es: chunkFor(MARK.es), fr: chunkFor(MARK.fr) };
const LOCALE_CHUNKS = Object.values(CHUNK);

/** Script files a page requested, by file name. */
function trackScripts(page: Page): string[] {
  const names: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('.js')) names.push(basename(url.pathname));
  });
  return names;
}

/** Delays a chunk's response, so a test can act while the catalog is still on its way. */
async function delayChunk(page: Page, file: string, ms: number): Promise<void> {
  await page.route(`**/assets/${file}`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue();
  });
}

test('English visitors and workspace visitors download no locale catalog', async ({ page }) => {
  const scripts = trackScripts(page);
  await page.goto('/en/');
  await expect(page.getByRole('heading', { level: 1, name: ENGLISH_TITLE })).toBeVisible();
  expect(scripts.filter((name) => LOCALE_CHUNKS.includes(name))).toEqual([]);

  scripts.length = 0;
  await page.goto('/login');
  await expect(page.getByTestId('login-email')).toBeVisible();
  expect(scripts.filter((name) => LOCALE_CHUNKS.includes(name))).toEqual([]);
});

test('a Turkish visitor downloads the Turkish catalog and no other locale catalog', async ({ page }) => {
  const scripts = trackScripts(page);
  await page.goto('/tr/');
  await expect(page.getByRole('heading', { level: 1, name: MARK.tr })).toBeVisible();
  expect(scripts.filter((name) => LOCALE_CHUNKS.includes(name))).toEqual([CHUNK.tr]);
});

test('a direct Arabic load is right-to-left in every frame that shows content, and never shows English', async ({ page }) => {
  // Samples the document once per frame from the first script onwards. A frame that already shows the page must have dir set.
  await page.addInitScript((englishTitle: string) => {
    const samples: Array<{ dir: string | null; english: boolean; arabic: boolean }> = [];
    (window as unknown as { __samples: unknown }).__samples = samples;
    const tick = () => {
      const text = document.body?.textContent ?? '';
      samples.push({
        dir: document.documentElement.getAttribute('dir'),
        english: text.includes(englishTitle),
        arabic: /\S/.test(text) && !text.includes(englishTitle),
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, ENGLISH_TITLE);
  await page.goto('/ar/');
  await expect(page.getByRole('heading', { level: 1, name: MARK.ar })).toBeVisible();
  const samples = await page.evaluate(() => (window as unknown as { __samples: Array<{ dir: string | null; english: boolean; arabic: boolean }> }).__samples);
  const shown = samples.filter((sample) => sample.arabic);
  expect(shown.length).toBeGreaterThan(0);
  expect(shown.filter((sample) => sample.dir !== 'rtl')).toEqual([]);
  expect(samples.filter((sample) => sample.english)).toEqual([]);
});

test('while the Turkish catalog is slow, the visitor sees the status in Turkish, and then the page', async ({ page }) => {
  await delayChunk(page, CHUNK.tr, 1500);
  await page.goto('/tr/');
  await expect(page.getByText('Sayfa yükleniyor…')).toBeVisible();
  await expect(page.getByText(ENGLISH_STATUS)).toHaveCount(0);
  await expect(page.getByLabel('Dil').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: MARK.tr })).toBeVisible();
  await expect(page.getByText('Sayfa yükleniyor…')).toHaveCount(0);
});

test('a Turkish catalog that keeps failing shows an alert in Turkish, and a retry loads the page once it works', async ({ page }) => {
  let broken = true;
  let requests = 0;
  await page.route(`**/assets/${CHUNK.tr}`, async (route) => {
    requests += 1;
    if (broken) {
      await route.abort('failed');
      return;
    }
    await route.continue();
  });
  await page.goto('/tr/');
  // The first failure reloads the page once (the stale-chunk guard); the second shows the alert.
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Bu sayfa yüklenemedi.', { timeout: 15_000 });
  await expect(page.getByText('This page could not load.')).toHaveCount(0);
  expect(requests).toBeGreaterThanOrEqual(2);

  broken = false;
  await page.getByRole('button', { name: 'Yeniden dene' }).click();
  await expect(page.getByRole('heading', { level: 1, name: MARK.tr })).toBeVisible();
  await expect(alert).toHaveCount(0);
});

test('a catalog that keeps failing does not loop: it stops requesting once the alert waits for the visitor', async ({ page }) => {
  let requests = 0;
  await page.route(`**/assets/${CHUNK.tr}`, async (route) => {
    requests += 1;
    await route.abort('failed');
  });
  await page.goto('/tr/');
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  const afterAlert = requests;
  await page.waitForTimeout(2000);
  expect(requests).toBe(afterAlert);
  expect(requests).toBeLessThanOrEqual(4);
  await expect(page.getByRole('alert')).toBeVisible();
});

test('a fast switch that outruns a slow Arabic catalog ends on the newest language, and never shows Arabic', async ({ page }) => {
  await delayChunk(page, CHUNK.ar, 2500);
  await page.goto('/en/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').first().selectOption('ar');
  // While Arabic loads, the language choice is still on the page, labelled in Arabic.
  await page.getByLabel('اللغة').first().selectOption('fr');
  await expect(page.getByRole('heading', { level: 1, name: 'Du contexte à un envoi maîtrisé.' })).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(page).toHaveURL(/\/fr\/engage$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Du contexte à un envoi maîtrisé.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('fr');
});

test('switching to a language already downloaded makes no new request for its catalog', async ({ page }) => {
  let turkishRequests = 0;
  page.on('request', (request) => {
    if (basename(new URL(request.url()).pathname) === CHUNK.tr) turkishRequests += 1;
  });
  await page.goto('/tr/engage');
  await expect(page.getByRole('heading', { level: 1, name: 'Bağlamdan denetimli göndermeye.' })).toBeVisible();
  expect(turkishRequests).toBe(1);
  await page.getByLabel('Dil').first().selectOption('en');
  await expect(page).toHaveURL(/\/en\/engage$/);
  await page.getByLabel('Language').first().selectOption('tr');
  await expect(page).toHaveURL(/\/tr\/engage$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Bağlamdan denetimli göndermeye.' })).toBeVisible();
  expect(turkishRequests).toBe(1);
});

test('back and forward move between loaded languages with their addresses intact', async ({ page }) => {
  await page.goto('/en/engage?from=mail#profiles');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').first().selectOption('es');
  await expect(page).toHaveURL(/\/es\/engage\?from=mail#profiles$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Del contexto a un envío controlado.' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/engage\?from=mail#profiles$/);
  await expect(page.getByRole('heading', { level: 1, name: 'From context to a controlled send.' })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/\/es\/engage\?from=mail#profiles$/);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('es');
});
