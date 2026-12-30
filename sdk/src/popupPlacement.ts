import { PERMISSION_FIELD, cleanupRenderedTree, collectFormFields, collectResponsiveCss, fieldsAreValid, renderNode, setStyles, stepCount, type RenderContext } from './popupRender.js';
import { panelDress, panelMedia } from './popupLook.js';
import { renderMedia } from './popupMedia.js';
import type { PopupDesignDocument, PopupNode } from './popupSchema.js';

/**
 * Campaign placement (Phase 8C, phase8-popups-plan.md §3.3/§5): one Shadow DOM host per mounted campaign
 * instance, so several can coexist safely. Placement owns positioning, open/close transitions, overlay,
 * dismissal, focus management and the countdown/multi-step cleanup — the renderer (popupRender.ts) never
 * knows which format it's inside, so the same render contract will serve the 8D editor preview unchanged.
 *
 * z-index sits just below the consent banner's tier (banner.ts uses 2147483000/2147483001) — a campaign
 * must never be able to cover the tenant's own privacy controls.
 */

export type CampaignFormat =
  | 'centered_modal' | 'slide_in' | 'floating_notification' | 'top_announcement_bar' | 'bottom_announcement_bar'
  | 'fullscreen_overlay' | 'embedded_form' | 'floating_button' | 'multi_step';

export interface MountableCampaign {
  campaignId: string;
  versionId: string;
  format: CampaignFormat;
  designDocument: PopupDesignDocument;
}

export interface PlacementEvents {
  onImpression: () => void;
  onOpen: () => void;
  onDismiss: () => void;
  /** For `submit_form`, the outcome of sending the answers, or nothing when they are not sent (the previews). */
  onAction: (action: Record<string, unknown>, node: PopupNode, fields?: Record<string, string | boolean>) => Promise<LeadOutcome> | undefined | void;
  /** For `enable_push`: asks the browser for notifications. Absent in the previews, which show the success message. */
  onEnablePush?: (onAllowed: () => void) => Promise<PushOptInOutcome>;
}

export interface CampaignInstance {
  format: CampaignFormat;
  dismiss: () => void;
}

/**
 * Phase 8D.7 (editor preview), both optional and both defaulted to preserve every existing caller
 * (the real site runtime, every test) byte-for-byte:
 * - `targetDocument`: where the campaign actually mounts. Defaults to the ambient global `document` (the
 *   real site). The editor's preview passes an `<iframe>`'s own `contentDocument` instead, so the SAME
 *   `@media (max-width: …)` responsive-override CSS (`collectResponsiveCss`, popupRender.ts) evaluates
 *   against that iframe's own width — a real, independent CSS viewport — rather than the admin's actual
 *   browser window. Nodes created via the ambient `document.createElement` inside `renderNode` and its
 *   helpers are unaffected: a node is auto-adopted into whichever document it ends up appended to (the
 *   DOM spec's own insertion algorithm does this), so only the few places *this* file itself touches
 *   `document` — the final host append, and the focus-trap's `keydown` listener, which must bind to
 *   whichever document actually receives the keystrokes — need to know the target explicitly.
 * - `previewMode`: suppresses the one real external side effect `mountCampaign` can trigger on its own
 *   initiative regardless of what the caller's `events.onAction` does — `open_url`'s real
 *   `window.location.assign`/`window.open`, which would otherwise navigate the admin's own tab away from
 *   the editor or spawn a real external tab. `events.onAction` itself still fires exactly as before (the
 *   preview surfaces "would open <url>" from there), only the navigation itself is skipped. `submit_form`
 *   needs no equivalent flag: it sends nothing from here (the real
 *   lead-capture submission, Phase 8H, lives in the caller-supplied `events.onAction`'s own implementation
 *   on the production site's bootstrap, not inside this function — the editor preview supplies its own
 *   `events.onAction`, never that production one, so it is unreachable from preview by construction).
 */
export interface MountOptions {
  targetDocument?: Document;
  previewMode?: boolean;
  /** A small picture of a pop-up on an admin screen: it must not take the keyboard away from that screen. */
  leaveFocus?: boolean;
}

/** What became of a submitted form: `saved` is the server's own answer, `invalid` means it refused the values. */
export type LeadOutcome = 'saved' | 'invalid' | 'failed';

