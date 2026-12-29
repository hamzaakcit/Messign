import { expect, test, type Page } from '@playwright/test';
import { listPopupTemplates } from '../server/src/engage/website/popupTemplates.js';
import { accepted, openShop, type Shop } from './shop.js';

/** What a visitor does, in every browser and phone size: the consent bar, a form, and notifications next to a shop's own service worker. */
let shop: Shop;
test.beforeEach(async () => { shop = await openShop(); });
test.afterEach(async () => { await shop.close(); });

const accept = (page: Page): Promise<void> => page.addInitScript(({ key, value }) => { localStorage.setItem(key, value); }, accepted(shop));

test('the consent bar fits, takes the answer and does not ask again', async ({ page }) => {
  await page.goto(shop.origin);
  const bar = (): Promise<void> => page.evaluate(() => { (window as unknown as { Messign: (name: string, options: unknown) => void }).Messign('consentBanner', { locale: 'tr' }); });
  await bar();
  const buttons = page.getByRole('button').filter({ hasText: /kabul|reddet/i });
  await expect(buttons.first()).toBeVisible();
  for (const button of await buttons.all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  await buttons.filter({ hasText: /kabul/i }).first().click();
  await expect.poll(() => shop.calls.filter((c) => c.path === '/consent').length).toBe(1);
  await expect(buttons.first()).toBeHidden();
  await page.reload();
  await bar();
  await page.waitForTimeout(1000);
  await expect(buttons.first()).toBeHidden();
});

test('the × of the privacy choices stays inside its window, also after scrolling', async ({ page }, info) => {
  await accept(page);
  await page.goto(shop.origin);
  await page.evaluate(() => { (window as unknown as { Messign: (name: string, options: unknown) => void }).Messign('consentBanner', { locale: 'tr' }); });
  await page.getByRole('button', { name: /gizlilik|tercih/i }).first().click();
  const panel = page.getByRole('dialog');
  const cross = panel.getByRole('button', { name: 'Tercihleri kapat' });
  await expect(panel).toBeInViewport({ ratio: 1 });
  if (process.env.STEPS_SHOT) await page.screenshot({ path: `${process.env.STEPS_SHOT}-choices-${info.project.name}.png` });
  for (const top of [0, 10_000]) {
    await panel.evaluate((el, y) => { el.scrollTop = y; }, top);
    const [window, button] = [(await panel.boundingBox())!, (await cross.boundingBox())!];
    expect(button.width).toBeGreaterThanOrEqual(40);
    expect(button.x + button.width).toBeLessThanOrEqual(window.x + window.width - 4);
    expect(button.y).toBeGreaterThanOrEqual(window.y);
    expect(button.y).toBeLessThan(window.y + 40);
  }
  await cross.click();
  await expect(panel).toBeHidden();
});

test('the privacy choices close by themselves once they are saved', async ({ page }) => {
  await page.goto(shop.origin);
  await page.evaluate(() => { (window as unknown as { Messign: (name: string, options: unknown) => void }).Messign('consentBanner', { locale: 'tr' }); });
  await page.getByRole('button', { name: 'Tercihler' }).click();
  const panel = page.getByRole('dialog');
  await panel.getByRole('checkbox').first().check();
  await panel.getByRole('button', { name: 'Tercihleri kaydet' }).click();
  await expect(panel.getByText('Tercihler kaydedildi.')).toBeInViewport({ ratio: 1 });
  await expect(panel).toBeHidden();
  await expect(page.getByRole('button', { name: 'Gizlilik tercihleri' })).toBeFocused();
  expect(shop.calls.filter((c) => c.path === '/consent')).toHaveLength(1);
});

test('a choice that was allowed can be refused again', async ({ page }) => {
  await page.goto(shop.origin);
  await page.evaluate(() => { (window as unknown as { Messign: (name: string, options: unknown) => void }).Messign('consentBanner', { locale: 'tr' }); });
  await page.getByRole('button', { name: 'Tümünü kabul et' }).click();
  const panel = page.getByRole('dialog');
  const analytics = panel.getByTestId('ms-category-analytics');
  for (const allowed of [false, true, false]) {
    await page.getByRole('button', { name: 'Gizlilik tercihleri' }).click();
    await analytics.setChecked(allowed);
    await panel.getByRole('button', { name: 'Tercihleri kaydet' }).click();
    await expect(panel.getByText('Tercihler kaydedildi.')).toBeVisible();
    await expect(panel).toBeHidden();
    expect([...shop.decisions.values()].map((d) => [d.get('essential'), d.get('analytics'), d.get('website_marketing')]))
      .toEqual([['granted', allowed ? 'granted' : 'withdrawn', 'granted']]);
  }
  await page.getByRole('button', { name: 'Gizlilik tercihleri' }).click();
  await expect(analytics).not.toBeChecked();
});

test('the keyboard reaches everything in the privacy choices, and stays inside', async ({ page, browserName, isMobile }) => {
  test.skip(isMobile, 'a phone has no Tab key');
  await page.goto(shop.origin);
  await page.evaluate(() => { (window as unknown as { Messign: (name: string, options: unknown) => void }).Messign('consentBanner', { locale: 'tr' }); });
  await page.getByRole('button', { name: 'Tercihler' }).click();
  // Safari goes to buttons and boxes only with Option held, unless the visitor changed that setting.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const focused = (): Promise<string> => page.evaluate(() => {
    const el = document.querySelector('[data-messign-consent]')!.shadowRoot!.activeElement;
    return el?.getAttribute('data-testid') ?? el?.className ?? 'outside';
  });
  const seen: string[] = [];
  for (let i = 0; i < 12; i += 1) { await page.keyboard.press(tab); seen.push(await focused()); }
  expect(seen).toContain('ms-category-essential');
  expect(seen).toContain('ms-prefs-save');
  expect(seen).not.toContain('outside');
  expect(seen.filter((name) => name === 'ms-close').length).toBeGreaterThan(1);
  // Backwards from the × comes the last button.
  while (await focused() !== 'ms-close') await page.keyboard.press(tab);
  await page.keyboard.press(`Shift+${tab}`);
  expect(await focused()).toBe('ms-prefs-save');
});

