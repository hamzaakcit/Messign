import { pictureParts, popupNodeStyle } from './popupLook.js';
import { isTurkish, renderCarousel, renderCornerBadge, renderIcon, renderStepProgress, renderTestimonial } from './popupParts.js';
import { CONTAINER_TYPES, isSafeImageSrc, LEAF_TYPES, type PopupDesignDocument, type PopupNode } from './popupSchema.js';

/**
 * Canonical renderer (Phase 8C, phase8-popups-plan.md §3.1/§3.3): turns a validated `PopupDesignDocument`
 * into real DOM, using only `document.createElement` and `.textContent` — never `innerHTML`, never
 * `eval`, never a `javascript:`/`data:` URL. This is the same contract the future Craft.js editor preview
 * (8D) must render against, so nothing here may depend on anything placement- or campaign-specific;
 * `RenderContext` is the only seam, and it carries interaction callbacks, not markup.
 */

export interface RenderContext {
  /** The language of the page, as its `<html lang>` gives it. For the few words that no design contains. */
  language?: string;
  /** Which step of a multi-step pop-up is being drawn, from 1. Absent in every other pop-up. */
  step?: { at: number; of: number };
  /** Called for a button/close-button/form click, never for navigation itself — the caller decides what
   * `open_url`, `close`, `next_step`, `previous_step` and `submit_form` actually do. `fields` is only ever
   * populated for a `submit_form` action (Phase 8H) — the submitted form's own field/checkbox values,
   * collected from the real DOM at the moment of submit, keyed exactly as `popupSchema.ts`'s `name`/
   * `consent_<category>` convention already names each rendered `<input>`. */
  onAction: (action: Record<string, unknown>, node: PopupNode, fields?: Record<string, string | boolean>) => void;
}

/** Reads every named `<input>` under a submitted form's root element — the one DOM-level source of truth
 * for what the visitor actually typed/checked, never the design document (which only says what fields
 * exist, not what was filled in). A checkbox contributes its checked state; anything else contributes its
 * trimmed string value, and only when non-empty, since an untouched optional field is "not answered", not
 * an empty string the server would otherwise have to tell apart from a real blank submission. */
export function collectFormFields(formEl: HTMLElement): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {};
  for (const input of Array.from(formEl.querySelectorAll<HTMLInputElement>('input[name]'))) {
    const name = input.name;
    if (!name) continue;
    if (input.type === 'checkbox') { values[name] = input.checked; continue; }
    const value = input.value.trim();
    if (value.length > 0) values[name] = value;
  }
  return values;
}

/** The browser's own check of every field under `root`: shows its message at the first field that is not right and
 * answers false. A `<form>` gets this for free only from a native submit, which our buttons never make. */
export function fieldsAreValid(root: HTMLElement): boolean {
  return Array.from(root.querySelectorAll<HTMLInputElement>('input')).every((input) => input.reportValidity());
}

/** The form node each rendered `<form>` came from, so a button inside it can submit as that form. */
const formNodes = new WeakMap<Element, PopupNode>();

/**
 * A "Submit form" button. It submits what was typed: the fields of the form it sits in or, in a design without one,
 * of its step or of the whole pop-up. The form's own node is passed on, since that is what carries `successMessage`.
 */
function submitFromButton(btn: HTMLElement, action: Record<string, unknown>, node: PopupNode, ctx: RenderContext): void {
  const scope = btn.closest<HTMLElement>('form') ?? btn.closest<HTMLElement>('[data-ms-step], [data-ms-body]');
  if (scope && !fieldsAreValid(scope)) return;
  ctx.onAction(action, (scope && formNodes.get(scope)) ?? node, scope ? collectFormFields(scope) : {});
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}
function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function bool(value: unknown): boolean {
  return value === true;
}

/** An unrecognized `type` (a future schema version's component, on an older cached runtime — see
 * popupSchema.ts) renders as nothing: invisible, zero-size, never raw content. This is what "reject
 * unsupported components gracefully" means at the render layer. */
function renderUnsupported(node: PopupNode): HTMLElement {
  const span = document.createElement('span');
  span.setAttribute('data-ms-unsupported', node.type);
  span.style.display = 'none';
  return span;
}