/** What became of a click on "Turn on notifications". `denied`: the visitor or the browser said no. `unanswered`: the
 * browser's question was closed. `home_screen`: an iPhone or iPad, where the site must first be on the Home Screen. */
export type PushOptInOutcome = 'subscribed' | 'denied' | 'unanswered' | 'home_screen' | 'failed';

const PUSH_COPY = {
  en: { turningOn: 'Turning on…', subscribed: 'Notifications are on.', denied: "Notifications were not turned on. You can allow them for this site in your browser's settings.", unanswered: "Your browser's question was closed. Press the button to see it again.", failed: 'Notifications could not be turned on. Please try again.' },
  tr: { turningOn: 'Açılıyor…', subscribed: 'Bildirimler açıldı.', denied: 'Bildirimler açılmadı. Tarayıcınızın ayarlarından bu site için izin verebilirsiniz.', unanswered: 'Tarayıcınızın sorusu kapandı. Tekrar görmek için düğmeye basın.', failed: 'Bildirimler açılamadı. Lütfen tekrar deneyin.' },
};

/** Safari shows Share itself, or keeps it behind ••• (iOS 26) or the button with lines (iOS 27, seen 2026-12-28). */
const HOME_SCREEN_COPY = {
  en: ['On an iPhone or iPad this takes three steps:', 'Tap Share in Safari. If you do not see it, first tap ••• or the button with lines (≡) beside the address.', 'Choose “Add to Home Screen”. If you do not see it, first tap “View More”.', 'Open the site from its new icon, and turn on notifications there.'],
  tr: ['iPhone ve iPad’de bunun için üç adım gerekir:', 'Safari’de Paylaş düğmesine dokunun. Görünmüyorsa önce ••• düğmesine veya adresin yanındaki çizgili düğmeye (≡) dokunun.', '“Ana Ekrana Ekle”yi seçin. Görünmüyorsa önce aşağı ok düğmesine dokunun.', 'Siteyi yeni simgesinden açın ve bildirimleri orada açın.'],
};

/** The renderer's own words for a form, in the language of the page (`<html lang>`): Turkish or English. */
const FORM_COPY = {
  en: { saved: 'Thank you. We received your answers.', invalid: 'Please check your answers and try again.', failed: 'Your answers could not be sent. Please try again.' },
  tr: { saved: 'Teşekkürler. Yanıtlarınızı aldık.', invalid: 'Lütfen yanıtlarınızı kontrol edip tekrar deneyin.', failed: 'Yanıtlarınız gönderilemedi. Lütfen tekrar deneyin.' },
};

const MODAL_FORMATS = new Set<CampaignFormat>(['centered_modal', 'fullscreen_overlay', 'multi_step']);
const Z = 2147482000;

/**
 * Also the style sheet of the editor's canvas (canvasCss.ts), so the editor and the website cannot drift apart. Comments in
 * it are sent to every visitor, so the ones for PX-16 are here:
 * - `.ms-pic` is the box around a picture with a zoom or a colour (pictureParts), and cuts off what sticks out.
 * - `.ms-media` lies in the same grid cell as the content, so it is as high as the content also when that scrolls. `--p` is
 *   the room around the content in each format, which it reaches over.
 * - `.ms-pause` has a row of its own, also while it is hidden: it covers no button, and nothing jumps when the video starts.
 */
