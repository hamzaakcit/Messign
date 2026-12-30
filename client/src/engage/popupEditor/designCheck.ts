import { DEFAULT_VEIL, panelMedia, popupLook } from '../../../../sdk/src/popupLook.js';
import { testimonialWords } from '../../../../sdk/src/popupParts.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';
import type { PopupFormat } from '../websiteApi';
import { ANSWER_TYPES } from './insertDefaults';

/**
 * A look over a design before it goes live (PX-15, ADR-060): plain rules, no AI and no cost. It only ever gives advice.
 * It says nothing when it cannot know, for example about words on a picture, because a wrong warning teaches people to
 * skip the right ones.
 */

export type CheckId = 'not_sent' | 'same_name' | 'no_picture' | 'outside_steps' | 'sent_early' | 'contrast' | 'long_heading' | 'long_text' | 'long_button' | 'no_button' | 'pale_button' | 'no_close' | 'countdown_over' | 'empty' | 'no_steps' | 'no_still' | 'over_picture';
/** Not a matter of taste: visitors miss something, or their answers are lost. Also shown for a pop-up that is live. */
export const SERIOUS = new Set<CheckId>(['not_sent', 'same_name', 'no_picture', 'outside_steps', 'sent_early']);
export interface Advice { id: CheckId; nodeId: string; title: string; text: string }

const HEADING_MAX = 60;
const TEXT_MAX = 220;
const BAR_TEXT_MAX = 110;
const BUTTON_MAX = 30;
/** Below this, a picture behind the pop-up is stronger than the words on it. */
const VEIL_MIN = 30;
const BARS = new Set<PopupFormat>(['top_announcement_bar', 'bottom_announcement_bar']);
/** Part of the page, or closed with the button that opened it. */
const NEEDS_NO_CLOSE = new Set<PopupFormat>(['embedded_form', 'floating_button']);

