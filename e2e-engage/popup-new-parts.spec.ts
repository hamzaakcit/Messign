import { mkdirSync, readFileSync } from 'fs';
import path from 'path';
import pg from 'pg';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * PX-16 (ADR-061): a pop-up built by hand from the new components, picture tools and a video background, opened as a
 * visitor with the real website script, on a computer and on a phone. The helpers are those of popup-by-hand.spec.ts.
 * Pictures and the video come from e2e-browsers/media; the server's look at a video has its own tests (videoCheck.test.ts).
 * `PARTS_SHOT=<folder>` keeps pictures of the editor and the shop.
 */
interface Seed { email: string; password: string; organizationId: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const API = 'http://127.0.0.1:3201';
const SDK_DIR = path.resolve('client/public/sdk/v1');
const LABEL = 'New parts shop';
const host = `new-parts-${Date.now().toString(36)}.example.com`;

async function signIn(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/login');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/marketing$/, { timeout: 30_000 });
}

async function api<T>(page: Page, url: string, method = 'GET', body?: unknown): Promise<T> {
  return page.evaluate(async ([u, m, b]) => {
    const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<unknown> };
    return fetchAPI(u as string, { method: m as string, ...(b === null ? {} : { body: JSON.stringify(b) }) });
  }, [`/engage/website/installations${url}`, method, body ?? null] as const) as Promise<T>;
}

/** A website that is live, with a key for its script. */
async function makeShop(page: Page): Promise<{ id: string; siteKey: string }> {
  const { id } = await api<{ id: string }>(page, '', 'POST', { origin: `https://${host}`, label: LABEL, environment: 'production' });
  const db = new pg.Client({ connectionString: process.env.ENGAGE_E2E_ADMIN_URL });
  await db.connect();
  try {
    await db.query(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
  } finally { await db.end(); }
  const { siteKey } = await api<{ siteKey: string }>(page, `/${id}/keys`, 'POST', {});
  await api(page, `/${id}/activate`, 'POST', {});
  await api(page, `/${id}/mode`, 'PUT', { mode: 'live' });
  return { id, siteKey };
}

async function openList(page: Page): Promise<void> {
  await page.goto('/marketing');
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-area-popups').click();
  await page.getByRole('button', { name: new RegExp(LABEL) }).click();
  await expect(page.getByTestId('website-popups')).toBeVisible();
}

const add = (page: Page, ...types: string[]) => types.reduce((before, type) => before.then(() => page.getByTestId(`library-item-${type}`).click()), Promise.resolve());

async function build(page: Page, name: string, format: string | null, design: () => Promise<void>): Promise<string> {
  await openList(page);
  await page.getByTestId('popup-new').click();
  await page.getByTestId('popup-new-name').fill(name);
  if (format) await page.getByTestId('popup-new-format').selectOption(format);
  await page.getByTestId('popup-new-create').click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
  await design();
  await page.getByTestId('toolbar-save').click();
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  await keep(page, `editor-${name}`);
  await page.getByTestId('toolbar-exit').click();
  const row = page.locator('[data-testid^=popup-row-]').filter({ hasText: name });
  const id = (await row.getAttribute('data-testid'))!.replace('popup-row-', '');
  await row.getByRole('button', { name: 'Results' }).click();
  await page.getByTestId('popup-go-live-toggle').click();
  await expect(page.getByTestId('popup-schedule-form')).toBeVisible();
  return id;
}
async function goLive(page: Page): Promise<void> {
  await page.getByTestId('popup-schedule-submit').click();
  await expect(page.getByTestId('popup-lifecycle')).toContainText('Live now');
}


const MEDIA = 'https://media.example.com/';
const TYPES: Record<string, string> = { '.webp': 'image/webp', '.webm': 'video/webm' };
async function playMedia(on: Page | BrowserContext): Promise<void> {
  await on.route(`${MEDIA}**`, (route) => {
    const file = path.basename(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: TYPES[path.extname(file)], body: readFileSync(path.resolve('e2e-browsers/media', file)) });
  });
}
async function keep(page: Page, name: string): Promise<void> {
  const folder = process.env.PARTS_SHOT;
  if (folder) { mkdirSync(folder, { recursive: true }); await page.screenshot({ path: path.join(folder, `${name}.png`) }); }
}

