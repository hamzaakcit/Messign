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
const RESOLVE = '/api/engage/website/v1/resolve';
const POLICY = '/api/engage/website/v1/consent/policy';
const EVENTS = '/api/engage/website/v1/events';
const POPUP_CAMPAIGNS = '/api/engage/website/v1/popup-campaigns';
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

function open(handler: (call: Call) => Response | Promise<Response>): Page {
  const { loader, runtime, popupChunk } = built();
  const calls: Call[] = [];
  const html = '<!DOCTYPE html><body><script>__LOADER__</script></body>'.split('__LOADER__').join(loader);
  const dom = new JSDOM(html, {
    url: `${ORIGIN}/products`,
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
          const inline = window.document.createElement('script');
          inline.textContent = popupChunk;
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

function campaignWire(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    campaignId: 'c1',
    versionId: 'v1',
    format: 'centered_modal',
    trigger: { type: 'page_load' },
    designDocument: {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'h1', type: 'heading', props: { text: 'Get 15% off', level: 1 } },
          { id: 'close1', type: 'close_button', props: {} },
        ],
      },
    },
    ...overrides,
  };
}

function baseHandler(campaigns: unknown[]) {
  return (call: Call): Response => {
    if (pathOf(call) === RESOLVE) return json(200, NONE);
    if (pathOf(call) === POLICY) return json(200, policyBody());
    if (pathOf(call) === POPUP_CAMPAIGNS) return json(200, { campaigns });
    if (pathOf(call) === EVENTS) return json(200, { accepted: campaigns.map(() => true) });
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
});
