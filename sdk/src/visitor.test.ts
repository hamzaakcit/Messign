import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';
import { VISITOR_DISABLED_MS } from './cache.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sdkDir = path.join(repo, 'client', 'public', 'sdk', 'v1');
const SECRET = `Qz7_${'0'.repeat(28)}`;
const SITE = `msk_abcdefgh_${SECRET}`;
const BROWSER = `mbt_${'B'.repeat(43)}`;
const TOKEN = `mvi_${'a'.repeat(43)}`;
const EXPIRES = '2099-01-01T00:00:00.000Z';
const ORIGIN = 'https://shop.example.com';
const VISITOR_KEY = `msdk:v1:visitor:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const RESOLVE = '/api/engage/website/v1/resolve';
const VISITORS = '/api/engage/website/v1/visitors';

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

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  const lower = new Map<string, string>();
  for (const [key, value] of Object.entries({ 'content-type': 'application/json', ...headers })) {
    lower.set(key.toLowerCase(), value);
  }
  return {
    status,
    headers: { get: (name: string) => lower.get(name.toLowerCase()) ?? null },
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function memoryStorage(seed: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(seed));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  } as Storage;
}

function open(
  html: string,
  handler: (window: DOMWindow, call: Call) => Response | Promise<Response>,
  options: { storage?: Storage; locks?: LockRequest | 'reject' | 'missing'; blockStorage?: boolean } = {},
): Page {
  const { loader, runtime } = built();
  const calls: Call[] = [];
  const dom = new JSDOM(html.split('__LOADER__').join(loader), {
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
        Object.defineProperty(window, 'localStorage', {
          configurable: true,
          get() {
            throw new Error('blocked');
          },
        });
      } else if (options.storage) {
        Object.defineProperty(window, 'localStorage', { configurable: true, value: options.storage });
      }
      if (options.locks === 'missing') {
        Object.defineProperty(window.navigator, 'locks', { configurable: true, value: undefined });
      } else if (options.locks === 'reject') {
        Object.defineProperty(window.navigator, 'locks', {
          configurable: true,
          value: {
            request: () => Promise.reject(new Error('LockManager denied')),
          },
        });
      } else if (options.locks) {
        Object.defineProperty(window.navigator, 'locks', { configurable: true, value: options.locks });
      }
      window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const call = { url: String(input), init: init ?? {} };
        if (new URL(call.url).pathname === '/api/engage/website/v1/consent/policy') {
          return json(404, { error: 'No published policy', code: 'policy_unpublished' });
        }
        calls.push(call);
        return handler(window, call);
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

const manual = '<!DOCTYPE html><body><p id="customer">keep</p><script>__LOADER__</script></body>';

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}

function messign(window: DOMWindow): (...args: unknown[]) => void {
  return (window as unknown as { Messign: (...args: unknown[]) => void }).Messign;
}

function logs(window: DOMWindow): string {
  return ((window as unknown as { __logs?: string[] }).__logs ?? []).join('\n');
}

function headerMap(init: RequestInit): Record<string, string> {
  const headers = init.headers;
  if (!headers || headers instanceof Array || typeof (headers as Headers).get === 'function') {
    throw new Error('headers were not a plain object');
  }
  return headers as Record<string, string>;
}

function pathOf(call: Call): string {
  return new URL(call.url).pathname;
}

function visitorCalls(page: Page): Call[] {
  return page.calls.filter((call) => pathOf(call) === VISITORS);
}

function bodyOf(call: Call): Record<string, unknown> {
  return JSON.parse(String(call.init.body)) as Record<string, unknown>;
}

function record(page: Page): Record<string, unknown> | null {
  const raw = page.window.localStorage.getItem(VISITOR_KEY);
  if (!raw) return null;
  return JSON.parse(raw) as Record<string, unknown>;
}

async function settled(): Promise<void> {
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  await new Promise((resolve) => { setTimeout(resolve, 0); });
}

async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    await settled();
    if (ready()) return;
  }
  throw new Error('timed out waiting for the visitor command');
}

function route(status: number, code: string): Response {
  return json(status, { error: 'Request failed', code });
}

function issued(creationId: unknown): Response {
  return json(201, { visitorToken: TOKEN, expiresAt: EXPIRES, creationId });
}

function serialLocks(): LockRequest {
  const chains = new Map<string, Promise<unknown>>();
  return {
    request(name, _options, callback) {
      const previous = chains.get(name) ?? Promise.resolve();
      const run = previous.then(() => callback());
      chains.set(name, run.then(() => undefined, () => undefined));
      return run;
    },
  };
}

function init(page: Page): void {
  messign(page.window)('init', { siteKey: SITE });
}

describe('website visitor command', () => {
  it('keeps the loader free of the visitor command', () => {
    const { loader, runtime } = built();
    expect(loader).not.toContain('visitor');
    expect(loader).not.toContain(VISITORS);
    expect(runtime).toContain(VISITORS);
    // requestPermission/serviceWorker are now legitimately part of the bundle (Phase 7b, push.test.ts
    // proves they are only ever reached from an explicit pushSubscribe call, never from boot/visitor).
    expect(runtime).not.toMatch(/mke_[A-Za-z0-9_-]{20,}/);
  });

  it('does not create a visitor from the loader, init, or enroll', async () => {
    const page = open(manual, (_window, call) => {
      if (pathOf(call) !== RESOLVE) throw new Error(`unexpected ${call.url}`);
      return json(200, NONE);
    });
    messign(page.window)('enroll', { browserId: BROWSER });
    init(page);
    await settled();
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(page.calls.map((call) => pathOf(call))).toEqual([RESOLVE]);
    expect(page.calls[0]!.init.body).toBe(JSON.stringify({ browserId: BROWSER }));
    expect(page.window.localStorage.getItem(VISITOR_KEY)).toBeNull();
    expect(page.window.document.getElementById('customer')?.textContent).toBe('keep');
    expect(page.window.document.cookie).toBe('');
  });

  it('ignores visitor before init and does not accept a caller-supplied token', async () => {
    const page = open(manual, (_window, call) => {
      if (pathOf(call) !== RESOLVE) throw new Error(`unexpected ${call.url}`);
      return json(200, NONE);
    });
    messign(page.window)('visitor', { visitorToken: TOKEN, creationId: '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f' });
    await settled();
    expect(page.calls).toHaveLength(0);
    init(page);
    await settled();
    expect(visitorCalls(page)).toHaveLength(0);
  });

  it('does not send a visitor request when storage cannot persist the pending record', async () => {
    const blocked = open(manual, (_window, call) => json(200, pathOf(call) === RESOLVE ? NONE : {}), { blockStorage: true });
    init(blocked);
    messign(blocked.window)('visitor');
    await settled();
    expect(blocked.calls.map((call) => pathOf(call))).toEqual([RESOLVE]);

    const lying = memoryStorage();
    const realSet = lying.setItem.bind(lying);
    lying.setItem = (key: string, value: string) => {
      realSet(key, key.includes(':visitor:') ? 'unreadable' : value);
    };
    const page = open(manual, (_window, call) => {
      if (pathOf(call) !== RESOLVE) throw new Error(`unexpected ${call.url}`);
      return json(200, NONE);
    }, { storage: lying, locks: 'missing' });
    init(page);
    messign(page.window)('visitor');
    await settled();
    expect(visitorCalls(page)).toHaveLength(0);
  });

  it('persists the pending creation id before the request and stores the token only after 201', async () => {
    let pendingAtRequest = '';
    const page = open(manual, (window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      pendingAtRequest = window.localStorage.getItem(VISITOR_KEY) ?? '';
      const body = bodyOf(call);
      return issued(body.creationId);
    }, { locks: 'missing' });
    page.window.localStorage.setItem('messign_debug', '1');
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 1);
    const sent = bodyOf(visitorCalls(page)[0]!);
    expect(sent).toEqual({ creationId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(JSON.parse(pendingAtRequest)).toMatchObject({ v: 1, state: 'pending', creationId: sent.creationId, reissues: 0 });
    expect(record(page)).toMatchObject({ state: 'stored', visitorToken: TOKEN, expiresAt: EXPIRES, creationId: sent.creationId });
    const call = visitorCalls(page)[0]!;
    expect(call.url).toBe(`https://server-production-7283.up.railway.app${VISITORS}`);
    expect(call.init.method).toBe('POST');
    expect(call.init.credentials).toBe('omit');
    expect(call.init.cache).toBe('no-store');
    const headers = headerMap(call.init);
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers['X-Site-Key']).toBe(SITE);
    expect(headers.Origin).toBeUndefined();
    expect(call.url).not.toContain(TOKEN);
    expect(call.url).not.toContain(SECRET);
    expect(logs(page.window)).not.toContain(TOKEN);
    expect(logs(page.window)).not.toContain(SECRET);
    expect(logs(page.window)).not.toContain(SITE);
  });

  it('keeps the same creation id when the token write fails', async () => {
    const storage = memoryStorage();
    const realSet = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (key.includes(':visitor:') && value.includes('"stored"')) throw new Error('quota');
      realSet(key, value);
    };
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      return issued(bodyOf(call).creationId);
    }, { storage, locks: 'missing' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 1);
    const sent = String(bodyOf(visitorCalls(page)[0]!).creationId);
    expect(record(page)).toMatchObject({ state: 'pending', creationId: sent, reissues: 0 });
    expect(JSON.stringify(record(page))).not.toContain(TOKEN);
    await settled();
    expect(visitorCalls(page)).toHaveLength(1);
  });

  it('reuses the pending creation id after a timeout and a network failure', async () => {
    vi.useFakeTimers();
    try {
      let visitors = 0;
      const creationIds: string[] = [];
      const page = open(manual, (_window, call) => {
        if (pathOf(call) === RESOLVE) return json(200, NONE);
        visitors += 1;
        const creationId = String(bodyOf(call).creationId);
        creationIds.push(creationId);
        if (visitors === 1) {
          return new Promise((_resolve, reject) => {
            call.init.signal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted', 'AbortError'));
            });
          });
        }
        if (visitors === 2) return Promise.reject(new TypeError(`Failed to fetch ${SITE}`));
        return issued(creationId);
      }, { locks: 'missing' });
      page.window.localStorage.setItem('messign_debug', '1');
      page.window.setTimeout = globalThis.setTimeout.bind(globalThis);
      page.window.clearTimeout = globalThis.clearTimeout.bind(globalThis);
      init(page);
      await vi.advanceTimersByTimeAsync(0);
      messign(page.window)('visitor');
      await vi.advanceTimersByTimeAsync(8000);
      await vi.advanceTimersByTimeAsync(200);
      await vi.advanceTimersByTimeAsync(400);
      expect(creationIds).toHaveLength(3);
      expect(new Set(creationIds).size).toBe(1);
      expect(record(page)?.state).toBe('stored');
      expect(logs(page.window)).not.toContain(SECRET);
      expect(logs(page.window)).not.toContain(TOKEN);
      expect(logs(page.window)).toContain('msk_redacted');
    } finally {
      vi.useRealTimers();
    }
  });

  it('abandons an expired creation id and allows one replacement', async () => {
    let visitors = 0;
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      visitors += 1;
      if (visitors === 1) return route(409, 'creation_expired');
      return issued(bodyOf(call).creationId);
    }, { locks: 'missing' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 2);
    const ids = visitorCalls(page).map((call) => bodyOf(call).creationId);
    expect(ids[0]).not.toBe(ids[1]);
    expect(record(page)).toMatchObject({ state: 'stored', creationId: ids[1] });
  });

  it('preserves the pending id when recovery is temporarily unavailable', async () => {
    let visitors = 0;
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      visitors += 1;
      if (visitors === 1) return route(503, 'recovery_temporarily_unavailable');
      return issued(bodyOf(call).creationId);
    }, { locks: 'missing' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 1);
    const first = String(record(page)?.creationId);
    expect(record(page)?.state).toBe('pending');
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(visitorCalls(page)).toHaveLength(1);
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 2);
    expect(bodyOf(visitorCalls(page)[1]!).creationId).toBe(first);
    expect(record(page)?.state).toBe('stored');
  });

  it('stops after one replacement when recovery is permanently unrecoverable', async () => {
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      return json(409, { error: TOKEN, code: 'creation_unrecoverable' });
    }, { locks: 'missing' });
    page.window.localStorage.setItem('messign_debug', '1');
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 2);
    expect(new Set(visitorCalls(page).map((call) => bodyOf(call).creationId)).size).toBe(2);
    expect(record(page)).toEqual({ v: 1, state: 'blocked' });
    messign(page.window)('visitor');
    await settled();
    expect(visitorCalls(page)).toHaveLength(2);
    expect(logs(page.window)).not.toContain(TOKEN);
  });

  it('cools down after issuance_disabled and does not retry inside that hour', async () => {
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      return route(403, 'issuance_disabled');
    }, { locks: 'missing' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 1);
    const saved = record(page);
    const creationId = saved?.creationId;
    expect(saved?.state).toBe('disabled');
    expect(saved?.reissues).toBe(0);
    expect(typeof creationId).toBe('string');
    const untilAt = Number(saved?.until);
    expect(untilAt).toBeGreaterThan(Date.now() + VISITOR_DISABLED_MS - 5_000);
    expect(untilAt).toBeLessThanOrEqual(Date.now() + VISITOR_DISABLED_MS + 5_000);
    messign(page.window)('visitor');
    messign(page.window)('visitor');
    await settled();
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(visitorCalls(page)).toHaveLength(1);
    expect(record(page)?.creationId).toBe(creationId);
  });

  it('rechecks issuance only when visitor is called after the cooldown', async () => {
    const creationId = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
    const storage = memoryStorage({
      [VISITOR_KEY]: JSON.stringify({ v: 1, state: 'disabled', until: Date.now() - 1, creationId, reissues: 0 }),
    });
    let visitors = 0;
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      visitors += 1;
      if (visitors === 1) return route(403, 'issuance_disabled');
      return issued(bodyOf(call).creationId);
    }, { storage, locks: 'missing' });
    init(page);
    await settled();
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(visitorCalls(page)).toHaveLength(0);
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 1);
    expect(bodyOf(visitorCalls(page)[0]!)).toEqual({ creationId });
    expect(record(page)?.state).toBe('disabled');
    expect(record(page)?.creationId).toBe(creationId);
    messign(page.window)('visitor');
    await settled();
    expect(visitorCalls(page)).toHaveLength(1);
    page.window.localStorage.setItem(VISITOR_KEY, JSON.stringify({ ...record(page), until: Date.now() - 1 }));
    await settled();
    expect(visitorCalls(page)).toHaveLength(1);
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 2);
    expect(bodyOf(visitorCalls(page)[1]!)).toEqual({ creationId });
    expect(record(page)).toMatchObject({ state: 'stored', visitorToken: TOKEN, creationId });
  });

  it('does not discard a stored visitor token when issuance is disabled', async () => {
    let visitors = 0;
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      visitors += 1;
      const body = bodyOf(call);
      if (visitors === 1) return issued(body.creationId);
      expect(body).toEqual({ visitorToken: TOKEN });
      return route(403, 'issuance_disabled');
    }, { locks: 'missing' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => record(page)?.state === 'stored');
    const creationId = record(page)?.creationId;
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 2);
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(visitorCalls(page)).toHaveLength(2);
    expect(record(page)).toMatchObject({ state: 'stored', visitorToken: TOKEN, creationId });
    expect(visitorCalls(page).filter((call) => 'creationId' in bodyOf(call))).toHaveLength(1);
  });

  it('clears an unknown visitor token and does not create a replacement', async () => {
    let visitors = 0;
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      visitors += 1;
      const body = bodyOf(call);
      if (visitors === 1) return issued(body.creationId);
      expect(body).toEqual({ visitorToken: TOKEN });
      return route(403, 'visitor_unknown');
    }, { locks: 'missing' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => record(page)?.state === 'stored');
    messign(page.window)('visitor');
    await until(() => record(page)?.state === 'blocked');
    expect(JSON.stringify(record(page))).not.toContain(TOKEN);
    const before = visitorCalls(page).length;
    messign(page.window)('visitor');
    await settled();
    expect(visitorCalls(page)).toHaveLength(before);
    expect(visitorCalls(page).some((call) => 'creationId' in bodyOf(call) && visitorCalls(page).indexOf(call) > 0)).toBe(false);
  });

  it('retries 429 with the same creation id', async () => {
    let visitors = 0;
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      visitors += 1;
      if (visitors === 1) return route(429, 'rate_limited');
      return issued(bodyOf(call).creationId);
    }, { locks: 'missing' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await new Promise((resolve) => { setTimeout(resolve, 300); });
    expect(visitorCalls(page)).toHaveLength(2);
    expect(bodyOf(visitorCalls(page)[0]!).creationId).toBe(bodyOf(visitorCalls(page)[1]!).creationId);
    expect(record(page)?.state).toBe('stored');
  });

  it('serializes two tabs on one storage key and does not create twice', async () => {
    const storage = memoryStorage();
    const locks = serialLocks();
    const handler = (_window: DOMWindow, call: Call): Response => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      const body = bodyOf(call);
      if (typeof body.visitorToken === 'string') return json(200, { status: 'active', expiresAt: EXPIRES });
      return issued(body.creationId);
    };
    const first = open(manual, handler, { storage, locks });
    const second = open(manual, handler, { storage, locks });
    init(first);
    init(second);
    await settled();
    messign(first.window)('visitor');
    messign(second.window)('visitor');
    await until(() => visitorCalls(first).length + visitorCalls(second).length >= 2);
    const created = [...visitorCalls(first), ...visitorCalls(second)].filter((call) => 'creationId' in bodyOf(call));
    expect(created).toHaveLength(1);
    expect(record(first)?.state).toBe('stored');
    expect(first.window.localStorage).toBe(second.window.localStorage);
  });

  it('creates one visitor when Web Locks are unavailable', async () => {
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      return issued(bodyOf(call).creationId);
    }, { locks: 'missing' });
    expect((page.window.navigator as Navigator & { locks?: unknown }).locks).toBeUndefined();
    init(page);
    await settled();
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length === 1);
    expect(record(page)?.state).toBe('stored');
  });

  it('sends nothing when the lock request is rejected', async () => {
    const page = open(manual, (_window, call) => {
      if (pathOf(call) !== RESOLVE) throw new Error(`unexpected ${call.url}`);
      return json(200, NONE);
    }, { locks: 'reject' });
    init(page);
    await settled();
    messign(page.window)('visitor');
    await settled();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(visitorCalls(page)).toHaveLength(0);
    expect(page.window.localStorage.getItem(VISITOR_KEY)).toBeNull();
  });

  it('does not send a second creation after the lock sees a stored visitor', async () => {
    const locks = serialLocks();
    const page = open(manual, (_window, call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      const body = bodyOf(call);
      if (typeof body.visitorToken === 'string') return json(200, { status: 'active', expiresAt: EXPIRES });
      return issued(body.creationId);
    }, { locks });
    init(page);
    await settled();
    messign(page.window)('visitor');
    messign(page.window)('visitor');
    await until(() => visitorCalls(page).length >= 2);
    const created = visitorCalls(page).filter((call) => 'creationId' in bodyOf(call));
    expect(created).toHaveLength(1);
    expect(bodyOf(visitorCalls(page)[1]!)).toEqual({ visitorToken: TOKEN });
  });
});
