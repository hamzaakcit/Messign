import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';

/**
 * Website push subscriptions (Phase 7b), against the actual built bundle via jsdom — same approach as
 * tracking.test.ts and loader.test.ts. navigator.serviceWorker, window.Notification and window.PushManager
 * are stubbed; the server's push endpoints are faked the same way /events already is.
 */

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sdkDir = path.join(repo, 'client', 'public', 'sdk', 'v1');
const SECRET = `Qz7_${'0'.repeat(28)}`;
const SITE = `msk_abcdefgh_${SECRET}`;
const ORIGIN = 'https://shop.example.com';
const CONSENT_KEY = `msdk:v1:consent:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const VISITOR_KEY = `msdk:v1:visitor:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const POLICY = '/api/engage/website/v1/consent/policy';
const RESOLVE = '/api/engage/website/v1/resolve';
const PUSH_CONFIG = '/api/engage/website/v1/push/config';
const PUSH_SUBSCRIBE = '/api/engage/website/v1/push/subscribe';
const PUSH_UNSUBSCRIBE = '/api/engage/website/v1/push/unsubscribe';
const PUSH_STATUS = '/api/engage/website/v1/push/status';
const PUSH_SW_PATH = '/messign-push-sw.js';
const CLIENT = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const RECEIPT = '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const EXPIRES = '2099-01-01T00:00:00.000Z';
const TEXT = 'Subscribe to notifications from this shop.';
const VAPID_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa40HI0DLLuxxTx4ywHEzOazZVutdQAXAmLnGiyMk5Y9iuQT3zaCGI2P_yO8Yc';

const LIVE = { installationId: '11111111-1111-4111-8111-111111111111', environment: 'production', mode: 'live', audience: 'live' };
const BROWSER = `mbt_${'B'.repeat(43)}`;

interface Call { url: string; init: RequestInit }
interface Probes { register: number; permission: number; subscribe: number; unsubscribe: number }
interface Page { window: DOMWindow; calls: Call[]; probes: Probes }

function built(): { loader: string; runtime: string } {
  const loader = fs.readFileSync(path.join(sdkDir, 'loader.js'), 'utf8');
  const runtimeName = fs.readdirSync(sdkDir).find((name) => /^messign\.[a-f0-9]+\.js$/.test(name));
  if (!runtimeName) throw new Error('production runtime was not built');
  return { loader, runtime: fs.readFileSync(path.join(sdkDir, runtimeName), 'utf8') };
}

function json(status: number, body: unknown): Response {
  return {
    status,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function policy(version = 1): Record<string, unknown> {
  return { version, categories: ['essential', 'analytics', 'personalization', 'website_marketing'], textHash: 'ab'.repeat(32), policyText: TEXT };
}

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}

function pathOf(call: Call): string {
  return new URL(call.url).pathname;
}

function bodyOf(call: Call): Record<string, unknown> {
  return JSON.parse(String(call.init.body)) as Record<string, unknown>;
}

/** A fake PushSubscription. `endpoint` defaults to a real push-service host so the server's own SSRF check
 * (mirrored only server-side, not tested here) is never the reason a test would fail. */
function fakeSubscription(endpoint = 'https://fcm.googleapis.com/fcm/send/abc123'): Record<string, unknown> {
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: 'p256dh-value', auth: 'auth-value' } }),
    unsubscribe: async () => true,
  };
}

interface OpenOptions {
  handler: (call: Call) => Response | Promise<Response>;
  permission?: 'default' | 'granted' | 'denied';
  existingSubscription?: Record<string, unknown> | null;
  subscribeResult?: Record<string, unknown>;
  registerThrows?: boolean;
  /** Where the subscription of an earlier visit is: in our own scope (default), at "/" as before PX-14, or at "/" under the shop's worker. */
  place?: 'own' | 'old' | 'shop';
  noServiceWorker?: boolean;
  noNotification?: boolean;
  hash?: string;
  /** What the browser answers when the visitor is asked. Default: `permission`, or 'granted'. */
  answer?: 'default' | 'granted' | 'denied';
  /** As Safari on an iPhone: a question that comes later than the press is not shown, and the page hears "denied". */
  onlyInPress?: boolean;
  /** The file is registered from an earlier visit, with or without a subscription. */
  registered?: boolean;
  /** Cache Storage: what survives from one page to the next. */
  cache?: Map<string, string>;
  userAgent?: string;
}

