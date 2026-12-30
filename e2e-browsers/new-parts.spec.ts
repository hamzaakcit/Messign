import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { accepted, openShop, type Shop } from './shop.js';

/**
 * The components, picture tools and moving backgrounds of PX-16 (ADR-061) in every browser and phone size, with the real
 * script. `BROWSER_SHOTS=<folder>` keeps pictures.
 */
let shop: Shop;
test.beforeAll(async () => { shop = await openShop(); });
test.afterAll(async () => { await shop.close(); });

type Node = { id: string; type: string; props: Record<string, unknown>; children?: Node[] };
let n = 0;
const part = (type: string, props: Record<string, unknown> = {}, children?: Node[]): Node => ({ id: `${type.replace(/_/g, '-')}-${n += 1}`, type, props, ...(children ? { children } : {}) });
const photo = (i: number, props: Record<string, unknown> = {}): Node => part('image', { src: `/media/photo-${i}.webp`, alt: `Kitap ${i}`, ...props });
const carousel = (): Node => part('carousel', { height: 180, borderRadius: 8 }, [photo(1), photo(2, { zoom: 150, focusX: 20 }), photo(3, { effect: 'duotone' })]);
const button = (label = 'Alışverişe başla', action: Record<string, unknown> = { type: 'close' }): Node => part('button', { label, action });
const heading = (text = 'Hafta sonu fırsatı'): Node => part('heading', { text, level: 2 });

