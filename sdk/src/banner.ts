import type { ConsentCommand, ConsentPolicyBody } from './schema.js';
import type { ConsentRecord } from './cache.js';
import type { ConsentSlot, PolicyFetch } from './runtime.js';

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
}

const DEFAULTS: BannerOptions = {
  placement: 'bottom',
  theme: 'light',
  accent: '#1d4ed8',
  compact: false,
  persistentControl: true,
};

const PLACEMENTS = ['bottom', 'bottom-left', 'bottom-right', 'top'] as const;
const THEMES = ['light', 'dark'] as const;
/** `#rgb`, `#rrggbb`, or `#rrggbbaa`. Never a bare CSS keyword — avoids `inherit`/`unset` reaching the stylesheet unfiltered. */
const ACCENT_RE = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3}([0-9a-fA-F]{2})?)?$/;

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
  return { placement, theme, accent, compact, persistentControl };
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

interface Category {
  id: 'essential' | 'analytics' | 'personalization' | 'website_marketing';
  title: string;
  purpose: string;
}

/**
 * Same four categories, same wording as the tenant-admin policy screen
 * (`ConsentPolicyView.tsx`). Not tenant-specific, so showing it here is not
 * inventing a claim about what a tenant collects — it describes what the
 * category itself means, the same way everywhere it appears.
 */
const CATEGORIES: readonly Category[] = [
  {
    id: 'essential',
    title: 'Essential',
    purpose: 'Required to remember your choice on this site and, if you are recognized as a visitor, to keep that identifier in this browser.',
  },
  {
    id: 'analytics',
    title: 'Analytics',
    purpose: 'Measures how this website is used.',
  },
  {
    id: 'personalization',
    title: 'Personalization',
    purpose: 'Remembers on-site preferences that are not required to store a visitor identifier.',
  },
  {
    id: 'website_marketing',
    title: 'Website marketing',
    purpose: 'Allows marketing on this website for this browser. Separate from consent to be contacted by email, SMS, calls, or WhatsApp.',
  },
];

function categoriesOf(policy: ConsentPolicyBody): Category[] {
  return CATEGORIES.filter((category) => policy.categories.includes(category.id));
}

type Decision = 'granted' | 'denied' | 'withdrawn' | 'unset';

