import type { POPUP_FONT_NAMES, PopupNode } from './popupSchema.js';

/**
 * Pure builder functions for `PopupNode` trees (Phase 8E, phase8-popups-plan.md §2.2's "registry of pure
 * builder functions" pattern, mirrored from the email VA2 `blockBuilders` style, applied to this schema
 * instead). Used only to keep `popupTemplates.ts` readable — every node these produce still has to pass
 * `validatePopupDesign` like anything else; this module adds no new trust boundary, it just writes
 * `{ id, type, props }` less verbosely and keeps node ids unique within one call tree via `idGen()`.
 */

export function idGen(prefix = 'n'): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
}

export type ButtonAction =
  | { type: 'open_url'; url: string; newTab?: boolean }
  | { type: 'close' }
  | { type: 'next_step' }
  | { type: 'previous_step' }
  | { type: 'submit_form' }
  | { type: 'enable_push' };

type Align = 'left' | 'center' | 'right';
interface Typography { align?: Align; color?: string; fontSize?: number; weight?: 'normal' | 'medium' | 'bold' | 'heavy' }
interface ButtonLook { background?: string; color?: string; borderRadius?: number; fullWidth?: boolean; size?: 'normal' | 'large' }
export interface ContainerLook {
  background?: string; backgroundEnd?: string; color?: string; borderRadius?: number; padding?: number; align?: Align; vertical?: 'start' | 'center' | 'end';
  font?: (typeof POPUP_FONT_NAMES)[number]; width?: 'narrow' | 'normal' | 'wide'; edgeToEdge?: boolean;
}

export function heading(id: string, headingText: string, level: 1 | 2 | 3 | 4 | 5 | 6 = 2, opts: Typography = {}): PopupNode {
  return { id, type: 'heading', props: { text: headingText, level, ...opts } };
}
export function text(id: string, value: string, opts: Typography & { variant?: 'normal' | 'eyebrow' | 'badge' | 'small'; background?: string } = {}): PopupNode {
  return { id, type: 'text', props: { text: value, ...opts } };
}
export function button(
  id: string, label: string, action: ButtonAction, style: 'primary' | 'secondary' | 'link' = 'primary', opts: ButtonLook = {},
): PopupNode {
  return { id, type: 'button', props: { label, action, style, ...opts } };
}
export function openUrlAction(url: string, newTab = false): { type: 'open_url'; url: string; newTab?: boolean } {
  return { type: 'open_url', url, newTab };
}
export const closeAction = { type: 'close' as const };
export const submitFormAction = { type: 'submit_form' as const };
export const enablePushAction = { type: 'enable_push' as const };
export const nextStepAction = { type: 'next_step' as const };
export const previousStepAction = { type: 'previous_step' as const };

export function emailField(id: string, name: string, label: string, opts: { placeholder?: string; required?: boolean } = { required: true }): PopupNode {
  return { id, type: 'email_field', props: { name, label, ...opts } };
}
export function phoneField(id: string, name: string, label: string, opts: { placeholder?: string; required?: boolean } = { required: true }): PopupNode {
  return { id, type: 'phone_field', props: { name, label, ...opts } };
}
export function inputField(id: string, name: string, label: string, opts: { placeholder?: string; required?: boolean } = {}): PopupNode {
  return { id, type: 'input_field', props: { name, label, ...opts } };
}
export function checkboxField(id: string, name: string, label: string, opts: { required?: boolean } = {}): PopupNode {
  return { id, type: 'checkbox', props: { name, label, ...opts } };
}
export function consentCheckbox(
  id: string, category: 'essential' | 'analytics' | 'personalization' | 'website_marketing', label: string, required = true,
): PopupNode {
  return { id, type: 'consent_checkbox', props: { category, label, required } };
}
export function divider(id: string): PopupNode {
  return { id, type: 'divider', props: {} };
}
export function spacer(id: string, height: number): PopupNode {
  return { id, type: 'spacer', props: { height } };
}
export function couponCode(id: string, code: string, revealLabel?: string): PopupNode {
  return { id, type: 'coupon_code', props: revealLabel ? { code, revealLabel } : { code } };
}
export function countdown(
  id: string, endsAt: string, expiredBehavior: 'hide' | 'show_message' = 'hide', expiredMessage?: string,
): PopupNode {
  return { id, type: 'countdown', props: expiredMessage ? { endsAt, expiredBehavior, expiredMessage } : { endsAt, expiredBehavior } };
}
export function closeButton(id: string, ariaLabel = 'Close'): PopupNode {
  return { id, type: 'close_button', props: { ariaLabel } };
}
export function container(id: string, children: PopupNode[], opts: ContainerLook = {}): PopupNode {
  return { id, type: 'container', props: { ...opts }, children: children.length > 0 ? children : undefined };
}
export function image(id: string, src: string, opts: { alt?: string; objectFit?: 'cover' | 'contain'; height?: number; borderRadius?: number; fill?: boolean } = {}): PopupNode {
  return { id, type: 'image', props: { src, alt: '', ...opts } };
}
export function columns(
  id: string, count: 2 | 3, children: PopupNode[], opts: { gap?: number; ratio?: 'equal' | 'narrow_first' | 'wide_first'; stackOnPhone?: boolean } = {},
): PopupNode {
  return { id, type: 'columns', props: { count, ...opts }, children: children.length > 0 ? children : undefined };
}
export function form(id: string, children: PopupNode[], submitAction: ButtonAction = submitFormAction, successMessage?: string): PopupNode {
  return { id, type: 'form', props: successMessage ? { submitAction, successMessage } : { submitAction }, children: children.length > 0 ? children : undefined };
}
export function step(id: string, title: string | undefined, children: PopupNode[]): PopupNode {
  return { id, type: 'step', props: title ? { title } : {}, children: children.length > 0 ? children : undefined };
}

/** Every template's document root — a container is required at the root (`validatePopupDesign`). */
export function rootContainer(children: PopupNode[], opts: ContainerLook = {}): PopupNode {
  return { id: 'root', type: 'container', props: { ...opts }, children: children.length > 0 ? children : undefined };
}

/** A near-future ISO instant for a template's default countdown — computed at call time (never a module-
 * level constant) so a template fixture never ships a default that is already in the past by the time an
 * admin picks it. The admin is expected to adjust it before publishing; this is a starting point, not a
 * real campaign deadline. */
export function defaultCountdownEndsAt(daysFromNow = 7): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}