function open(options: OpenOptions): Page {
  const { loader, runtime } = built();
  const calls: Call[] = [];
  const probes: Probes = { register: 0, permission: 0, subscribe: 0, unsubscribe: 0 };
  const cache = options.cache ?? new Map<string, string>();
  const subscribeResult = options.subscribeResult ?? fakeSubscription();
  let currentSubscription: Record<string, unknown> | null = options.existingSubscription ?? null;

  const pushManager = {
    getSubscription: async () => currentSubscription,
    subscribe: async () => {
      probes.subscribe += 1;
      currentSubscription = subscribeResult;
      return subscribeResult;
    },
  };
  if (currentSubscription) currentSubscription.unsubscribe = async () => { probes.unsubscribe += 1; currentSubscription = null; return true; };
  const root = `${ORIGIN}/`;
  const at = (scope: string, file: string) => ({ scope, active: { scriptURL: `${ORIGIN}${file}`, state: 'activated' }, pushManager });
  // The shop's own registration has its own subscriptions: the one of ours that was caught there, and none after it is ended.
  const shops = { ...at(root, '/shop-worker.js'), pushManager: { ...pushManager, getSubscription: async () => (probes.unsubscribe ? null : currentSubscription) } };
  const earlier = options.place === 'old' ? at(root, PUSH_SW_PATH) : options.place === 'shop' ? shops : at(`${root}messign-push/`, PUSH_SW_PATH);
  let own: ReturnType<typeof at> | undefined;

  const dom = new JSDOM(`<!DOCTYPE html><body><script data-site-key="${SITE}">__LOADER__</script></body>`.split('__LOADER__').join(loader), {
    url: `${ORIGIN}/products/shoe${options.hash ?? ''}`,
    runScripts: 'dangerously',
    beforeParse(window) {
      window.setTimeout = globalThis.setTimeout.bind(globalThis);
      window.clearTimeout = globalThis.clearTimeout.bind(globalThis);
      const cryptoHost = window as unknown as { crypto?: { randomUUID?: () => string } };
      if (typeof cryptoHost.crypto?.randomUUID !== 'function') {
        Object.defineProperty(window, 'crypto', { configurable: true, value: globalThis.crypto });
      }
      window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const call = { url: String(input), init: init ?? {} };
        calls.push(call);
        return options.handler(call);
      }) as typeof fetch;

      Object.assign(window, {
        Response: globalThis.Response,
        caches: {
          match: async (key: string) => (cache.has(key) ? new globalThis.Response(cache.get(key)) : undefined),
          open: async () => ({ put: async (key: string, value: Response) => { cache.set(key, await value.text()); } }),
          delete: async () => { cache.clear(); return true; },
        },
      });
      if (options.userAgent) Object.defineProperty(window.navigator, 'userAgent', { configurable: true, value: options.userAgent });

      if (!options.noServiceWorker) {
        Object.defineProperty(window.navigator, 'serviceWorker', {
          configurable: true,
          value: {
            register: (url: string, { scope }: { scope: string }) => {
              probes.register += 1;
              if (options.registerThrows) return Promise.reject(new Error('register failed'));
              if (url !== PUSH_SW_PATH) throw new Error(`unexpected service worker path ${url}`);
              if (scope !== '/messign-push/') throw new Error(`the file would take the place of the shop's own worker: ${scope}`);
              own = at(`${root}messign-push/`, PUSH_SW_PATH);
              return Promise.resolve(own);
            },
            getRegistration: () => Promise.resolve(own ?? (currentSubscription || options.place || options.registered ? earlier : undefined)),
          },
        });
      }
      if (!options.noNotification) {
        const notification = {
          permission: options.permission ?? 'default',
          requestPermission: () => {
            if (options.onlyInPress && !press.on) return Promise.resolve('denied');
            probes.permission += 1;
            notification.permission = options.answer ?? options.permission ?? 'granted';
            return Promise.resolve(notification.permission);
          },
        };
        Object.defineProperty(window, 'Notification', { configurable: true, value: notification });
      }
      Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() { /* stub */ } });

      const original = window.Element.prototype.appendChild;
      window.Element.prototype.appendChild = function append<T extends Node>(this: Element, node: T): T {
        if (isElement(node) && node.getAttribute('data-messign-runtime') === '1') {
          node.removeAttribute('src');
          const result = original.call(this, node) as T;
          const inline = window.document.createElement('script');
          inline.textContent = runtime;
          original.call(window.document.body, inline);
          return result;
        }
        return original.call(this, node) as T;
      };
    },
  });
  return { window: dom.window, calls, probes };
}

