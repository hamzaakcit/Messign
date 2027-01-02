import type { StyleOverrides } from './responsiveOverrides.js';

/**
 * Which phone and tablet settings do something, per component (PX-19, C6). Measured on the website's own renderer: each
 * setting was given to each component, and only those that changed the picture in a useful way are offered.
 */
type Field = Exclude<keyof StyleOverrides, 'hidden'>;
const ALL: readonly Field[] = ['align', 'fontSize', 'padding', 'widthPercent'];
const NOT_ALIGNED: readonly Field[] = ['fontSize', 'padding', 'widthPercent']; // as wide as their words, or laid out in a row
const FIELDS: Record<string, readonly Field[]> = {
  button: NOT_ALIGNED, checkbox: NOT_ALIGNED, consent_checkbox: NOT_ALIGNED, email_permission: NOT_ALIGNED, coupon_code: NOT_ALIGNED,
  image: ['padding', 'widthPercent'], carousel: ['padding', 'widthPercent'],
  divider: ['widthPercent'], step_progress: ['widthPercent'], spacer: [],
  close_button: ['fontSize', 'padding'], corner_badge: ['fontSize', 'padding'],
};

/** Besides "Hide", which every component can do. */
export function responsiveFieldsFor(type: string, props: Record<string, unknown>, inCarousel: boolean): readonly Field[] {
  if (type === 'image' && (inCarousel || props.fill === true)) return []; // its place decides the size
  if (type === 'button' && props.fullWidth === true) return ALL;
  if (type === 'text' && props.variant === 'badge') return NOT_ALIGNED;
  if (type === 'icon' && !props.text) return ['align', 'padding', 'widthPercent'];
  return FIELDS[type] ?? ALL;
}

/** What a component has by itself, read from the design, which has the website's style sheet. A side is missing where one
 * number cannot say it: a button has 10 above and 18 next to its words. */
export interface Drawn { align?: 'left' | 'center' | 'right'; fontSize?: number; padding?: number }
export function asDrawn(el: HTMLElement | null | undefined): Drawn {
  if (!el) return {};
  const s = getComputedStyle(el);
  const px = (v: string): number | undefined => (/^[\d.]+px$/.test(v) ? Math.round(parseFloat(v)) : undefined);
  const sides = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(px);
  const align = s.textAlign === 'center' || s.textAlign === 'right' ? s.textAlign : 'left';
  return { align, fontSize: px(s.fontSize), padding: sides.every((n) => n === sides[0]) ? sides[0] : undefined };
}