export function renderNode(node: PopupNode, ctx: RenderContext): HTMLElement {
  if (!LEAF_TYPES.has(node.type) && !CONTAINER_TYPES.has(node.type)) return renderUnsupported(node);
  let el: HTMLElement | null;
  switch (node.type) {
    case 'heading': el = renderHeading(node); break;
    case 'text': el = renderText(node); break;
    case 'image':
      if (node.props.src === '') return renderUnsupported(node);
      el = renderImage(node); break;
    case 'button': el = renderButton(node, ctx); break;
    case 'input_field': case 'email_field': case 'phone_field': el = renderField(node); break;
    case 'checkbox': el = renderCheckbox(node); break;
    case 'divider': el = renderDivider(); break;
    case 'spacer': el = renderSpacer(node); break;
    case 'countdown': el = renderCountdown(node, ctx.language); break;
    case 'coupon_code': el = renderCoupon(node); break;
    case 'close_button': el = renderCloseButton(node, ctx); break;
    case 'consent_checkbox': el = renderConsentCheckbox(node); break;
    case 'email_permission': el = renderEmailPermission(node); break;
    case 'container': case 'columns': case 'form': case 'step': el = renderContainer(node, ctx); break;
    case 'carousel': el = renderCarousel((node.children ?? []).filter((c) => c.type === 'image' && c.props.src !== '').map((c) => renderNode(c, ctx)), ctx.language); break;
    case 'testimonial': el = renderTestimonial(node.props, ctx.language); break;
    case 'icon': el = renderIcon(node.props); break;
    case 'step_progress': el = renderStepProgress(node.props, ctx.step, ctx.step ? stepCount(ctx.step.at, ctx.step.of, ctx.language ?? '') : '', ctx.language); break;
    case 'corner_badge': el = renderCornerBadge(node.props); break;
    default: return renderUnsupported(node);
  }
  if (!el) return renderUnsupported(node); // nothing in it yet
  el.id = `ms-n-${node.id}`;
  el.classList.add(`ms-c-${node.type}`);
  applyBaseStyle(el, node);
  return el;
}

/** Typography/spacing/alignment/color that every node shares (requirement §3's "support typography,
 * spacing, backgrounds, borders and alignment") — a plain, bounded style map, never a raw CSS string from
 * the document, so there is no CSS-injection surface here. */
function applyBaseStyle(el: HTMLElement, node: PopupNode): void {
  setStyles(el, popupNodeStyle(node.type, node.props));
}
export function setStyles(el: HTMLElement, styles: Record<string, string>): void {
  for (const [name, value] of Object.entries(styles)) {
    if (name.startsWith('--')) el.style.setProperty(name, value);
    else (el.style as unknown as Record<string, string>)[name] = value;
  }
}
function clampPx(value: number, max: number): number {
  return Math.max(0, Math.min(max, value));
}

