import { CONTAINER_TYPES, isSafeImageSrc, LEAF_TYPES, type PopupDesignDocument, type PopupNode } from './popupSchema.js';

/**
 * Canonical renderer (Phase 8C, phase8-popups-plan.md §3.1/§3.3): turns a validated `PopupDesignDocument`
 * into real DOM, using only `document.createElement` and `.textContent` — never `innerHTML`, never
 * `eval`, never a `javascript:`/`data:` URL. This is the same contract the future Craft.js editor preview
 * (8D) must render against, so nothing here may depend on anything placement- or campaign-specific;
 * `RenderContext` is the only seam, and it carries interaction callbacks, not markup.
 */

export interface RenderContext {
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
function collectFormFields(formEl: HTMLElement): Record<string, string | boolean> {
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
  let el: HTMLElement;
  switch (node.type) {
    case 'heading': el = renderHeading(node); break;
    case 'text': el = renderText(node); break;
    case 'image': el = renderImage(node); break;
    case 'button': el = renderButton(node, ctx); break;
    case 'input_field': case 'email_field': case 'phone_field': el = renderField(node); break;
    case 'checkbox': el = renderCheckbox(node); break;
    case 'divider': el = renderDivider(); break;
    case 'spacer': el = renderSpacer(node); break;
    case 'countdown': el = renderCountdown(node); break;
    case 'coupon_code': el = renderCoupon(node); break;
    case 'close_button': el = renderCloseButton(node, ctx); break;
    case 'consent_checkbox': el = renderConsentCheckbox(node); break;
    case 'container': case 'columns': case 'form': case 'step': el = renderContainer(node, ctx); break;
    default: return renderUnsupported(node);
  }
  el.id = `ms-n-${node.id}`;
  el.classList.add(`ms-c-${node.type}`);
  applyBaseStyle(el, node);
  return el;
}

/** Typography/spacing/alignment/color that every node shares (requirement §3's "support typography,
 * spacing, backgrounds, borders and alignment") — a plain, bounded style map, never a raw CSS string from
 * the document, so there is no CSS-injection surface here. */
function applyBaseStyle(el: HTMLElement, node: PopupNode): void {
  const p = node.props;
  if (typeof p.align === 'string' && ['left', 'center', 'right'].includes(p.align)) el.style.textAlign = p.align;
  if (typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color)) el.style.color = p.color;
  if (typeof p.background === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.background)) el.style.backgroundColor = p.background;
  if (typeof p.borderRadius === 'number') el.style.borderRadius = `${clampPx(p.borderRadius, 64)}px`;
  if (typeof p.padding === 'number') el.style.padding = `${clampPx(p.padding, 200)}px`;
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
  return img;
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
    if (action && typeof action === 'object' && !Array.isArray(action)) ctx.onAction(action as Record<string, unknown>, node);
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
function renderCountdown(node: PopupNode): HTMLElement {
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
    el.textContent = formatCountdown(remainingMs);
  };
  tick();
  const timer = window.setInterval(tick, 1000);
  // Cleanup contract: a mount/unmount owner (popupPlacement.ts) must call this before removing the node
  // from the DOM, or the interval leaks — see requirement §11 ("safe cleanup after dismissal").
  (el as HTMLElement & { __msCleanup?: () => void }).__msCleanup = () => window.clearInterval(timer);
  return el;
}
function formatCountdown(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0 ? `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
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
function renderContainer(node: PopupNode, ctx: RenderContext): HTMLElement {
  const tag = node.type === 'form' ? 'form' : 'div';
  const el = document.createElement(tag);
  if (tag === 'form') {
    (el as HTMLFormElement).addEventListener('submit', (e) => {
      e.preventDefault(); // never a real HTTP submission - the caller decides what submitAction does
      const action = node.props.submitAction;
      if (action && typeof action === 'object' && !Array.isArray(action)) {
        const fields = (action as Record<string, unknown>).type === 'submit_form' ? collectFormFields(el) : undefined;
        ctx.onAction(action as Record<string, unknown>, node, fields);
      }
    });
  }
  if (node.type === 'columns') {
    const count = num(node.props.count, 2);
    el.style.display = 'grid';
    el.style.gridTemplateColumns = `repeat(${Math.min(3, Math.max(2, Math.round(count)))}, 1fr)`;
    el.style.gap = '12px';
  }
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
