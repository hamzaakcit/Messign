import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

/**
 * Phase 7.1: behavioral coverage for push-worker.ts's actual event handlers — bundled the same way
 * build-sdk.mjs produces the real push-sw.js artifact (push.test.ts's "service worker build artifact" test
 * only checks that artifact's text for a few substrings; it never runs it). A ServiceWorkerGlobalScope has
 * no DOM, so this runs the built script in a bare `vm` context with a minimal `self`, rather than jsdom
 * (used everywhere else in this package, but jsdom is a Window, and a service worker is not one).
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORIGIN = 'https://shop.example.com';

function buildWorker(): string {
  return execFileSync(
    'npx',
    ['--no-install', 'esbuild', 'sdk/src/push-worker.ts', '--bundle', '--format=iife', '--platform=browser', '--target=es2018'],
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
  );
}

interface FakeClient { url: string; focus: () => Promise<void>; navigate: (url: string) => Promise<void> }
interface Scope {
  listeners: Map<string, (event: unknown) => unknown>;
  notifications: Array<{ title: string; options: Record<string, unknown> }>;
  openedUrls: string[];
  focused: FakeClient[];
  fetchCalls: Array<{ url: string; init: Record<string, unknown> }>;
}

function run(workerSrc: string, opts: { fetchImpl?: (url: string, init: Record<string, unknown>) => Promise<unknown>; existingClients?: FakeClient[]; /** Pages this worker controls. */ controlled?: FakeClient[]; showImpl?: () => Promise<void>; pushManager?: Record<string, unknown>; cache?: Map<string, string> } = {}): Scope {
  const scope: Scope = { listeners: new Map(), notifications: [], openedUrls: [], focused: [], fetchCalls: [] };
  const self: Record<string, unknown> = {
    addEventListener: (type: string, fn: (event: unknown) => unknown) => scope.listeners.set(type, fn),
    skipWaiting: async () => undefined,
    location: { origin: ORIGIN },
    registration: { pushManager: opts.pushManager, showNotification: async (title: string, options: Record<string, unknown>) => { await opts.showImpl?.(); scope.notifications.push({ title, options }); } },
    clients: {
      claim: async () => undefined,
      matchAll: async (o?: { includeUncontrolled?: boolean }) => (o?.includeUncontrolled ? opts.existingClients : opts.controlled) ?? [],
      openWindow: async (url: string) => { scope.openedUrls.push(url); },
    },
  };
  const fetchImpl = opts.fetchImpl ?? (async () => ({ ok: true }));
  const sandbox: Record<string, unknown> = {
    self,
    URL,
    fetch: async (url: string, init: Record<string, unknown>) => {
      scope.fetchCalls.push({ url, init });
      return fetchImpl(url, init);
    },
    console,
    AbortController, setTimeout, clearTimeout, Response,
    caches: {
      match: async (key: string) => (opts.cache?.has(key) ? new Response(opts.cache.get(key)) : undefined),
      open: async () => ({ put: async (key: string, value: Response) => { opts.cache?.set(key, await value.text()); } }),
      delete: async () => { opts.cache?.clear(); return true; },
    },
  };
  vm.createContext(sandbox);
  new vm.Script(workerSrc).runInContext(sandbox);
  return scope;
}

function fire(scope: Scope, type: string, event: Record<string, unknown>): Promise<unknown> {
  const listener = scope.listeners.get(type);
  if (!listener) throw new Error(`no listener registered for ${type}`);
  let waited: Promise<unknown> = Promise.resolve();
  const fullEvent = { ...event, waitUntil: (p: Promise<unknown>) => { waited = p; } };
  const result = listener(fullEvent);
  return Promise.resolve(result).then(() => waited);
}

