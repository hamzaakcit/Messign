/**
 * Sends real notifications through the real push services to real browsers on this computer (PX-14):
 *
 *   npm run push:real            Chrome (the one installed here) and Firefox (Playwright's build)
 *   npm run push:real chrome
 *
 * Everything else is local: a throwaway browser profile, the test shop of shop.ts, a key made for this run and an invented
 * text. Google and Mozilla see that text encrypted, and an address that ends with the run. Not part of CI: it needs the
 * network. Safari, phones and Windows cannot be driven from here: docs/quality/device-list.md says how to check them.
 */
import { chromium, firefox, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as webpush from 'web-push';
import { accepted, openShop, SITE_KEY, type Shop } from './shop.js';

type BrowserName = 'chrome' | 'firefox';
const CASES = {
  plain: 'a shop without a service worker',
  shop: 'a shop with a service worker of its own',
  moved: 'subscribed before PX-14, then the shop brought its own worker',
} as const;
type Case = keyof typeof CASES;
const LIMIT_MS = 50_000;

const launch = (browser: BrowserName, profile: string): Promise<BrowserContext> => (browser === 'chrome'
  // Playwright switches off what Chrome's push needs.
  ? chromium.launchPersistentContext(profile, { channel: 'chrome', ignoreDefaultArgs: ['--disable-background-networking', '--disable-component-update', '--disable-sync'] })
  : firefox.launchPersistentContext(profile, { firefoxUserPrefs: { 'dom.push.serverURL': 'wss://push.services.mozilla.com/', 'dom.push.connection.enabled': true, 'permissions.default.desktop-notification': 1 } }));

/** The page registers the shop's worker, as every page of such a shop does. Who has the place "/" a moment later? */
const shopWorker = async (page: Page): Promise<void> => {
  const holder = await page.evaluate(async () => {
    await navigator.serviceWorker.register('/shop-worker.js');
    await new Promise((r) => { setTimeout(r, 1000); });
    const root = (await navigator.serviceWorker.getRegistrations()).find((r) => new URL(r.scope).pathname === '/');
    return root?.active?.scriptURL ?? 'nobody';
  });
  if (!holder.endsWith('/shop-worker.js')) throw new Error(`the shop's worker lost its place to ${holder}`);
};

/**
 * A new Chrome profile signs in to Google's push service at its first subscription, and that one can wait for ever, also
 * without Messign on the page. A page later it works. Nobody's own browser is that new, so this is done before the test.
 */
async function warmUp(page: Page, key: string): Promise<void> {
  for (let i = 0; i < 5; i++) {
    const ready = await page.evaluate(async (publicKey) => {
      const registration = await navigator.serviceWorker.register('/messign-push-sw.js', { scope: '/warm-up/' });
      while (!registration.active) await new Promise((r) => { setTimeout(r, 50); });
      const raw = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const done = await Promise.race([
        registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }).then((sub) => sub.unsubscribe(), () => false),
        new Promise<false>((r) => { setTimeout(() => r(false), 4000); }),
      ]);
      if (done) await registration.unregister();
      return done;
    }, key);
    if (ready) return;
    await page.reload();
  }
  throw new Error('Chrome does not reach its push service');
}

/** As the SDK did before PX-14: the file at "/", and the record that a renewal needs. */
const subscribeAsBefore = (page: Page, shop: Shop, siteKey: string): Promise<void> => page.evaluate(async ({ key, renewUrl, site }) => {
  await navigator.serviceWorker.register('/messign-push-sw.js');
  const registration = await navigator.serviceWorker.ready;
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const { endpoint } = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
  const record = { v: 1, renewUrl, siteKey: site, token: 'renew-token', endpoint, checkedAt: Date.now() };
  await (await caches.open('messign-push')).put('/messign-push-record', new Response(JSON.stringify(record)));
}, { key: shop.publicKey, renewUrl: `${shop.api}/api/engage/website/v1/push/renew`, site: siteKey });