function messign(window: DOMWindow): (...args: unknown[]) => void {
  return (window as unknown as { Messign: (...args: unknown[]) => void }).Messign;
}

async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 100; i += 1) {
    await new Promise((resolve) => { setTimeout(resolve, 25); });
    if (ready()) return;
  }
  throw new Error('timed out waiting for the condition');
}

function grantConsent(page: Page, decisions: Record<string, string> = { essential: 'granted', website_marketing: 'granted' }): void {
  page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify({
    v: 1, clientConsentId: CLIENT, policyVersion: 1, decisions, pending: null, receiptId: RECEIPT, recordedAt: EXPIRES, previous: null,
  }));
}

function storeVisitor(page: Page, token = `mvi_${'a'.repeat(43)}`): void {
  page.window.localStorage.setItem(VISITOR_KEY, JSON.stringify({
    v: 1, state: 'stored', creationId: '11111111-1111-4111-8111-111111111111', visitorToken: token, expiresAt: EXPIRES,
  }));
}

/** Whether a press is going on: for `onlyInPress`. */
const press = { on: false };
function pushSubscribe(page: Page): Promise<unknown> {
  return new Promise((resolve) => {
    press.on = true;
    messign(page.window)('pushSubscribe', { onResult: resolve });
    press.on = false;
  });
}
function pushUnsubscribe(page: Page): Promise<unknown> {
  return new Promise((resolve) => {
    messign(page.window)('pushUnsubscribe', { onResult: resolve });
  });
}
function pushStatus(page: Page): Promise<unknown> {
  return new Promise((resolve) => {
    messign(page.window)('pushStatus', { onResult: resolve });
  });
}

function defaultHandler(call: Call): Response {
  const p = pathOf(call);
  if (p === RESOLVE) return json(200, LIVE);
  if (p === POLICY) return json(200, policy());
  if (p === PUSH_CONFIG) return json(200, { publicKey: VAPID_KEY });
  if (p === PUSH_SUBSCRIBE) return json(200, { subscriptionId: '22222222-2222-4222-8222-222222222222', status: 'active' });
  if (p === PUSH_UNSUBSCRIBE) return json(200, { status: 'revoked' });
  if (p === PUSH_STATUS) return json(200, { eligible: true, subscribed: true });
  throw new Error(`unexpected request ${call.url}`);
}

async function boot(page: Page): Promise<void> {
  messign(page.window)('init', { siteKey: SITE });
  await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
}