function decisionOf(record: ConsentRecord | null, category: Category['id']): Decision {
  if (!record) return 'unset';
  return (record.decisions[category] as Decision | undefined) ?? 'unset';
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
  max-height: calc(100vh - 48px);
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
  position: absolute;
  top: 14px;
  right: 14px;
  background: transparent;
  border: none;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  color: var(--ms-muted);
  padding: 6px;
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

function escapeForLabel(value: string): string {
  // textContent is used everywhere tenant text is inserted; this helper exists
  // only to document that choice at the call sites below.
  return value;
}

export async function mountConsentBanner(host: BannerHost, options: BannerOptions): Promise<void> {
  const policy = await host.fetchPolicy();
  if (policy.kind !== 'published') {
    host.debug('consentBanner', { result: policy.kind === 'absent' ? 'unpublished' : 'unavailable' });
    return;
  }
  const ui = new BannerUI(host, options, policy.policy);
  ui.render();
  host.onStorageChange(() => ui.render());
}

type View =
  | { kind: 'control' }
  | { kind: 'bar' }
  | { kind: 'storage-unavailable' };

class BannerUI {
  private root: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private lastFocus: Element | null = null;
  private busy = false;

  constructor(
    private readonly host: BannerHost,
    private readonly options: BannerOptions,
    private readonly policy: ConsentPolicyBody,
  ) {}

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
    button.setAttribute('aria-label', 'Privacy preferences');
    button.append(shieldIcon());
    button.addEventListener('click', () => this.openPreferences(button));
    return button;
  }

  private buildStorageUnavailable(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'ms-bar';
    bar.setAttribute('role', 'status');
    const text = document.createElement('p');
    text.className = 'ms-text';
    text.textContent = 'This browser is blocking the storage this site needs to remember a privacy choice, so nothing can be saved here.';
    const row = document.createElement('div');
    row.className = 'ms-row';
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'ms-btn';
    dismiss.textContent = 'Dismiss';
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
    bar.setAttribute('aria-label', 'Privacy choices');

    const text = document.createElement('p');
    text.className = this.options.compact ? 'ms-text ms-compact' : 'ms-text';
    const snippet = this.policy.policyText.length > 240 ? `${this.policy.policyText.slice(0, 240).trim()}…` : this.policy.policyText;
    text.textContent = escapeForLabel(snippet);

    const row = document.createElement('div');
    row.className = 'ms-row';

    const acceptAll = document.createElement('button');
    acceptAll.type = 'button';
    acceptAll.className = 'ms-btn';
    acceptAll.setAttribute('data-kind', 'primary');
    acceptAll.setAttribute('data-testid', 'ms-accept-all');
    acceptAll.textContent = 'Accept all';
    acceptAll.addEventListener('click', () => void this.acceptAll(bar));

    const rejectOptional = document.createElement('button');
    rejectOptional.type = 'button';
    rejectOptional.className = 'ms-btn';
    rejectOptional.setAttribute('data-testid', 'ms-reject-optional');
    rejectOptional.textContent = 'Reject non-essential';
    rejectOptional.addEventListener('click', () => void this.rejectOptional(bar));

    const preferences = document.createElement('button');
    preferences.type = 'button';
    preferences.className = 'ms-btn';
    preferences.setAttribute('data-kind', 'link');
    preferences.setAttribute('data-testid', 'ms-open-preferences');
    preferences.textContent = 'Preferences';
    preferences.addEventListener('click', () => this.openPreferences(preferences));

    row.append(acceptAll, rejectOptional, preferences);

    const badge = document.createElement('span');
    badge.className = 'ms-badge';
    badge.textContent = 'Consent management by Messign';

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

  private async runAndReflect(bar: HTMLElement, command: ConsentCommand, savingText: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    for (const el of bar.querySelectorAll('button')) (el as HTMLButtonElement).disabled = true;
    this.setStatus(bar, savingText, 'neutral');
    await this.host.runCommand(command);
    this.busy = false;
    for (const el of bar.querySelectorAll('button')) (el as HTMLButtonElement).disabled = false;
    const record = this.currentRecord();
    const essential = this.host.essentialDeniedInMemory() ? 'denied' : decisionOf(record, 'essential');
    if (essential === 'granted' && !record?.pending) {
      // Saved. The bar stays until the next render (a reload, or another
      // tab's storage event) so the confirmation is readable, then this
      // installation's `view()` collapses it to the persistent control.
      this.setStatus(bar, 'Saved.', 'ok');
      return;
    }
    if (this.host.essentialDeniedInMemory() && !record) {
      this.setStatus(bar, 'Nothing was saved. Your browser will ask again next time.', 'neutral');
      return;
    }
    this.setStatus(bar, 'This could not be saved yet. You can try again.', 'error');
  }

  private async acceptAll(bar: HTMLElement): Promise<void> {
    const choices = categoriesOf(this.policy).map((category) => ({ category: category.id, decision: 'granted' as const }));
    await this.runAndReflect(bar, { action: 'set', choices, policyVersion: this.policy.version }, 'Saving…');
  }

  private async rejectOptional(bar: HTMLElement): Promise<void> {
    const choices: Array<{ category: Category['id']; decision: 'granted' | 'denied' }> = [];
    for (const category of categoriesOf(this.policy)) {
      choices.push({ category: category.id, decision: category.id === 'essential' ? 'granted' : 'denied' });
    }
    await this.runAndReflect(bar, { action: 'set', choices, policyVersion: this.policy.version }, 'Saving…');
  }

  private openPreferences(trigger: HTMLElement): void {
    const shadow = this.shadow;
    const live = shadow?.getElementById('ms-live');
    if (!live) return;
    this.lastFocus = trigger;
    // The bar or persistent control sits behind the dialog, at the same fixed
    // corner on small screens: hide it from paint, hit-testing, and the
    // accessibility tree rather than relying on stacking order alone.
    live.style.visibility = 'hidden';
    live.setAttribute('aria-hidden', 'true');
    const panel = new PreferencesPanel(this.host, this.policy, () => {
      this.closePreferences();
      this.render();
    });
    const existing = shadow?.querySelector('.ms-overlay');
    existing?.remove();
    shadow?.appendChild(panel.build());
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
    if (this.lastFocus instanceof HTMLElement) this.lastFocus.focus();
  }
}

class PreferencesPanel {
  private overlay: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private busy = false;

  constructor(
    private readonly host: BannerHost,
    private readonly policy: ConsentPolicyBody,
    private readonly onDone: () => void,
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
    close.setAttribute('aria-label', 'Close preferences');
    close.textContent = '×';
    close.addEventListener('click', () => this.onDone());

    const title = document.createElement('h2');
    title.id = 'ms-prefs-title';
    title.textContent = 'Privacy preferences';
    const sub = document.createElement('p');
    sub.className = 'ms-sub';
    sub.textContent = `Published policy, version ${this.policy.version}.`;

    const text = document.createElement('div');
    text.className = 'ms-policy';
    text.textContent = this.policy.policyText;

    const form = document.createElement('div');
    form.setAttribute('data-testid', 'ms-category-list');
    const inputs = new Map<Category['id'], HTMLInputElement>();
    for (const category of categoriesOf(this.policy)) {
      const row = document.createElement('div');
      row.className = 'ms-cat';
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('data-testid', `ms-category-${category.id}`);
      const decision = decisionOf(record, category.id);
      input.checked = decision === 'granted';
      inputs.set(category.id, input);
      const span = document.createElement('span');
      const titleSpan = document.createElement('span');
      titleSpan.className = 'ms-cat-title';
      titleSpan.textContent = category.title;
      const stateSpan = document.createElement('span');
      stateSpan.className = 'ms-cat-state';
      stateSpan.textContent = `(currently ${decision})`;
      titleSpan.append(stateSpan);
      const purpose = document.createElement('div');
      purpose.className = 'ms-muted';
      purpose.textContent = category.purpose;
      span.append(titleSpan, purpose);
      label.append(input, span);
      row.append(label);
      form.append(row);
    }

    const essentialNote = document.createElement('p');
    essentialNote.className = 'ms-muted';
    essentialNote.style.fontSize = '12px';
    essentialNote.textContent = 'Saving any choice requires Essential, so your browser has somewhere to remember it. Unchecking Essential means nothing here can be remembered, and you will be asked again.';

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
    cancel.textContent = 'Close without saving';
    cancel.addEventListener('click', () => this.onDone());
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'ms-btn';
    save.setAttribute('data-kind', 'primary');
    save.setAttribute('data-testid', 'ms-prefs-save');
    save.textContent = 'Save preferences';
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
    heading.textContent = 'Manage storage';
    const explain = document.createElement('p');
    explain.className = 'ms-muted';
    explain.style.fontSize = '12px';
    explain.textContent = 'Withdrawing removes the anonymous identifier this browser was given and asks again next time.';
    const withdraw = document.createElement('button');
    withdraw.type = 'button';
    withdraw.className = 'ms-btn';
    withdraw.setAttribute('data-testid', 'ms-withdraw-essential');
    withdraw.textContent = 'Withdraw essential storage';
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
    status.textContent = 'Withdrawal pending…';
    status.removeAttribute('data-tone');
    await this.host.runCommand({ action: 'withdraw', policyVersion: this.policy.version });
    this.busy = false;
    const record = this.currentRecord();
    const essential = decisionOf(record, 'essential');
    if (essential !== 'granted') {
      status.textContent = 'Withdrawal completed. This will be asked again.';
      status.setAttribute('data-tone', 'ok');
      button.disabled = true;
      return;
    }
    status.textContent = 'Withdrawal did not complete. You can try again.';
    status.setAttribute('data-tone', 'error');
    button.disabled = false;
  }

  private async save(inputs: Map<Category['id'], HTMLInputElement>, panel: HTMLElement): Promise<void> {
    if (this.busy || !this.statusEl) return;
    const record = this.currentRecord();
    const essentialWasGranted = decisionOf(record, 'essential') === 'granted';
    const essentialChecked = inputs.get('essential')?.checked ?? false;
    this.busy = true;
    for (const input of inputs.values()) input.disabled = true;
    panel.querySelectorAll('button').forEach((el) => {
      (el as HTMLButtonElement).disabled = true;
    });
    this.statusEl.textContent = 'Saving…';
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
        this.statusEl.textContent = 'Nothing was saved. This will be asked again next time.';
        this.statusEl.setAttribute('data-tone', 'ok');
      } else {
        this.statusEl.textContent = 'This could not be saved yet. You can try again.';
        this.statusEl.setAttribute('data-tone', 'error');
      }
      this.unlock(inputs, panel);
      return;
    }

    const choices = categoriesOf(this.policy).map((category) => ({
      category: category.id,
      decision: category.id === 'essential' ? ('granted' as const) : (inputs.get(category.id)?.checked ? ('granted' as const) : ('denied' as const)),
    }));
    await this.host.runCommand({ action: 'set', choices, policyVersion: this.policy.version });
    this.busy = false;
    const after = this.currentRecord();
    if (decisionOf(after, 'essential') === 'granted' && !after?.pending) {
      this.statusEl.textContent = 'Preferences saved.';
      this.statusEl.setAttribute('data-tone', 'ok');
    } else {
      this.statusEl.textContent = 'This could not be saved yet. You can try again.';
      this.statusEl.setAttribute('data-tone', 'error');
    }
    this.unlock(inputs, panel);
  }

  private unlock(inputs: Map<Category['id'], HTMLInputElement>, panel: HTMLElement): void {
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
    const focusable = panel.querySelectorAll<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])');
    if (focusable.length === 0) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const activeInPanel = panel.contains(document.activeElement);
    if (!activeInPanel) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    }
  }
}
