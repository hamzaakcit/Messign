import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';
import { parseBannerOptions } from './banner.js';
import { BANNER_COPY, BANNER_LOCALES } from './bannerCopy.js';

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

interface OpenOptions {
  /** `<html lang>` of the shop's page. */
  lang?: string;
  /** An inline script that runs before the loader, as a page would write it. */
  before?: string;
  storageBlocked?: boolean;
  /** Waits run a hundred times faster. */
  fast?: boolean;
}

function open(handler: (call: Call) => Response | Promise<Response>, options: OpenOptions = {}): Page {
  const { loader, runtime } = built();
  const calls: Call[] = [];
  const lang = options.lang === undefined ? '' : ` lang="${options.lang}"`;
  const before = options.before ? `<script>${options.before}</script>` : '';
  const html = `<!DOCTYPE html><html${lang}><body>${before}<script>__LOADER__</script></body></html>`.split('__LOADER__').join(loader);
  const dom = new JSDOM(html, {
    url: `${ORIGIN}/products`,
    runScripts: 'dangerously',
    beforeParse(window) {
      if (options.storageBlocked) {
        Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
      }
      window.setTimeout = (options.fast
        ? (fn: () => void, ms = 0) => globalThis.setTimeout(fn, ms / 100)
        : globalThis.setTimeout.bind(globalThis)) as typeof window.setTimeout;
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

  it('asks for the policy again after a refusal, and then shows the bar in the language last asked for', async () => {
    const refusals: Array<() => Response> = [
      () => { throw new TypeError('Failed to fetch'); }, // a refused preflight, as the page sees it
      () => json(429, { error: 'Rate limit exceeded', code: 'rate_limited' }),
      () => json(503, {}),
    ];
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === POLICY) return refusals.shift()?.() ?? json(200, policy());
      throw new Error(`unexpected ${call.url}`);
    }, { fast: true });
    init(page);
    messign(page.window)('consentBanner', { locale: 'en' });
    messign(page.window)('consentBanner', { locale: 'tr' });
    await until(() => byTestId(page, 'ms-accept-all') !== null);
    expect(refusals).toHaveLength(0);
    await until(() => byTestId(page, 'ms-accept-all')?.textContent === BANNER_COPY.tr.acceptAll);
    expect(page.window.document.querySelectorAll('[data-messign-consent]')).toHaveLength(1);
  });

  it('gives up after four tries, and does not repeat an answer that will not change', async () => {
    for (const [status, body, tries] of [
      [429, { code: 'rate_limited' }, 4],
      [401, { code: 'invalid_site_key' }, 1],
      [404, { code: 'policy_unpublished' }, 1],
      [200, { version: 'x' }, 1],
    ] as const) {
      const page = open((call) => {
        if (pathOf(call) === RESOLVE) return json(200, NONE);
        if (pathOf(call) === POLICY) return json(status, body);
        throw new Error(`unexpected ${call.url}`);
      }, { fast: true });
      init(page);
      messign(page.window)('consentBanner');
      await new Promise((resolve) => { setTimeout(resolve, 1_300); });
      expect(page.calls.filter((call) => pathOf(call) === POLICY), String(status)).toHaveLength(tries);
      expect(byTestId(page, 'ms-accept-all')).toBeNull();
    }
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

  it('gets out of the way once the choice is saved, leaving the control to change it', async () => {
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
    expect(byTestId(page, 'ms-accept-all')).not.toBeNull();
    await until(() => byTestId(page, 'ms-accept-all') === null);
    expect(page.window.document.querySelector('[data-messign-consent]')!.shadowRoot!.querySelector('.ms-fab')).not.toBeNull();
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

  it('closes the preferences center by itself once the choice is saved, and leaves the control', async () => {
    const page = await openBanner();
    await openDialog(page);
    (byTestId(page, 'ms-category-essential') as HTMLInputElement).click();
    click(byTestId(page, 'ms-prefs-save'));
    await until(() => byTestId(page, 'ms-prefs-status')?.textContent === 'Preferences saved.');
    expect((byTestId(page, 'ms-prefs-cancel') as HTMLButtonElement).disabled).toBe(true);
    expect(hostOf(page).shadowRoot!.querySelector<HTMLButtonElement>('.ms-close')!.disabled).toBe(false);
    await until(() => byTestId(page, 'ms-prefs-save') === null);
    const control = liveRoot(page)!.querySelector('.ms-fab');
    expect(control).not.toBeNull();
    expect(hostOf(page).shadowRoot!.activeElement).toBe(control);
  });

  it('does not say "saved" when the server refused the choice, and keeps showing what still counts', async () => {
    const page = await openBanner({}, {}, (call) => {
      if (pathOf(call) !== CONSENT || !(bodyOf(call).choices as Array<{ decision: string }>).some((c) => c.decision === 'withdrawn')) return shop(call);
      return json(409, { error: 'Decision is not allowed', code: 'invalid_transition' });
    });
    click(byTestId(page, 'ms-accept-all'));
    await until(() => liveRoot(page)!.querySelector('.ms-fab') !== null);
    click(liveRoot(page)!.querySelector<HTMLElement>('.ms-fab'));
    (byTestId(page, 'ms-category-analytics') as HTMLInputElement).click();
    click(byTestId(page, 'ms-prefs-save'));
    await until(() => byTestId(page, 'ms-prefs-status')?.textContent === 'This could not be saved yet. You can try again.');
    expect((stored(page, CONSENT_KEY)!.decisions as Record<string, string>).analytics).toBe('granted');
  });

  it('does not close a preferences center that was opened again right after a save', async () => {
    const page = await openBanner();
    await openDialog(page);
    (byTestId(page, 'ms-category-essential') as HTMLInputElement).click();
    click(byTestId(page, 'ms-prefs-save'));
    await until(() => byTestId(page, 'ms-prefs-status')?.textContent === 'Preferences saved.');
    click(hostOf(page).shadowRoot!.querySelector<HTMLElement>('.ms-close'));
    click(liveRoot(page)!.querySelector<HTMLElement>('.ms-fab'));
    expect(hostOf(page).shadowRoot!.querySelector('.ms-cat-state')?.textContent).toBe('(currently granted)');
    await new Promise((resolve) => { setTimeout(resolve, 1_700); });
    expect(byTestId(page, 'ms-prefs-save')).not.toBeNull();
  });

  it('keeps the preferences center open when the choice could not be saved', async () => {
    const page = await openBanner({}, {}, (call) => (pathOf(call) === CONSENT ? json(500, { error: 'boom', code: 'error' }) : shop(call)));
    await openDialog(page);
    (byTestId(page, 'ms-category-essential') as HTMLInputElement).click();
    click(byTestId(page, 'ms-prefs-save'));
    await until(() => byTestId(page, 'ms-prefs-status')?.textContent === 'This could not be saved yet. You can try again.');
    await new Promise((resolve) => { setTimeout(resolve, 1_700); });
    expect((byTestId(page, 'ms-prefs-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('stops asking when the preferences center was closed while the choice was still being saved', async () => {
    let answer: (response: Response) => void = () => {};
    const page = await openBanner({}, {}, (call) => (pathOf(call) === CONSENT ? new Promise<Response>((resolve) => { answer = resolve; }) : shop(call)));
    await openDialog(page);
    (byTestId(page, 'ms-category-essential') as HTMLInputElement).click();
    click(byTestId(page, 'ms-prefs-save'));
    await until(() => page.calls.some((call) => pathOf(call) === CONSENT));
    const KeyboardEventCtor = (page.window as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent;
    page.window.document.dispatchEvent(new KeyboardEventCtor('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(byTestId(page, 'ms-accept-all')).not.toBeNull();
    answer(json(200, { receiptId: RECEIPT, recordedAt: EXPIRES }));
    await until(() => liveRoot(page)!.querySelector('.ms-fab') !== null);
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

/** A shop with a published policy whose consent submissions succeed. */
function shop(call: Call): Response {
  if (pathOf(call) === RESOLVE) return json(200, NONE);
  if (pathOf(call) === POLICY) return json(200, policy());
  return json(200, { receiptId: RECEIPT, recordedAt: EXPIRES });
}

async function openBanner(payload?: unknown, options: OpenOptions = {}, handler: (call: Call) => Response | Promise<Response> = shop): Promise<Page> {
  const page = open(handler, options);
  init(page);
  await until(() => page.calls.some((call) => pathOf(call) === RESOLVE));
  if (payload === undefined) messign(page.window)('consentBanner');
  else messign(page.window)('consentBanner', payload);
  await until(() => (liveRoot(page)?.children.length ?? 0) > 0);
  return page;
}

function hostOf(page: Page): HTMLElement {
  return page.window.document.querySelector('[data-messign-consent]') as HTMLElement;
}

/** Every label a visitor can see or hear in `scope`, in order: button and dialog names, then text. */
function spoken(scope: Element): string[] {
  const names = [scope, ...scope.querySelectorAll('[aria-label]')]
    .map((el) => el.getAttribute('aria-label'))
    .filter((name): name is string => name !== null);
  const text: string[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === 3 && node.textContent?.trim()) text.push(node.textContent.trim());
    node.childNodes.forEach(walk);
  };
  walk(scope);
  return [...names, ...text];
}

async function openDialog(page: Page): Promise<Element> {
  click(byTestId(page, 'ms-open-preferences'));
  await until(() => byTestId(page, 'ms-prefs-save') !== null);
  return hostOf(page).shadowRoot!.querySelector('[role="dialog"]')!;
}

const ENGLISH_BAR = ['Privacy choices', TEXT, 'Accept all', 'Reject non-essential', 'Preferences', 'Consent management by', 'Messign'];
const ENGLISH_DIALOG = [
  'Close preferences', '×', 'Privacy preferences', 'Published policy, version 1.', TEXT,
  'Essential', '(currently unset)', 'Required to remember your choice on this site and, if you are recognized as a visitor, to keep that identifier in this browser.',
  'Analytics', '(currently unset)', 'Measures how this website is used.',
  'Personalization', '(currently unset)', 'Remembers on-site preferences that are not required to store a visitor identifier.',
  'Website marketing', '(currently unset)', 'Allows marketing on this website for this browser. Separate from consent to be contacted by email, SMS, calls, or WhatsApp.',
  'Saving any choice requires Essential, so your browser has somewhere to remember it. Unchecking Essential means nothing here can be remembered, and you will be asked again.',
  'Close without saving', 'Save preferences',
];

describe('consent banner language', () => {
  it('stays in English without the option, even on a page marked as Turkish', async () => {
    const page = await openBanner(undefined, { lang: 'tr' });
    expect(spoken(liveRoot(page)!.firstElementChild!)).toEqual(ENGLISH_BAR);
    expect(spoken(await openDialog(page))).toEqual(ENGLISH_DIALOG);
    expect(hostOf(page).shadowRoot!.querySelector<HTMLElement>('.ms-root')!.lang).toBe('en');
  });

  it.each([['de'], ['TR'], ['tr-TR'], [''], [null], [7], [['tr']], ['constructor'], ['__proto__']])('shows English for the unknown language %j', async (locale) => {
    const page = await openBanner({ locale });
    expect(spoken(liveRoot(page)!.firstElementChild!)).toEqual(ENGLISH_BAR);
  });

  it('shows the bar and the preferences dialog in Turkish', async () => {
    const page = await openBanner({ locale: 'tr' });
    const tr = BANNER_COPY.tr;
    expect(spoken(liveRoot(page)!.firstElementChild!)).toEqual([
      'Gizlilik seçimleri', TEXT, 'Tümünü kabul et', 'Gerekli olmayanları reddet', 'Tercihler', 'İzin yönetimi:', 'Messign',
    ]);
    expect(spoken(await openDialog(page))).toEqual([
      'Tercihleri kapat', '×', 'Gizlilik tercihleri', 'Yayımlanan politika, sürüm 1.', TEXT,
      'Gerekli', '(şu anda seçilmedi)', tr.categories.essential.purpose,
      'Analitik', '(şu anda seçilmedi)', tr.categories.analytics.purpose,
      'Kişiselleştirme', '(şu anda seçilmedi)', tr.categories.personalization.purpose,
      'Web sitesi pazarlaması', '(şu anda seçilmedi)', tr.categories.website_marketing.purpose,
      tr.essentialNote, 'Kaydetmeden kapat', 'Tercihleri kaydet',
    ]);
  });

  it('marks its own language, and leaves the policy text in the language of the page', async () => {
    const page = await openBanner({ locale: 'tr' }, { lang: 'de' });
    // Not on the host: its `all: initial` would keep the language from the text inside.
    expect(hostOf(page).shadowRoot!.querySelector<HTMLElement>('.ms-root')!.lang).toBe('tr');
    expect(liveRoot(page)!.querySelector<HTMLElement>('.ms-text')!.lang).toBe('de');
    const dialog = await openDialog(page);
    expect(dialog.closest<HTMLElement>('.ms-overlay')!.lang).toBe('tr');
    expect(dialog.querySelector<HTMLElement>('.ms-policy')!.lang).toBe('de');
    // Uppercased by the stylesheet: under Turkish rules the name would read MESSİGN.
    expect(liveRoot(page)!.querySelector<HTMLElement>('.ms-badge span')!.lang).toBe('en');
  });

  const TR = 'Seçiminizi bu tarayıcıda saklarız.';
  const EN = 'We keep your choice in this browser.';
  const bilingual = (call: Call): Response => (pathOf(call) === POLICY ? json(200, policy({ policyText: `[tr]\n${TR}\n\n[en]\n${EN}` })) : shop(call));

  it.each([['en', EN], ['tr', TR]])('shows the %s policy text in the bar and in the preferences', async (locale, text) => {
    const page = await openBanner({ locale }, { lang: 'de' }, bilingual);
    const shown = liveRoot(page)!.querySelector<HTMLElement>('.ms-text')!;
    expect(shown.textContent).toBe(text);
    expect(shown.lang).toBe(locale);
    const full = (await openDialog(page)).querySelector<HTMLElement>('.ms-policy')!;
    expect(full.textContent).toBe(text);
    expect(full.lang).toBe(locale);
  });

  it('cuts a text over 300 characters in the bar and keeps all of it in the preferences', async () => {
    const long = `${'a'.repeat(299)}bcd`;
    const page = await openBanner({}, {}, (call) => (pathOf(call) === POLICY ? json(200, policy({ policyText: long })) : shop(call)));
    expect(liveRoot(page)!.querySelector('.ms-text')!.textContent).toBe(`${'a'.repeat(299)}b…`);
    expect((await openDialog(page)).querySelector('.ms-policy')!.textContent).toBe(long);
  });

  it('follows a page that changes its language without reloading, with one bar and one policy request', async () => {
    const page = await openBanner({ locale: 'tr' }, {}, bilingual);
    messign(page.window)('consentBanner', { locale: 'en' });
    await until(() => byTestId(page, 'ms-accept-all')?.textContent === 'Accept all');
    expect(liveRoot(page)!.querySelector('.ms-text')!.textContent).toBe(EN);
    expect(hostOf(page).shadowRoot!.querySelector<HTMLElement>('.ms-root')!.lang).toBe('en');
    expect(page.window.document.querySelectorAll('[data-messign-consent]')).toHaveLength(1);
    expect(page.calls.filter((call) => pathOf(call) === POLICY)).toHaveLength(1);
  });

  it.each([[undefined], [{}], [{ locale: 'de' }]])('keeps the language on a second call with %j', async (payload) => {
    const page = await openBanner({ locale: 'tr' }, {}, bilingual);
    messign(page.window)('consentBanner', payload);
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(byTestId(page, 'ms-accept-all')?.textContent).toBe('Tümünü kabul et');
  });

  it('closes the redrawn bar when a choice was still being saved as the language changed', async () => {
    let answer: (response: Response) => void = () => {};
    const page = await openBanner({ locale: 'tr' }, {}, (call) => {
      if (call.init.method === 'POST' && pathOf(call) !== RESOLVE) return new Promise<Response>((resolve) => { answer = resolve; });
      return bilingual(call);
    });
    click(byTestId(page, 'ms-accept-all'));
    await until(() => page.calls.some((call) => call.init.method === 'POST' && pathOf(call) !== RESOLVE));
    messign(page.window)('consentBanner', { locale: 'en' });
    await until(() => byTestId(page, 'ms-accept-all')?.textContent === 'Accept all');
    answer(json(200, { receiptId: RECEIPT, recordedAt: EXPIRES }));
    await until(() => liveRoot(page)!.querySelector('.ms-fab') !== null);
    expect(liveRoot(page)!.querySelector('.ms-fab')!.getAttribute('aria-label')).toBe('Privacy preferences');
  });

  it('reports saving, withdrawal, and the persistent control in Turkish', async () => {
    const page = await openBanner({ locale: 'tr' });
    await openDialog(page);
    (byTestId(page, 'ms-category-essential') as HTMLInputElement).click();
    click(byTestId(page, 'ms-prefs-save'));
    expect(byTestId(page, 'ms-prefs-status')?.textContent).toBe('Kaydediliyor…');
    await until(() => byTestId(page, 'ms-prefs-status')?.textContent === 'Tercihler kaydedildi.');
    click(hostOf(page).shadowRoot!.querySelector<HTMLElement>('.ms-close'));
    const control = liveRoot(page)!.querySelector('.ms-fab') as HTMLElement;
    expect(control.getAttribute('aria-label')).toBe('Gizlilik tercihleri');
    click(control);
    await until(() => byTestId(page, 'ms-withdraw-essential') !== null);
    const section = byTestId(page, 'ms-withdraw-essential')!.parentElement!;
    expect(spoken(section)).toEqual(['Depolamayı yönet', BANNER_COPY.tr.withdrawExplain, 'Gerekli depolama iznini geri al']);
    expect(hostOf(page).shadowRoot!.querySelector('.ms-cat-state')?.textContent).toBe('(şu anda izin verildi)');
    click(byTestId(page, 'ms-withdraw-essential'));
    expect(byTestId(page, 'ms-withdraw-status')?.textContent).toBe('İzin geri alınıyor…');
    await until(() => byTestId(page, 'ms-withdraw-status')?.textContent === 'İzin geri alındı. Yeniden sorulacak.');
  });

  it('reports a failed save and a declined Essential in Turkish', async () => {
    const page = await openBanner({ locale: 'tr' }, {}, (call) => (pathOf(call) === CONSENT ? json(500, { error: 'boom', code: 'error' }) : shop(call)));
    click(byTestId(page, 'ms-accept-all'));
    await until(() => liveRoot(page)!.querySelector('#ms-bar-status')?.textContent === 'Bu henüz kaydedilemedi. Yeniden deneyebilirsiniz.');

    const declined = await openBanner({ locale: 'tr' });
    await openDialog(declined);
    click(byTestId(declined, 'ms-prefs-save'));
    await until(() => byTestId(declined, 'ms-prefs-status')?.textContent === 'Hiçbir şey kaydedilmedi. Bir sonraki sefer yeniden sorulacak.');
  });

  it.each(BANNER_LOCALES)('explains blocked browser storage in %s', async (locale) => {
    const page = await openBanner({ locale }, { storageBlocked: true });
    expect(spoken(liveRoot(page)!.firstElementChild!)).toEqual([BANNER_COPY[locale].storageBlocked, BANNER_COPY[locale].dismiss]);
  });

  it('sends and stores the same decision in both languages', async () => {
    const results = [];
    for (const locale of BANNER_LOCALES) {
      const page = await openBanner({ locale });
      click(byTestId(page, 'ms-reject-optional'));
      await until(() => stored(page, CONSENT_KEY)?.receiptId === RECEIPT);
      const sent = bodyOf(page.calls.find((call) => pathOf(call) === CONSENT)!);
      const kept = stored(page, CONSENT_KEY)!;
      results.push({
        sentKeys: Object.keys(sent).sort(), choices: sent.choices, policyVersion: sent.policyVersion,
        keptKeys: Object.keys(kept).sort(), decisions: kept.decisions, keptVersion: kept.policyVersion,
      });
    }
    expect(results[1]).toEqual(results[0]);
  });

  it('works from the documented snippet, queued before the loader runs', async () => {
    const docs = fs.readFileSync(path.join(repo, 'docs', 'engagement-platform', 'SDK.md'), 'utf8');
    const section = docs.slice(docs.indexOf('## Consent banner'));
    const before = /<script>\n([\s\S]+?)<\/script>/.exec(section)![1]!.replace('msk_...', SITE);
    const page = open(shop, { before });
    await until(() => byTestId(page, 'ms-accept-all') !== null);
    expect(byTestId(page, 'ms-accept-all')?.textContent).toBe('Tümünü kabul et');
  });
});

describe('banner options and copy', () => {
  it('accepts only the listed languages and keeps the other options as they were', () => {
    const defaults = { placement: 'bottom', theme: 'light', accent: '#1d4ed8', compact: false, persistentControl: true, locale: 'en' };
    expect(parseBannerOptions(undefined)).toEqual(defaults);
    expect(parseBannerOptions({})).toEqual(defaults);
    expect(parseBannerOptions({ locale: 'fr' })).toEqual(defaults);
    expect(parseBannerOptions({ locale: 'tr' })).toEqual({ ...defaults, locale: 'tr' });
    expect(parseBannerOptions({ locale: 'fr', theme: 'dark' })).toEqual({ ...defaults, theme: 'dark' });
  });

  it('translates every English string, with nothing empty or left in English', () => {
    const flat = (value: unknown, at = ''): Array<[string, string]> => {
      if (typeof value === 'function') return [[at, String((value as (n: number) => string)(3))]];
      if (typeof value === 'string') return [[at, value]];
      return Object.entries(value as Record<string, unknown>).flatMap(([key, inner]) => flat(inner, `${at}.${key}`));
    };
    const english = new Map(flat(BANNER_COPY.en));
    const turkish = flat(BANNER_COPY.tr);
    expect(turkish.map(([key]) => key)).toEqual([...english.keys()]);
    for (const [key, text] of turkish) {
      expect(text.trim(), key).not.toBe('');
      expect(text, key).not.toBe(english.get(key));
    }
  });
});