describe('website push (Messign pushSubscribe/pushUnsubscribe/pushStatus)', () => {
  it('never registers a service worker or requests permission merely from init — only an explicit pushSubscribe does that', async () => {
    const page = open({ handler: defaultHandler });
    await boot(page);
    messign(page.window)('visitor');
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(page.probes).toMatchObject({ register: 0, permission: 0 });
  });

  it('subscribes end to end: fetches the VAPID key, subscribes, and posts to the server with the current consent and visitor', async () => {
    const page = open({ handler: defaultHandler });
    grantConsent(page);
    storeVisitor(page);
    await boot(page);
    const result = await pushSubscribe(page);
    expect(result).toBe('subscribed');
    expect(page.probes).toMatchObject({ register: 1, permission: 1 });
    const post = page.calls.find((call) => pathOf(call) === PUSH_SUBSCRIBE)!;
    const body = bodyOf(post);
    expect(body.clientConsentId).toBe(CLIENT);
    expect(body.policyVersion).toBe(1);
    expect(body.visitorToken).toBe(`mvi_${'a'.repeat(43)}`);
    expect(body.subscription).toEqual({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: 'p256dh-value', auth: 'auth-value' } });
    expect((post.init.headers as Record<string, string>)['X-Site-Key']).toBe(SITE);
    expect(post.init.headers).not.toHaveProperty('X-Test-Browser');
  });

  it('tells the browser\'s time zone only to a server that takes one: an older server refuses the whole request', async () => {
    const zones = await Promise.all([true, undefined].map(async (timeZone) => {
      const page = open({ handler: (call) => (pathOf(call) === PUSH_CONFIG ? json(200, { publicKey: VAPID_KEY, timeZone }) : defaultHandler(call)) });
      grantConsent(page);
      storeVisitor(page);
      await boot(page);
      expect(await pushSubscribe(page)).toBe('subscribed');
      return bodyOf(page.calls.find((call) => pathOf(call) === PUSH_SUBSCRIBE)!);
    }));
    expect(zones[0]!.timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(zones[1]).not.toHaveProperty('timeZone');
  });

  it('on a site in test mode, stops before the permission prompt unless this is a test browser', async () => {
    const inTest = (audience: string) => (call: Call): Response =>
      (pathOf(call) === RESOLVE ? json(200, { ...LIVE, mode: 'test', audience }) : defaultHandler(call));
    const start = async (audience: string, hash?: string): Promise<Page> => {
      const page = open({ handler: inTest(audience), hash });
      grantConsent(page);
      storeVisitor(page);
      await boot(page);
      await new Promise((resolve) => { setTimeout(resolve, 50); }); // the resolve answer has been read
      return page;
    };
    const stranger = await start('none');
    expect(await pushSubscribe(stranger)).toBe('test_mode');
    expect(stranger.probes).toMatchObject({ register: 0, permission: 0 });

    const tester = await start('test', `#messign_test_browser=${BROWSER}`);
    expect(await pushSubscribe(tester)).toBe('subscribed');
    for (const p of [PUSH_CONFIG, PUSH_SUBSCRIBE]) {
      expect((tester.calls.find((call) => pathOf(call) === p)!.init.headers as Record<string, string>)['X-Test-Browser']).toBe(BROWSER);
    }
  });

  it('does not request permission again, and does not re-call pushManager.subscribe, when already subscribed', async () => {
    const page = open({ handler: defaultHandler, permission: 'granted', existingSubscription: fakeSubscription() });
    grantConsent(page);
    storeVisitor(page);
    await boot(page);
    const result = await pushSubscribe(page);
    expect(result).toBe('subscribed');
    expect(page.probes.permission).toBe(0); // already granted
    expect(page.calls.some((call) => pathOf(call) === PUSH_CONFIG)).toBe(false); // getSubscription found one; config/subscribe() never needed
  });

  it('refuses to subscribe without marketing consent, and never touches the service worker', async () => {
    const page = open({ handler: defaultHandler });
    grantConsent(page, { essential: 'granted' }); // no website_marketing
    storeVisitor(page);
    await boot(page);
    const result = await pushSubscribe(page);
    expect(result).toBe('consent_required');
    expect(page.probes).toMatchObject({ register: 0, permission: 0 });
  });

  const TOKEN = `mvi_${'c'.repeat(43)}`;
  const issuing = (call: Call): Response => (pathOf(call).endsWith('/visitors')
    ? json(201, { visitorToken: TOKEN, expiresAt: EXPIRES, creationId: bodyOf(call).creationId }) : defaultHandler(call));

  it('asks inside the press, before any request: later, an iPhone shows no question', async () => {
    const page = open({ handler: issuing, onlyInPress: true });
    grantConsent(page);
    await boot(page);
    expect(await pushSubscribe(page)).toBe('subscribed'); // at the first press of a new visitor
    expect(page.probes.permission).toBe(1);
    expect(bodyOf(page.calls.find((call) => pathOf(call) === PUSH_SUBSCRIBE)!).visitorToken).toBe(TOKEN);
  });

  it('does not let the waits add up after the yes: the key and the worker do not wait for the visitor', async () => {
    let answer = (): void => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    const page = open({ handler: (call) => (pathOf(call).endsWith('/visitors') ? held.then(() => issuing(call)) : defaultHandler(call)) });
    grantConsent(page);
    await boot(page);
    const result = pushSubscribe(page);
    await until(() => page.probes.register === 1 && page.calls.some((call) => pathOf(call) === PUSH_CONFIG));
    expect(page.probes.subscribe).toBe(0);
    answer();
    expect(await result).toBe('subscribed');
    expect(page.calls.filter((call) => pathOf(call) === PUSH_CONFIG)).toHaveLength(1);
    // It arrives also when the visitor leaves at that moment.
    expect(page.calls.find((call) => pathOf(call) === PUSH_SUBSCRIBE)!.init.keepalive).toBe(true);
  });

  it.each(['denied', 'default'] as const)('creates no visitor for who does not allow notifications (%s)', async (answer) => {
    const page = open({ handler: issuing, answer });
    grantConsent(page);
    await boot(page);
    expect(await pushSubscribe(page)).toBe('permission_denied');
    expect(page.calls.some((call) => pathOf(call).endsWith('/visitors'))).toBe(false);
  });

  it('tells a question that was never shown from a refusal: the browser still says "default"', async () => {
    const page = open({ handler: (call) => (pathOf(call).endsWith('/events') ? json(200, { results: [] }) : defaultHandler(call)), onlyInPress: true });
    grantConsent(page, { essential: 'granted', website_marketing: 'granted', analytics: 'granted' });
    storeVisitor(page);
    await boot(page);
    await new Promise((resolve) => { messign(page.window)('pushSubscribe', { onResult: resolve }); }); // not in a press
    page.window.document.defaultView!.dispatchEvent(new page.window.Event('pagehide'));
    await until(() => page.calls.some((call) => pathOf(call).endsWith('/events')));
    const events = bodyOf(page.calls.find((call) => pathOf(call).endsWith('/events'))!).events as Array<{ name: string; properties: { step?: string } }>;
    expect(events.find((e) => e.name === 'push_opt_in')?.properties.step).toBe('unanswered');
  });

  it('does not ask when the browser holds that no visitor can be created', async () => {
    const page = open({ handler: defaultHandler });
    grantConsent(page);
    page.window.localStorage.setItem(VISITOR_KEY, JSON.stringify({ v: 1, state: 'blocked' }));
    await boot(page);
    expect(await pushSubscribe(page)).toBe('visitor_required');
    expect(page.probes).toMatchObject({ register: 0, permission: 0 });
  });

  it('says so when the server creates no visitor after the question; the next press needs no question', async () => {
    let issue = false;
    const page = open({ handler: (call) => (issue ? issuing(call) : defaultHandler(call)) });
    grantConsent(page);
    await boot(page);
    expect(await pushSubscribe(page)).toBe('visitor_required');
    expect(page.probes).toMatchObject({ subscribe: 0, permission: 1 });
    issue = true;
    expect(await pushSubscribe(page)).toBe('subscribed');
    expect(page.probes.permission).toBe(1);
  });

  it('reports permission_denied without ever calling the server', async () => {
    const page = open({ handler: defaultHandler, permission: 'denied' });
    grantConsent(page);
    storeVisitor(page);
    await boot(page);
    const result = await pushSubscribe(page);
    expect(result).toBe('permission_denied');
    expect(page.calls.some((call) => pathOf(call) === PUSH_SUBSCRIBE)).toBe(false);
  });

  it('reports unsupported when there is no serviceWorker or Notification at all', async () => {
    const page = open({ handler: defaultHandler, noServiceWorker: true, noNotification: true });
    grantConsent(page);
    storeVisitor(page);
    await boot(page);
    const result = await pushSubscribe(page);
    expect(result).toBe('unsupported');
  });

  it('reports an error outcome, never an unhandled rejection, when registration throws', async () => {
    const page = open({ handler: defaultHandler, registerThrows: true });
    grantConsent(page);
    storeVisitor(page);
    await boot(page);
    const result = await pushSubscribe(page);
    expect(result).toBe('error');
  });

  it('unsubscribes: calls the browser, then tells the server with the visitor token and endpoint', async () => {
    const sub = fakeSubscription();
    const page = open({ handler: defaultHandler, permission: 'granted', existingSubscription: sub });
    storeVisitor(page);
    await boot(page);
    const result = await pushUnsubscribe(page);
    expect(result).toBe('unsubscribed');
    const post = page.calls.find((call) => pathOf(call) === PUSH_UNSUBSCRIBE)!;
    expect(bodyOf(post)).toEqual({ visitorToken: `mvi_${'a'.repeat(43)}`, endpoint: 'https://fcm.googleapis.com/fcm/send/abc123' });
  });

  it('reports not_subscribed when there is nothing to unsubscribe from', async () => {
    const page = open({ handler: defaultHandler, permission: 'granted', existingSubscription: null });
    await boot(page);
    const result = await pushUnsubscribe(page);
    expect(result).toBe('not_subscribed');
    expect(page.calls.some((call) => pathOf(call) === PUSH_UNSUBSCRIBE)).toBe(false);
  });

  it('reports eligible and subscribed from the server when both a subscription and consent exist', async () => {
    const page = open({ handler: defaultHandler, permission: 'granted', existingSubscription: fakeSubscription() });
    grantConsent(page);
    storeVisitor(page);
    await boot(page);
    const result = await pushStatus(page);
    expect(result).toEqual({ supported: 'supported', permission: 'granted', subscribed: true, eligible: true });
  });

  it('reports not subscribed and not eligible with no permission yet, without calling the server', async () => {
    const page = open({ handler: defaultHandler, permission: 'default' });
    await boot(page);
    const result = await pushStatus(page);
    expect(result).toEqual({ supported: 'supported', permission: 'default', subscribed: false, eligible: false });
    expect(page.calls.some((call) => pathOf(call) === PUSH_STATUS)).toBe(false);
  });
});