async function visit(browser: Browser, siteKey: string, phone: boolean): Promise<Page> {
  const context = await browser.newContext(phone ? { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true } : {});
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.host === host) {
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html lang="tr"><head><meta name="viewport" content="width=device-width, initial-scale=1"><script>window.Messign=window.Messign||function(){(Messign.q=Messign.q||[]).push(arguments)};
        Messign('init',{siteKey:'${siteKey}'});Messign('popups');</script><script async src="https://www.messign.com/sdk/v1/loader.js"></script></head><body><h1>Shop</h1></body></html>` });
    }
    if (url.pathname.startsWith('/sdk/v1/')) return route.fulfill({ contentType: 'application/javascript', body: readFileSync(path.join(SDK_DIR, path.basename(url.pathname))) });
    if (url.pathname.startsWith('/api/engage/website/v1/')) return route.fulfill({ response: await route.fetch({ url: `${API}${url.pathname}${url.search}` }) });
    return route.abort();
  });
  await playMedia(context);
  const shop = await context.newPage();
  await shop.goto(`https://${host}/`);
  await expect(shop.getByRole('dialog')).toBeVisible();
  return shop;
}

const choosePicture = async (page: Page, field: string, name: string): Promise<void> => {
  await expect(page.getByTestId(field)).toContainText('No image selected'); // the settings of the new one, not of the last one
  if (!await page.getByTestId(`${field}-picker`).isVisible()) await page.getByTestId(field).click(); // it stays open from one image to the next
  await page.getByTestId(`${field}-asset-${name}`).click();
  await expect(page.getByTestId(field)).toContainText(name);
};
const write = async (page: Page, field: string, value: string): Promise<void> => {
  await page.getByTestId(field).fill(value);
  await page.getByTestId(field).blur();
};
const noProblems = async (page: Page): Promise<void> => { for (const id of ['no_picture', 'empty', 'no_still', 'no_steps', 'outside_steps', 'contrast', 'over_picture']) await expect(page.getByTestId(`design-check-${id}`), id).toHaveCount(0); };

