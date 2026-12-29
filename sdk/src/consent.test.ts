import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sdkDir = path.join(repo, 'client', 'public', 'sdk', 'v1');
const SECRET = `Qz7_${'0'.repeat(28)}`;
const SITE = `msk_abcdefgh_${SECRET}`;
const TOKEN = `mvi_${'a'.repeat(43)}`;
const EXPIRES = '2099-01-01T00:00:00.000Z';
const ORIGIN = 'https://shop.example.com';
const CONSENT_KEY = `msdk:v1:consent:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const VISITOR_KEY = `msdk:v1:visitor:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const POLICY = '/api/engage/website/v1/consent/policy';
const CONSENT = '/api/engage/website/v1/consent';
const VISITORS = '/api/engage/website/v1/visitors';
const RESOLVE = '/api/engage/website/v1/resolve';
const CLIENT = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const RECEIPT = '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const TEXT = 'Store a visitor identifier on this browser for this shop.';

const NONE = {
  installationId: '11111111-1111-4111-8111-111111111111',
  environment: 'production',
  mode: 'test',
  audience: 'none',
};

interface Call {
  url: string;
  init: RequestInit;
}

interface LockRequest {
  request(name: string, options: { mode: 'exclusive' }, callback: () => Promise<void>): Promise<unknown>;
}

interface Page {
  window: DOMWindow;
  calls: Call[];
}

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
  return { version, categories: ['essential', 'analytics'], textHash: 'ab'.repeat(32), policyText: TEXT };
}

function memoryStorage(seed: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(seed));
  return {
    get length() { return map.size; },
    clear() { map.clear(); },
    getItem(key: string) { return map.get(key) ?? null; },
    key(index: number) { return [...map.keys()][index] ?? null; },
    removeItem(key: string) { map.delete(key); },
    setItem(key: string, value: string) { map.set(key, String(value)); },
  } as Storage;
}

function open(
  handler: (call: Call) => Response | Promise<Response>,
  options: { storage?: Storage; locks?: LockRequest | 'missing'; blockStorage?: boolean } = {},
): Page {
  const { loader, runtime } = built();
  const calls: Call[] = [];
  const html = '<!DOCTYPE html><body><script>__LOADER__</script></body>'.split('__LOADER__').join(loader);
  const dom = new JSDOM(html, {
    url: `${ORIGIN}/products`,
    runScripts: 'dangerously',
    beforeParse(window) {
      window.setTimeout = globalThis.setTimeout.bind(globalThis);
      window.clearTimeout = globalThis.clearTimeout.bind(globalThis);
      const logs: string[] = [];
      window.console.info = (...args: unknown[]) => {
        logs.push(args.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join(' '));
      };
      (window as unknown as { __logs?: string[] }).__logs = logs;
      const cryptoHost = window as unknown as { crypto?: { randomUUID?: () => string } };
      if (typeof cryptoHost.crypto?.randomUUID !== 'function') {
        Object.defineProperty(window, 'crypto', { configurable: true, value: globalThis.crypto });
      }
      if (options.blockStorage) {
        Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
      } else if (options.storage) {
        Object.defineProperty(window, 'localStorage', { configurable: true, value: options.storage });
      }
      if (options.locks === 'missing') {
        Object.defineProperty(window.navigator, 'locks', { configurable: true, value: undefined });
      } else if (options.locks) {
        Object.defineProperty(window.navigator, 'locks', { configurable: true, value: options.locks });
      }
      window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const call = { url: String(input), init: init ?? {} };
        calls.push(call);
        return handler(call);
      }) as typeof fetch;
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
  return { window: dom.window, calls };
}

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}

function messign(window: DOMWindow): (...args: unknown[]) => void {
  return (window as unknown as { Messign: (...args: unknown[]) => void }).Messign;
}

function logs(window: DOMWindow): string {
  return ((window as unknown as { __logs?: string[] }).__logs ?? []).join('\n');
}

function pathOf(call: Call): string {
  return new URL(call.url).pathname;
}

function bodyOf(call: Call): Record<string, unknown> {
  return JSON.parse(String(call.init.body)) as Record<string, unknown>;
}

function stored(page: Page, key: string): Record<string, unknown> | null {
  const raw = page.window.localStorage.getItem(key);
  return raw ? JSON.parse(raw) as Record<string, unknown> : null;
}

