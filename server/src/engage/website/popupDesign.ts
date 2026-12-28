import type { CopyLanguage } from '../copy/copyDraft.js';
import { paletteOf, type BrandLook } from './brandLook.js';
import { DEFAULT_LOOK, dress, type PopupPalette } from './popupDress.js';
import { POPUP_SCHEMA_VERSION, type PopupDesignDocument, type PopupFormat, type PopupNode } from './popupSchema.js';
import {
  button, checkboxField, closeAction, closeButton, columns, consentCheckbox, container, countdown, couponCode, emailField, emailPermission, form, heading, idGen, image, inputField, nextStepAction, phoneField, rootContainer, spacer, step, text,
  type ButtonAction,
} from './popupTemplateBuilders.js';

/**
 * From words to a designed pop-up. "Write with AI" (ADR-042) and the ready-made templates (ADR-043) both go through here,
 * so they have the same layouts, there is always a way to close, text can be read on its ground, and the consent checkbox
 * has our words.
 */

export const DESIGN_LAYOUTS = ['centered', 'side_panel', 'top_band', 'solid'] as const;
export type DesignFormat = Exclude<PopupFormat, 'floating_button'>;

export interface DesignContent<F extends DesignFormat = DesignFormat> {
  format: F;
  /** `side_panel` and `top_band`: a part in the accent colour. `solid`: the accent colour everywhere. */
  layout: (typeof DESIGN_LAYOUTS)[number];
  eyebrow: string;
  /** The offer in a few characters, set very large. */
  highlight: string;
  heading: string;
  text: string;
  /** Empty: no button. Only a bar can do without one. */
  button: string;
  note: string;
  fields: ReadonlyArray<'email' | 'phone' | 'first_name'>;
  coupon?: string | null;
  /** What the visitor reads after sending the form. */
  success: string;
  /** Its own colours. Without them the shop's saved look is used, with its logo. */
  look?: PopupPalette | null;
}

export interface DesignParts {
  language: CopyLanguage;
  brand?: BrandLook | null;
  picture?: string | null;
  /** The end of a running countdown, and what to say after it. Without words the countdown goes away. */
  endsAt?: string | null;
  ended?: string;
  /** What the main button does when there is no form. */
  action?: ButtonAction;
  second?: { label: string; action: ButtonAction };
  /** Answers to tick, above the button of the form. */
  choices?: ReadonlyArray<{ name: string; label: string }>;
  /** `multi_step`: the words above the form, which is the second screen, and the button that leads there. */
  formStep?: { heading: string; next: string };
}

/** What the form around the words says, in the language of the pop-up. */
const FIXED = {
  tr: {
    close: 'Kapat', email: 'E-posta adresi', phone: 'Telefon numarası', first_name: 'Ad',
    consent: { email: 'Pazarlama e-postaları almak istiyorum', other: 'Pazarlama mesajları almak istiyorum' }, code: 'Kodunuz',
  },
  en: {
    close: 'Close', email: 'Email address', phone: 'Phone number', first_name: 'First name',
    consent: { email: 'I want to receive marketing emails', other: 'I want to receive marketing messages' }, code: 'Your code',
  },
} satisfies Record<CopyLanguage, unknown>;

const isBar = (format: DesignFormat): boolean => format === 'top_announcement_bar' || format === 'bottom_announcement_bar';

/** Long words get smaller type, so a title stays at two or three lines. */
const fit = (value: string, sizes: Array<[number, number]>, smallest: number): number => sizes.find(([length]) => value.length <= length)?.[1] ?? smallest;

export const paletteFor = (look: PopupPalette | null | undefined, brand: BrandLook | null | undefined): PopupPalette => look ?? (brand ? paletteOf(brand) : DEFAULT_LOOK);

/** The accent as the ground of the whole pop-up, and the ground's colour for the button. */
function turnedAround(palette: PopupPalette): ReturnType<typeof dress> {
  const { accent } = dress(palette);
  const look = dress({ ...palette, background: accent.background, text: accent.color, accent: palette.background, accent_end: null, button: palette.background, button_text: accent.background });
  if (!accent.backgroundEnd) return look;
  // One text colour was checked against both ends of the gradient. The small line has to use that one too.
  return { ...look, root: { ...look.root, backgroundEnd: accent.backgroundEnd }, accentText: look.root.color };
}