test('a form in a pop-up can be filled in and sent', async ({ page }) => {
  const template = listPopupTemplates({ language: 'tr', now: new Date() }).find((t) => t.id === 'newsletter-signup')!;
  shop.campaign = { format: template.format, document: template.document };
  await accept(page);
  await page.goto(shop.origin);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('ziyaretci@example.com');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Abone ol' }).click();
  await expect.poll(() => shop.calls.filter((c) => c.path.endsWith('/leads')).length).toBe(1);
  expect(JSON.stringify(shop.calls.find((c) => c.path.endsWith('/leads'))!.body)).toContain('ziyaretci@example.com');
});

test('an iPhone visitor reads all the steps to the home screen', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('iphone'), 'only an iPhone needs them');
  const template = listPopupTemplates({ language: 'tr', now: new Date() }).find((t) => JSON.stringify(t.document).includes('enable_push'))!;
  shop.campaign = { format: template.format, document: template.document };
  shop.head = '<meta name="apple-mobile-web-app-capable" content="yes">';
  await accept(page);
  await page.goto(shop.origin);
  const label = /"label":"([^"]+)","action":\{"type":"enable_push"/.exec(JSON.stringify(template.document))?.[1] ?? 'no such button';
  await page.locator('[data-messign-popup]').getByRole('button', { name: label }).click();
  const steps = page.locator('.ms-c-home-screen');
  await expect(steps.locator('li')).toHaveCount(3);
  for (const step of await steps.locator('li').all()) await expect(step).toBeInViewport({ ratio: 1 });
  if (process.env.STEPS_SHOT) await page.screenshot({ path: `${process.env.STEPS_SHOT}-${info.project.name}.png` });
});

/** No push service here (`npm run push:real` uses the real ones): the browser's subscription is played, the rest is real. */
async function playPush(page: Page, answersAfterMs = 0): Promise<void> {
  await page.addInitScript((wait) => {
    const store = 'played-subscription';
    const make = (): unknown => ({ endpoint: 'https://push.example/1', expirationTime: null, options: {}, unsubscribe: async () => true, getKey: () => new ArrayBuffer(16), toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }) });
    const manager = { subscribe: async () => { await new Promise((r) => { setTimeout(r, wait); }); localStorage.setItem(store, '1'); return make(); }, getSubscription: async () => (localStorage.getItem(store) ? make() : null) };
    if (!('PushManager' in window)) Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() { /* played */ } });
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', { configurable: true, get: () => manager });
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted', requestPermission: async () => 'granted' } });
  }, answersAfterMs);
}