async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 50; i += 1) {
    await new Promise((resolve) => { setTimeout(resolve, 25); });
    if (ready()) return;
  }
  throw new Error('timed out waiting for the consent command');
}

function init(page: Page): void {
  messign(page.window)('init', { siteKey: SITE });
}

function serialLocks(names: string[]): LockRequest {
  const chains = new Map<string, Promise<unknown>>();
  return {
    request(name, _options, callback) {
      names.push(name);
      const previous = chains.get(name) ?? Promise.resolve();
      const run = previous.then(() => callback());
      chains.set(name, run.then(() => undefined, () => undefined));
      return run;
    },
  };
}

function route(code: string, status = 409): Response {
  return json(status, { error: 'Request failed', code });
}

describe('website consent command', () => {
  it('fetches the published policy and stores a grant only after storage accepts it', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      expect(call.init.credentials).toBe('omit');
      expect(call.url).not.toContain('receipt');
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    });
    page.window.localStorage.setItem('messign_debug', '1');
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consent', { action: 'get' });
    await until(() => page.calls.some((call) => pathOf(call) === POLICY));
    expect(logs(page.window)).toContain('"result":"unset"');
    expect(logs(page.window)).not.toContain(TEXT);
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }, { category: 'analytics', decision: 'denied' }] });
    await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
    const record = stored(page, CONSENT_KEY);
    expect(record?.clientConsentId).toMatch(/^[0-9a-f-]{36}$/);
    expect(record?.policyVersion).toBe(1);
    expect(record?.decisions).toEqual({ essential: 'granted', analytics: 'denied' });
    expect(record).not.toHaveProperty('visitorToken');
    expect(record).not.toHaveProperty('siteKey');
    expect(logs(page.window)).not.toContain(String(record?.clientConsentId));
    expect(logs(page.window)).not.toContain(RECEIPT);
    const post = page.calls.filter((call) => pathOf(call) === CONSENT);
    expect(post).toHaveLength(1);
    expect(bodyOf(post[0]!).clientConsentId).toBe(record?.clientConsentId);
  });

  it('persists nothing and sends nothing when essential storage is denied', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consent', {
      action: 'set',
      choices: [{ category: 'essential', decision: 'denied' }, { category: 'analytics', decision: 'granted' }],
    });
    await until(() => page.calls.some((call) => pathOf(call) === POLICY));
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(page.calls.filter((call) => pathOf(call) === CONSENT)).toHaveLength(0);
    expect(page.window.localStorage.getItem(CONSENT_KEY)).toBeNull();
    expect(page.window.localStorage.getItem(VISITOR_KEY)).toBeNull();
    messign(page.window)('visitor');
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(page.calls.filter((call) => pathOf(call) === VISITORS)).toHaveLength(0);
  });

  it('returns unavailable and does not grant when storage throws', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    }, { blockStorage: true });
    init(page);
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }] });
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    expect(page.calls.filter((call) => pathOf(call) === CONSENT)).toHaveLength(0);
    expect(page.calls.filter((call) => pathOf(call) === VISITORS)).toHaveLength(0);
  });

  it('reuses the request id after a timeout and does not change it after a mismatch', async () => {
    let posts = 0;
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      posts += 1;
      if (posts === 1) {
        const error = new Error('aborted');
        error.name = 'AbortError';
        throw error;
      }
      return route('request_mismatch');
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }] });
    await until(() => page.calls.filter((call) => pathOf(call) === CONSENT).length >= 2);
    const first = page.calls.filter((call) => pathOf(call) === CONSENT);
    expect(bodyOf(first[0]!).requestId).toBe(bodyOf(first[1]!).requestId);
    const pending = stored(page, CONSENT_KEY)?.pending;
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'analytics', decision: 'granted' }] });
    await until(() => page.calls.filter((call) => pathOf(call) === CONSENT).length === 3);
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    const sent = page.calls.filter((call) => pathOf(call) === CONSENT);
    expect(sent).toHaveLength(3);
    expect(sent.every((call) => JSON.stringify(bodyOf(call).choices) === JSON.stringify(bodyOf(sent[0]!).choices))).toBe(true);
    expect(bodyOf(sent[2]!).requestId).toBe(bodyOf(sent[0]!).requestId);
    expect(stored(page, CONSENT_KEY)?.pending).toEqual(pending);
  });

  it('treats a new policy version as unset and a stale response as a cleared grant', async () => {
    let version = 1;
    let posts = 0;
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy(version));
      posts += 1;
      if (posts === 1) return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
      return route('stale_policy');
    });
    page.window.localStorage.setItem('messign_debug', '1');
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }] });
    await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
    version = 2;
    messign(page.window)('consent', { action: 'get' });
    await until(() => logs(page.window).includes('"version":2'));
    expect(logs(page.window)).toContain('"result":"unset"');
    expect(stored(page, CONSENT_KEY)?.decisions).toEqual({ essential: 'granted' });
    messign(page.window)('visitor');
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(page.calls.filter((call) => pathOf(call) === VISITORS)).toHaveLength(0);
    messign(page.window)('consent', { action: 'set', policyVersion: 1, choices: [{ category: 'essential', decision: 'granted' }] });
    await until(() => logs(page.window).includes('stale_policy'));
    expect(page.calls.filter((call) => pathOf(call) === CONSENT)).toHaveLength(1);
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }] });
    await until(() => stored(page, CONSENT_KEY)?.policyVersion === 2);
    expect(stored(page, CONSENT_KEY)?.decisions).toEqual({});
    expect(stored(page, CONSENT_KEY)?.previous).toMatchObject({ policyVersion: 1 });
    expect(stored(page, CONSENT_KEY)?.receiptId).toBeNull();
  });

  it('sends a no after a yes as a withdrawal, and a first no as a refusal', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, { ...policy(), categories: ['essential', 'analytics', 'personalization'] });
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    const set = async (analytics: string, personalization: string, sent: number): Promise<unknown> => {
      messign(page.window)('consent', { action: 'set', choices: [
        { category: 'essential', decision: 'granted' }, { category: 'analytics', decision: analytics }, { category: 'personalization', decision: personalization }] });
      await until(() => page.calls.filter((call) => pathOf(call) === CONSENT).length === sent && stored(page, CONSENT_KEY)?.pending === null);
      return stored(page, CONSENT_KEY)?.decisions;
    };
    expect(await set('granted', 'denied', 1)).toEqual({ essential: 'granted', analytics: 'granted', personalization: 'denied' });
    expect(await set('denied', 'denied', 2)).toEqual({ essential: 'granted', analytics: 'withdrawn', personalization: 'denied' });
    expect(await set('denied', 'granted', 3)).toEqual({ essential: 'granted', analytics: 'withdrawn', personalization: 'granted' });
    expect(await set('granted', 'granted', 4)).toEqual({ essential: 'granted', analytics: 'granted', personalization: 'granted' });
    const sent = page.calls.filter((call) => pathOf(call) === CONSENT).map((call) => (bodyOf(call).choices as Array<{ category: string; decision: string }>).find((c) => c.category === 'analytics')!.decision);
    expect(sent).toEqual(['granted', 'withdrawn', 'withdrawn', 'granted']);
  });

  it('shares one consent lock across tabs and hears a storage event', async () => {
    const storage = memoryStorage();
    const names: string[] = [];
    const locks = serialLocks(names);
    const handler = (call: Call): Response => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    };
    const first = open(handler, { storage, locks });
    const second = open(handler, { storage, locks });
    init(first);
    init(second);
    await until(() => first.calls.some((call) => pathOf(call) === RESOLVE));
    messign(first.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'denied' }] });
    await until(() => first.calls.some((call) => pathOf(call) === POLICY));
    const granted = {
      v: 1,
      clientConsentId: CLIENT,
      policyVersion: 1,
      decisions: { essential: 'granted' },
      pending: null,
      receiptId: RECEIPT,
      recordedAt: EXPIRES,
      previous: null,
    };
    storage.setItem(CONSENT_KEY, JSON.stringify(granted));
    const host = first.window as unknown as { dispatchEvent: (event: Event) => boolean; StorageEvent: new (type: string, init: { key: string }) => Event };
    host.dispatchEvent(new host.StorageEvent('storage', { key: CONSENT_KEY }));
    first.window.localStorage.setItem('messign_debug', '1');
    messign(first.window)('consent', { action: 'get' });
    await until(() => logs(first.window).includes('"result":"granted"'));
    messign(second.window)('consent', { action: 'set', choices: [{ category: 'analytics', decision: 'granted' }] });
    await until(() => second.calls.some((call) => pathOf(call) === CONSENT));
    expect(names.some((name) => name === CONSENT_KEY)).toBe(true);
    expect(names.some((name) => name === VISITOR_KEY)).toBe(false);
    expect(stored(first, CONSENT_KEY)?.clientConsentId).toBe(CLIENT);
  });

  it('blocks a visitor without a grant or a receipt, and sends the receipt when both are current', async () => {
    let visitors = 0;
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      if (pathOf(call) === CONSENT) return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
      visitors += 1;
      const body = bodyOf(call);
      if (visitors === 1) {
        expect(body.receiptId).toBe(RECEIPT);
        expect(body).not.toHaveProperty('visitorToken');
        return json(201, { visitorToken: TOKEN, expiresAt: EXPIRES, creationId: body.creationId });
      }
      expect(body).toEqual({ visitorToken: TOKEN });
      return json(200, { status: 'active', expiresAt: EXPIRES });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('visitor');
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(page.calls.filter((call) => pathOf(call) === VISITORS)).toHaveLength(0);
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'analytics', decision: 'granted' }] });
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(page.window.localStorage.getItem(CONSENT_KEY)).toBeNull();
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }] });
    await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
    messign(page.window)('visitor');
    await until(() => stored(page, VISITOR_KEY)?.state === 'stored');
    messign(page.window)('visitor');
    await until(() => page.calls.filter((call) => pathOf(call) === VISITORS).length === 2);
    expect(callCredentials(page)).toBe('omit');
  });

  it('keeps the visitor create body unchanged when no policy is published', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(404, { error: 'No published policy', code: 'policy_unpublished' });
      const body = bodyOf(call);
      expect(body).not.toHaveProperty('receiptId');
      return json(201, { visitorToken: TOKEN, expiresAt: EXPIRES, creationId: body.creationId });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('visitor');
    await until(() => stored(page, VISITOR_KEY)?.state === 'stored');
    expect(Object.keys(bodyOf(page.calls.find((call) => pathOf(call) === VISITORS)!))).toEqual(['creationId']);
  });

  it('removes the visitor token before withdrawal and retries with the consent id only', async () => {
    let posts = 0;
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      if (pathOf(call) === CONSENT && posts === 0) {
        posts += 1;
        return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
      }
      posts += 1;
      const marker = stored(page, VISITOR_KEY);
      expect(marker?.state).toBe('withdrawn');
      expect(JSON.stringify(marker)).not.toContain('mvi_');
      expect(marker).not.toHaveProperty('creationId');
      expect(marker).not.toHaveProperty('visitorToken');
      expect(bodyOf(call)).not.toHaveProperty('visitorToken');
      if (posts === 2) {
        const error = new Error('aborted');
        error.name = 'AbortError';
        throw error;
      }
      return json(200, { receiptId: '8a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f', recordedAt: EXPIRES });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }] });
    await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
    page.window.localStorage.setItem(VISITOR_KEY, JSON.stringify({
      v: 1, state: 'stored', creationId: CLIENT, visitorToken: TOKEN, expiresAt: EXPIRES,
    }));
    messign(page.window)('consent', { action: 'withdraw' });
    await until(() => (stored(page, CONSENT_KEY)?.decisions as { essential?: string } | undefined)?.essential === 'withdrawn');
    const withdrawal = page.calls.filter((call) => pathOf(call) === CONSENT).slice(1);
    expect(withdrawal.length).toBeGreaterThan(1);
    expect(bodyOf(withdrawal[0]!).requestId).toBe(bodyOf(withdrawal[1]!).requestId);
    expect(bodyOf(withdrawal[0]!).clientConsentId).toBe(stored(page, CONSENT_KEY)?.clientConsentId);
    expect(JSON.stringify(stored(page, VISITOR_KEY))).not.toContain(TOKEN);
    messign(page.window)('consent', { action: 'set', choices: [{ category: 'essential', decision: 'granted' }] });
    await until(() => (stored(page, CONSENT_KEY)?.decisions as { essential?: string } | undefined)?.essential === 'granted');
    messign(page.window)('visitor');
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(stored(page, VISITOR_KEY)?.state).toBe('withdrawn');
    expect(page.calls.filter((call) => pathOf(call) === VISITORS)).toHaveLength(0);
  });
});

function callCredentials(page: Page): string | undefined {
  return page.calls.find((call) => pathOf(call) === VISITORS)?.init.credentials;
}
