import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sdkDir = path.join(repo, 'client', 'public', 'sdk', 'v1');
const SECRET = `Qz7_${'0'.repeat(28)}`;
const SITE = `msk_abcdefgh_${SECRET}`;
const ORIGIN = 'https://shop.example.com';
const CONSENT_KEY = `msdk:v1:consent:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const POLICY = '/api/engage/website/v1/consent/policy';
const EVENTS = '/api/engage/website/v1/events';
const RESOLVE = '/api/engage/website/v1/resolve';
const VISITORS = '/api/engage/website/v1/visitors';
const CLIENT = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const RECEIPT = '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const EXPIRES = '2099-01-01T00:00:00.000Z';
const TEXT = 'Track how this shop is used.';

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

function open(handler: (call: Call) => Response | Promise<Response>): Page {
  const { loader, runtime } = built();
  const calls: Call[] = [];
  const html = '<!DOCTYPE html><body><script>__LOADER__</script></body>'.split('__LOADER__').join(loader);
  const dom = new JSDOM(html, {
    url: `${ORIGIN}/products/shoe`,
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

function messign(window: DOMWindow): (...args: unknown[]) => void {
  return (window as unknown as { Messign: (...args: unknown[]) => void }).Messign;
}

function init(page: Page): void {
  messign(page.window)('init', { siteKey: SITE });
}

async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 160; i += 1) {
    await new Promise((resolve) => { setTimeout(resolve, 25); });
    if (ready()) return;
  }
  throw new Error('timed out waiting for the condition');
}

function grantConsent(page: Page, decisions: Record<string, string> = { essential: 'granted', analytics: 'granted' }): void {
  page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify({
    v: 1, clientConsentId: CLIENT, policyVersion: 1, decisions, pending: null, receiptId: RECEIPT, recordedAt: EXPIRES, previous: null,
  }));
}

describe('website events (Messign track/page)', () => {
  it('drops an event with no consent decision at all, and never calls /events', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'product_view' });
    await until(() => page.calls.some((call) => pathOf(call) === POLICY));
    await new Promise((resolve) => { setTimeout(resolve, 2100); });
    expect(page.calls.filter((call) => pathOf(call) === EVENTS)).toHaveLength(0);
  });

  it('sends a granted event, defaulting category to analytics, with the clientConsentId and policy version', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      return json(200, { results: [{ clientEventId: bodyOf(call).events ? (bodyOf(call).events as Array<{ clientEventId: string }>)[0]!.clientEventId : '', accepted: true }] });
    });
    grantConsent(page);
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'product_view', properties: { sku: 'abc' } });
    await until(() => page.calls.some((call) => pathOf(call) === EVENTS));
    const post = page.calls.find((call) => pathOf(call) === EVENTS)!;
    const body = bodyOf(post);
    expect(body.clientConsentId).toBe(CLIENT);
    expect(body.policyVersion).toBe(1);
    expect(body.events).toEqual([expect.objectContaining({ name: 'product_view', category: 'analytics', properties: { sku: 'abc' } })]);
    expect(post.init.credentials).toBe('omit');
    expect((post.init.headers as Record<string, string>)['X-Site-Key']).toBe(SITE);
  });

  it('drops an event whose explicit category was not granted', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    });
    grantConsent(page, { essential: 'granted', analytics: 'denied' });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'newsletter_signup', category: 'website_marketing' });
    await until(() => page.calls.some((call) => pathOf(call) === POLICY));
    await new Promise((resolve) => { setTimeout(resolve, 2100); });
    expect(page.calls.filter((call) => pathOf(call) === EVENTS)).toHaveLength(0);
  });

  it('ignores a malformed track payload', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      throw new Error(`unexpected ${call.url}`);
    });
    grantConsent(page);
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    expect(() => messign(page.window)('track', { name: 'Not Valid!' })).not.toThrow();
    expect(() => messign(page.window)('track', 'not-an-object')).not.toThrow();
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    expect(page.calls.some((call) => pathOf(call) === POLICY)).toBe(false);
  });

  it('batches several track calls made within the debounce window into one request', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      const events = bodyOf(call).events as Array<{ clientEventId: string }>;
      return json(200, { results: events.map((event) => ({ clientEventId: event.clientEventId, accepted: true })) });
    });
    grantConsent(page);
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'product_view' });
    messign(page.window)('track', { name: 'click' });
    messign(page.window)('track', { name: 'search' });
    await until(() => page.calls.some((call) => pathOf(call) === EVENTS));
    const post = page.calls.find((call) => pathOf(call) === EVENTS)!;
    const names = (bodyOf(post).events as Array<{ name: string }>).map((event) => event.name);
    expect(names).toEqual(['product_view', 'click', 'search']);
    expect(page.calls.filter((call) => pathOf(call) === EVENTS)).toHaveLength(1);
  });

  it('page sends page_view with url, referrer, and title, merged with caller properties', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      const events = bodyOf(call).events as Array<{ clientEventId: string }>;
      return json(200, { results: events.map((event) => ({ clientEventId: event.clientEventId, accepted: true })) });
    });
    grantConsent(page);
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('page', { properties: { variant: 'b' } });
    await until(() => page.calls.some((call) => pathOf(call) === EVENTS));
    const post = page.calls.find((call) => pathOf(call) === EVENTS)!;
    const event = (bodyOf(post).events as Array<{ name: string; properties: Record<string, unknown> }>)[0]!;
    expect(event.name).toBe('page_view');
    expect(event.properties).toMatchObject({ url: `${ORIGIN}/products/shoe`, variant: 'b' });
    expect(event.properties).toHaveProperty('referrer');
    expect(event.properties).toHaveProperty('title');
  });

  /** A page of a visitor with these choices, whose browser asks for a visitor as `answer` says. */
  function shop(decisions: Record<string, string>, answer: (body: Record<string, unknown>) => Response | Promise<Response>, record: Record<string, unknown> = {}): Page {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      if (pathOf(call) === VISITORS) return answer(bodyOf(call));
      const events = bodyOf(call).events as Array<{ clientEventId: string }>;
      return json(200, { results: events.map((event) => ({ clientEventId: event.clientEventId, accepted: true })) });
    });
    grantConsent(page, decisions);
    const key = CONSENT_KEY;
    page.window.localStorage.setItem(key, JSON.stringify({ ...JSON.parse(page.window.localStorage.getItem(key)!), ...record }));
    init(page);
    return page;
  }
  const NEW_TOKEN = `mvi_${'b'.repeat(43)}`;
  const issue = (body: Record<string, unknown>): Response => json(201, { visitorToken: NEW_TOKEN, expiresAt: EXPIRES, creationId: body.creationId });
  const started = (page: Page): Promise<void> => until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
  const asked = (page: Page): Call[] => page.calls.filter((call) => pathOf(call) === VISITORS);
  const sent = (page: Page): Call[] => page.calls.filter((call) => pathOf(call) === EVENTS);

  it('makes a visitor of whoever accepted analytics, once, and the first events already carry it', async () => {
    const page = shop({ essential: 'granted', analytics: 'granted' }, async (body) => {
      await new Promise((resolve) => { setTimeout(resolve, 2300); }); // slower than the events wait by themselves
      return issue(body);
    });
    await started(page);
    messign(page.window)('page');
    messign(page.window)('track', { name: 'purchase' });
    await until(() => sent(page).length > 0);
    expect(asked(page).map(bodyOf)).toEqual([{ creationId: expect.any(String), receiptId: RECEIPT }]);
    expect(sent(page).map((call) => [bodyOf(call).visitorToken, (bodyOf(call).events as unknown[]).length])).toEqual([[NEW_TOKEN, 2]]);
    messign(page.window)('track', { name: 'later' });
    await until(() => sent(page).length > 1);
    expect(asked(page)).toHaveLength(1);
    expect(bodyOf(sent(page)[1]!).visitorToken).toBe(NEW_TOKEN);
  });

  it('does not make a visitor without a saved yes to analytics', async () => {
    const cases: Array<[Record<string, string>, Record<string, unknown>]> = [
      [{ essential: 'granted', analytics: 'denied', website_marketing: 'granted' }, {}],
      [{ essential: 'granted', analytics: 'withdrawn', website_marketing: 'granted' }, {}],
      [{ essential: 'granted', analytics: 'granted', website_marketing: 'granted' }, { receiptId: null }],
    ];
    await Promise.all(cases.map(async ([decisions, record]) => {
      const page = shop(decisions, () => { throw new Error('no visitor may be asked for'); }, record);
      await started(page);
      messign(page.window)('track', { name: 'page_view' });
      messign(page.window)('track', { name: 'offer_seen', category: 'website_marketing' });
      await until(() => sent(page).length > 0);
      expect(asked(page)).toHaveLength(0);
      expect(bodyOf(sent(page)[0]!)).not.toHaveProperty('visitorToken');
    }));
  });

  it('sends the events without a visitor when the server gives none, and does not keep asking', async () => {
    const page = shop({ essential: 'granted', analytics: 'granted' }, () => json(403, { error: 'Consent is required', code: 'consent_required' }));
    await started(page);
    for (let round = 1; round <= 4; round += 1) {
      messign(page.window)('track', { name: 'click' });
      await until(() => sent(page).length === round);
    }
    expect(bodyOf(sent(page)[3]!)).not.toHaveProperty('visitorToken');
    expect(asked(page)).toHaveLength(2);
  }, 15_000);

  it('does not hold the events back for a server that takes too long, nor for a page that closes', async () => {
    const never = (): Promise<Response> => new Promise(() => undefined);
    const [slow, closing] = [shop({ essential: 'granted', analytics: 'granted' }, never), shop({ essential: 'granted', analytics: 'granted' }, never)];
    await Promise.all([started(slow), started(closing)]);
    messign(slow.window)('track', { name: 'click' });
    messign(closing.window)('track', { name: 'click' });
    await until(() => asked(closing).length > 0);
    const host = closing.window as unknown as { dispatchEvent: (event: Event) => boolean; Event: new (type: string) => Event };
    host.dispatchEvent(new host.Event('pagehide'));
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(sent(closing)).toHaveLength(1);
    expect(sent(slow)).toHaveLength(0);
    for (let i = 0; i < 3 && sent(slow).length === 0; i += 1) await until(() => sent(slow).length > 0).catch(() => undefined);
    expect(sent(slow)).toHaveLength(1);
  }, 15_000);

  it('attaches a stored visitor token when one exists', async () => {
    const TOKEN = `mvi_${'a'.repeat(43)}`;
    const VISITOR_KEY = `msdk:v1:visitor:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      const events = bodyOf(call).events as Array<{ clientEventId: string }>;
      return json(200, { results: events.map((event) => ({ clientEventId: event.clientEventId, accepted: true })) });
    });
    grantConsent(page);
    page.window.localStorage.setItem(VISITOR_KEY, JSON.stringify({ v: 1, state: 'stored', creationId: CLIENT, visitorToken: TOKEN, expiresAt: EXPIRES }));
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'purchase' });
    await until(() => page.calls.some((call) => pathOf(call) === EVENTS));
    const post = page.calls.find((call) => pathOf(call) === EVENTS)!;
    expect(bodyOf(post).visitorToken).toBe(TOKEN);
  });

  it('a 409 stale_policy drops the batch and makes the next track refetch the policy', async () => {
    let version = 1;
    let policyCalls = 0;
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) { policyCalls += 1; return json(200, policy(version)); }
      return json(409, { error: 'Policy version is not current', code: 'stale_policy' });
    });
    grantConsent(page);
    // A visitor already, so that every read of the policy here is for the events.
    page.window.localStorage.setItem(`msdk:v1:visitor:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`, JSON.stringify({ v: 1, state: 'stored', creationId: CLIENT, visitorToken: NEW_TOKEN, expiresAt: EXPIRES }));
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'click' });
    await until(() => page.calls.some((call) => pathOf(call) === EVENTS));
    expect(policyCalls).toBe(1);
    version = 2;
    messign(page.window)('track', { name: 'click' });
    await until(() => policyCalls === 2);
  });

  it('flushes immediately on pagehide rather than waiting for the debounce timer', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      const events = bodyOf(call).events as Array<{ clientEventId: string }>;
      return json(200, { results: events.map((event) => ({ clientEventId: event.clientEventId, accepted: true })) });
    });
    grantConsent(page);
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'click' });
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(page.calls.some((call) => pathOf(call) === EVENTS)).toBe(false);
    const host = page.window as unknown as { dispatchEvent: (event: Event) => boolean; Event: new (type: string) => Event };
    host.dispatchEvent(new host.Event('pagehide'));
    await until(() => page.calls.some((call) => pathOf(call) === EVENTS));
  });

  it('drops an event whose properties exceed the size cap', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      throw new Error(`unexpected ${call.url}`);
    });
    grantConsent(page);
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('track', { name: 'click', properties: { blob: 'x'.repeat(5000) } });
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    expect(page.calls.some((call) => pathOf(call) === POLICY)).toBe(false);
  });
});