async function until<T>(look: () => T | undefined | Promise<T | undefined>, what: string): Promise<T> {
  for (const end = Date.now() + 25_000; Date.now() < end;) {
    const found = await look();
    if (found !== undefined) return found;
    await new Promise((r) => { setTimeout(r, 200); });
  }
  throw new Error(`waited in vain for ${what}`);
}

async function run(browser: BrowserName, name: Case): Promise<string> {
  const shop = await openShop();
  const keys = webpush.generateVAPIDKeys();
  shop.publicKey = keys.publicKey;
  const profile = mkdtempSync(path.join(tmpdir(), 'messign-push-'));
  let context: BrowserContext | undefined;
  try {
    context = await launch(browser, profile);
    const version = context.browser()?.version() ?? '?';
    await context.grantPermissions(['notifications'], { origin: shop.origin }).catch(() => undefined); // Firefox: a setting above
    const page = await context.newPage();
    await page.goto(shop.origin);
    const consent = accepted(shop);
    await page.evaluate(({ key, value }) => { localStorage.setItem(key, value); localStorage.setItem(key.replace(':consent:', ':visitor:'),
      JSON.stringify({ v: 1, state: 'stored', creationId: '11111111-1111-4111-8111-111111111111', visitorToken: `mvi_${'a'.repeat(43)}`, expiresAt: '2099-01-01T00:00:00.000Z' })); }, consent);
    if (browser === 'chrome') await warmUp(page, shop.publicKey);
    if (name === 'moved') await subscribeAsBefore(page, shop, SITE_KEY);
    if (name !== 'plain') await shopWorker(page);
    await page.reload();
    if (name !== 'moved') await page.click('#push');
    const call = await until(() => shop.calls.find((c) => c.path === (name === 'moved' ? '/push/renew' : '/push/subscribe')), 'a subscription');
    // The next page of the shop, which registers its worker again as every page does.
    await page.goto(`${shop.origin}/next`);
    if (name !== 'plain') await shopWorker(page);
    const subscription = call.body.subscription as webpush.PushSubscription;
    const answer = await webpush.sendNotification(subscription, JSON.stringify({ title: 'Messign test', body: 'Deneme bildirimi', url: '/yeni',
      clickEndpoint: `${shop.api}/api/engage/website/v1/push/click`, clickToken: 'test', receipts: true, actions: [{ action: 'a', title: 'Aç', url: '/ac' }] }),
    { vapidDetails: { subject: 'https://www.messign.com', ...keys }, TTL: 60 });
    await until(() => shop.calls.find((c) => c.path === '/push/click' && c.body.event === 'received'), `the notification (${new URL(subscription.endpoint).host} answered ${answer.statusCode})`);
    const shown = await page.evaluate(async () => (await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.getNotifications()))).flat().map((n) => `${n.title} | ${n.body}`));
    if (shown.join() !== 'Messign test | Deneme bildirimi') throw new Error(`shown: ${JSON.stringify(shown)}`);
    return `${version}, by way of ${new URL(subscription.endpoint).host}`;
  } finally {
    await context?.close().catch(() => undefined);
    await shop.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const asked = process.argv[2] as BrowserName | undefined;
  let failed = false;
  // One browser of a kind at a time: two Chromes that start together can wait for each other.
  await Promise.all((asked ? [asked] : ['chrome', 'firefox'] as const).map(async (browser) => {
    for (const name of Object.keys(CASES) as Case[]) {
      const line = await Promise.race([
        run(browser, name).then((how) => `ok      ${browser} ${how}`, (err: unknown) => { failed = true; return `FAILED  ${browser}: ${String(err).slice(0, 300)}`; }),
        new Promise<string>((resolve) => { setTimeout(() => { failed = true; resolve(`FAILED  ${browser}: took too long`); }, LIMIT_MS).unref(); }),
      ]);
      console.log(`${line} — ${CASES[name]}`);
    }
  }));
  process.exit(failed ? 1 : 0);
}
void main();
