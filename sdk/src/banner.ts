import type { ConsentCommand, ConsentPolicyBody } from './schema.js';
import type { ConsentCategory, ConsentRecord } from './cache.js';
import type { ConsentSlot, PolicyFetch } from './runtime.js';
import { BANNER_COPY, BANNER_LOCALES, type BannerCopy, type BannerLocale, type Decision } from './bannerCopy.js';
import { policyTextFor } from './policyLanguages.js';

/**
 * Public consent banner and preferences center. Framework-independent: it is
 * plain DOM, ships inside the same SDK bundle, and never talks to the network
 * or localStorage directly. Every read goes through `BannerHost`, which the
 * runtime builds from the same functions `init`, `visitor`, and `consent`
 * already use. There is no second consent state here — only presentation.
 */

export interface BannerOptions {
  placement: 'bottom' | 'bottom-left' | 'bottom-right' | 'top';
  theme: 'light' | 'dark';
  accent: string;
  compact: boolean;
  persistentControl: boolean;
  /** Language of the bar's own labels, and of the policy text where the tenant wrote one for it (`policyLanguages.ts`). */
  locale: BannerLocale;
}

const DEFAULTS: BannerOptions = {
  placement: 'bottom',
  theme: 'light',
  accent: '#1d4ed8',
  compact: false,
  persistentControl: true,
  locale: 'en',
};

const PLACEMENTS = ['bottom', 'bottom-left', 'bottom-right', 'top'] as const;
const THEMES = ['light', 'dark'] as const;
/** `#rgb`, `#rrggbb`, or `#rrggbbaa`. Never a bare CSS keyword — avoids `inherit`/`unset` reaching the stylesheet unfiltered. */
const ACCENT_RE = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3}([0-9a-fA-F]{2})?)?$/;

/** The language a page asked for, or null when it named none the bar knows. */
export function bannerLocaleOf(payload: unknown): BannerLocale | null {
  const locale = payload && typeof payload === 'object' ? (payload as Record<string, unknown>).locale : null;
  return (BANNER_LOCALES as readonly unknown[]).includes(locale) ? (locale as BannerLocale) : null;
}

export function parseBannerOptions(payload: unknown): BannerOptions {
  if (!payload || typeof payload !== 'object') return DEFAULTS;
  const raw = payload as Record<string, unknown>;
  const placement = (PLACEMENTS as readonly string[]).includes(raw.placement as string)
    ? (raw.placement as BannerOptions['placement'])
    : DEFAULTS.placement;
  const theme = (THEMES as readonly string[]).includes(raw.theme as string)
    ? (raw.theme as BannerOptions['theme'])
    : DEFAULTS.theme;
  const accent = typeof raw.accent === 'string' && ACCENT_RE.test(raw.accent) ? raw.accent : DEFAULTS.accent;
  const compact = raw.compact === true;
  const persistentControl = raw.persistentControl !== false;
  // Chosen only by the page. `<html lang>` is not consulted: a site that already
  // shows the English bar on a `lang="tr"` page must not change by itself.
  const locale = bannerLocaleOf(payload) ?? DEFAULTS.locale;
  return { placement, theme, accent, compact, persistentControl, locale };
}

export interface BannerHost {
  fetchPolicy(): Promise<PolicyFetch>;
  readConsentSlot(): ConsentSlot;
  alignConsent(record: ConsentRecord, version: number): ConsentRecord;
  runCommand(command: ConsentCommand): Promise<void>;
  essentialDeniedInMemory(): boolean;
  onStorageChange(cb: () => void): void;
  debug(message: string, fields?: Record<string, string | number | null>): void;
}

/**
 * The four categories in the order they render. Their titles and purposes are
 * in `bannerCopy.ts` and say what the tenant-admin policy screen says
 * (`ConsentPolicyView.tsx`). Not tenant-specific, so showing them here is not
 * inventing a claim about what a tenant collects — they describe what the
 * category itself means, the same way everywhere it appears.
 */
const CATEGORIES = ['essential', 'analytics', 'personalization', 'website_marketing'] as const satisfies readonly ConsentCategory[];