function renderHeading(node: PopupNode): HTMLElement {
  const level = num(node.props.level, 2);
  const tag = `h${Math.min(6, Math.max(1, Math.round(level)))}` as keyof HTMLElementTagNameMap;
  const el = document.createElement(tag);
  el.textContent = str(node.props.text);
  return el;
}
function renderText(node: PopupNode): HTMLElement {
  const el = document.createElement('p');
  el.textContent = str(node.props.text);
  return el;
}
function renderImage(node: PopupNode): HTMLElement {
  const img = document.createElement('img');
  if (isSafeImageSrc(node.props.src)) img.src = node.props.src;
  img.alt = str(node.props.alt);
  img.loading = 'lazy';
  img.decoding = 'async';
  if (node.props.objectFit === 'cover' || node.props.objectFit === 'contain') img.style.objectFit = node.props.objectFit;
  img.style.maxWidth = '100%';
  // A zoom or a colour needs a box around the picture. Without them it is the plain <img> it always was.
  const parts = pictureParts(node.props);
  let el: HTMLElement = img;
  if (parts) {
    el = document.createElement('span');
    el.className = parts.sized ? 'ms-pic ms-sized' : 'ms-pic';
    setStyles(img, parts.img);
    el.append(img);
    if (parts.over) {
      const over = document.createElement('span');
      setStyles(over, parts.over);
      el.append(over);
    }
  }
  if (node.props.fill === true) el.classList.add('ms-fill');
  return el;
}
function renderButton(node: PopupNode, ctx: RenderContext): HTMLElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = str(node.props.label, 'Continue');
  // 'secondary'/'link' get a modifier class; 'primary' (and no `style` at all, the pre-existing default)
  // adds nothing, so a campaign saved before this property existed renders byte-for-byte as before.
  if (node.props.style === 'secondary' || node.props.style === 'link') btn.classList.add(`ms-style-${node.props.style}`);
  const action = node.props.action;
  btn.addEventListener('click', () => {
    if (!action || typeof action !== 'object' || Array.isArray(action)) return;
    if ((action as Record<string, unknown>).type === 'submit_form') submitFromButton(btn, action as Record<string, unknown>, node, ctx);
    else ctx.onAction(action as Record<string, unknown>, node);
  });
  return btn;
}
function renderField(node: PopupNode): HTMLElement {
  const wrap = document.createElement('label');
  const text = document.createElement('span');
  text.textContent = str(node.props.label);
  const input = document.createElement('input');
  input.type = node.type === 'email_field' ? 'email' : node.type === 'phone_field' ? 'tel' : 'text';
  input.name = str(node.props.name);
  input.placeholder = str(node.props.placeholder);
  input.required = bool(node.props.required);
  input.autocomplete = node.type === 'email_field' ? 'email' : node.type === 'phone_field' ? 'tel' : 'off';
  wrap.append(text, input);
  return wrap;
}
function renderCheckbox(node: PopupNode): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'ms-checkbox-row';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.name = str(node.props.name);
  input.required = bool(node.props.required);
  const text = document.createElement('span');
  text.textContent = str(node.props.label);
  wrap.append(input, text);
  return wrap;
}
function renderDivider(): HTMLElement {
  return document.createElement('hr');
}
function renderSpacer(node: PopupNode): HTMLElement {
  const div = document.createElement('div');
  div.style.height = `${clampPx(num(node.props.height, 16), 400)}px`;
  div.setAttribute('aria-hidden', 'true');
  return div;
}
function renderCountdown(node: PopupNode, language?: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'timer');
  el.setAttribute('aria-live', 'off'); // a running countdown must not spam a screen reader every second
  const endsAt = Date.parse(str(node.props.endsAt));
  const tick = (): void => {
    const remainingMs = (Number.isFinite(endsAt) ? endsAt : Date.now()) - Date.now();
    if (remainingMs <= 0) {
      window.clearInterval(timer);
      if (node.props.expiredBehavior === 'show_message') el.textContent = str(node.props.expiredMessage, 'Offer expired');
      else el.style.display = 'none';
      return;
    }
    el.textContent = formatCountdown(remainingMs, language);
  };
  tick();
  const timer = window.setInterval(tick, 1000);
  // Cleanup contract: a mount/unmount owner (popupPlacement.ts) must call this before removing the node
  // from the DOM, or the interval leaks — see requirement §11 ("safe cleanup after dismissal").
  (el as HTMLElement & { __msCleanup?: () => void }).__msCleanup = () => window.clearInterval(timer);
  return el;
}
export const stepCount = (step: number, of: number, language: string): string => (isTurkish(language) ? `Adım ${step} / ${of}` : `Step ${step} of ${of}`);
export function formatCountdown(ms: number, language = document.documentElement.lang): string {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = isTurkish(language) ? ' gün' : 'd';
  return days > 0 ? `${days}${day} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}
function renderCoupon(node: PopupNode): HTMLElement {
  const el = document.createElement('div');
  el.className = 'ms-coupon';
  const code = document.createElement('code');
  code.textContent = str(node.props.code);
  el.append(code);
  if (typeof node.props.revealLabel === 'string' && node.props.revealLabel.length > 0) {
    const label = document.createElement('span');
    label.className = 'ms-coupon-label';
    label.textContent = node.props.revealLabel;
    el.prepend(label);
  }
  return el;
}
function renderCloseButton(node: PopupNode, ctx: RenderContext): HTMLElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ms-close';
  btn.setAttribute('aria-label', str(node.props.ariaLabel, 'Close'));
  btn.textContent = '×';
  btn.addEventListener('click', () => ctx.onAction({ type: 'close' }, node));
  return btn;
}
function renderConsentCheckbox(node: PopupNode): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'ms-checkbox-row';
  wrap.dataset.msConsentCategory = str(node.props.category);
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.name = `consent_${str(node.props.category)}`;
  input.required = bool(node.props.required);
  const text = document.createElement('span');
  text.textContent = str(node.props.label);
  wrap.append(input, text);
  return wrap;
}
/** Permission to send marketing emails (PX-11). Never ticked and never required, whatever the document says. The name is the
 * server's `PERMISSION_FIELD` (popupLeads.ts). */
export const PERMISSION_FIELD = 'permission_email';
function renderEmailPermission(node: PopupNode): HTMLElement {
  return renderCheckbox({ ...node, props: { name: PERMISSION_FIELD, label: node.props.label } });
}
function renderContainer(node: PopupNode, ctx: RenderContext): HTMLElement {
  const tag = node.type === 'form' ? 'form' : 'div';
  const el = document.createElement(tag);
  if (tag === 'form') {
    formNodes.set(el, node);
    (el as HTMLFormElement).addEventListener('submit', (e) => {
      e.preventDefault(); // never a real HTTP submission - the caller decides what submitAction does
      const action = node.props.submitAction;
      if (action && typeof action === 'object' && !Array.isArray(action)) {
        const fields = (action as Record<string, unknown>).type === 'submit_form' ? collectFormFields(el) : undefined;
        ctx.onAction(action as Record<string, unknown>, node, fields);
      }
    });
  }
  if (node.props.stackOnPhone === true && node.type === 'columns') el.classList.add('ms-stack');
  if (node.type === 'step') el.setAttribute('data-ms-step', '1');
  for (const child of node.children ?? []) el.append(renderNode(child, ctx));
  return el;
}

/** Walks a rendered subtree's bookkeeping attribute to release every interval/timer a leaf like
 * `countdown` installed — called by popupPlacement.ts on dismiss/unmount, never automatically, so the
 * renderer itself stays a pure "document in, DOM out" function with no implicit lifecycle. */
export function cleanupRenderedTree(root: ParentNode): void {
  const withCleanup = root as unknown as HTMLElement & { __msCleanup?: () => void };
  withCleanup.__msCleanup?.();
  root.querySelectorAll<HTMLElement & { __msCleanup?: () => void }>('*').forEach((el) => el.__msCleanup?.());
}

export function buildRootElement(doc: PopupDesignDocument, ctx: RenderContext): HTMLElement {
  return renderNode(doc.root, ctx);
}

/**
 * Responsive-override rendering (Phase 8D.5B). The architecture doc's §3.1/§3.5 cascade
 * (`responsiveOverrides.ts`'s `resolveResponsiveProps`) is deliberately *not* reused here: that function
 * computes a merged value for the editor's inspector, but the renderer only needs real CSS media queries
 * — the browser's own cascade already does the "inherit from the next-wider breakpoint if unset" merge,
 * for free, as long as each breakpoint's rule only states the fields it actually overrides. Two
 * `@media (max-width: …)` blocks per node, tablet's declared before mobile's, so at a sub-480px viewport
 * (where both match) mobile's later declaration wins on source order — the same cascade, expressed in
 * CSS rather than in a merge function. `!important` is required and deliberate: `applyBaseStyle` already
 * sets `align`/`padding` as plain inline styles for every node, and an inline style otherwise beats any
 * stylesheet rule regardless of specificity.
 *
 * `hidden` (Phase 8D.7 revisit): explicitly setting `hidden: false` at a narrower breakpoint un-hides a
 * node a wider breakpoint hid (the Properties panel's "Hide at this breakpoint" toggle has always written
 * a real `false` when turned off, not cleared the key — `PropertiesPanel.tsx`'s `setOverride` — so a
 * marketer could already author this; only the renderer failed to honor it). This was judged a real gap,
 * not an edge case: "show this only on mobile" (hide at tablet-and-wider, reveal at mobile) is an ordinary
 * mobile-first pattern for a majority-mobile storefront, not a rare combination. The restore value can't
 * be a generic CSS "undo" keyword like `revert`, because `revert` would also roll back `columns`' own
 * deliberate inline `display: grid` (an inline style is author-origin too, so `revert` skips past it to
 * the user-agent default) — the fix is `DEFAULT_DISPLAY_BY_TYPE` below, correct for the one node type that
 * sets its own inline `display` and safe (plain `block`) for every other node type, none of which do.
 */
const TABLET_MAX_WIDTH_PX = 768;
const MOBILE_MAX_WIDTH_PX = 480;

/** What a node's `display` resolves to with no hide override at all — only `columns` sets its own inline
 * `display` (`renderContainer` above), and a step progress puts its parts side by side; everything else is a block-level element in this renderer's own
 * CSS (`popupPlacement.ts`'s stylesheet sets no conflicting `display`), so `block` is the correct, safe
 * default to restore to for every other current and future node type. */
function defaultDisplayFor(nodeType: string): string {
  return nodeType === 'columns' ? 'grid' : nodeType === 'step_progress' ? 'flex' : 'block';
}

function cssIdSelector(nodeId: string): string {
  return `#ms-n-${nodeId.replace(/[^a-zA-Z0-9-]/g, '')}`;
}