async function visit(page: Page, children: Node[], options: { format?: string; root?: Record<string, unknown> } = {}): Promise<Locator> {
  shop.media.length = 0;
  shop.campaign = { format: options.format ?? 'centered_modal', document: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: options.root ?? {}, children } } };
  await page.addInitScript(({ key, value }) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem(key, value); }, accepted(shop));
  await page.goto(shop.origin);
  const box = page.locator('[data-messign-popup]');
  const dialog = box.getByRole('dialog').or(box.getByRole('region')).first();
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(300);
  return dialog;
}
async function keep(page: Page, name: string): Promise<void> {
  const shots = process.env.BROWSER_SHOTS;
  if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${test.info().project.name}-${name}.png`) }); }
}
/** Nothing sticks out of the pop-up, and the page does not move sideways. */
async function fits(dialog: Locator): Promise<void> {
  expect(await dialog.evaluate((box) => {
    const outer = box.getBoundingClientRect();
    const out: string[] = [];
    if (outer.left < -1 || outer.right > innerWidth + 1 || outer.top < -1 || outer.bottom > innerHeight + 1) out.push('off the screen');
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page can be moved sideways');
    if (box.scrollWidth > box.clientWidth + 1) out.push('the pop-up can be moved sideways');
    for (const el of box.querySelectorAll('button')) { const r = el.getBoundingClientRect(); if (r.width && (r.width < 24 || r.height < 24)) out.push(`hard to hit: ${el.className}`); }
    return out;
  })).toEqual([]);
}
/** The one picture of the carousel that can be seen. */
const inView = (dialog: Locator): Promise<string[]> => dialog.locator('.ms-slides').evaluate((track) => {
  const outer = track.getBoundingClientRect();
  return Array.from(track.querySelectorAll('img')).filter((img) => { const r = img.closest('.ms-slides > *')!.getBoundingClientRect(); return r.left > outer.left - 2 && r.right < outer.right + 2; }).map((img) => img.alt);
});

test('all new components together', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const dialog = await visit(page, [
    part('close_button'), part('corner_badge', { text: '%50 indirim' }), heading(), carousel(),
    part('testimonial', { stars: 4.5, quote: 'Siparişim ertesi gün geldi, paketleme çok özenliydi.', author: 'Test Müşteri', source: 'Örnek' }),
    part('icon', { icon: 'truck', text: '500 TL üzeri ücretsiz kargo', iconColor: '#0a7d4f' }), button('Alışverişe başla', { type: 'open_url', url: 'https://shop.example' }),
  ]);
  await expect(dialog.getByRole('img', { name: '5 yıldız üzerinden 4,5' })).toBeVisible();
  await expect(dialog.getByText('%50 indirim')).toBeVisible();
  await expect(dialog.locator('.ms-c-icon svg')).toBeVisible();
  // The close button and the badge do not cover each other.
  const [badge, close] = await Promise.all([dialog.locator('.ms-c-corner_badge').boundingBox(), dialog.locator('.ms-close').boundingBox()]);
  expect(badge!.x + badge!.width).toBeLessThanOrEqual(close!.x + 1);
  await fits(dialog);
  await keep(page, 'all');
  expect(errors).toEqual([]);
});

test('the carousel is moved by the buttons, the keyboard and a finger, and not by itself', async ({ page, isMobile, browserName }) => {
  const dialog = await visit(page, [heading(), carousel(), button()]);
  const count = dialog.locator('.ms-count');
  await expect(count).toHaveText('Resim 1 / 3');
  expect(await inView(dialog)).toEqual(['Kitap 1']);
  await dialog.getByRole('button', { name: 'Sonraki resim' }).click();
  await expect(count).toHaveText('Resim 2 / 3');
  await expect.poll(() => inView(dialog)).toEqual(['Kitap 2']);
  await keep(page, 'carousel-2');
  await dialog.getByRole('group', { name: 'Resimler' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(count).toHaveText('Resim 3 / 3');
  await expect.poll(() => inView(dialog)).toEqual(['Kitap 3']);
  await keep(page, 'carousel-3');
  await page.keyboard.press('ArrowLeft');
  await expect(count).toHaveText('Resim 2 / 3');
  if (isMobile && browserName === 'chromium') { // only Chromium lets a test move a finger over the screen
    const box = (await dialog.locator('.ms-slides').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.synthesizeScrollGesture', { x: box.x + box.width / 2, y: box.y + 90, xDistance: Math.round(box.width * 0.7), speed: 1200 });
    await expect(count).toHaveText('Resim 1 / 3');
    await expect.poll(() => inView(dialog)).toEqual(['Kitap 1']);
  }
  const before = await count.textContent();
  await page.waitForTimeout(2_500);
  expect(await count.textContent()).toBe(before);
});

test('every new button can be reached with the Tab key, and Tab stays in the pop-up', async ({ page, isMobile, browserName }) => {
  test.skip(isMobile || browserName === 'webkit', 'Safari moves to buttons with Tab only when the person switched that on');
  const dialog = await visit(page, [heading(), carousel(), button()], { root: { mediaPicture: '/media/photo-1.webp', mediaVideo: '/media/moving.webm' } });
  await expect(dialog.getByRole('button', { name: 'Hareketi durdur' })).toBeVisible();
  const seen: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press('Tab');
    seen.push(await page.evaluate(() => { const el = document.querySelector('[data-messign-popup]')!.shadowRoot!.activeElement; return el ? el.getAttribute('aria-label') ?? el.textContent ?? '' : 'outside'; }));
  }
  for (const name of ['Resimler', 'Önceki resim', 'Sonraki resim', 'Alışverişe başla', 'Hareketi durdur']) expect(seen.join(' | ')).toContain(name);
  expect(seen).not.toContain('outside');
});

test('step progress', async ({ page }) => {
  const step = (action: string, title: string): Node => part('step', { title }, [heading(title), button('Devam', { type: action })]);
  const dialog = await visit(page, [part('step_progress'), step('next_step', 'Birinci'), step('next_step', 'İkinci'), step('close', 'Üçüncü')], { format: 'multi_step' });
  const progress = dialog.getByRole('progressbar', { name: 'İlerleme' });
  await expect(progress).toHaveAttribute('aria-valuetext', 'Adım 1 / 3');
  await dialog.getByRole('button', { name: 'Devam' }).click();
  await expect(progress).toHaveAttribute('aria-valuetext', 'Adım 2 / 3');
  await expect(dialog.getByText('İkinci')).toBeVisible();
  await fits(dialog);
  await keep(page, 'steps');
});

for (const format of ['centered_modal', 'fullscreen_overlay', 'multi_step', 'slide_in', 'floating_notification', 'embedded_form', 'top_announcement_bar'] as const) {
  test(`a video behind the content: ${format}`, async ({ page }) => {
    const content = [part('corner_badge', { text: 'Yeni' }), heading(), part('text', { text: 'Bugün başlıyor.' }), button()];
    const dialog = await visit(page, format === 'multi_step' ? [part('step', {}, content), part('step', {}, [heading()])] : content, { format, root: { background: '#14213d', mediaPicture: '/media/photo-1.webp', mediaVideo: '/media/moving.webm', mediaVeil: 50 } });
    if (format === 'embedded_form') await dialog.scrollIntoViewIfNeeded();
    if (format === 'top_announcement_bar') { await keep(page, format); expect(shop.media).toEqual([]); await fits(dialog); return; }
    const video = dialog.locator('video');
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => [v.paused, v.muted, v.currentTime > 0, v.readyState, v.networkState, v.error?.code])).toEqual([false, true, true, 4, 1, undefined]);
    await expect(video).toBeVisible();
    await keep(page, format);
    // It is as large as the pop-up, and the words lie above it.
    const [outer, layer] = await Promise.all([dialog.boundingBox(), dialog.locator('.ms-media').boundingBox()]);
    expect(Math.abs(outer!.width - layer!.width)).toBeLessThanOrEqual(3);
    expect(Math.abs(outer!.height - layer!.height)).toBeLessThanOrEqual(3);
    expect(await dialog.locator('h2').evaluate((h) => { const r = h.getBoundingClientRect(); return (h.getRootNode() as ShadowRoot).elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === h; })).toBe(true);
    if (format !== 'embedded_form') await fits(dialog);
    const [stop, main] = await Promise.all([dialog.locator('.ms-pause').boundingBox(), dialog.locator('.ms-c-button').boundingBox()]);
    expect(stop!.y >= main!.y + main!.height - 1 || stop!.x >= main!.x + main!.width - 1).toBe(true); // it covers no button
    await dialog.getByRole('button', { name: 'Hareketi durdur' }).click();
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    await expect(dialog.getByRole('button', { name: 'Hareketi başlat' })).toBeVisible();
  });
}

test('a GIF can be taken away, and the picture is under it', async ({ page }) => {
  const dialog = await visit(page, [heading(), button()], { root: { mediaPicture: '/media/photo-1.webp', mediaVideo: '/media/moving.gif' } });
  const gif = dialog.locator('.ms-media img').nth(1);
  await expect(gif).toBeVisible();
  await dialog.getByRole('button', { name: 'Hareketi durdur' }).click();
  await expect(gif).toBeHidden();
  await expect(dialog.locator('.ms-media img').first()).toBeVisible();
});

test('a visitor who wants less motion gets the picture, and the video is never downloaded', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const video of ['/media/moving.webm', '/media/moving.gif']) {
    const dialog = await visit(page, [heading(), button()], { root: { mediaPicture: '/media/photo-1.webp', mediaVideo: video } });
    await page.waitForTimeout(500);
    expect(shop.media).toEqual(['photo-1.webp']);
    await expect(dialog.getByRole('button', { name: 'Hareketi durdur' })).toHaveCount(0);
  }
});

test('the picture stays when the video is refused or missing', async ({ page }) => {
  const missing = await visit(page, [heading(), button()], { root: { mediaPicture: '/media/photo-1.webp', mediaVideo: '/media/no-such-file.webm' } });
  await expect(missing.locator('video')).toHaveCount(0);
  await expect(missing.locator('.ms-media img')).toBeVisible();
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('refused', 'NotAllowedError')); });
  const refused = await visit(page, [heading(), button()], { root: { mediaPicture: '/media/photo-1.webp', mediaVideo: '/media/moving.webm' } });
  await expect(refused.locator('video')).toHaveCount(0);
  await expect(refused.locator('.ms-media img')).toBeVisible();
  await expect(refused.getByRole('button', { name: 'Hareketi durdur' })).toHaveCount(0);
});

test('a tall design scrolls, and the video reaches to its end', async ({ page }) => {
  const dialog = await visit(page, [heading(), ...Array.from({ length: 20 }, () => part('text', { text: 'Uzun bir açıklama satırı, ekrana sığmaz. '.repeat(4).trim() })), button()], { root: { background: '#ffffff', mediaPicture: '/media/photo-2.webp' } });
  const [scroll, layer] = await dialog.evaluate((box) => [box.scrollHeight, box.querySelector<HTMLElement>('.ms-media')!.offsetHeight]);
  expect(Math.abs(scroll! - layer!)).toBeLessThanOrEqual(3);
  await keep(page, 'tall');
});

test('picture tools', async ({ page }) => {
  const dialog = await visit(page, [
    part('columns', { count: 2, stackOnPhone: false }, [photo(1), photo(1, { shape: 'square', focusX: 35 }), photo(1, { shape: 'square', zoom: 200, focusX: 35, focusY: 30 }), photo(1, { shape: 'square', effect: 'duotone' })]),
    photo(2, { height: 120, effect: 'gradient', effectColor: '#14213d', effectStrength: 90 }), photo(2, { effect: 'gradient', effectColor: '#ff0000', effectColorEnd: '#0000ff', effectStrength: 40 }), button(),
  ]);
  const boxes = await dialog.locator('.ms-c-image').evaluateAll((all) => all.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  for (const [w, h] of boxes.slice(1, 4)) expect(Math.abs(w! - h!)).toBeLessThanOrEqual(1);
  expect(boxes[4]![1]).toBe(120);
  expect(boxes[5]![1]).toBeGreaterThan(100); // no height was chosen: as high as the picture itself
  expect(new Set(shop.media)).toEqual(new Set(['photo-1.webp', 'photo-2.webp'])); // the same files, nothing new
  await fits(dialog);
  await keep(page, 'pictures');
});