function categoriesOf(policy: ConsentPolicyBody): ConsentCategory[] {
  return CATEGORIES.filter((category) => policy.categories.includes(category));
}

function decisionOf(record: ConsentRecord | null, category: ConsentCategory): Decision {
  if (!record) return 'unset';
  return (record.decisions[category] as Decision | undefined) ?? 'unset';
}

/** True when the browser now has what the visitor asked for. A refused submission leaves the old choices in place. */
function holds(record: ConsentRecord | null, choices: Array<{ category: ConsentCategory; decision: 'granted' | 'denied' }>): boolean {
  return !!record && !record.pending
    && choices.every(({ category, decision }) => (decisionOf(record, category) === 'granted') === (decision === 'granted'));
}

const CSS = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 14px;
  line-height: 1.45;
  color: var(--ms-fg);
  --ms-bg: #ffffff;
  --ms-fg: #1a1a1a;
  --ms-muted: #5b5f66;
  --ms-border: #e2e4e8;
  --ms-surface: #f7f8fa;
}
:host([data-theme="dark"]) {
  --ms-bg: #1c1d21;
  --ms-fg: #f3f4f6;
  --ms-muted: #b2b6bd;
  --ms-border: #34363c;
  --ms-surface: #26272c;
}
* { box-sizing: border-box; }
.ms-root {
  position: fixed;
  z-index: 2147483000;
}
.ms-bar {
  position: fixed;
  left: 16px;
  right: 16px;
  max-width: 760px;
  margin: 0 auto;
  background: var(--ms-bg);
  color: var(--ms-fg);
  border: 1px solid var(--ms-border);
  border-radius: 12px;
  box-shadow: 0 8px 28px rgba(0,0,0,0.18);
  padding: 16px 18px;
}
.ms-root[data-placement="bottom"] .ms-bar,
.ms-root[data-placement="bottom-left"] .ms-bar,
.ms-root[data-placement="bottom-right"] .ms-bar { bottom: 16px; }
.ms-root[data-placement="top"] .ms-bar { top: 16px; }
.ms-root[data-placement="bottom-left"] .ms-bar { left: 16px; right: auto; margin: 0; }
.ms-root[data-placement="bottom-right"] .ms-bar { right: 16px; left: auto; margin: 0; }
.ms-text { margin: 0 0 12px; color: var(--ms-fg); }
.ms-text.ms-compact { margin-bottom: 10px; font-size: 13px; }
.ms-muted { color: var(--ms-muted); }
.ms-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ms-badge { font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; color: var(--ms-muted); margin-top: 10px; display: block; }
button.ms-btn {
  font: inherit;
  cursor: pointer;
  border-radius: 8px;
  padding: 9px 14px;
  border: 1px solid var(--ms-border);
  background: var(--ms-surface);
  color: var(--ms-fg);
}
button.ms-btn:hover { filter: brightness(0.97); }
button.ms-btn:focus-visible { outline: 2px solid var(--ms-accent); outline-offset: 2px; }
button.ms-btn[data-kind="primary"] {
  background: var(--ms-accent);
  border-color: var(--ms-accent);
  color: #ffffff;
}
button.ms-btn[data-kind="link"] {
  background: transparent;
  border-color: transparent;
  padding: 9px 4px;
  text-decoration: underline;
}
button.ms-btn[disabled] { opacity: 0.6; cursor: default; }
.ms-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483001;
  background: rgba(0,0,0,0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.ms-panel {
  background: var(--ms-bg);
  color: var(--ms-fg);
  border-radius: 14px;
  box-shadow: 0 20px 60px rgba(0,0,0,0.35);
  max-width: 560px;
  width: 100%;
  max-height: 100%;
  overflow-y: auto;
  padding: 22px;
}
.ms-panel h2 { margin: 0 0 4px; font-size: 17px; }
.ms-panel .ms-sub { margin: 0 0 16px; color: var(--ms-muted); font-size: 13px; }
.ms-policy {
  border: 1px solid var(--ms-border);
  border-radius: 8px;
  padding: 10px 12px;
  max-height: 140px;
  overflow-y: auto;
  font-size: 13px;
  white-space: pre-wrap;
  margin: 0 0 16px;
  background: var(--ms-surface);
}
.ms-cat {
  border: 1px solid var(--ms-border);
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 10px;
  display: flex;
  gap: 12px;
}
.ms-cat label { display: flex; gap: 10px; cursor: pointer; width: 100%; }
.ms-cat input[type="checkbox"] { margin-top: 2px; width: 17px; height: 17px; accent-color: var(--ms-accent); flex: none; }
.ms-cat .ms-cat-title { font-weight: 600; }
.ms-cat .ms-cat-state { font-size: 12px; color: var(--ms-muted); margin-left: 6px; font-weight: 400; }
.ms-footer { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.ms-close {
  position: sticky;
  top: 0;
  z-index: 1;
  float: right;
  width: 40px;
  height: 40px;
  margin: -10px -10px 0 8px;
  background: var(--ms-bg);
  border: none;
  border-radius: 10px;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  color: var(--ms-muted);
  padding: 0;
}
.ms-close:focus-visible { outline: 2px solid var(--ms-accent); outline-offset: 2px; }
.ms-status { font-size: 13px; margin-top: 10px; }
.ms-status[data-tone="error"] { color: #b42318; }
.ms-status[data-tone="ok"] { color: #0f7b3f; }
.ms-manage { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--ms-border); }
.ms-manage h3 { font-size: 13px; margin: 0 0 6px; text-transform: uppercase; letter-spacing: 0.03em; color: var(--ms-muted); }
.ms-fab {
  position: fixed;
  width: 44px;
  height: 44px;
  border-radius: 999px;
  background: var(--ms-bg);
  border: 1px solid var(--ms-border);
  box-shadow: 0 6px 20px rgba(0,0,0,0.22);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--ms-fg);
}
.ms-fab:focus-visible { outline: 2px solid var(--ms-accent); outline-offset: 2px; }
.ms-root[data-placement="top"] .ms-fab { top: 16px; left: 16px; }
.ms-root[data-placement="bottom-right"] .ms-fab { bottom: 16px; left: 16px; }
.ms-root[data-placement="bottom-left"] .ms-fab,
.ms-root[data-placement="bottom"] .ms-fab { bottom: 16px; left: 16px; }
@media (prefers-reduced-motion: no-preference) {
  .ms-bar, .ms-overlay, .ms-panel { transition: opacity 120ms ease, transform 120ms ease; }
}
@media (max-width: 520px) {
  .ms-bar { left: 10px; right: 10px; padding: 14px; }
  .ms-row { flex-direction: column; align-items: stretch; }
  button.ms-btn { width: 100%; text-align: center; }
}
`;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Built with DOM calls, not `innerHTML`, so the bundle never needs it. */
function shieldIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M12 2l7 3v6c0 5-3.2 8.4-7 11-3.8-2.6-7-6-7-11V5l7-3Z');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

/** Text the tenant did not mark is in the page's language as far as anyone here knows, not in the bar's. */
function markPolicyLanguage(el: HTMLElement, lang: BannerLocale | null): void {
  el.lang = lang ?? document.documentElement.lang;
}

function escapeForLabel(value: string): string {
  // textContent is used everywhere tenant text is inserted; this helper exists
  // only to document that choice at the call sites below.
  return value;
}

/** Waits before asking for the policy again. Together they outlast the server's one-minute limits. */
const POLICY_RETRY_MS = [2_000, 15_000, 60_000];

/** Without the policy there is no bar, and the visitor is never asked. So a refusal that may pass is tried again. */
async function policyWithRetry(host: BannerHost): Promise<PolicyFetch> {
  let policy = await host.fetchPolicy();
  for (const delay of POLICY_RETRY_MS) {
    if (policy.kind !== 'unavailable' || !policy.passing) break;
    host.debug('consentBanner', { result: 'retry' });
    // Up to a quarter longer, so that visitors refused together do not all come back together.
    await new Promise<void>((resolve) => { setTimeout(resolve, delay * (1 + Math.random() / 4)); });
    policy = await host.fetchPolicy();
  }
  return policy;
}

/** Shows the bar and gives back the way to change its language, or null when there is nothing to show. */
export async function mountConsentBanner(host: BannerHost, options: BannerOptions): Promise<((locale: BannerLocale) => void) | null> {
  const policy = await policyWithRetry(host);
  if (policy.kind !== 'published') {
    host.debug('consentBanner', { result: policy.kind === 'absent' ? 'unpublished' : 'unavailable' });
    return null;
  }
  const ui = new BannerUI(host, options, policy.policy);
  ui.render();
  host.onStorageChange(() => ui.render());
  return (locale) => ui.setLocale(locale);
}

type View =
  | { kind: 'control' }
  | { kind: 'bar' }
  | { kind: 'storage-unavailable' };

const SAVED_MS = 1500;
/** Longer policy text is cut in the bar. The preferences center always has all of it. */
const BAR_TEXT_MAX = 300;

class BannerUI {
  private root: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private copy: BannerCopy;
  private busy = false;

  constructor(
    private readonly host: BannerHost,
    private options: BannerOptions,
    private readonly policy: ConsentPolicyBody,
  ) {
    this.copy = BANNER_COPY[options.locale];
  }

  /** A page that changes its language without reloading. An open preference center keeps its words until it is closed. */
  setLocale(locale: BannerLocale): void {
    if (locale === this.options.locale) return;
    this.options = { ...this.options, locale };
    this.copy = BANNER_COPY[locale];
    const root = this.shadow?.querySelector<HTMLElement>('.ms-root');
    if (root) root.lang = locale;
    this.render();
  }

  private currentRecord(): ConsentRecord | null {
    const slot = this.host.readConsentSlot();
    if (slot.kind !== 'record') return null;
    return this.host.alignConsent(slot.record, this.policy.version);
  }

  private view(): View {
    const slot = this.host.readConsentSlot();
    if (slot.kind === 'unavailable') return { kind: 'storage-unavailable' };
    const record = this.currentRecord();
    const essential = this.host.essentialDeniedInMemory() ? 'denied' : decisionOf(record, 'essential');
    if (essential === 'granted' && !record?.pending) return { kind: 'control' };
    return { kind: 'bar' };
  }

  render(): void {
    this.ensureMounted();
    const shadow = this.shadow;
    if (!shadow) return;
    const container = shadow.getElementById('ms-live');
    if (!container) return;
    container.replaceChildren();
    const view = this.view();
    if (view.kind === 'control') {
      if (this.options.persistentControl) container.append(this.buildFab());
      return;
    }
    if (view.kind === 'storage-unavailable') {
      container.append(this.buildStorageUnavailable());
      return;
    }
    container.append(this.buildBar());
  }

  private ensureMounted(): void {
    if (this.root) return;
    const host = document.createElement('div');
    host.setAttribute('data-messign-consent', '1');
    // Theme and accent live on the host, not `.ms-root`: `.ms-overlay` and its
    // preferences panel are siblings of `.ms-root` in the shadow tree, so only
    // variables set on the shadow host itself (`:host` in the stylesheet)
    // reach both branches.
    host.setAttribute('data-theme', this.options.theme);
    host.style.setProperty('--ms-accent', this.options.accent);
    const shadow = typeof host.attachShadow === 'function' ? host.attachShadow({ mode: 'open' }) : null;
    const style = document.createElement('style');
    style.textContent = CSS;
    const root = document.createElement('div');
    root.className = 'ms-root';
    root.setAttribute('data-placement', this.options.placement);
    // Screen readers pick a voice from this, and `text-transform: uppercase`
    // picks the dotted or dotless capital I. Set on both branches inside the
    // shadow tree: `all: initial` on the host stops it being inherited.
    root.lang = this.options.locale;
    const live = document.createElement('div');
    live.id = 'ms-live';
    root.append(live);
    if (shadow) {
      shadow.append(style, root);
      this.shadow = shadow;
    } else {
      // Extremely old browser without Shadow DOM: fall back to a plain,
      // still-scoped node rather than not rendering at all.
      host.append(style, root);
      this.shadow = host as unknown as ShadowRoot;
    }
    (document.body ?? document.documentElement).append(host);
    this.root = host;
  }

  private buildFab(): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ms-fab';
    button.setAttribute('aria-label', this.copy.preferencesTitle);
    button.append(shieldIcon());
    button.addEventListener('click', () => this.openPreferences());
    return button;
  }

  private buildStorageUnavailable(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'ms-bar';
    bar.setAttribute('role', 'status');
    const text = document.createElement('p');
    text.className = 'ms-text';
    text.textContent = this.copy.storageBlocked;
    const row = document.createElement('div');
    row.className = 'ms-row';
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'ms-btn';
    dismiss.textContent = this.copy.dismiss;
    dismiss.addEventListener('click', () => {
      const container = this.shadow?.getElementById('ms-live');
      container?.replaceChildren();
    });
    row.append(dismiss);
    bar.append(text, row);
    return bar;
  }

  private buildBar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'ms-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', this.copy.barLabel);

    const text = document.createElement('p');
    text.className = this.options.compact ? 'ms-text ms-compact' : 'ms-text';
    const policy = policyTextFor(this.policy.policyText, this.options.locale);
    const snippet = policy.text.length > BAR_TEXT_MAX ? `${policy.text.slice(0, BAR_TEXT_MAX).trim()}…` : policy.text;
    text.textContent = escapeForLabel(snippet);
    markPolicyLanguage(text, policy.lang);

    const row = document.createElement('div');
    row.className = 'ms-row';

    const acceptAll = document.createElement('button');
    acceptAll.type = 'button';
    acceptAll.className = 'ms-btn';
    acceptAll.setAttribute('data-kind', 'primary');
    acceptAll.setAttribute('data-testid', 'ms-accept-all');
    acceptAll.textContent = this.copy.acceptAll;
    acceptAll.addEventListener('click', () => void this.acceptAll(bar));

    const rejectOptional = document.createElement('button');
    rejectOptional.type = 'button';
    rejectOptional.className = 'ms-btn';
    rejectOptional.setAttribute('data-testid', 'ms-reject-optional');
    rejectOptional.textContent = this.copy.rejectOptional;
    rejectOptional.addEventListener('click', () => void this.rejectOptional(bar));

    const preferences = document.createElement('button');
    preferences.type = 'button';
    preferences.className = 'ms-btn';
    preferences.setAttribute('data-kind', 'link');
    preferences.setAttribute('data-testid', 'ms-open-preferences');
    preferences.textContent = this.copy.openPreferences;
    preferences.addEventListener('click', () => this.openPreferences());

    row.append(acceptAll, rejectOptional, preferences);

    const badge = document.createElement('span');
    badge.className = 'ms-badge';
    // Its own language, so the badge's uppercase never turns the name into "MESSİGN".
    const brand = document.createElement('span');
    brand.lang = 'en';
    brand.textContent = 'Messign';
    badge.append(this.copy.badgePrefix, brand);

    const status = document.createElement('p');
    status.className = 'ms-status';
    status.id = 'ms-bar-status';
    status.setAttribute('role', 'status');

    bar.append(text, row, status, badge);
    return bar;
  }

  private setStatus(host: HTMLElement, message: string, tone: 'neutral' | 'ok' | 'error'): void {
    const status = host.querySelector<HTMLElement>('#ms-bar-status, [data-ms-status]');
    if (!status) return;
    status.textContent = message;
    if (tone === 'neutral') status.removeAttribute('data-tone');
    else status.setAttribute('data-tone', tone);
  }

  private async saveFromBar(bar: HTMLElement, choices: Array<{ category: ConsentCategory; decision: 'granted' | 'denied' }>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    for (const el of bar.querySelectorAll('button')) (el as HTMLButtonElement).disabled = true;
    this.setStatus(bar, this.copy.saving, 'neutral');
    await this.host.runCommand({ action: 'set', choices, policyVersion: this.policy.version });
    this.busy = false;
    if (!bar.isConnected) {
      // The bar was drawn again while this was saving, in another language for example. Show the outcome there.
      this.render();
      return;
    }
    for (const el of bar.querySelectorAll('button')) (el as HTMLButtonElement).disabled = false;
    const record = this.currentRecord();
    if (!this.host.essentialDeniedInMemory() && holds(record, choices)) {
      // Saved. The bar stays long enough to read the confirmation, then `view()` collapses it to the persistent
      // control, so it does not keep covering the page or a pop-up.
      this.setStatus(bar, this.copy.saved, 'ok');
      setTimeout(() => this.collapse(bar), SAVED_MS);
      return;
    }
    if (this.host.essentialDeniedInMemory() && !record) {
      this.setStatus(bar, this.copy.nothingSavedBar, 'neutral');
      return;
    }
    this.setStatus(bar, this.copy.notSaved, 'error');
  }

  private collapse(bar: HTMLElement): void {
    // Already replaced, or the preference center is open: closing that renders again by itself.
    if (!bar.isConnected || this.shadow?.querySelector('.ms-overlay')) return;
    const hadFocus = bar.contains(this.shadow?.activeElement ?? null);
    this.render();
    if (hadFocus) this.shadow?.querySelector<HTMLElement>('.ms-fab')?.focus();
  }

  private async acceptAll(bar: HTMLElement): Promise<void> {
    const choices = categoriesOf(this.policy).map((category) => ({ category, decision: 'granted' as const }));
    await this.saveFromBar(bar, choices);
  }

  private async rejectOptional(bar: HTMLElement): Promise<void> {
    const choices: Array<{ category: ConsentCategory; decision: 'granted' | 'denied' }> = [];
    for (const category of categoriesOf(this.policy)) {
      choices.push({ category, decision: category === 'essential' ? 'granted' : 'denied' });
    }
    await this.saveFromBar(bar, choices);
  }

  private openPreferences(): void {
    const shadow = this.shadow;
    const live = shadow?.getElementById('ms-live');
    if (!live) return;
    // The bar or persistent control sits behind the dialog, at the same fixed
    // corner on small screens: hide it from paint, hit-testing, and the
    // accessibility tree rather than relying on stacking order alone.
    live.style.visibility = 'hidden';
    live.setAttribute('aria-hidden', 'true');
    const panel = new PreferencesPanel(this.host, this.policy, this.copy, this.options.locale, () => {
      this.closePreferences();
      this.render();
      // `render()` drew the button that opened the window again, or the persistent control in its place.
      this.shadow?.querySelector<HTMLElement>('.ms-fab, [data-testid="ms-open-preferences"]')?.focus({ preventScroll: true });
    }, () => this.render());
    const existing = shadow?.querySelector('.ms-overlay');
    existing?.remove();
    const overlay = panel.build();
    overlay.lang = this.options.locale;
    shadow?.appendChild(overlay);
    panel.focusFirst();
    this.trapKey = (event: KeyboardEvent) => panel.handleKey(event);
    document.addEventListener('keydown', this.trapKey, true);
  }

  private trapKey: ((event: KeyboardEvent) => void) | null = null;

  private closePreferences(): void {
    this.shadow?.querySelector('.ms-overlay')?.remove();
    const live = this.shadow?.getElementById('ms-live');
    live?.removeAttribute('aria-hidden');
    if (live) live.style.visibility = '';
    if (this.trapKey) {
      document.removeEventListener('keydown', this.trapKey, true);
      this.trapKey = null;
    }
  }
}

class PreferencesPanel {
  private overlay: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private busy = false;

  constructor(
    private readonly host: BannerHost,
    private readonly policy: ConsentPolicyBody,
    private readonly copy: BannerCopy,
    private readonly locale: BannerLocale,
    private readonly onDone: () => void,
    private readonly onSavedLate: () => void,
  ) {}

  private currentRecord(): ConsentRecord | null {
    const slot = this.host.readConsentSlot();
    if (slot.kind !== 'record') return null;
    return this.host.alignConsent(slot.record, this.policy.version);
  }

  build(): HTMLElement {
    const record = this.currentRecord();
    const overlay = document.createElement('div');
    overlay.className = 'ms-overlay';
    const panel = document.createElement('div');
    panel.className = 'ms-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'ms-prefs-title');
    panel.tabIndex = -1;

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'ms-close';
    close.setAttribute('aria-label', this.copy.closePreferences);
    close.textContent = '×';
    close.addEventListener('click', () => this.onDone());

    const title = document.createElement('h2');
    title.id = 'ms-prefs-title';
    title.textContent = this.copy.preferencesTitle;
    const sub = document.createElement('p');
    sub.className = 'ms-sub';
    sub.textContent = this.copy.policyVersion(this.policy.version);

    const text = document.createElement('div');
    text.className = 'ms-policy';
    const policy = policyTextFor(this.policy.policyText, this.locale);
    text.textContent = policy.text;
    markPolicyLanguage(text, policy.lang);

    const form = document.createElement('div');
    form.setAttribute('data-testid', 'ms-category-list');
    const inputs = new Map<ConsentCategory, HTMLInputElement>();
    for (const category of categoriesOf(this.policy)) {
      const row = document.createElement('div');
      row.className = 'ms-cat';
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('data-testid', `ms-category-${category}`);
      const decision = decisionOf(record, category);
      input.checked = decision === 'granted';
      inputs.set(category, input);
      const span = document.createElement('span');
      const titleSpan = document.createElement('span');
      titleSpan.className = 'ms-cat-title';
      titleSpan.textContent = this.copy.categories[category].title;
      const stateSpan = document.createElement('span');
      stateSpan.className = 'ms-cat-state';
      stateSpan.textContent = this.copy.currently[decision];
      titleSpan.append(stateSpan);
      const purpose = document.createElement('div');
      purpose.className = 'ms-muted';
      purpose.textContent = this.copy.categories[category].purpose;
      span.append(titleSpan, purpose);
      label.append(input, span);
      row.append(label);
      form.append(row);
    }

    const essentialNote = document.createElement('p');
    essentialNote.className = 'ms-muted';
    essentialNote.style.fontSize = '12px';
    essentialNote.textContent = this.copy.essentialNote;

    const status = document.createElement('p');
    status.className = 'ms-status';
    status.setAttribute('role', 'status');
    status.setAttribute('data-ms-status', '1');
    status.setAttribute('data-testid', 'ms-prefs-status');
    this.statusEl = status;

    const footer = document.createElement('div');
    footer.className = 'ms-footer';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'ms-btn';
    cancel.setAttribute('data-testid', 'ms-prefs-cancel');
    cancel.textContent = this.copy.cancel;
    cancel.addEventListener('click', () => this.onDone());
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'ms-btn';
    save.setAttribute('data-kind', 'primary');
    save.setAttribute('data-testid', 'ms-prefs-save');
    save.textContent = this.copy.save;
    save.addEventListener('click', () => void this.save(inputs, panel));
    footer.append(cancel, save);

    panel.append(close, title, sub, text, form, essentialNote, status, footer);

    const essentialGranted = decisionOf(record, 'essential') === 'granted' && !record?.pending;
    if (essentialGranted) panel.append(this.buildManageSection());

    overlay.append(panel);
    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay) this.onDone();
    });
    this.overlay = overlay;
    return overlay;
  }

  private buildManageSection(): HTMLElement {
    const section = document.createElement('div');
    section.className = 'ms-manage';
    const heading = document.createElement('h3');
    heading.textContent = this.copy.manageTitle;
    const explain = document.createElement('p');
    explain.className = 'ms-muted';
    explain.style.fontSize = '12px';
    explain.textContent = this.copy.withdrawExplain;
    const withdraw = document.createElement('button');
    withdraw.type = 'button';
    withdraw.className = 'ms-btn';
    withdraw.setAttribute('data-testid', 'ms-withdraw-essential');
    withdraw.textContent = this.copy.withdraw;
    const status = document.createElement('p');
    status.className = 'ms-status';
    status.setAttribute('role', 'status');
    status.setAttribute('data-testid', 'ms-withdraw-status');
    withdraw.addEventListener('click', () => void this.withdraw(withdraw, status));
    section.append(heading, explain, withdraw, status);
    return section;
  }

  private async withdraw(button: HTMLButtonElement, status: HTMLElement): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    button.disabled = true;
    status.textContent = this.copy.withdrawPending;
    status.removeAttribute('data-tone');
    await this.host.runCommand({ action: 'withdraw', policyVersion: this.policy.version });
    this.busy = false;
    const record = this.currentRecord();
    const essential = decisionOf(record, 'essential');
    if (essential !== 'granted') {
      status.textContent = this.copy.withdrawDone;
      status.setAttribute('data-tone', 'ok');
      button.disabled = true;
      return;
    }
    status.textContent = this.copy.withdrawFailed;
    status.setAttribute('data-tone', 'error');
    button.disabled = false;
  }

  private async save(inputs: Map<ConsentCategory, HTMLInputElement>, panel: HTMLElement): Promise<void> {
    if (this.busy || !this.statusEl) return;
    const record = this.currentRecord();
    const essentialWasGranted = decisionOf(record, 'essential') === 'granted';
    const essentialChecked = inputs.get('essential')?.checked ?? false;
    this.busy = true;
    for (const input of inputs.values()) input.disabled = true;
    panel.querySelectorAll('button').forEach((el) => {
      (el as HTMLButtonElement).disabled = true;
    });
    this.statusEl.textContent = this.copy.saving;
    this.statusEl.removeAttribute('data-tone');

    if (!essentialChecked) {
      if (essentialWasGranted) {
        await this.host.runCommand({ action: 'withdraw', policyVersion: this.policy.version });
      } else {
        await this.host.runCommand({ action: 'set', choices: [{ category: 'essential', decision: 'denied' }], policyVersion: this.policy.version });
      }
      this.busy = false;
      const after = this.currentRecord();
      const nowGranted = decisionOf(after, 'essential') === 'granted';
      if (!nowGranted) {
        this.statusEl.textContent = this.copy.nothingSavedPreferences;
        this.statusEl.setAttribute('data-tone', 'ok');
      } else {
        this.statusEl.textContent = this.copy.notSaved;
        this.statusEl.setAttribute('data-tone', 'error');
      }
      this.unlock(inputs, panel);
      return;
    }

    const choices = categoriesOf(this.policy).map((category) => ({
      category,
      decision: category === 'essential' ? ('granted' as const) : (inputs.get(category)?.checked ? ('granted' as const) : ('denied' as const)),
    }));
    await this.host.runCommand({ action: 'set', choices, policyVersion: this.policy.version });
    this.busy = false;
    if (holds(this.currentRecord(), choices)) {
      if (!this.overlay?.isConnected) {
        // Closed with Escape while this was saving: the bar behind it still asks.
        this.onSavedLate();
        return;
      }
      // Saved. Stays long enough to read, then closes by itself, as the bar does. Only the × works until then:
      // "Close without saving" is no longer true.
      this.statusEl.textContent = this.copy.preferencesSaved;
      this.statusEl.setAttribute('data-tone', 'ok');
      const close = panel.querySelector<HTMLButtonElement>('.ms-close');
      if (close) close.disabled = false;
      setTimeout(() => { if (this.overlay?.isConnected) this.onDone(); }, SAVED_MS);
      return;
    }
    this.statusEl.textContent = this.copy.notSaved;
    this.statusEl.setAttribute('data-tone', 'error');
    this.unlock(inputs, panel);
  }

  private unlock(inputs: Map<ConsentCategory, HTMLInputElement>, panel: HTMLElement): void {
    for (const input of inputs.values()) input.disabled = false;
    panel.querySelectorAll('button').forEach((el) => {
      (el as HTMLButtonElement).disabled = false;
    });
  }

  focusFirst(): void {
    const panel = this.overlay?.querySelector<HTMLElement>('[role="dialog"]');
    panel?.focus();
  }

  handleKey(event: KeyboardEvent): void {
    const panel = this.overlay?.querySelector<HTMLElement>('[role="dialog"]');
    if (!panel) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.onDone();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = panel.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    // `document.activeElement` is only the shadow host here; the element itself is known to the shadow root.
    const active = (panel.getRootNode() as Document | ShadowRoot).activeElement;
    if (!panel.contains(active)) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    }
  }
}