describe('push-worker.ts, bundled the same way as the real push-sw.js artifact', () => {
  const worker = buildWorker();

  it('shows a notification carrying the click endpoint and token from the push payload', async () => {
    const scope = run(worker);
    await fire(scope, 'push', { data: { json: () => ({ title: 'Sale', body: '50% off', url: '/sale', clickEndpoint: 'https://api.example.com/click', clickToken: 'tok123' }) } });
    expect(scope.notifications).toHaveLength(1);
    expect(scope.notifications[0]!.title).toBe('Sale');
    expect(scope.notifications[0]!.options.data).toEqual({ url: '/sale', clickEndpoint: 'https://api.example.com/click', clickToken: 'tok123' });
    expect(scope.fetchCalls).toHaveLength(0); // no `receipts`: an older server would count a report as a click
  });

  it('drops the click endpoint/token pair when only one of the two is present', async () => {
    const scope = run(worker);
    await fire(scope, 'push', { data: { json: () => ({ title: 'Sale', clickEndpoint: 'https://api.example.com/click' }) } });
    expect(scope.notifications[0]!.options.data).toEqual({ url: undefined, clickEndpoint: undefined, clickToken: undefined });
  });

  it('on click: reports to the click endpoint with the token, and opens the destination — both happen', async () => {
    const scope = run(worker, { fetchImpl: async () => ({ ok: true }) });
    await fire(scope, 'notificationclick', {
      action: '',
      notification: { close: () => undefined, data: { url: '/sale', clickEndpoint: 'https://api.example.com/click', clickToken: 'tok123' } },
    });
    expect(scope.fetchCalls).toHaveLength(1);
    expect(scope.fetchCalls[0]!.url).toBe('https://api.example.com/click');
    expect(JSON.parse(String(scope.fetchCalls[0]!.init.body))).toEqual({ token: 'tok123' });
    expect(scope.openedUrls).toEqual([`${ORIGIN}/sale`]);
  });

  it('includes the clicked action id when the click came from an action button', async () => {
    const scope = run(worker);
    await fire(scope, 'notificationclick', {
      action: 'view',
      notification: { close: () => undefined, data: { url: '/sale', clickEndpoint: 'https://api.example.com/click', clickToken: 'tok123' } },
    });
    expect(JSON.parse(String(scope.fetchCalls[0]!.init.body))).toEqual({ token: 'tok123', action: 'view' });
  });

  it('opens the page of the button that was clicked, and the notification\'s own page for everything else', async () => {
    const scope = run(worker);
    await fire(scope, 'push', { data: { json: () => ({
      title: 'Sale', url: '/sale', actions: [{ action: 'a', title: 'Shoes', url: '/shoes' }, { action: 'b', title: 'Everything' }],
    }) } });
    const { options } = scope.notifications[0]!;
    expect(options.actions).toEqual([{ action: 'a', title: 'Shoes' }, { action: 'b', title: 'Everything' }]);
    for (const action of ['a', 'b', '']) await fire(scope, 'notificationclick', { action, notification: { close: () => undefined, data: options.data } });
    expect(scope.openedUrls).toEqual([`${ORIGIN}/shoes`, `${ORIGIN}/sale`, `${ORIGIN}/sale`]);
  });

  it('never lets a button leave the website', async () => {
    const scope = run(worker);
    await fire(scope, 'notificationclick', { action: 'a', notification: { close: () => undefined, data: { url: '/sale', pages: [['a', 'https://evil.example.com/']] } } });
    expect(scope.openedUrls).toEqual([]);
  });

  it('still opens the destination even when reporting the click fails (offline, blocked, rejected)', async () => {
    const scope = run(worker, { fetchImpl: async () => { throw new Error('network down'); } });
    await fire(scope, 'notificationclick', {
      action: '',
      notification: { close: () => undefined, data: { url: '/sale', clickEndpoint: 'https://api.example.com/click', clickToken: 'tok123' } },
    });
    expect(scope.openedUrls).toEqual([`${ORIGIN}/sale`]);
  });

  it('never reports a click when the payload carried no click endpoint (an older send, or one with tracking unavailable)', async () => {
    const scope = run(worker);
    await fire(scope, 'notificationclick', { action: '', notification: { close: () => undefined, data: { url: '/sale' } } });
    expect(scope.fetchCalls).toHaveLength(0);
    expect(scope.openedUrls).toEqual([`${ORIGIN}/sale`]);
  });

  it('never navigates to a cross-origin destination', async () => {
    const scope = run(worker);
    await fire(scope, 'notificationclick', { action: '', notification: { close: () => undefined, data: { url: 'https://evil.example.com/' } } });
    expect(scope.openedUrls).toEqual([]);
  });

  it('focuses an already-open tab at the destination instead of opening a new one', async () => {
    const client: FakeClient = { url: `${ORIGIN}/sale`, focus: async () => undefined, navigate: async () => undefined };
    const scope = run(worker, { existingClients: [client] });
    await fire(scope, 'notificationclick', { action: '', notification: { close: () => undefined, data: { url: '/sale' } } });
    expect(scope.openedUrls).toEqual([]); // focused the existing client instead
  });

  it('opens a new tab beside a page it does not control, and sends a page it does control there (ADR-053)', async () => {
    const moved: string[] = [];
    const client: FakeClient = { url: `${ORIGIN}/cart`, focus: async () => undefined, navigate: async (url) => { moved.push(url); } };
    const click = { action: '', notification: { close: () => undefined, data: { url: '/sale' } } };
    const beside = run(worker, { existingClients: [client] });
    await fire(beside, 'notificationclick', click);
    expect([beside.openedUrls, moved]).toEqual([[`${ORIGIN}/sale`], []]);
    const earlier = run(worker, { existingClients: [client], controlled: [client] });
    await fire(earlier, 'notificationclick', click);
    expect([earlier.openedUrls, moved]).toEqual([[], [`${ORIGIN}/sale`]]);
  });

  const RECEIPTS = { url: '/sale', clickEndpoint: 'https://api.example.com/click', clickToken: 'tok123', receipts: true };

  it('reports "received" once the browser took the notification, when the server asks for receipts', async () => {
    const scope = run(worker);
    await fire(scope, 'push', { data: { json: () => ({ title: 'Sale', ...RECEIPTS }) } });
    expect(scope.notifications).toHaveLength(1);
    expect(scope.fetchCalls.map((c) => JSON.parse(String(c.init.body)))).toEqual([{ token: 'tok123', event: 'received' }]);
  });

  it('does not report "received" when the browser refused to show it, and a failed report breaks nothing', async () => {
    const refused = run(worker, { showImpl: async () => { throw new TypeError('no permission'); } });
    await expect(fire(refused, 'push', { data: { json: () => ({ title: 'Sale', ...RECEIPTS }) } })).rejects.toThrow();
    expect(refused.fetchCalls).toHaveLength(0);
    const offline = run(worker, { fetchImpl: async () => { throw new Error('network down'); } });
    await fire(offline, 'push', { data: { json: () => ({ title: 'Sale', ...RECEIPTS }) } });
    expect(offline.notifications).toHaveLength(1);
  });

  it('reports a close, but only when the server asks for receipts', async () => {
    const scope = run(worker);
    await fire(scope, 'notificationclose', { notification: { data: RECEIPTS } });
    await fire(scope, 'notificationclose', { notification: { data: { ...RECEIPTS, receipts: undefined } } });
    expect(scope.fetchCalls.map((c) => JSON.parse(String(c.init.body)))).toEqual([{ token: 'tok123', event: 'closed' }]);
  });

  describe('pushsubscriptionchange (ADR-048)', () => {
    const KEY = '/messign-push-record';
    const address = (endpoint: string) => ({ endpoint, options: { applicationServerKey: 'vapid' }, toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }) });
    const record = () => new Map([[KEY, JSON.stringify({ v: 1, renewUrl: 'https://api.example.com/renew', siteKey: 'msk_x', token: 'tok', endpoint: 'https://push/old', checkedAt: 1 })]]);
    const manager = (held: unknown, subscribed: unknown[] = []) => ({ getSubscription: async () => held, subscribe: async (o: unknown) => { subscribed.push(o); return address('https://push/again'); } });
    const answer = (status: number) => async () => ({ status });
    const sent = (scope: Scope) => scope.fetchCalls.map((x) => (JSON.parse(String(x.init.body)) as { subscription: { endpoint: string } }).subscription.endpoint);

    it('tells the server the new address that the browser hands over', async () => {
      const cache = record();
      const scope = run(worker, { cache, pushManager: manager(null), fetchImpl: answer(200) });
      await fire(scope, 'pushsubscriptionchange', { oldSubscription: address('https://push/old'), newSubscription: address('https://push/new') });
      expect(scope.fetchCalls[0]).toMatchObject({ url: 'https://api.example.com/renew', init: { method: 'POST', credentials: 'omit', headers: { 'X-Site-Key': 'msk_x' } } });
      expect(JSON.parse(String(scope.fetchCalls[0]!.init.body))).toEqual({ token: 'tok', subscription: { endpoint: 'https://push/new', keys: { p256dh: 'p', auth: 'a' } } });
      expect(JSON.parse(cache.get(KEY)!)).toMatchObject({ endpoint: 'https://push/new', token: 'tok' });
    });

    it('subscribes again with the same key when the browser hands over none', async () => {
      const subscribed: unknown[] = [];
      const scope = run(worker, { cache: record(), pushManager: manager(null, subscribed), fetchImpl: answer(200) });
      await fire(scope, 'pushsubscriptionchange', { oldSubscription: address('https://push/old'), newSubscription: null });
      expect(subscribed).toEqual([{ userVisibleOnly: true, applicationServerKey: 'vapid' }]);
      expect(sent(scope)).toEqual(['https://push/again']);
    });

    it('uses the subscription the browser already has, when the event says nothing', async () => {
      const scope = run(worker, { cache: record(), pushManager: manager(address('https://push/held')), fetchImpl: answer(200) });
      await fire(scope, 'pushsubscriptionchange', {});
      expect(sent(scope)).toEqual(['https://push/held']);
    });

    it('does nothing for a browser that has no record, and never rejects', async () => {
      const none = run(worker, { cache: new Map(), pushManager: manager(null) });
      await fire(none, 'pushsubscriptionchange', { oldSubscription: address('https://push/old') });
      expect(none.fetchCalls).toHaveLength(0);

      const cache = record();
      const refused = run(worker, { cache, pushManager: { getSubscription: async () => null, subscribe: async () => { throw new Error('denied'); } } });
      await expect(fire(refused, 'pushsubscriptionchange', { oldSubscription: address('https://push/old') })).resolves.toBeUndefined();
      expect(cache.size).toBe(1); // the page tries again

      const ended = run(worker, { cache, pushManager: manager(null), fetchImpl: answer(410) });
      await fire(ended, 'pushsubscriptionchange', { newSubscription: address('https://push/new') });
      expect(cache.size).toBe(0);
    });
  });
});
