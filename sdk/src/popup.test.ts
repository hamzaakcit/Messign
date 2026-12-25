import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';

/**
 * Phase 8C: the real built runtime + the real built, lazily-loaded popup chunk, run inside JSDOM — the
 * same harness banner.test.ts established for this package (a real browser's Shadow DOM, focus and
 * keyboard handling, against the actual production bundle, not hand-copied logic). `fetch` is mocked;
 * everything downstream of it is real.
 */

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sdkDir = path.join(repo, 'client', 'public', 'sdk', 'v1');
const SECRET = `Qz7_${'1'.repeat(28)}`;
const SITE = `msk_abcdefgh_${SECRET}`;
const ORIGIN = 'https://shop.example.com';
const CONSENT_KEY = `msdk:v1:consent:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const VISITOR_KEY = `msdk:v1:visitor:${encodeURIComponent(ORIGIN)}:msk_abcdefgh`;
const VISITOR_TOKEN = `mvi_${'a'.repeat(43)}`;
const RESOLVE = '/api/engage/website/v1/resolve';
const POLICY = '/api/engage/website/v1/consent/policy';
const EVENTS = '/api/engage/website/v1/events';
const POPUP_CAMPAIGNS = '/api/engage/website/v1/popup-campaigns';
const popupLeadsPath = (campaignId: string): string => `/api/engage/website/v1/popup-campaigns/${campaignId}/leads`;
const CLIENT = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';

const NONE = { installationId: '11111111-1111-4111-8111-111111111111', environment: 'production', mode: 'test', audience: 'none' };

interface Call { url: string; init: RequestInit }
interface Page { window: DOMWindow; calls: Call[] }

function built(): { loader: string; runtime: string; popupChunk: string } {
  const loader = fs.readFileSync(path.join(sdkDir, 'loader.js'), 'utf8');
  const runtimeName = fs.readdirSync(sdkDir).find((name) => /^messign\.[a-f0-9]+\.js$/.test(name));
  const chunkName = fs.readdirSync(sdkDir).find((name) => /^messign-popups\.[a-f0-9]+\.js$/.test(name));
  if (!runtimeName) throw new Error('production runtime was not built');
  if (!chunkName) throw new Error('popup chunk was not built');
  return {
    loader,
    runtime: fs.readFileSync(path.join(sdkDir, runtimeName), 'utf8'),
    popupChunk: fs.readFileSync(path.join(sdkDir, chunkName), 'utf8'),
  };
}

function json(status: number, body: unknown): Response {
  return {
    status,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}
function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}
function policyBody(): Record<string, unknown> {
  return { version: 1, categories: ['essential', 'analytics', 'personalization', 'website_marketing'], textHash: 'ab'.repeat(32), policyText: 'We use essential and analytics storage.' };
}
function grantedConsentRecord(): Record<string, unknown> {
  return {
    v: 1, clientConsentId: CLIENT, policyVersion: 1,
    decisions: { essential: 'granted', analytics: 'granted', personalization: 'denied', website_marketing: 'denied' },
    pending: null, receiptId: '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f', recordedAt: '2099-01-01T00:00:00.000Z', previous: null,
  };
}

/**
 * `autoInit`: mirrors the real snippet's own `<script src="loader.js" data-site-key="...">` pattern —
 * loader.js reads that attribute and calls `Messign('init', ...)` before the runtime script is even
 * inserted, so by the time `boot()` flushes the queue (and so by the time `maybeStartPopupPreview` runs
 * right after it), `started`/`activeSiteKey` are already set. Every other test calls `init(page)` itself,
 * later, by design (it wants to control exactly when `init` fires), so this stays opt-in.
 * `missing`: pop-up files the server no longer has.
 */
function open(handler: (call: Call) => Response | Promise<Response>, url = `${ORIGIN}/products`, autoInit = false, missing: RegExp | null = null): Page {
  const { loader, runtime, popupChunk } = built();
  const calls: Call[] = [];
  const tag = autoInit ? `<script data-site-key="${SITE}">__LOADER__</script>` : '<script>__LOADER__</script>';
  const html = `<!DOCTYPE html><body>${tag}</body>`.split('__LOADER__').join(loader);
  const dom = new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    beforeParse(window) {
      window.setTimeout = globalThis.setTimeout.bind(globalThis);
      window.clearTimeout = globalThis.clearTimeout.bind(globalThis);
      window.setInterval = globalThis.setInterval.bind(globalThis);
      window.clearInterval = globalThis.clearInterval.bind(globalThis);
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
          // Keep `src` in place (unlike banner.test.ts's own copy of this trick) — runtime.ts now reads
          // it back via this exact tagged selector to resolve the popup chunk's URL. JSDOM never
          // actually fetches it (no `resources` option), so it sits inertly; a fresh inline sibling
          // below is what really executes.
          const result = original.call(this, node) as T;
          const inline = window.document.createElement('script');
          inline.textContent = runtime;
          original.call(window.document.body, inline);
          return result;
        }
        if (isElement(node) && node.getAttribute('data-messign-popup-chunk') === '1') {
          const result = original.call(this, node) as T;
          const name = new URL((node as unknown as HTMLScriptElement).src).pathname.split('/').pop()!;
          if (missing?.test(name)) {
            globalThis.setTimeout(() => (node as unknown as HTMLScriptElement).onerror?.(new window.Event('error')), 0);
            return result;
          }
          const inline = window.document.createElement('script');
          inline.textContent = name === 'messign-popups.js' ? fs.readFileSync(path.join(sdkDir, name), 'utf8') : popupChunk;
          original.call(window.document.body, inline);
          (node as unknown as HTMLScriptElement).onload?.(new window.Event('load'));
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
async function until(ready: () => boolean, label: string): Promise<void> {
  for (let i = 0; i < 100; i += 1) {
    await new Promise((resolve) => { setTimeout(resolve, 25); });
    if (ready()) return;
  }
  throw new Error(`timed out waiting for: ${label}`);
}
function pathOf(call: Call): string {
  return new URL(call.url).pathname;
}
function bodyOf(call: Call): Record<string, unknown> {
  return JSON.parse(String(call.init.body)) as Record<string, unknown>;
}
function popupHost(page: Page, campaignId = 'c1'): Element | null {
  return page.window.document.querySelector(`[data-messign-popup="${campaignId}"]`);
}
function shadowOf(el: Element | null): ShadowRoot | null {
  return (el as unknown as { shadowRoot?: ShadowRoot } | null)?.shadowRoot ?? null;
}

/** Builds a single-variant eligible campaign in the Phase 8J wire shape. `versionId`/`format`/
 * `designDocument`/`variantId`/`trafficWeight` shape that one variant (as every existing call site here
 * expects); pass `variants` directly to test a real multi-variant A/B experiment. */
function campaignWire(overrides: Partial<Record<string, unknown>> = {}) {
  const { versionId, format, designDocument, variantId, trafficWeight, variants, ...rest } = overrides;
  return {
    campaignId: 'c1',
    trigger: { type: 'page_load' },
    variants: variants ?? [{
      variantId: variantId ?? 'var1',
      trafficWeight: trafficWeight ?? 100,
      versionId: versionId ?? 'v1',
      format: format ?? 'centered_modal',
      designDocument: designDocument ?? {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [
            { id: 'h1', type: 'heading', props: { text: 'Get 15% off', level: 1 } },
            { id: 'close1', type: 'close_button', props: {} },
          ],
        },
      },
    }],
    ...rest,
  };
}

function baseHandler(campaigns: unknown[]) {
  return (call: Call): Response => {
    if (pathOf(call) === RESOLVE) return json(200, NONE);
    if (pathOf(call) === POLICY) return json(200, policyBody());
    if (pathOf(call) === POPUP_CAMPAIGNS) return json(200, { campaigns });
    if (pathOf(call) === EVENTS) return json(200, { accepted: campaigns.map(() => true) });
    if (pathOf(call).endsWith('/leads')) return json(200, { leadId: '22222222-2222-4222-8222-222222222222', created: true });
    throw new Error(`unexpected ${call.url}`);
  };
}

describe('website pop-up campaigns (real built runtime + popup chunk, JSDOM)', () => {
  it('renders an eligible page_load campaign as a centered modal, with an impression reported', async () => {
    const page = open(baseHandler([campaignWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'popup host mounted');
    const shadow = shadowOf(popupHost(page));
    expect(shadow?.querySelector('[role="dialog"]')).not.toBeNull();
    expect(shadow?.textContent).toContain('Get 15% off');
    await until(() => page.calls.some((c) => pathOf(c) === EVENTS && bodyOf(c).events && JSON.stringify(bodyOf(c)).includes('popup_impression')), 'impression reported');
  });

  const chunkNames = (page: Page): string[] =>
    [...page.window.document.querySelectorAll<HTMLScriptElement>('[data-messign-popup-chunk]')].map((el) => el.src.split('/').pop()!);

  it('loads only its own chunk while that is there', async () => {
    const page = open(baseHandler([campaignWire()]));
    init(page);
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'popup host mounted');
    expect(chunkNames(page)).toEqual([expect.stringMatching(/^messign-popups\.[a-f0-9]{10}\.js$/)]);
  });

  it('still shows a pop-up when a newer deploy has removed its chunk, with the current one', async () => {
    const page = open(baseHandler([campaignWire()]), undefined, false, /^messign-popups\.[a-f0-9]+\.js$/);
    init(page);
    messign(page.window)('popups');
    messign(page.window)('popups'); // asked again while the first file is still on its way
    await until(() => popupHost(page) !== null, 'popup host mounted');
    expect(chunkNames(page)).toEqual([expect.stringMatching(/^messign-popups\.[a-f0-9]{10}\.js$/), 'messign-popups.js']);
    expect(page.window.document.querySelectorAll('[data-messign-popup]')).toHaveLength(1);
  });

  it('gives up quietly when neither chunk can be loaded', async () => {
    const page = open(baseHandler([campaignWire()]), undefined, false, /./);
    init(page);
    messign(page.window)('popups');
    await until(() => chunkNames(page).length === 2, 'both files tried');
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    messign(page.window)('popups');
    expect(chunkNames(page)).toHaveLength(2);
    expect(popupHost(page)).toBeNull();
  });

  it('does not report analytics when no consent decision has been made, but still renders the campaign', async () => {
    const page = open(baseHandler([campaignWire()]));
    // no CONSENT_KEY set at all
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'popup host mounted');
    await new Promise((resolve) => { setTimeout(resolve, 80); });
    expect(page.calls.some((c) => pathOf(c) === EVENTS)).toBe(false);
  });

  it('the close button dismisses the campaign, removes it from the DOM, and reports a dismiss', async () => {
    const page = open(baseHandler([campaignWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const shadow = shadowOf(popupHost(page))!;
    const closeBtn = shadow.querySelector<HTMLButtonElement>('.ms-close');
    closeBtn?.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
    await until(() => popupHost(page) === null, 'dismissed');
    await until(() => page.calls.some((c) => pathOf(c) === EVENTS && JSON.stringify(bodyOf(c)).includes('popup_dismiss')), 'dismiss reported');
  });

  it('Escape closes a modal campaign and restores focus to the previously focused element', async () => {
    const page = open(baseHandler([campaignWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    const button = page.window.document.createElement('button');
    page.window.document.body.appendChild(button);
    button.focus();
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    page.window.document.dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await until(() => popupHost(page) === null, 'dismissed via escape');
    expect(page.window.document.activeElement).toBe(button);
  });

  it('a second Messign("popups") call does not re-mount an already-shown campaign', async () => {
    const page = open(baseHandler([campaignWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted once');
    const fetchCountBefore = page.calls.filter((c) => pathOf(c) === POPUP_CAMPAIGNS).length;
    messign(page.window)('popups');
    await new Promise((resolve) => { setTimeout(resolve, 60); });
    expect(page.calls.filter((c) => pathOf(c) === POPUP_CAMPAIGNS).length).toBe(fetchCountBefore);
    expect(page.window.document.querySelectorAll('[data-messign-popup="c1"]').length).toBe(1);
  });

  it('skips a campaign in an unrecognized format rather than crashing', async () => {
    const page = open(baseHandler([campaignWire({ campaignId: 'bad', format: 'holographic_projection' })]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    expect(() => messign(page.window)('popups')).not.toThrow();
    await new Promise((resolve) => { setTimeout(resolve, 80); });
    expect(popupHost(page, 'bad')).toBeNull();
  });

  it('renders a top announcement bar as a non-modal region (no focus trap)', async () => {
    const page = open(baseHandler([campaignWire({ format: 'top_announcement_bar' })]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const shadow = shadowOf(popupHost(page))!;
    expect(shadow.querySelector('[role="region"]')).not.toBeNull();
    expect(shadow.querySelector('[role="dialog"]')).toBeNull();
  });

  it('a multi_step campaign shows one step at a time and next_step/previous_step navigate without wrapping', async () => {
    const multiStep = campaignWire({
      format: 'multi_step',
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [
            { id: 's1', type: 'step', props: { title: 'One' }, children: [{ id: 'n1', type: 'button', props: { label: 'Next', action: { type: 'next_step' } } }] },
            { id: 's2', type: 'step', props: { title: 'Two' }, children: [{ id: 'p1', type: 'button', props: { label: 'Back', action: { type: 'previous_step' } } }] },
          ],
        },
      },
    });
    const page = open(baseHandler([multiStep]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const shadow = shadowOf(popupHost(page))!;
    expect(shadow.textContent).toContain('Next');
    expect(shadow.textContent).not.toContain('Back');
    const next = shadow.querySelector('button');
    next?.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
    await until(() => shadowOf(popupHost(page))!.textContent?.includes('Back') ?? false, 'advanced to step 2');
    await until(() => page.calls.some((c) => pathOf(c) === EVENTS && JSON.stringify(bodyOf(c)).includes('popup_step')), 'step transition reported');
  });

  // 8D.5F: prove, not assume, that advanceStep's boundary clamp (popupPlacement.ts: "refuse to go past
  // either end, never wraps") actually holds at the real edges of a multi-step document, the gap the
  // architecture doc's §4.3 called out as untested. `stepIndex` always starts fresh at 0 per mount (there
  // is no cross-reload persistence in this SDK, confirmed by reading popupPlacement.ts directly), so the
  // "a visitor on step 3 of 4 where an editor then deletes step 4" scenario reduces to exactly this: the
  // clamp must hold at whatever the true last/first index is for the document actually being rendered -
  // the real multi-step campaign a visitor is served always has however many steps it has *right now*.
  it('next_step from the last step of a 4-step campaign is a no-op: it never overruns past the final step', async () => {
    const fourSteps = campaignWire({
      format: 'multi_step',
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          // Every step, including the last, carries its own next_step button - the last one's is what
          // actually exercises the clamp: pressing it must do nothing, since there is no fifth step.
          children: [1, 2, 3, 4].map((n) => ({
            id: `s${n}`, type: 'step', props: { title: `Step ${n}` },
            children: [{ id: `n${n}`, type: 'button', props: { label: 'Next', action: { type: 'next_step' } } }],
          })),
        },
      },
    });
    const page = open(baseHandler([fourSteps]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    for (let step = 1; step <= 3; step += 1) {
      const shadow = shadowOf(popupHost(page))!;
      expect(shadow.textContent).toContain(`Step ${step} of 4`);
      shadow.querySelector('button')?.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
      // eslint-disable-next-line no-loop-func
      await until(() => shadowOf(popupHost(page))!.textContent?.includes(`Step ${step + 1} of 4`) ?? false, `advanced to step ${step + 1}`);
    }
    const onLastStep = shadowOf(popupHost(page))!;
    expect(onLastStep.textContent).toContain('Step 4 of 4');
    // Step 4's own next_step button is the boundary itself: pressing it must be a genuine no-op, not just
    // an absent button that trivially can't be clicked.
    onLastStep.querySelector('button')?.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
    await new Promise((resolve) => { setTimeout(resolve, 80); });
    expect(shadowOf(popupHost(page))!.textContent).toContain('Step 4 of 4'); // still clamped, never wrapped to step 1 or thrown
  });

  it('previous_step from the first step is a no-op: it never underruns before the first step', async () => {
    const twoSteps = campaignWire({
      format: 'multi_step',
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [
            // A previous_step button directly on step 1 is unusual authored content, but schema-valid -
            // and the most direct way to exercise the start-of-sequence clamp without first needing to
            // navigate anywhere (there is nothing "before" step 1 to arrive from).
            { id: 's1', type: 'step', props: { title: 'One' }, children: [{ id: 'p1', type: 'button', props: { label: 'Back', action: { type: 'previous_step' } } }] },
            { id: 's2', type: 'step', props: { title: 'Two' }, children: [] },
          ],
        },
      },
    });
    const page = open(baseHandler([twoSteps]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const shadow = shadowOf(popupHost(page))!;
    expect(shadow.textContent).toContain('Step 1 of 2');
    shadow.querySelector('button')?.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
    await new Promise((resolve) => { setTimeout(resolve, 80); });
    expect(shadowOf(popupHost(page))!.textContent).toContain('Step 1 of 2'); // still clamped, never underran to a nonexistent "step 0"
  });

  it('a delay trigger does not mount immediately, but does once its wait elapses (Phase 8F)', async () => {
    const page = open(baseHandler([campaignWire({ trigger: { type: 'delay', afterSeconds: 1 } })]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => page.calls.some((c) => pathOf(c) === POPUP_CAMPAIGNS), 'campaigns fetched');
    expect(popupHost(page)).toBeNull();
    await until(() => popupHost(page) !== null, 'mounted once the delay elapsed');
  });

  it('a custom_event trigger mounts only after the matching Messign("track", ...) call (Phase 8F)', async () => {
    const page = open(baseHandler([campaignWire({ trigger: { type: 'custom_event', eventName: 'wishlist_add' } })]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => page.calls.some((c) => pathOf(c) === POPUP_CAMPAIGNS), 'campaigns fetched');
    await new Promise((resolve) => { setTimeout(resolve, 80); });
    expect(popupHost(page)).toBeNull();
    messign(page.window)('track', { name: 'wishlist_add' });
    await until(() => popupHost(page) !== null, 'mounted after the named track event fired');
  });

  it('Phase 8G: sends the current page URL and the visitor token in the body of the campaigns request, never in its address', async () => {
    const page = open(baseHandler([campaignWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    page.window.localStorage.setItem(VISITOR_KEY, JSON.stringify({ v: 1, state: 'stored', creationId: CLIENT, visitorToken: VISITOR_TOKEN, expiresAt: '2099-01-01T00:00:00.000Z' }));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => page.calls.some((c) => pathOf(c) === POPUP_CAMPAIGNS), 'campaigns fetched');
    const call = page.calls.find((c) => pathOf(c) === POPUP_CAMPAIGNS)!;
    expect(new URL(call.url).search).toBe('');
    expect(bodyOf(call)).toMatchObject({ url: `${ORIGIN}/products`, visitorToken: VISITOR_TOKEN });
  });

  it('Phase 8G arbitration: only the first (highest-priority) of two simultaneously eligible page_load campaigns mounts', async () => {
    const high = campaignWire({ campaignId: 'high', priority: 100 });
    const low = campaignWire({
      campaignId: 'low', priority: 0,
      designDocument: { schemaVersion: 'popup-v1', root: { id: 'root2', type: 'container', props: {}, children: [{ id: 'h2', type: 'heading', props: { text: 'Second offer', level: 1 } }] } },
    });
    const page = open(baseHandler([high, low]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page, 'high') !== null, 'highest-priority campaign mounted');
    await new Promise((resolve) => { setTimeout(resolve, 80); });
    expect(popupHost(page, 'low')).toBeNull();
  });

  it('Phase 8G: a campaign with suppressAfterDismiss writes a real, persistent suppression flag to localStorage on dismiss', async () => {
    const wire = campaignWire({ frequencyCaps: { suppressAfterDismiss: true } });
    const page = open(baseHandler([wire]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const shadow = shadowOf(popupHost(page))!;
    shadow.querySelector<HTMLButtonElement>('.ms-close')?.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
    await until(() => popupHost(page) === null, 'dismissed');
    const raw = page.window.localStorage.getItem(`msdk:v1:popup:freq:${SITE}:c1`);
    expect(raw).not.toBeNull();
    expect((JSON.parse(raw!) as { suppressed: boolean }).suppressed).toBe(true);
  });

  it('Phase 8H: submitting a real form posts the visitor token and filled-in fields to the leads endpoint, and shows the successMessage', async () => {
    const withForm = campaignWire({
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [{
            id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' }, successMessage: 'Thanks for signing up!' },
            children: [{ id: 'f1', type: 'email_field', props: { name: 'email', label: 'Email' } }],
          }],
        },
      },
    });
    const page = open(baseHandler([withForm]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    page.window.localStorage.setItem(VISITOR_KEY, JSON.stringify({ v: 1, state: 'stored', creationId: CLIENT, visitorToken: VISITOR_TOKEN, expiresAt: '2099-01-01T00:00:00.000Z' }));
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const shadow = shadowOf(popupHost(page))!;
    const input = shadow.querySelector<HTMLInputElement>('input[name="email"]')!;
    input.value = 'shopper@example.com';
    shadow.querySelector('form')!.dispatchEvent(new page.window.Event('submit', { cancelable: true, bubbles: true }));
    await until(() => page.calls.some((c) => pathOf(c) === popupLeadsPath('c1')), 'lead submitted');
    await until(() => shadow.querySelector('.ms-c-form-success') !== null, 'thanked');
    expect(shadow.querySelector('.ms-c-form-success')?.textContent).toBe('Thanks for signing up!');
    const call = page.calls.find((c) => pathOf(c) === popupLeadsPath('c1'))!;
    const body = bodyOf(call);
    expect(body.fields).toEqual({ email: 'shopper@example.com' });
    expect(body.versionId).toBe('v1');
    expect(body.visitorToken).toBe(VISITOR_TOKEN);
  });

  it('Phase 8H: posts the answers without a visitor token when the page has none, with a submission id instead', async () => {
    const withForm = campaignWire({
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [{ id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [] }],
        },
      },
    });
    const page = open(baseHandler([withForm]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    // No VISITOR_KEY seeded, and NONE's audience: 'none' means /resolve never issues one either.
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const shadow = shadowOf(popupHost(page))!;
    shadow.querySelector('form')!.dispatchEvent(new page.window.Event('submit', { cancelable: true, bubbles: true }));
    await until(() => page.calls.some((c) => pathOf(c) === popupLeadsPath('c1')), 'lead submitted');
    const body = bodyOf(page.calls.find((c) => pathOf(c) === popupLeadsPath('c1'))!);
    expect(body).not.toHaveProperty('visitorToken');
    expect(body.submissionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await until(() => shadow.querySelector('.ms-c-form-success') !== null, 'thanked');
  });
});

describe('Phase 8J: A/B testing variant assignment (real built runtime + popup chunk, JSDOM)', () => {
  const VARIANT_KEY = `msdk:v1:popup:variant:${SITE}:c1`;
  function twoVariantWire() {
    return campaignWire({
      variants: [
        {
          variantId: 'control', trafficWeight: 50, versionId: 'v-control', format: 'centered_modal',
          designDocument: {
            schemaVersion: 'popup-v1',
            root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Control offer', level: 1 } }] },
          },
        },
        {
          variantId: 'challenger', trafficWeight: 50, versionId: 'v-challenger', format: 'centered_modal',
          designDocument: {
            schemaVersion: 'popup-v1',
            root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Challenger offer', level: 1 } }] },
          },
        },
      ],
    });
  }

  it('honors a pre-existing stored fraction: a low fraction mounts the control variant, with attribution on its own ids', async () => {
    const page = open(baseHandler([twoVariantWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    page.window.localStorage.setItem(VARIANT_KEY, '0');
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    expect(shadowOf(popupHost(page))?.textContent).toContain('Control offer');
    await until(() => page.calls.some((c) => pathOf(c) === EVENTS && JSON.stringify(bodyOf(c)).includes('popup_impression')), 'impression reported');
    const eventsCall = page.calls.find((c) => pathOf(c) === EVENTS && JSON.stringify(bodyOf(c)).includes('popup_impression'))!;
    const sent = JSON.stringify(bodyOf(eventsCall));
    expect(sent).toContain('v-control');
    expect(sent).toContain('"control"');
    // The stored fraction is never overwritten once read — the same visitor must keep the same bucket.
    expect(page.window.localStorage.getItem(VARIANT_KEY)).toBe('0');
  });

  it('honors a pre-existing stored fraction landing in the second bucket: mounts the challenger variant', async () => {
    const page = open(baseHandler([twoVariantWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    page.window.localStorage.setItem(VARIANT_KEY, '0.9');
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    expect(shadowOf(popupHost(page))?.textContent).toContain('Challenger offer');
  });

  it('generates and persists a fresh fraction in [0, 1) when none is stored yet, for a new visitor', async () => {
    const page = open(baseHandler([twoVariantWire()]));
    page.window.localStorage.setItem(CONSENT_KEY, JSON.stringify(grantedConsentRecord()));
    expect(page.window.localStorage.getItem(VARIANT_KEY)).toBeNull();
    init(page);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    messign(page.window)('popups');
    await until(() => popupHost(page) !== null, 'mounted');
    const stored = Number(page.window.localStorage.getItem(VARIANT_KEY));
    expect(Number.isFinite(stored)).toBe(true);
    expect(stored).toBeGreaterThanOrEqual(0);
    expect(stored).toBeLessThan(1);
  });
});

// §12 of the MVP journey: admin "Preview on site". A token's real signature is verified server-side only
// (popupPreviewToken.ts); here the mock server accepts whatever shape-valid token the client sends, since
// this suite is testing the SDK's own behavior around the preview, not the token scheme itself.
const PREVIEW_CAMPAIGN = '33333333-3333-4333-8333-333333333333';
const PREVIEW_TOKEN = `${PREVIEW_CAMPAIGN}.11111111-1111-4111-8111-111111111111.22222222-2222-4222-8222-222222222222.44444444-4444-4444-8444-444444444444.9999999999999.k1.${'a'.repeat(32)}`;
const previewPath = (campaignId: string): string => `/api/engage/website/v1/popup-campaigns/${campaignId}/preview`;
function previewUrl(campaignId = PREVIEW_CAMPAIGN, token = PREVIEW_TOKEN): string {
  return `${ORIGIN}/products?messign_popup_preview=${campaignId}&messign_popup_preview_token=${encodeURIComponent(token)}`;
}

describe('website pop-up preview-on-site (real built runtime + popup chunk, JSDOM)', () => {
  it('mounts the draft from the URL preview params with no eligibility fetch and no analytics/lead traffic, even on submit', async () => {
    // The preview wire shape (`PopupPreviewWire`, schema.ts) is unchanged by Phase 8J's variants[] rework
    // of the eligibility list: a preview is always one specific variant's one specific draft, so it stays
    // flat (campaignId/versionId/format/designDocument), never wrapped in a `variants` array.
    const withForm = {
      campaignId: PREVIEW_CAMPAIGN, versionId: 'draft-v7', format: 'centered_modal',
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [{
            id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' }, successMessage: 'Thanks!' },
            children: [{ id: 'f1', type: 'email_field', props: { name: 'email', label: 'Email' } }],
          }],
        },
      },
    };
    // autoInit (data-site-key) means `init` itself still runs its own /resolve the same as any real page
    // load — the preview path is additional to that, not a replacement for the rest of boot.
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      if (pathOf(call) === previewPath(PREVIEW_CAMPAIGN)) return json(200, withForm);
      throw new Error(`unexpected ${call.url}`);
    }, previewUrl(), true);
    await until(() => popupHost(page, PREVIEW_CAMPAIGN) !== null, 'preview mounted');
    expect(page.calls.some((c) => pathOf(c) === previewPath(PREVIEW_CAMPAIGN))).toBe(true);
    expect(new URL(page.calls.find((c) => pathOf(c) === previewPath(PREVIEW_CAMPAIGN))!.url).searchParams.get('token')).toBe(PREVIEW_TOKEN);
    // No eligibility round trip for the draft itself: never the plain /popup-campaigns list endpoint,
    // never /consent/policy, never /events — just init's own /resolve plus the one /preview fetch.
    expect(page.calls.every((c) => pathOf(c) === RESOLVE || pathOf(c) === previewPath(PREVIEW_CAMPAIGN))).toBe(true);

    const shadow = shadowOf(popupHost(page, PREVIEW_CAMPAIGN))!;
    const input = shadow.querySelector<HTMLInputElement>('input[name="email"]')!;
    input.value = 'admin@example.com';
    shadow.querySelector('form')!.dispatchEvent(new page.window.Event('submit', { cancelable: true, bubbles: true }));
    expect(shadow.querySelector('.ms-c-form-success')?.textContent).toBe('Thanks!');
    await new Promise((resolve) => { setTimeout(resolve, 80); });
    // Still only /resolve + /preview: submitting in preview never calls /leads, and no /events call was
    // ever made for the impression or the submit action either.
    expect(page.calls.every((c) => pathOf(c) === RESOLVE || pathOf(c) === previewPath(PREVIEW_CAMPAIGN))).toBe(true);
    expect(page.calls.some((c) => pathOf(c) === popupLeadsPath(PREVIEW_CAMPAIGN))).toBe(false);
  });

  it('does nothing beyond init\'s own resolve when the URL has a preview campaign id but no token', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      throw new Error(`unexpected ${call.url}`);
    }, `${ORIGIN}/products?messign_popup_preview=${PREVIEW_CAMPAIGN}`, true);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    expect(popupHost(page, PREVIEW_CAMPAIGN)).toBeNull();
    expect(page.calls.every((c) => pathOf(c) === RESOLVE)).toBe(true);
  });

  it('does nothing beyond init\'s own resolve on an ordinary page with no preview params at all', async () => {
    const page = open((call) => {
      if (pathOf(call) === RESOLVE) return json(200, NONE);
      throw new Error(`unexpected ${call.url}`);
    }, `${ORIGIN}/products`, true);
    await until(() => page.calls.some((c) => pathOf(c) === RESOLVE), 'resolve');
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    expect(page.calls.every((c) => pathOf(c) === RESOLVE)).toBe(true);
  });
});