describe('keeping a subscription alive (PX-08, ADR-048)', () => {
  const RENEW = '/api/engage/website/v1/push/renew';
  const EVENTS = '/api/engage/website/v1/events';
  const KEY = '/messign-push-record';
  const OLD = 'https://fcm.googleapis.com/fcm/send/abc123';
  const NEW = 'https://fcm.googleapis.com/fcm/send/new456';
  const DAY = 86_400_000;
  const record = (over: Record<string, unknown> = {}) => new Map([[KEY, JSON.stringify({
    v: 1, renewUrl: `https://server-production-7283.up.railway.app${RENEW}`, siteKey: SITE, token: 'tok', endpoint: OLD, checkedAt: Date.now(), ...over })]]);
  const kept = (cache: Map<string, string>) => (cache.has(KEY) ? JSON.parse(cache.get(KEY)!) as Record<string, unknown> : null);
  const settled = () => new Promise((resolve) => { setTimeout(resolve, 150); });
  const count = (page: Page, p: string) => page.calls.filter((call) => pathOf(call) === p).length;

  /** A page of a visitor who allowed notifications earlier. */
  async function visit(options: Partial<OpenOptions>, answers: Record<string, Response> = {}, consent = true): Promise<Page> {
    const page = open({ permission: 'granted', registered: true, subscribeResult: fakeSubscription(NEW), ...options,
      handler: (call) => answers[pathOf(call)] ?? (pathOf(call) === RENEW ? json(200, { status: 'active' }) : defaultHandler(call)) });
    if (consent) { grantConsent(page); storeVisitor(page); }
    await boot(page);
    await settled();
    return page;
  }

  it('stores what a renewal needs once the visitor has subscribed, and takes it away again', async () => {
    const cache = new Map<string, string>();
    const page = open({ cache, handler: (call) => (pathOf(call) === PUSH_SUBSCRIBE ? json(200, { subscriptionId: CLIENT, status: 'active', renewToken: 'tok' }) : defaultHandler(call)) });
    grantConsent(page);
    storeVisitor(page);
    await boot(page);
    expect(cache.size).toBe(0);
    expect(await pushSubscribe(page)).toBe('subscribed');
    expect(kept(cache)).toMatchObject({ siteKey: SITE, token: 'tok', endpoint: OLD });
    expect(await pushUnsubscribe(page)).toBe('unsubscribed');
    expect(cache.size).toBe(0);
  });

  it('asks nobody anything on most pages', async () => {
    const page = await visit({ cache: record(), existingSubscription: fakeSubscription(OLD) });
    expect(page.calls.map(pathOf)).toEqual([RESOLVE]);
  });

  it('subscribes again without a question when the browser dropped its subscription', async () => {
    const cache = record();
    const page = await visit({ cache });
    expect(page.probes).toMatchObject({ permission: 0, subscribe: 1 });
    const post = page.calls.find((call) => pathOf(call) === RENEW)!;
    expect(bodyOf(post)).toEqual({ token: 'tok', subscription: { endpoint: NEW, keys: { p256dh: 'p256dh-value', auth: 'auth-value' } } });
    expect(kept(cache)).toMatchObject({ token: 'tok', endpoint: NEW });
  });

  it('tells the server the new address when the browser already has one', async () => {
    const cache = record();
    const page = await visit({ cache, existingSubscription: fakeSubscription(NEW) });
    expect(page.probes.subscribe).toBe(0);
    expect(count(page, RENEW)).toBe(1);
    expect(kept(cache)).toMatchObject({ endpoint: NEW });
  });

  it('asks the server once a week, and replaces an address that the push service has ended', async () => {
    const fine = record({ checkedAt: Date.now() - 8 * DAY });
    const ok = await visit({ cache: fine, existingSubscription: fakeSubscription(OLD) }, { [PUSH_STATUS]: json(200, { eligible: true, subscribed: true, renewToken: 'tok2' }) });
    expect([count(ok, PUSH_STATUS), count(ok, RENEW)]).toEqual([1, 0]);
    expect(kept(fine)).toMatchObject({ token: 'tok2', endpoint: OLD });
    expect(Number(kept(fine)!.checkedAt)).toBeGreaterThan(Date.now() - DAY);

    const cache = record({ checkedAt: Date.now() - 8 * DAY });
    const page = await visit({ cache, existingSubscription: fakeSubscription(OLD) }, { [PUSH_STATUS]: json(200, { eligible: true, subscribed: false, renewToken: 'tok3' }) });
    expect(page.probes).toMatchObject({ unsubscribe: 1, subscribe: 1, permission: 0 });
    expect(bodyOf(page.calls.find((call) => pathOf(call) === RENEW)!)).toMatchObject({ token: 'tok3', subscription: { endpoint: NEW } });
    expect(kept(cache)).toMatchObject({ endpoint: NEW });
  });

  it('takes in a browser that subscribed before there was a record, also with a server that gives no token', async () => {
    const cache = new Map<string, string>();
    await visit({ cache, existingSubscription: fakeSubscription(OLD) }, { [PUSH_STATUS]: json(200, { eligible: true, subscribed: true, renewToken: 'tok' }) });
    expect(kept(cache)).toMatchObject({ token: 'tok', endpoint: OLD });

    const older = new Map<string, string>();
    const page = await visit({ cache: older, existingSubscription: fakeSubscription(OLD) });
    expect(kept(older)).toMatchObject({ token: '', endpoint: OLD });
    expect(page.probes).toMatchObject({ subscribe: 0, unsubscribe: 0 });
  });

  it('never brings back someone who unsubscribed or withdrew', async () => {
    const cache = record();
    const page = await visit({ cache }, { [RENEW]: json(410, { error: 'x', code: 'ended' }) });
    expect(count(page, RENEW)).toBe(1);
    expect(cache.size).toBe(0); // and so it is not tried again
    const next = await visit({ cache });
    expect([next.probes.subscribe, count(next, RENEW)]).toEqual([0, 0]);

    const withdrew = await visit({ cache: record() }, {}, false);
    expect([withdrew.probes.subscribe, count(withdrew, RENEW)]).toEqual([0, 0]);
  });

  it('moves a subscription that the shop\'s own worker has taken over to a place of its own, without a question', async () => {
    const cache = record();
    const page = await visit({ cache, place: 'shop', existingSubscription: fakeSubscription(OLD) });
    expect(page.probes).toMatchObject({ register: 1, unsubscribe: 1, subscribe: 1, permission: 0 });
    expect(bodyOf(page.calls.find((call) => pathOf(call) === RENEW)!)).toMatchObject({ token: 'tok', subscription: { endpoint: NEW } });
    expect(kept(cache)).toMatchObject({ endpoint: NEW });
  });

  it('leaves alone what the shop\'s own worker subscribed, and a visitor who took consent back', async () => {
    const theirs = await visit({ cache: record(), place: 'shop', existingSubscription: fakeSubscription('https://fcm.googleapis.com/fcm/send/other-tool') });
    expect(theirs.probes).toMatchObject({ register: 0, unsubscribe: 0, subscribe: 0 });
    const withdrew = await visit({ cache: record(), place: 'shop', existingSubscription: fakeSubscription(OLD) }, {}, false);
    expect(withdrew.probes).toMatchObject({ register: 0, unsubscribe: 0, subscribe: 0 });
  });

  it('leaves who subscribed before PX-14 where they are', async () => {
    const page = await visit({ cache: record(), place: 'old', existingSubscription: fakeSubscription(OLD) });
    expect(page.calls.map(pathOf)).toEqual([RESOLVE]);
    expect(await pushSubscribe(page)).toBe('subscribed');
    expect(page.probes).toMatchObject({ register: 0, subscribe: 0, unsubscribe: 0 });
  });

  it('waits a day after a failure', async () => {
    const cache = record();
    await visit({ cache }, { [RENEW]: json(500, { error: 'x', code: 'error' }) });
    expect(kept(cache)).toMatchObject({ token: 'tok', endpoint: OLD });
    expect(Number(kept(cache)!.retryAt)).toBeGreaterThan(Date.now() + DAY / 2);
    const next = await visit({ cache });
    expect(next.calls.map(pathOf)).toEqual([RESOLVE]);
  });

  it('does nothing without permission, and nothing for another site key', async () => {
    const denied = await visit({ cache: record(), permission: 'denied' });
    expect(denied.calls.map(pathOf)).toEqual([RESOLVE]);
    const other = await visit({ cache: record({ siteKey: 'msk_other' }) });
    expect([other.probes.subscribe, count(other, RENEW)]).toEqual([0, 0]);
  });

  it('reports how each attempt ended, and tells the page what it always did', async () => {
    const cases: Array<[Partial<OpenOptions>, string, string]> = [
      [{}, 'subscribed', 'subscribed'],
      [{ answer: 'denied' }, 'permission_denied', 'refused'],
      [{ answer: 'default' }, 'permission_denied', 'unanswered'],
      [{ registerThrows: true }, 'error', 'no_file'],
      [{ noServiceWorker: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1' }, 'needs_home_screen_install', 'home_screen'],
    ];
    await Promise.all(cases.map(async ([options, heard, step]) => {
      const page = open({ ...options, handler: (call) => (pathOf(call) === EVENTS ? json(200, { accepted: 1 }) : defaultHandler(call)) });
      grantConsent(page, { essential: 'granted', analytics: 'granted', website_marketing: 'granted' });
      storeVisitor(page);
      await boot(page);
      expect(await pushSubscribe(page)).toBe(heard);
      await new Promise((resolve) => { setTimeout(resolve, 50); });
      (page.window as unknown as EventTarget).dispatchEvent(new page.window.Event('pagehide')); // sends what waits
      await until(() => count(page, EVENTS) > 0);
      const sent = (bodyOf(page.calls.find((call) => pathOf(call) === EVENTS)!).events as Array<Record<string, unknown>>).filter((e) => e.name === 'push_opt_in');
      expect(sent).toMatchObject([{ category: 'analytics', properties: { step } }]);
    }));
  });
});

describe('the service worker build artifact', () => {
  it('publishes push-sw.js with no source map, registering install/activate/push/notificationclick', () => {
    const worker = fs.readFileSync(path.join(sdkDir, 'push-sw.js'), 'utf8');
    expect(worker).not.toContain('sourceMappingURL');
    expect(worker).toContain('install');
    expect(worker).toContain('activate');
    expect(worker).toContain('push');
    expect(worker).toContain('notificationclick');
    expect(worker).toContain('pushsubscriptionchange');
    expect(fs.readdirSync(sdkDir).some((name) => name.endsWith('.map'))).toBe(false);
  });
});