test('a pop-up says that it is turning notifications on while the push service is slow', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'an iPhone has them only for a site on its home screen');
  const template = listPopupTemplates({ language: 'tr', now: new Date() }).find((t) => JSON.stringify(t.document).includes('enable_push'))!;
  shop.campaign = { format: template.format, document: template.document };
  await accept(page);
  await playPush(page, 1500);
  await page.goto(shop.origin);
  const label = /"label":"([^"]+)","action":\{"type":"enable_push"/.exec(JSON.stringify(template.document))?.[1] ?? 'no such button';
  const popup = page.locator('[data-messign-popup]');
  await popup.getByRole('button', { name: label }).click();
  const waiting = popup.getByRole('button', { name: 'Açılıyor…' });
  await expect(waiting).toBeVisible();
  await expect(waiting).toHaveAttribute('aria-busy', 'true');
  if (process.env.WAIT_SHOT) await page.screenshot({ path: `${process.env.WAIT_SHOT}-${info.project.name}.png` });
  await expect(popup.getByText('Bildirimler açıldı.')).toBeVisible();
  await expect(waiting).toHaveCount(0);
});

test("notifications leave the shop's own service worker alone", async ({ page, context, browserName }, info) => {
  test.skip(info.project.name.startsWith('iphone'), 'an iPhone has them only for a site on its home screen');
  if (browserName === 'chromium') await context.grantPermissions(['notifications'], { origin: shop.origin });
  await accept(page);
  await playPush(page);
  const places = (): Promise<string[]> => page.evaluate(async () => {
    const reg = await navigator.serviceWorker.register('/shop-worker.js');
    while (!reg.active) await new Promise((r) => { setTimeout(r, 50); });
    await new Promise((r) => { setTimeout(r, 500); });
    return (await navigator.serviceWorker.getRegistrations()).map((r) => `${new URL(r.scope).pathname} ${new URL(r.active?.scriptURL ?? 'none:').pathname}`).sort();
  });
  await page.goto(shop.origin);
  expect(await places()).toEqual(['/ /shop-worker.js']);
  await page.click('#push');
  await expect(page).toHaveTitle('push: subscribed');
  const both = ['/ /shop-worker.js', '/messign-push/ /messign-push-sw.js'];
  expect(await places()).toEqual(both);
  await page.goto(`${shop.origin}/next`);
  expect(await places()).toEqual(both);
});

test('a first visit: whoever accepts analytics is a visitor when they see a pop-up, whoever refuses is not', async ({ page, browser }) => {
  const template = listPopupTemplates({ language: 'tr', now: new Date() }).find((t) => t.id === 'newsletter-signup')!;
  shop.campaign = { format: template.format, document: template.document };
  // The code that Website → Setup gives out, with the consent bar.
  shop.head = '<script>addEventListener("load",()=>{Messign("consentBanner",{locale:"tr"});Messign("page")})</script>';
  const visit = async (p: Page, answer: RegExp): Promise<void> => {
    await p.goto(shop.origin);
    await p.getByRole('button', { name: answer }).first().click();
    await expect.poll(() => shop.calls.filter((c) => c.path === '/consent').length).toBe(1);
    await p.goto(`${shop.origin}/urun`);
    await expect(p.getByRole('dialog')).toBeVisible();
  };
  const events = (): Array<{ visitorToken?: string; events: Array<{ name: string }> }> => shop.calls.filter((c) => c.path === '/events').map((c) => c.body as never);
  await visit(page, /Tümünü kabul et/);
  await expect.poll(() => events().flatMap((b) => b.events.map((e) => e.name)).sort().join()).toBe('page_view,popup_impression');
  expect(events().every((b) => b.visitorToken?.startsWith('mvi_'))).toBe(true);
  expect(shop.calls.filter((c) => c.path === '/visitors').map((c) => Object.keys(c.body).sort())).toEqual([['creationId', 'receiptId']]);

  shop.calls.length = 0;
  const other = await browser.newContext();
  const refusing = await other.newPage();
  await visit(refusing, /reddet/i);
  await refusing.waitForTimeout(3000);
  expect(shop.calls.filter((c) => c.path === '/visitors' || c.path === '/events')).toEqual([]);
  await other.close();
});