describe('a request the server refused for its limit (WP-47)', () => {
  const refused = (code: string, retryAfter?: string): Response => ({
    ...json(429, { error: 'Rate limit exceeded', code }),
    headers: { get: (name: string) => (name.toLowerCase() === 'retry-after' ? retryAfter ?? null : null) },
  } as unknown as Response);
  const accepted = (call: Call): Response => json(200, { results: (bodyOf(call).events as Array<{ clientEventId: string }>).map((event) => ({ clientEventId: event.clientEventId, accepted: true })) });
  const pause = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });

  async function shop(events: (call: Call, n: number) => Response): Promise<{ page: Page; sent: () => Call[] }> {
    let n = 0;
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      // No visitor here (ADR-057 asks for one with the first event): this is about the event calls.
      if (pathOf(call) === VISITORS) return json(403, { error: 'Consent is required', code: 'consent_required' });
      n += 1;
      return events(call, n);
    });
    grantConsent(page);
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    return { page, sent: () => page.calls.filter((call) => pathOf(call) === EVENTS) };
  }

  it('keeps the events and sends them when the window is open again, not before', async () => {
    const { page, sent } = await shop((call, n) => (n === 1 ? refused('rate_limited', '6') : accepted(call)));
    messign(page.window)('track', { name: 'click' });
    await until(() => sent().length === 1);
    const first = Date.now();
    await pause(4500);
    expect(sent()).toHaveLength(1);
    await until(() => sent().length === 2);
    expect(Date.now() - first).toBeGreaterThanOrEqual(5900);
    expect(bodyOf(sent()[1]!).events).toEqual(bodyOf(sent()[0]!).events);
  }, 20_000);

  it('stops sending for this page when the website\'s events for the day are used up', async () => {
    const { page, sent } = await shop(() => refused('quota_exceeded'));
    messign(page.window)('track', { name: 'click' });
    await until(() => sent().length === 1);
    messign(page.window)('track', { name: 'search' });
    await pause(2600);
    expect(sent()).toHaveLength(1);
  });

  it('does not try the site check again within a window that stays closed', async () => {
    const page = open(() => refused('rate_limited', '30'));
    init(page);
    await until(() => page.calls.length > 0);
    await pause(700);
    expect(page.calls).toHaveLength(1);
  });
});
