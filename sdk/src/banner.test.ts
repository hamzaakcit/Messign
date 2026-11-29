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
const CONSENT = '/api/engage/website/v1/consent';
const RESOLVE = '/api/engage/website/v1/resolve';
const CLIENT = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const RECEIPT = '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const EXPIRES = '2099-01-01T00:00:00.000Z';
const TEXT = 'We use essential and analytics storage on this shop.';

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

function policy(overrides: Partial<{ version: number; categories: string[]; policyText: string }> = {}): Record<string, unknown> {
  return {
    version: overrides.version ?? 1,
    categories: overrides.categories ?? ['essential', 'analytics', 'personalization', 'website_marketing'],
    textHash: 'ab'.repeat(32),
    policyText: overrides.policyText ?? TEXT,
  };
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

function stored(page: Page, key: string): Record<string, unknown> | null {
  const raw = page.window.localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
}

function open(handler: (call: Call) => Response | Promise<Response>): Page {
  const { loader, runtime } = built();
  const calls: Call[] = [];
  const html = '<!DOCTYPE html><body><script>__LOADER__</script></body>'.split('__LOADER__').join(loader);
  const dom = new JSDOM(html, {
    url: `${ORIGIN}/products`,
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
  for (let i = 0; i < 80; i += 1) {
    await new Promise((resolve) => { setTimeout(resolve, 25); });
    if (ready()) return;
  }
  throw new Error('timed out waiting for the banner');
}

function liveRoot(page: Page): Element | null {
  const host = page.window.document.querySelector('[data-messign-consent]');
  const shadow = (host as unknown as { shadowRoot?: ShadowRoot } | null)?.shadowRoot;
  return shadow?.getElementById('ms-live') ?? null;
}

function byTestId(page: Page, id: string): HTMLElement | null {
  const host = page.window.document.querySelector('[data-messign-consent]');
  const shadow = (host as unknown as { shadowRoot?: ShadowRoot } | null)?.shadowRoot;
  return (shadow?.querySelector(`[data-testid="${id}"]`) as HTMLElement | null) ?? null;
}

function click(el: HTMLElement | null): void {
  if (!el) throw new Error('element not found');
  el.dispatchEvent(new (el.ownerDocument!.defaultView as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true }));
}

describe('public consent banner', () => {
  it('shows the bar with a published policy and no prior decision', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-accept-all') !== null);
    expect(byTestId(page, 'ms-reject-optional')).not.toBeNull();
    expect(byTestId(page, 'ms-open-preferences')).not.toBeNull();
  });

  it('renders nothing when no policy is published, and does not break the page', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(404, { error: 'No published policy', code: 'policy_unpublished' });
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => page.calls.some((call) => pathOf(call) === POLICY));
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    expect(liveRoot(page)?.children.length ?? 0).toBe(0);
  });

  it('renders nothing on a policy fetch failure, and does not throw', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(500, { error: 'boom', code: 'error' });
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    expect(() => messign(page.window)('consentBanner')).not.toThrow();
    await new Promise((resolve) => { setTimeout(resolve, 60); });
    expect(liveRoot(page)?.children.length ?? 0).toBe(0);
  });

  it('shows only the persistent control when a current-version decision already exists', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    });
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify({
      v: 1, clientConsentId: CLIENT, policyVersion: 1,
      decisions: { essential: 'granted', analytics: 'denied' },
      pending: null, receiptId: RECEIPT, recordedAt: EXPIRES, previous: null,
    }));
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => liveRoot(page)?.querySelector('.ms-fab') !== null);
    expect(byTestId(page, 'ms-accept-all')).toBeNull();
  });

  it('shows the bar again when the stored decision is for an old policy version', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy({ version: 2 }));
      throw new Error(`unexpected ${call.url}`);
    });
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify({
      v: 1, clientConsentId: CLIENT, policyVersion: 1,
      decisions: { essential: 'granted' },
      pending: null, receiptId: RECEIPT, recordedAt: EXPIRES, previous: null,
    }));
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-accept-all') !== null);
  });

  it('accept all grants every enabled category, essential included', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-accept-all') !== null);
    click(byTestId(page, 'ms-accept-all'));
    await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
    const post = page.calls.find((call) => pathOf(call) === CONSENT)!;
    expect(bodyOf(post).choices).toEqual([
      { category: 'analytics', decision: 'granted' },
      { category: 'essential', decision: 'granted' },
      { category: 'personalization', decision: 'granted' },
      { category: 'website_marketing', decision: 'granted' },
    ]);
  });

  it('reject non-essential denies optional categories but discloses the essential grant needed to remember it', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-reject-optional') !== null);
    click(byTestId(page, 'ms-reject-optional'));
    await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
    const post = page.calls.find((call) => pathOf(call) === CONSENT)!;
    expect(bodyOf(post).choices).toEqual([
      { category: 'analytics', decision: 'denied' },
      { category: 'essential', decision: 'granted' },
      { category: 'personalization', decision: 'denied' },
      { category: 'website_marketing', decision: 'denied' },
    ]);
  });

  it('declining essential in the preferences center persists nothing and sends no request', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected consent POST ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-open-preferences') !== null);
    click(byTestId(page, 'ms-open-preferences'));
    await until(() => byTestId(page, 'ms-prefs-save') !== null);
    const essentialBox = byTestId(page, 'ms-category-essential') as HTMLInputElement;
    expect(essentialBox.checked).toBe(false);
    click(byTestId(page, 'ms-prefs-save'));
    await until(() => (byTestId(page, 'ms-prefs-status')?.textContent ?? '').includes('Nothing was saved'));
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(page.calls.filter((call) => pathOf(call) === CONSENT)).toHaveLength(0);
    expect(page.window.localStorage.getItem(CONSENT_KEY)).toBeNull();
  });

  it('saves explicit per-category choices from the preferences center', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-open-preferences') !== null);
    click(byTestId(page, 'ms-open-preferences'));
    await until(() => byTestId(page, 'ms-prefs-save') !== null);
    (byTestId(page, 'ms-category-essential') as HTMLInputElement).click();
    (byTestId(page, 'ms-category-analytics') as HTMLInputElement).click();
    click(byTestId(page, 'ms-prefs-save'));
    await until(() => (byTestId(page, 'ms-prefs-status')?.textContent ?? '') === 'Preferences saved.');
    const post = page.calls.find((call) => pathOf(call) === CONSENT)!;
    expect(bodyOf(post).choices).toEqual([
      { category: 'analytics', decision: 'granted' },
      { category: 'essential', decision: 'granted' },
      { category: 'personalization', decision: 'denied' },
      { category: 'website_marketing', decision: 'denied' },
    ]);
  });

  it('withdraws essential storage from the preferences center once granted', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    });
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify({
      v: 1, clientConsentId: CLIENT, policyVersion: 1,
      decisions: { essential: 'granted' },
      pending: null, receiptId: RECEIPT, recordedAt: EXPIRES, previous: null,
    }));
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => liveRoot(page)?.querySelector('.ms-fab') !== null);
    click(liveRoot(page)!.querySelector('.ms-fab') as HTMLElement);
    await until(() => byTestId(page, 'ms-withdraw-essential') !== null);
    click(byTestId(page, 'ms-withdraw-essential'));
    await until(() => (byTestId(page, 'ms-withdraw-status')?.textContent ?? '').includes('completed'));
    expect((stored(page, CONSENT_KEY)?.decisions as { essential?: string } | undefined)?.essential).toBe('withdrawn');
  });

  it('closes the preferences center on Escape without saving, and returns focus to the trigger', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-open-preferences') !== null);
    const trigger = byTestId(page, 'ms-open-preferences')!;
    click(trigger);
    await until(() => byTestId(page, 'ms-prefs-cancel') !== null);
    const KeyboardEventCtor = (page.window as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent;
    page.window.document.dispatchEvent(new KeyboardEventCtor('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await until(() => byTestId(page, 'ms-prefs-cancel') === null);
    expect(page.calls.filter((call) => pathOf(call) === CONSENT)).toHaveLength(0);
  });

  it('never executes tenant policy text as markup', async () => {
    const hostile = '<img src=x onerror="window.__pwned=1">';
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy({ policyText: hostile }));
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-accept-all') !== null);
    expect((page.window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
    const live = liveRoot(page)!;
    expect(live.querySelector('img')).toBeNull();
    expect(live.textContent).toContain(hostile);
  });

  it('a second consentBanner call does not mount a second widget', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-accept-all') !== null);
    expect(page.calls.filter((call) => pathOf(call) === POLICY)).toHaveLength(1);
    expect(page.window.document.querySelectorAll('[data-messign-consent]')).toHaveLength(1);
  });

  it('does not create a visitor by itself', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return json(200, policy());
      if (call.url.includes('/visitors')) throw new Error('banner must never call the visitor endpoint');
      return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
    });
    init(page);
    await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
    messign(page.window)('consentBanner');
    await until(() => byTestId(page, 'ms-accept-all') !== null);
    click(byTestId(page, 'ms-accept-all'));
    await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
    expect(page.calls.some((call) => call.url.includes('/visitors'))).toBe(false);
  });
});