const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = (v: unknown): string | null => (typeof v === 'string' && HEX.test(v) ? v : null);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function luminance(color: string): number {
  const part = (at: number): number => {
    const c = parseInt(color.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}
/** WCAG contrast, from 1 (the same colour) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}
const worst = (color: string, grounds: readonly string[]): number => Math.min(...grounds.map((g) => contrast(color, g)));

/** The colours around a component: every colour of the ground it stands on, and the colour its words take over. */
interface Surroundings { grounds: string[]; color: string; tone: 'dark' | 'light' | null }

function groundsOf(p: Record<string, unknown>): string[] | null {
  const background = hex(p.background);
  const end = hex(p.backgroundEnd);
  return background ? [background, ...(end ? [end] : [])] : null;
}

export function checkDesign(document: PopupDesignDocument, format: PopupFormat, now = Date.now()): Advice[] {
  const found: Advice[] = [];
  const bar = BARS.has(format);
  const root = document.root;
  const look = popupLook(root.props);
  const media = panelMedia(root.props, bar ? 'ms-bar' : '');
  const start: Surroundings = {
    // Nobody knows the colours of a picture or video, so nothing is said about words on it. `over_picture` is about that.
    grounds: media ? [] : groundsOf(root.props) ?? [bar ? '#111111' : '#ffffff'], color: look.color ?? (bar ? '#ffffff' : '#111111'), tone: look.tone ?? null,
  };
  const quote = (words: string): string => `“${words.length > 40 ? `${words.slice(0, 40).trimEnd()}…` : words}”`;
  const add = (id: CheckId, nodeId: string, title: string, advice: string): void => { found.push({ id, nodeId, title, text: advice }); };
  const readable = (node: PopupNode, words: string, color: string, grounds: readonly string[], large: boolean): void => {
    if (worst(color, grounds) < (large ? 3 : 4.5)) {
      add('contrast', node.id, 'Hard to read', `The colors of ${quote(words)} are too close to each other. Make the letters darker or lighter than what is behind them.`);
    }
  };

  /** What a button looks like when the design says nothing about it: POPUP_CSS in sdk/src/popupPlacement.ts. */
  const checkButton = (node: PopupNode, around: Surroundings): void => {
    const label = text(node.props.label);
    if (!label) { add('empty', node.id, 'A button without words', 'Write on the button what happens when a visitor presses it.'); return; }
    const style = node.props.style ?? 'primary';
    const inverted = (around.tone ?? (bar ? 'dark' : null)) === 'dark';
    const own = hex(node.props.background);
    const ground = style === 'link' && !own ? null : own ?? (style === 'secondary' || inverted ? '#ffffff' : '#111111');
    const color = hex(node.props.color) ?? (ground === null ? (around.tone || bar ? around.color : '#111111') : style === 'secondary' || inverted ? '#111111' : '#ffffff');
    readable(node, label, color, ground ? [ground] : around.grounds, node.props.size === 'large' && ground !== null);
    if (label.length > BUTTON_MAX) add('long_button', node.id, 'Long button', `${quote(label)} has ${label.length} characters. A button works best with two or three words.`);
  };

  const walk = (node: PopupNode, around: Surroundings): void => {
    const p = node.props;
    const words = text(p.text);
    if (node.type === 'heading' || node.type === 'text') {
      if (!words) add('empty', node.id, node.type === 'heading' ? 'An empty heading' : 'An empty text', 'Write something here, or delete it.');
      else {
        const fontSize = typeof p.fontSize === 'number' ? p.fontSize : node.type === 'heading' ? 24 : 16;
        const bold = node.type === 'heading' ? p.weight !== 'normal' && p.weight !== 'medium' : p.weight === 'bold' || p.weight === 'heavy';
        const ground = node.type === 'text' ? hex(p.background) : null;
        readable(node, words, hex(p.color) ?? around.color, ground ? [ground] : around.grounds, fontSize >= 24 || (bold && fontSize >= 19));
        if (node.type === 'heading' && words.length > HEADING_MAX) add('long_heading', node.id, 'Long heading', `The heading has ${words.length} characters. Up to ${HEADING_MAX} can be read at a glance, also on a phone.`);
        const max = bar ? BAR_TEXT_MAX : TEXT_MAX;
        if (node.type === 'text' && p.variant !== 'small' && words.length > max) add('long_text', node.id, 'Long text', `The text has ${words.length} characters. Visitors rarely read more than ${max} in a ${bar ? 'bar' : 'pop-up'}.`);
      }
    }
    if (node.type === 'button') checkButton(node, around);
    if (node.type === 'testimonial') {
      const says = testimonialWords(p);
      if (!says) add('empty', node.id, 'An empty customer rating', 'Visitors do not see it. Fill in a real rating or a real quote, or delete it.');
      else readable(node, says.quote || says.stars!.shown, around.color, around.grounds, false);
    }
    if (node.type === 'icon' && words) readable(node, words, around.color, around.grounds, false);
    if (node.type === 'corner_badge') {
      if (!words) add('empty', node.id, 'A badge without words', 'Visitors do not see it. Write something on it, or delete it.');
      else readable(node, words, hex(p.color) ?? '#ffffff', [hex(p.background) ?? '#b00020'], false);
    }
    if (node.type === 'step_progress' && (format !== 'multi_step' || (root.children ?? []).filter((n) => n.type === 'step').length < 2)) {
      add('no_steps', node.id, 'Progress without steps', 'Visitors see the step progress only in a multi-step pop-up with at least two steps.');
    }
    if (node.type === 'countdown' && Date.parse(text(p.endsAt)) <= now) add('countdown_over', node.id, 'The countdown is over', 'It ended already. Choose a new end, or delete it.');
    const grounds = node === root ? null : node.type === 'container' ? groundsOf(p) : null;
    const inside: Surroundings = node === root ? around : { ...around, ...(grounds ? { grounds } : {}), ...(node.type === 'container' && hex(p.color) ? { color: hex(p.color)! } : {}) };
    for (const child of node.children ?? []) walk(child, inside);
  };
  checkAnswersAndSteps(root, format, add);
  walk(root, start);
  if (media?.video && !media.picture) add('no_still', root.id, 'A video without a picture', 'Visitors who want less motion or save data do not see the video. Choose a picture behind the pop-up for them.');
  const veil = typeof root.props.mediaVeil === 'number' ? root.props.mediaVeil : DEFAULT_VEIL;
  if (media && veil < VEIL_MIN) add('over_picture', root.id, 'Words on a picture', `Words can be hard to read on a picture or video. Set “Background color over it” to at least ${VEIL_MIN}%.`);

  if (!root.children?.length) { add('empty', root.id, 'Nothing in it yet', 'The design is empty, so visitors would see an empty window.'); return found; }
  checkMainButton(root, start, format, add);
  return found;
}

const all = (node: PopupNode): PopupNode[] => [node, ...(node.children ?? []).flatMap(all)];

type Add = (id: CheckId, nodeId: string, title: string, text: string) => void;

function checkAnswersAndSteps(root: PopupNode, format: PopupFormat, add: Add): void {
  const steps = format === 'multi_step' ? (root.children ?? []).filter((n) => n.type === 'step') : [];
  const outside = steps.length > 0 ? (root.children ?? []).filter((n) => n.type !== 'step' && n.type !== 'step_progress') : [];
  if (outside.length > 0) add('outside_steps', outside[0]!.id, 'Not shown to visitors', `${outside.length === 1 ? 'One part is' : `${outside.length} parts are`} in no step, and visitors see only the steps. Drag ${outside.length === 1 ? 'it' : 'them'} into a step in Layers.`);

  const nodes = all(root);
  const fields = nodes.filter((n) => ANSWER_TYPES.has(n.type));
  const buttons = nodes.filter((n) => n.type === 'button');
  // As the website script does it: a button sends the form it is in or, in no form, everything. The last step sends all steps.
  const sending = (part: PopupNode): boolean => all(part).some((n) => n.type === 'button' && (n.props.action as { type?: unknown } | undefined)?.type === 'submit_form');
  const forms = nodes.filter((n) => n.type === 'form');
  const inForms = new Set(forms.flatMap(all));
  const sendsAll = steps.length > 0 ? sending(root) : buttons.some((b) => !inForms.has(b) && sending(b));
  const lost = sendsAll ? undefined : fields.find((f) => !forms.some((form) => all(form).includes(f) && sending(form)));
  // Without any button there is other advice below: a form with one field can still be sent with the Enter key.
  if (lost && buttons.length > 0) add('not_sent', buttons[0]!.id, 'Answers are not saved', 'No button sends what visitors fill in, so it is lost. Select the button and choose “Submit form” under “When clicked”.');

  // Sending ends the pop-up. A step before the last one that offers no way on hides all that follow.
  const action = (n: PopupNode): unknown => (n.type === 'button' ? (n.props.action as { type?: unknown } | undefined)?.type : undefined);
  const early = steps.slice(0, -1).find((step) => sending(step) && !all(step).some((n) => action(n) === 'next_step'));
  if (early) add('sent_early', all(early).find((n) => action(n) === 'submit_form')!.id, 'The next steps are never shown', 'This button sends the answers at once. Choose “Next step” under “When clicked”, and put a “Submit form” button in the last step.');

  const names = new Map<string, PopupNode>();
  for (const field of fields) {
    const name = text(field.props.name);
    if (!name) continue;
    if (names.has(name)) { add('same_name', field.id, 'One answer replaces another', `Two fields have the field name “${name}”, so only the last answer is saved. Give each field its own name.`); break; }
    names.set(name, field);
  }

  const picture = nodes.find((n) => n.type === 'image' && !text(n.props.src));
  const carousel = nodes.find((n) => n.type === 'carousel' && !n.children?.length);
  if (carousel) add('no_picture', carousel.id, 'A carousel without pictures', 'Visitors do not see it. Select it and click Image to add pictures, or delete it.');
  if (picture) add('no_picture', picture.id, 'An image without a picture', 'Visitors do not see it. Choose a picture, or delete it.');
}

function checkMainButton(root: PopupNode, start: Surroundings, format: PopupFormat, add: (id: CheckId, nodeId: string, title: string, text: string) => void): void {
  const nodes = all(root);
  const buttons = nodes.filter((n) => n.type === 'button');
  const has = (type: string): boolean => nodes.some((n) => n.type === type);
  if (buttons.length === 0) {
    if (has('form')) add('no_button', root.id, 'No button', 'The form has no button, so a visitor cannot send it.');
    // A code to copy or a plain announcement needs none.
    else if (!has('coupon_code') && !BARS.has(format) && format !== 'floating_notification') add('no_button', root.id, 'No button', 'Visitors see no next step. Add a button that says what to do.');
  } else if (buttons.every((b) => b.props.style === 'link')) {
    add('no_button', buttons[0]!.id, 'Button hard to find', 'The only button looks like plain text. Give it a color, so that visitors see where to press.');
  }
  // A main button in nearly the colour of what is behind it. The line around a second button makes that one visible.
  const parents = new Map(nodes.flatMap((n) => (n.children ?? []).map((c) => [c.id, n] as const)));
  for (const button of buttons) {
    const own = hex(button.props.background);
    if (!own || button.props.style === 'link' || button.props.style === 'secondary') continue;
    let at = parents.get(button.id);
    while (at && at !== root && !(at.type === 'container' && groundsOf(at.props))) at = parents.get(at.id);
    const grounds = at && at !== root ? groundsOf(at.props)! : start.grounds;
    if (worst(own, grounds) < 1.3) add('pale_button', button.id, 'Button hard to find', 'The button has nearly the same color as what is behind it. Choose a stronger color, so that visitors see where to press.');
  }
  // The window has no cross of its own: without one in the design, only the Escape key is left.
  const closes = (part: PopupNode): boolean => all(part).some((n) => n.type === 'close_button' || (n.type === 'button' && (n.props.action as { type?: unknown } | undefined)?.type === 'close'));
  const steps = format === 'multi_step' ? (root.children ?? []).filter((n) => n.type === 'step') : [];
  const stuck = NEEDS_NO_CLOSE.has(format) ? undefined : steps.length > 0 ? steps.find((step) => !closes(step)) : closes(root) ? undefined : root;
  if (stuck) add('no_close', stuck.id, 'No way to close it', `Add a close button${steps.length > 0 ? ' to every step' : ''}, so that visitors can get back to the page.`);
}