test.use({ actionTimeout: 15_000 });
test('the new parts, built by hand, do for a visitor what the editor shows', async ({ page, browser }) => {
  test.setTimeout(150_000);
  await playMedia(page);
  await page.route('**/installations/*/assets', (route) => route.fulfill({ json: { assets: [1, 2, 3].map((i) => ({ url: `${MEDIA}photo-${i}.webp`, name: `photo-${i}.webp`, sizeBytes: 2500, createdAt: '2026-12-30T00:00:00Z' })) } }));
  await page.route('**/installations/*/video-check', (route) => route.fulfill({ json: { kind: 'video', sizeBytes: 12_951 } }));
  await signIn(page);
  const { id: site, siteKey } = await makeShop(page);
  const pause = (campaign: string) => api(page, `/${site}/popup-campaigns/${campaign}/pause`, 'POST', {});

  // Every new component as it comes out of the library, with nothing filled in: it saves, and visitors still get the pop-up.
  const bare = await build(page, 'Bare', null, async () => { await add(page, 'heading', 'testimonial', 'corner_badge', 'icon', 'carousel', 'button'); });
  await expect(page.getByTestId('design-check-empty')).toBeVisible();
  await expect(page.getByTestId('design-check-no_picture')).toBeVisible();
  await goLive(page);
  const plain = await visit(browser, siteKey, false);
  await expect(plain.getByRole('dialog').getByRole('heading')).toBeVisible();
  await expect(plain.getByRole('dialog').locator('figure, .ms-slides')).toHaveCount(0);
  await expect(plain.getByRole('dialog').getByRole('button', { name: 'Button' })).toBeVisible();
  await pause(bare);

  const full = await build(page, 'Full', null, async () => {
    await add(page, 'close_button', 'corner_badge');
    await write(page, 'prop-corner_badge-text', '%50 indirim');
    await add(page, 'heading', 'carousel');
    for (const [i, name] of ['photo-1.webp', 'photo-2.webp', 'photo-3.webp'].entries()) {
      await add(page, 'image'); // the carousel, and then its last picture, is selected
      await choosePicture(page, 'prop-image-src', name);
      await write(page, 'prop-image-alt', `Kitap ${i + 1}`);
    }
    await page.getByTestId('prop-image-effect').selectOption('duotone');
    await page.getByTestId('prop-image-focusX').click({ position: { x: 10, y: 10 } });
    await keep(page, 'editor-picture');
    await add(page, 'testimonial');
    await write(page, 'prop-testimonial-stars', '4,8');
    await write(page, 'prop-testimonial-quote', 'Siparişim ertesi gün geldi.');
    await write(page, 'prop-testimonial-author', 'Test Müşteri');
    await add(page, 'icon');
    await page.getByTestId('prop-icon-icon-truck').click();
    await write(page, 'prop-icon-text', 'Ücretsiz kargo');
    expect(await page.locator('.ms-canvas .ms-c-icon path').evaluate((line) => line.getBoundingClientRect().width)).toBeGreaterThan(5); // drawn in the editor too
    await add(page, 'button');
    await page.getByTestId('tab-layers').click();
    await page.getByTestId('layer-ROOT').click();
    await choosePicture(page, 'prop-container-mediaPicture', 'photo-1.webp');
    await write(page, 'prop-container-mediaVideo', `${MEDIA}moving.webm`);
    await expect(page.getByText('File checked: 0.1 MB')).toBeVisible();
    await write(page, 'prop-container-mediaVeil', '80');
    // The canvas shows the still picture. The preview plays the video, as the website does.
    await expect(page.locator('.ms-canvas .ms-media img')).toBeVisible();
    await expect(page.locator('.ms-canvas video')).toHaveCount(0);
    await page.getByTestId('toolbar-preview').click();
    const preview = page.frameLocator('[data-testid=preview-frame]').locator('video');
    await expect.poll(() => preview.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true);
    await keep(page, 'preview');
    await page.getByTestId('preview-close').click();
    await page.getByTestId('layer-ROOT').click();
  });
  await noProblems(page);
  await goLive(page);
  for (const phone of [false, true]) {
    const shop = await visit(browser, siteKey, phone);
    const dialog = shop.getByRole('dialog');
    await expect(dialog.getByText('%50 indirim')).toBeVisible();
    await expect(dialog.getByRole('img', { name: '5 yıldız üzerinden 4,8' })).toBeVisible();
    await expect(dialog.getByText('Siparişim ertesi gün geldi.')).toBeVisible();
    await expect(dialog.getByText('Ücretsiz kargo')).toBeVisible();
    await expect.poll(() => dialog.locator('video').evaluate((v: HTMLVideoElement) => !v.paused && v.muted && v.currentTime > 0)).toBe(true);
    await dialog.getByRole('button', { name: 'Hareketi durdur' })[phone ? 'tap' : 'click']();
    await expect.poll(() => dialog.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    for (const n of [2, 3]) {
      await dialog.getByRole('button', { name: 'Sonraki resim' })[phone ? 'tap' : 'click']();
      await expect(dialog.getByText(`Resim ${n} / 3`)).toBeVisible();
      await expect(dialog.getByRole('img', { name: `Kitap ${n}` })).toBeInViewport();
    }
    await keep(shop, phone ? 'shop-phone' : 'shop');
    expect(await shop.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await dialog.getByRole('button', { name: 'Button' }).click();
    await expect(dialog).toBeHidden();
  }
  await pause(full);

  // Steps with a progress above them.
  const steps = await build(page, 'Progress', 'multi_step', async () => {
    await add(page, 'heading', 'button');
    await page.getByTestId('prop-button-action-next_step').click();
    await page.getByTestId('step-strip-add').click();
    await expect(page.locator('[data-testid^=step-strip-tab-]')).toHaveCount(2);
    await add(page, 'step_progress');
    await page.getByTestId('tab-layers').click();
    await page.getByTestId('layer-ROOT').click();
    await page.getByTestId('tab-components').click();
    await add(page, 'text');
  });
  await noProblems(page);
  await goLive(page);
  const shop = await visit(browser, siteKey, true);
  const progress = shop.getByRole('dialog').getByRole('progressbar', { name: 'İlerleme' });
  await expect(progress).toHaveAttribute('aria-valuetext', 'Adım 1 / 2');
  await shop.getByRole('dialog').getByRole('button', { name: 'Button' }).tap();
  await expect(progress).toHaveAttribute('aria-valuetext', 'Adım 2 / 2');
  await expect(shop.getByRole('dialog').getByText('Text', { exact: true })).toBeVisible();
  await pause(steps);
});