/** The design, from the words. A form never goes into a bar: it becomes a window. */
export function designPopup<F extends DesignFormat>(content: DesignContent<F>, parts: DesignParts): { format: F | 'centered_modal'; document: PopupDesignDocument } {
  const id = idGen();
  const { brand = null, picture = null, endsAt = null, choices = [] } = parts;
  const fixed = FIXED[parts.language];
  const fields = [...new Set(content.fields)];
  const asks = fields.length + choices.length > 0;
  const format: F | 'centered_modal' = asks && isBar(content.format) ? 'centered_modal' : content.format;
  const solid = content.layout === 'solid';
  const palette = paletteFor(content.look, brand);
  const look = solid ? turnedAround(palette) : dress(palette);
  // The shop's logo was chosen for the shop's own ground, so it stays away from any other.
  const logo = !content.look && !solid && brand?.logoUrl ? brand.logoUrl : null;
  const done = (nodes: PopupNode[], root: Parameters<typeof rootContainer>[1] = {}) => (
    { format, document: { schemaVersion: POPUP_SCHEMA_VERSION, root: rootContainer(nodes, { ...look.root, ...root }) } as PopupDesignDocument });
  const goOn = parts.action ?? closeAction;
  const timer = (): PopupNode[] => (endsAt ? [countdown(id(), endsAt, parts.ended ? 'show_message' : 'hide', parts.ended)] : []);

  if (isBar(format)) {
    const words = [content.highlight && !content.heading.includes(content.highlight) ? content.highlight : '', content.heading, content.text].filter(Boolean).join(' ');
    return done([
      text(id(), words, { weight: 'medium' }), ...timer(), ...(content.coupon ? [couponCode(id(), content.coupon)] : []),
      ...(content.button ? [button(id(), content.button, goOn, 'primary', look.button)] : []), closeButton(id(), fixed.close),
    ], { align: 'center' });
  }

  const steps = format === 'multi_step';
  const window = format === 'centered_modal' || format === 'fullscreen_overlay' || steps;
  const small = format === 'floating_notification';
  // A picture always gets a place of its own, and a side needs the width of a window. Two screens and a full page have one column.
  const wanted = content.layout === 'solid' || steps || format === 'fullscreen_overlay' ? 'centered' : content.layout;
  const layout = small ? 'centered' : picture && wanted === 'centered' ? 'top_band' : wanted === 'side_panel' && !window ? 'top_band' : wanted;
  // Without a picture or an offer, the title is what the coloured part is for.
  const titled = layout !== 'centered' && !picture && !content.highlight;
  const align = small || layout === 'side_panel' ? 'left' as const : 'center' as const;
  const highlight = (sizes: Array<[number, number]>, smallest: number, color?: string): PopupNode => (
    heading(id(), content.highlight, 3, { fontSize: fit(content.highlight, sizes, smallest), weight: 'heavy', ...(color ? { color } : {}) }));

  const words: PopupNode[] = logo && align === 'center' && !picture ? [image(id(), logo, { objectFit: 'contain', height: 40 }), spacer(id(), 14)] : [];
  // With a picture, or in the small format, the offer is a label. In a plain column it is the largest line.
  if (content.highlight && (picture || small)) words.push(text(id(), content.highlight, { variant: 'badge', align, background: look.accent.background, color: look.accent.color }));
  const title = (color?: string): PopupNode[] => [
    // In a small box a title without a line above it would run under the close cross.
    ...(titled && !window && !content.eyebrow ? [spacer(id(), 14)] : []),
    ...(content.eyebrow ? [text(id(), content.eyebrow, { variant: 'eyebrow', color: color ?? look.accentText })] : []),
    ...(!titled && content.highlight && layout === 'centered' && !small ? [highlight([[4, 64], [8, 48]], 36, look.accentText)] : []),
    heading(id(), content.heading, 2, {
      fontSize: small ? 18 : !window ? 22 : titled && layout === 'side_panel' ? fit(content.heading, [[24, 29], [44, 25]], 21) : fit(content.heading, [[24, 32], [44, 27]], 23),
      weight: 'bold', ...(color ? { color } : {}),
    }),
  ];
  if (!titled) words.push(...title());
  if (content.text) words.push(text(id(), content.text, { fontSize: window ? 16 : 15 }));
  words.push(...timer());
  const buttonLook = { ...look.button, ...(small ? {} : { fullWidth: true, size: 'large' as const }) };
  const questions = (): PopupNode => {
    const inputs = [
      ...choices.map((choice) => checkboxField(id(), choice.name, choice.label)),
      ...fields.map((field) => (field === 'email' ? emailField(id(), 'email', fixed.email)
        : field === 'phone' ? phoneField(id(), 'phone', fixed.phone) : inputField(id(), 'first_name', fixed.first_name))),
    ];
    // With an address the box is a real permission to send emails there (ADR-050). There is none for a phone number yet.
    if (fields.includes('email')) inputs.push(emailPermission(id(), fixed.consent.email));
    else if (fields.includes('phone')) inputs.push(consentCheckbox(id(), 'website_marketing', fixed.consent.other));
    // The code is what the visitor gets for answering, so it comes after the form.
    const success = content.coupon && !content.success.includes(content.coupon) ? `${content.success} ${fixed.code}: ${content.coupon}`.trim() : content.success;
    // A label is read from the left, also in a centred pop-up.
    return container(id(), [form(id(), [...inputs, button(id(), content.button, { type: 'submit_form' }, 'primary', buttonLook)], undefined, success || undefined)], { align: 'left' });
  };
  const close = (): PopupNode => closeButton(id(), fixed.close);

  if (steps && parts.formStep) {
    const first = [...words, button(id(), parts.formStep.next, nextStepAction, 'primary', buttonLook)];
    const second = [heading(id(), parts.formStep.heading, 2, { fontSize: 23, weight: 'bold' }), questions(), ...(content.note ? [text(id(), content.note, { variant: 'small' })] : [])];
    // The website draws one screen at a time, without the root around it, so each says for itself how it is aligned.
    const screen = (name: string, nodes: PopupNode[]): PopupNode => step(id(), name, [container(id(), nodes, { align }), close()]);
    return done([screen(content.heading, first), screen(parts.formStep.heading, second)], { align });
  }

  if (asks) words.push(questions());
  else {
    if (content.coupon) words.push(couponCode(id(), content.coupon));
    words.push(button(id(), content.button, goOn, 'primary', buttonLook));
  }
  if (parts.second) words.push(button(id(), parts.second.label, parts.second.action, 'link'));
  if (content.note) words.push(text(id(), content.note, { variant: 'small' }));

  // An embedded form is a part of the page, which nobody closes.
  const end = format === 'embedded_form' ? [] : [close()];
  // This box is as narrow as its words, so a title would run under the close cross.
  if (layout === 'centered') return done([...(format === 'slide_in' ? [spacer(id(), 18)] : []), ...words, ...end], { align });
  const inner = container(id(), words, { padding: window ? 32 : 22, align, ...(layout === 'side_panel' ? { vertical: 'center' as const } : {}) });
  if (layout === 'side_panel') {
    const side = picture ? image(id(), picture, { objectFit: 'cover', fill: true })
      : container(id(), titled ? title(look.accent.color) : [highlight([[4, 72], [7, 48], [9, 38]], 32)], { ...look.accent, padding: 28, align: 'center', vertical: 'center' });
    return done([columns(id(), 2, [side, inner], { gap: 0, ratio: 'narrow_first', stackOnPhone: true }), ...end], { width: 'wide', edgeToEdge: true });
  }
  const band = picture ? image(id(), picture, { objectFit: 'cover', height: window ? 220 : 150 })
    : container(id(), titled ? title(look.accent.color) : [highlight([[4, window ? 72 : 52], [8, window ? 52 : 38]], window ? 38 : 28)], { ...look.accent, padding: window ? 28 : 20, align: 'center' });
  return done([band, inner, ...end], { edgeToEdge: true });
}