function overrideDeclarations(overrides: Record<string, unknown>, nodeType: string): string {
  const decls: string[] = [];
  if (overrides.hidden === true) decls.push('display: none !important;');
  else if (overrides.hidden === false) decls.push(`display: ${defaultDisplayFor(nodeType)} !important;`);
  if (overrides.align === 'left' || overrides.align === 'center' || overrides.align === 'right') {
    decls.push(`text-align: ${overrides.align} !important;`);
  }
  if (typeof overrides.fontSize === 'number' && Number.isFinite(overrides.fontSize)) {
    decls.push(`font-size: ${clampPx(overrides.fontSize, 96)}px !important;`);
  }
  if (typeof overrides.padding === 'number' && Number.isFinite(overrides.padding)) {
    decls.push(`padding: ${clampPx(overrides.padding, 200)}px !important;`);
  }
  if (typeof overrides.widthPercent === 'number' && Number.isFinite(overrides.widthPercent)) {
    decls.push(`width: ${Math.max(1, Math.min(100, overrides.widthPercent))}% !important;`);
  }
  return decls.join(' ');
}

function responsiveCssForNode(node: PopupNode): string {
  const responsive = node.responsive;
  if (!responsive || typeof responsive !== 'object') return '';
  const selector = cssIdSelector(node.id);
  let css = '';
  if (responsive.tablet && typeof responsive.tablet === 'object') {
    const decls = overrideDeclarations(responsive.tablet, node.type);
    if (decls) css += `@media (max-width: ${TABLET_MAX_WIDTH_PX}px) { ${selector} { ${decls} } }\n`;
  }
  if (responsive.mobile && typeof responsive.mobile === 'object') {
    const decls = overrideDeclarations(responsive.mobile, node.type);
    if (decls) css += `@media (max-width: ${MOBILE_MAX_WIDTH_PX}px) { ${selector} { ${decls} } }\n`;
  }
  return css;
}

/** Walks the *whole* design document (not just whatever is currently mounted) and returns every node's
 * responsive-override CSS, so a single computation at mount time covers every multi-step page the visitor
 * might navigate to later — `popupPlacement.ts`'s `advanceStep` swaps the mounted body but never touches
 * the `<style>` tag, so rules for not-yet-visible steps must already be present. A rule for a node that
 * never ends up mounted is simply inert. */
export function collectResponsiveCss(root: PopupNode): string {
  let css = responsiveCssForNode(root);
  for (const child of root.children ?? []) css += collectResponsiveCss(child);
  return css;
}