export const POPUP_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: var(--ms-font, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif); }
.ms-overlay { position: fixed; inset: 0; z-index: ${Z}; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.45); }
.ms-panel { background: #fff; color: #111; border-radius: 12px; padding: 24px; max-width: 480px; width: calc(100% - 32px); max-height: calc(100vh - 32px); overflow: auto; position: relative; }
/* The window takes the focus so that the keyboard and a screen reader start in it. It is not a control, so no line around it. */
.ms-panel:focus { outline: none; }
.ms-panel.ms-fullscreen { max-width: none; width: 100%; height: 100%; max-height: none; border-radius: 0; }
.ms-panel.ms-fullscreen:not(.ms-edge) { display: flex; }
.ms-panel.ms-fullscreen:not(.ms-edge) > [data-ms-body] { width: 100%; max-width: 560px; margin: auto; }
.ms-anchored { position: fixed; z-index: ${Z}; background: #fff; color: #111; border-radius: 12px; padding: 16px; max-width: 360px; box-shadow: 0 8px 30px rgba(0,0,0,0.2); }
.ms-anchored.ms-slide-in { right: 16px; bottom: 16px; min-width: min(300px, calc(100vw - 32px)); }
@media (max-width: 520px) { .ms-anchored.ms-slide-in { bottom: 72px; } }
/* 72px: the consent control (banner.ts) keeps the bottom left corner. */
.ms-anchored.ms-floating-notification { left: 16px; bottom: 72px; max-width: 320px; padding: 12px; }
/* The cross has its own room: this box is only as wide as its words. */
.ms-anchored.ms-floating-notification > [data-ms-body] { padding-right: 26px !important; }
.ms-bar { position: fixed; left: 0; right: 0; z-index: ${Z}; background: #111; color: #fff; padding: 12px 44px 12px 16px; display: flex; align-items: center; justify-content: center; gap: 12px; }
/* The words, the code and the button next to each other: a bar is one line where there is room for one. */
.ms-bar > [data-ms-body] { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 16px; }
.ms-bar > [data-ms-body] > * { margin-top: 4px !important; margin-bottom: 4px !important; }
.ms-bar.ms-top { top: 0; }
.ms-bar.ms-bottom { bottom: 0; }
.ms-embedded { position: relative; background: #fff; color: #111; border-radius: 12px; padding: 20px; border: 1px solid #e2e2e2; }
.ms-fab { position: fixed; right: 16px; bottom: 16px; z-index: ${Z}; width: 56px; height: 56px; border-radius: 50%; background: #111; color: #fff; border: none; font-size: 20px; cursor: pointer; }
.ms-close { position: absolute; top: 8px; right: 8px; border: none; background: transparent; font-size: 20px; line-height: 1; cursor: pointer; padding: 4px 8px; color: inherit; }
.ms-checkbox-row { display: flex; align-items: flex-start; gap: 8px; margin: 8px 0; font-size: 14px; line-height: 1.4; }
.ms-coupon { display: inline-flex; align-items: center; gap: 8px; border: 1px dashed #999; border-radius: 8px; padding: 8px 12px; margin: 8px 0; }
.ms-coupon code { font-weight: 700; letter-spacing: 1px; }
button { cursor: pointer; }
button[aria-busy="true"] { opacity: 0.6; cursor: progress; }
.ms-c-button button, button.ms-c-button { background: #111; color: #fff; border: none; border-radius: 8px; padding: 10px 18px; font-size: 14px; margin: 8px 0; }
button.ms-c-button:has(+ button.ms-c-button), .ms-coupon:has(+ button.ms-c-button) { margin-right: 12px; }
button.ms-style-secondary { background: #fff; color: #111; border: 1px solid #111; }
button.ms-style-link { background: transparent; color: #111; border: none; padding: 10px 0; text-decoration: underline; }
.ms-form-error { color: #b00020; font-size: 14px; margin: 8px 0; }
.ms-bar .ms-form-error { color: #ffb4ab; }
.ms-bar button.ms-c-button { background: #fff; color: #111; }
.ms-bar button.ms-style-link { background: transparent; color: inherit; }
.ms-dark button.ms-c-button, .ms-light button.ms-style-secondary { background: #fff; color: #111; }
.ms-light button.ms-c-button:not(.ms-style-secondary) { background: #111; color: #fff; }
.ms-dark button.ms-style-link, .ms-light button.ms-c-button.ms-style-link { background: transparent; color: inherit; }
.ms-dark .ms-form-error { color: #ffb4ab; }
.ms-light .ms-form-error { color: #b00020; }
.ms-c-countdown { margin: 4px 0 14px; font-size: 24px; font-weight: 700; line-height: 1.3; font-variant-numeric: tabular-nums; }
.ms-bar .ms-c-countdown { font-size: 16px; }
.ms-c-email_field, .ms-c-phone_field, .ms-c-input_field { display: block; margin: 8px 0; font-size: 14px; }
.ms-c-email_field input, .ms-c-phone_field input, .ms-c-input_field input { display: block; width: 100%; margin-top: 4px; padding: 10px 12px; border: 1px solid #8a8a8a; border-radius: var(--ms-field-radius, 8px); background: #fff; color: #111; font-size: 16px; }
.ms-edge { padding: 0; overflow: hidden auto; }
/* Over a picture or a coloured side the cross needs a ground of its own. */
.ms-edge .ms-close { z-index: 1; width: 32px; height: 32px; padding: 0; border-radius: 50%; background: rgba(255,255,255,0.9); color: #111; }
.ms-c-home-screen { font-size: 14px; line-height: 1.45; text-align: left; margin: 8px 0; }
.ms-c-home-screen p { margin: 0 0 6px; }
.ms-c-home-screen ol { margin: 0; padding-left: 20px; }
.ms-pic { position: relative; display: inline-block; max-width: 100%; overflow: hidden; isolation: isolate; vertical-align: top; }
.ms-pic > img { display: block; object-fit: inherit; object-position: inherit; }
.ms-pic.ms-sized > img, .ms-pic > span { position: absolute; inset: 0; width: 100%; height: 100%; }
.ms-c-carousel { position: relative; margin: 8px 0; overflow: hidden; }
.ms-slides { display: flex; height: 100%; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
.ms-slides::-webkit-scrollbar { display: none; }
.ms-slides > * { flex: 0 0 100%; width: 100% !important; height: 100% !important; min-height: 0 !important; aspect-ratio: auto !important; object-fit: cover; scroll-snap-align: start; scroll-snap-stop: always; }
.ms-slides > .ms-pic > img { position: absolute; inset: 0; width: 100%; height: 100%; }
.ms-turn { position: absolute; top: 50%; margin-top: -20px; width: 40px; height: 40px; padding: 0 0 4px; border: none; border-radius: 50%; background: rgba(255,255,255,0.9); color: #111; font-size: 26px; line-height: 1; }
.ms-back { left: 8px; }
.ms-next { right: 8px; }
.ms-turn[aria-disabled="true"] { opacity: 0.4; cursor: default; }
.ms-count { position: absolute; right: 8px; bottom: 8px; padding: 3px 8px; border-radius: 999px; background: rgba(0,0,0,0.65); color: #fff; font-size: 12px; line-height: 1.3; }
.ms-c-testimonial { margin: 8px 0 14px; font-size: 15px; line-height: 1.5; overflow-wrap: anywhere; }
.ms-c-testimonial blockquote { margin: 0; }
.ms-c-testimonial figcaption { margin-top: 4px; font-size: 13px; opacity: 0.8; }
.ms-rating { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 4px; font-weight: 600; }
.ms-stars { position: relative; font-size: 20px; line-height: 1; white-space: nowrap; }
.ms-stars::before { content: "★★★★★"; opacity: 0.25; }
.ms-stars > span { position: absolute; left: 0; top: 0; overflow: hidden; color: #f5a623; }
.ms-c-icon { margin: 8px 0; font-size: 15px; line-height: 1.4; }
.ms-icon-row { display: inline-flex; align-items: center; gap: 10px; max-width: 100%; text-align: left; vertical-align: top; }
.ms-icon-row > svg { flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.ms-c-step_progress { display: flex; gap: 6px; margin: 0 0 14px; padding: 0 16px; }
.ms-c-step_progress > span { flex: 1; height: 5px; border-radius: 3px; background: rgba(128,128,128,0.35); }
.ms-c-step_progress > .ms-on { background: currentColor; }
.ms-c-step_progress.ms-dots { justify-content: center; }
.ms-dots > span { flex: none; width: 9px; height: 9px; border-radius: 50%; }
.ms-c-corner_badge { position: absolute; z-index: 1; top: 0; left: 16px; max-width: calc(100% - 72px); margin: 0; padding: 5px 10px; border-radius: 0 0 6px 6px; background: #b00020; color: #fff; font-size: 13px; font-weight: 700; line-height: 1.2; }
.ms-corner-right { left: auto; right: 48px; }
.ms-anchored > [data-ms-body]:has(.ms-c-corner_badge), .ms-embedded > [data-ms-body]:has(.ms-c-corner_badge) { padding-top: 16px; }
.ms-bar .ms-c-corner_badge { position: static; border-radius: 4px; }
.ms-media-on { --p: 24px; isolation: isolate; display: grid; grid-template-columns: minmax(0, 1fr); }
.ms-anchored.ms-media-on { --p: 16px; }
.ms-anchored.ms-floating-notification.ms-media-on { --p: 12px; }
.ms-embedded.ms-media-on { --p: 20px; }
.ms-edge.ms-media-on { --p: 0px; }
.ms-panel.ms-fullscreen.ms-media-on { display: grid; grid-template-rows: 1fr; }
.ms-media-on > [data-ms-body] { grid-area: 1 / 1; }
.ms-media-on > .ms-step-nav { grid-area: 2 / 1; }
.ms-media { position: relative; z-index: -1; grid-area: 1 / 1 / span 3; margin: calc(var(--p) * -1); overflow: hidden; border-radius: inherit; background: inherit; pointer-events: none; }
.ms-media > * { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ms-veil { background: inherit; }
.ms-pause { grid-area: 3 / 1; justify-self: start; margin: 8px 0 calc(8px - var(--p)) calc(8px - var(--p)); width: 28px; height: 28px; padding: 0; border: none; border-radius: 50%; background: rgba(0,0,0,0.6); color: #fff; font-size: 10px; line-height: 1; }
.ms-pause[hidden] { display: block; visibility: hidden; }
.ms-turn[hidden], .ms-count[hidden] { display: none; }
.ms-step-nav { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
.ms-step-nav:empty { display: none; }
@media (prefers-reduced-motion: no-preference) {
  .ms-panel, .ms-anchored, .ms-bar { animation: ms-fade-in 180ms ease-out; }
}
@keyframes ms-fade-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (max-width: 480px) {
  .ms-anchored { left: 12px; right: 12px; max-width: none; }
  .ms-panel { width: calc(100% - 16px); }
  .ms-stack { grid-template-columns: 1fr !important; }
  .ms-stack .ms-fill { height: 160px !important; min-height: 0 !important; }
}
`;

function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('button, input, a[href], [tabindex]:not([tabindex="-1"])'))
    .filter((el) => !el.hasAttribute('disabled') && !el.hidden);
}

/** Shared by every modal-ish format (centered_modal, fullscreen_overlay, multi_step): Tab cycles inside
 * the panel, Escape dismisses, the triggering element regains focus on close — the exact contract
 * banner.ts's PreferencesPanel already established for this codebase. */
function trapFocus(panel: HTMLElement, onEscape: () => void): (event: KeyboardEvent) => void {
  // Of the shadow root the panel is in. For the page around it the focus is on the host, whatever has it inside: asking
  // the page sent every Tab back to the first button, so that nobody could reach the second one (found in PX-16). This is
  // also right in the iframe of the editor's preview.
  const active = (): Element | null => (panel.getRootNode() as Document | ShadowRoot).activeElement;
  return (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onEscape();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusableIn(panel);
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const activeInside = panel.contains(active());
    if (!activeInside) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (!event.shiftKey && active() === last) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active() === first) {
      event.preventDefault();
      last.focus();
    }
  };
}

function embeddedAnchor(targetDoc: Document, campaignId: string): Element | null {
  return targetDoc.querySelector(`[data-messign-popup-embed="${cssEscape(campaignId)}"]`);
}
function cssEscape(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function mountCampaign(campaign: MountableCampaign, events: PlacementEvents, options: MountOptions = {}): CampaignInstance {
  const targetDoc = options.targetDocument ?? document;
  const host = targetDoc.createElement('div');
  host.setAttribute('data-messign-popup', campaign.campaignId);
  const shadow = typeof host.attachShadow === 'function' ? host.attachShadow({ mode: 'open' }) : null;
  const style = document.createElement('style');
  // The whole document's responsive-override CSS is computed once here, not per render: advanceStep
  // below only swaps the mounted step's body, never touches this <style> tag, so rules for steps not yet
  // visible must already be in place (Phase 8D.5B, popupRender.ts's collectResponsiveCss).
  style.textContent = POPUP_CSS + collectResponsiveCss(campaign.designDocument.root);
  const root = shadow ?? (host as unknown as ShadowRoot);
  if (shadow) shadow.append(style);
  else host.append(style);

  let lastFocus: Element | null = null;
  let keyHandler: ((event: KeyboardEvent) => void) | null = null;
  let destroyed = false;
  let embedded = false;

  const dismiss = (): void => {
    if (destroyed) return;
    destroyed = true;
    if (keyHandler) targetDoc.removeEventListener('keydown', keyHandler, true);
    cleanupRenderedTree(root);
    host.remove();
    if (lastFocus instanceof HTMLElement) lastFocus.focus();
    events.onDismiss();
  };

  const ctx: RenderContext = {
    language: targetDoc.documentElement.lang,
    onAction: (action, node, fields) => {
      const type = action.type;
      // Moving on needs this step's fields to be right, as submitting does: the last step sends all of them.
      if (type === 'next_step' && panelEl && !fieldsAreValid(panelEl)) return;
      if (type === 'submit_form') {
        submit(action, node, fields ?? {});
        return;
      }
      void events.onAction(action, node, fields);
      if (type === 'enable_push') enablePush(node);
      else if (type === 'close') dismiss();
      else if (type === 'next_step' || type === 'previous_step') advanceStep(type === 'next_step' ? 1 : -1);
      else if (type === 'open_url' && typeof action.url === 'string' && !options.previewMode) {
        try {
          const url = new URL(action.url);
          if (url.protocol === 'http:' || url.protocol === 'https:') {
            if (action.newTab === true) window.open(url.toString(), '_blank', 'noopener,noreferrer');
            else window.location.assign(url.toString());
          }
        } catch { /* a malformed URL is simply not navigated */ }
      }
    },
  };

  /** What was typed in the steps already left, so the last one sends it and going back shows it again. */
  let answers: Record<string, string | boolean> = {};
  let submitting = false;
  const lang = /^tr\b/i.test(targetDoc.documentElement.lang) ? 'tr' : 'en';
  const copy = FORM_COPY[lang];

  /**
   * Says "thank you" only once the answers are saved. When they are not, the form stays as the visitor filled it in,
   * with a message, so they can correct it or try again. A caller that sends nothing (the previews) returns no
   * outcome and gets the success message at once.
   */
  function submit(action: Record<string, unknown>, node: PopupNode, fields: Record<string, string | boolean>): void {
    if (submitting) return;
    const sent = { ...answers, ...fields };
    const outcome = events.onAction(action, node, sent);
    const el = root.querySelector<HTMLElement>(`#ms-n-${cssEscape(node.id)}`);
    if (!outcome) {
      showSuccess(el, node, sent);
      return;
    }
    submitting = true;
    root.querySelector('.ms-form-error')?.remove();
    el?.setAttribute('aria-busy', 'true');
    void outcome.catch((): LeadOutcome => 'failed').then((result) => {
      submitting = false;
      el?.removeAttribute('aria-busy');
      if (destroyed) return;
      if (result === 'saved') { showSuccess(el, node, sent); return; }
      showError(el, copy[result]);
    });
  }

  /** The button gives way to "Notifications are on" once this browser is subscribed; otherwise it stays, with a reason. */
  function enablePush(node: PopupNode): void {
    if (submitting) return;
    const el = root.querySelector<HTMLElement>(`#ms-n-${cssEscape(node.id)}`);
    if (!events.onEnablePush) {
      showSubscribed(el);
      return;
    }
    submitting = true;
    root.querySelector('.ms-form-error')?.remove();
    el?.setAttribute('aria-busy', 'true');
    const button = el?.tagName === 'BUTTON' ? el : null;
    const label = button?.textContent ?? '';
    // After the yes it can take many seconds (10 to 25 on an iPhone once), and a grey button alone looks stuck.
    const allowed = (): void => { if (button && submitting) button.textContent = PUSH_COPY[lang].turningOn; };
    void events.onEnablePush(allowed).catch((): PushOptInOutcome => 'failed').then((result) => {
      submitting = false;
      el?.removeAttribute('aria-busy');
      if (button) button.textContent = label;
      if (destroyed) return;
      if (result === 'subscribed') showSubscribed(el);
      else if (result === 'home_screen') showHomeScreenSteps(el);
      else showError(el, PUSH_COPY[lang][result]);
    });
  }

  function showError(el: HTMLElement | null, message: string): void {
    const error = document.createElement('p');
    error.className = 'ms-form-error';
    error.setAttribute('role', 'alert');
    error.textContent = message;
    if (el?.tagName === 'FORM') el.append(error);
    else el?.after(error);
  }

  /** Replaces the form or, in a design without one, the button that sent the answers. */
  function showSuccess(el: HTMLElement | null, node: PopupNode, sent: Record<string, string | boolean>): void {
    const own = (key: string): string => (typeof node.props[key] === 'string' ? (node.props[key] as string).trim() : '');
    // Someone who did not agree to emails must not read that one is on its way.
    showStatus(el, (sent[PERMISSION_FIELD] === false && own('successWithoutPermission')) || own('successMessage') || copy.saved);
  }

  function showHomeScreenSteps(el: HTMLElement | null): void {
    const [intro, ...steps] = HOME_SCREEN_COPY[lang];
    const box = document.createElement('div');
    box.className = 'ms-c-home-screen';
    box.setAttribute('role', 'status');
    const first = document.createElement('p');
    first.textContent = intro!;
    const list = document.createElement('ol');
    for (const step of steps) {
      const item = document.createElement('li');
      item.textContent = step;
      list.append(item);
    }
    box.append(first, list);
    el?.replaceWith(box);
  }

  /** "Maybe later" makes no sense after a yes: it goes, or in a design without a × becomes "Close", so there is a way out. */
  function showSubscribed(el: HTMLElement | null): void {
    showStatus(el, PUSH_COPY[lang].subscribed);
    const hasClose = root.querySelector('.ms-close') !== null;
    const visit = (node: PopupNode): void => {
      const action = node.props.action as { type?: unknown } | null | undefined;
      const button = node.type === 'button' && action?.type === 'close' ? root.querySelector(`#ms-n-${cssEscape(node.id)}`) : null;
      if (button && hasClose) button.remove();
      else if (button) button.textContent = lang === 'tr' ? 'Kapat' : 'Close';
      (node.children ?? []).forEach(visit);
    };
    visit(campaign.designDocument.root);
  }

  function showStatus(el: HTMLElement | null, message: string): void {
    if (!el) return;
    const msg = document.createElement('p');
    msg.className = 'ms-c-form-success';
    msg.setAttribute('role', 'status');
    msg.textContent = message;
    el.replaceWith(msg);
  }

  let stepIndex = 0;
  const steps = campaign.format === 'multi_step' ? (campaign.designDocument.root.children ?? []).filter((c) => c.type === 'step') : [];
  let panelEl: HTMLElement | null = null;

  function renderBody(): HTMLElement {
    if (steps.length > 0) return renderStepBody();
    return renderNode(campaign.designDocument.root, ctx);
  }

  function renderStepBody(): HTMLElement {
    const wrap = document.createElement('div');
    ctx.step = { at: stepIndex + 1, of: steps.length };
    // A step progress next to the steps belongs to all of them, above or below as it stands in the design.
    for (const child of campaign.designDocument.root.children ?? []) {
      if (child === steps[stepIndex] || child.type === 'step_progress') wrap.append(renderNode(child, ctx));
    }
    return wrap;
  }

  function advanceStep(delta: number): void {
    if (steps.length === 0 || !panelEl) return;
    const next = stepIndex + delta;
    if (next < 0 || next >= steps.length) return; // refuse to go past either end, never wraps
    stepIndex = next;
    const old = panelEl.querySelector<HTMLElement>('[data-ms-body]');
    if (old) answers = { ...answers, ...collectFormFields(old) };
    const body = renderBody();
    body.setAttribute('data-ms-body', '1');
    for (const input of Array.from(body.querySelectorAll<HTMLInputElement>('input[name]'))) {
      const typed = answers[input.name];
      if (typeof typed === 'boolean') input.checked = typed;
      else if (typed !== undefined) input.value = typed;
    }
    old?.replaceWith(body);
    // 8D.5F: the "Step N of M" indicator is only ever created once, in the `multi_step` branch below, as a
    // static text node - without this it silently kept showing "Step 1 of M" for the rest of the visit no
    // matter how far the visitor actually navigated, a real pre-existing defect this checkpoint's own
    // boundary-clamp regression test surfaced (not assumed, caught by the test actually asserting on it).
    const nav = panelEl.querySelector('.ms-step-nav');
    if (nav) nav.textContent = stepWords(body);
  }

  /** "Step 1 of 2" under the steps, unless a step progress in the design already says it. */
  function stepWords(body: HTMLElement | null): string {
    return body?.querySelector('.ms-c-step_progress') ? '' : stepCount(stepIndex + 1, steps.length, targetDoc.documentElement.lang);
  }

  function buildPanel(extraClass: string, roleDialog: boolean): HTMLElement {
    const panel = document.createElement('div');
    const dress = panelDress(campaign.designDocument.root.props, extraClass);
    panel.className = dress.className;
    setStyles(panel, dress.style);
    if (roleDialog) {
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.tabIndex = -1;
    } else {
      panel.setAttribute('role', 'region');
    }
    const body = renderBody();
    body.setAttribute('data-ms-body', '1');
    const behind = panelMedia(campaign.designDocument.root.props, extraClass);
    // The panel has the gradient, picture or video. The root's own colour would cover it, in a smaller box.
    if (dress.style.backgroundImage || behind) body.style.background = 'transparent';
    const media = behind && renderMedia(behind, targetDoc.defaultView ?? window, targetDoc.documentElement.lang, options.leaveFocus === true);
    if (media) panel.append(media.layer);
    panel.append(body);
    if (media?.pause) panel.append(media.pause);
    return panel;
  }

  switch (campaign.format) {
    case 'centered_modal':
    case 'fullscreen_overlay': {
      const overlay = document.createElement('div');
      overlay.className = 'ms-overlay';
      panelEl = buildPanel(campaign.format === 'fullscreen_overlay' ? 'ms-panel ms-fullscreen' : 'ms-panel', true);
      overlay.append(panelEl);
      root.append(overlay);
      break;
    }
    case 'multi_step': {
      const overlay = document.createElement('div');
      overlay.className = 'ms-overlay';
      panelEl = buildPanel('ms-panel', true);
      if (steps.length > 1) {
        const nav = document.createElement('div');
        nav.className = 'ms-step-nav';
        nav.textContent = stepWords(panelEl);
        panelEl.append(nav);
      }
      overlay.append(panelEl);
      root.append(overlay);
      break;
    }
    case 'slide_in':
      panelEl = buildPanel('ms-anchored ms-slide-in', false);
      root.append(panelEl);
      break;
    case 'floating_notification':
      panelEl = buildPanel('ms-anchored ms-floating-notification', false);
      root.append(panelEl);
      break;
    case 'top_announcement_bar':
      panelEl = buildPanel('ms-bar ms-top', false);
      root.append(panelEl);
      break;
    case 'bottom_announcement_bar':
      panelEl = buildPanel('ms-bar ms-bottom', false);
      root.append(panelEl);
      break;
    case 'embedded_form': {
      const anchor = embeddedAnchor(targetDoc, campaign.campaignId);
      panelEl = buildPanel('ms-embedded', false);
      root.append(panelEl);
      // Without its place on this page it goes to the end of the page, like the others.
      if (anchor) { anchor.append(host); embedded = true; }
      break;
    }
    case 'floating_button': {
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'ms-fab';
      fab.setAttribute('aria-label', 'Open');
      fab.textContent = '★';
      let expanded: HTMLElement | null = null;
      let seen = false;
      fab.addEventListener('click', () => {
        if (expanded) { expanded.remove(); expanded = null; return; }
        lastFocus = targetDoc.activeElement;
        expanded = buildPanel('ms-anchored ms-slide-in', true);
        root.append(expanded);
        panelEl = expanded;
        keyHandler = trapFocus(expanded, dismiss);
        targetDoc.addEventListener('keydown', keyHandler, true);
        focusableIn(expanded)[0]?.focus();
        if (!seen) events.onImpression(); // opening is the first time the visitor sees what it says
        seen = true;
        events.onOpen();
      });
      root.append(fab);
      break;
    }
    default:
      panelEl = buildPanel('ms-embedded', false);
      root.append(panelEl);
  }

  if (!embedded) (targetDoc.body ?? targetDoc.documentElement).append(host);

  if (MODAL_FORMATS.has(campaign.format) && panelEl) {
    lastFocus = targetDoc.activeElement;
    keyHandler = trapFocus(panelEl, dismiss);
    targetDoc.addEventListener('keydown', keyHandler, true);
    if (!options.leaveFocus) panelEl.focus();
  }
  // Floating button starts collapsed: no impression until it's actually opened by the visitor.
  if (campaign.format !== 'floating_button') events.onImpression();

  return { format: campaign.format, dismiss };
}
