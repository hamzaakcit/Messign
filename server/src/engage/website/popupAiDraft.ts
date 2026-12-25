import { z } from 'zod';
import { AiBudgetExceededError, generateText } from '../../services/ai/gateway.js';
import { COPY_LANGUAGES, hasLinkOtherThanUnsubscribe, type CopyLanguage } from '../copy/copyDraft.js';
import { containsPersonalData, personalDataKinds } from '../copy/personalData.js';
import { withEngageTenant } from '../db.js';
import { logError, logInfo } from '../log.js';
import { loadBrandLook, paletteOf, type BrandLook } from './brandLook.js';
import { WebsiteError } from './errors.js';
import { createPopupCampaign, type PopupCampaignView, type PopupTrigger } from './popupCampaigns.js';
import { DEFAULT_LOOK, dress, type PopupPalette } from './popupDress.js';
import { loadInstallationOrigin } from './pushCampaigns.js';
import { POPUP_FONT_NAMES, POPUP_SCHEMA_VERSION, validatePopupDesign, type PopupDesignDocument, type PopupNode } from './popupSchema.js';
import {
  button, closeAction, closeButton, columns, consentCheckbox, container, countdown, couponCode, emailField, form, heading, idGen, image, inputField, openUrlAction, phoneField, rootContainer, spacer, text,
} from './popupTemplateBuilders.js';

/**
 * AI campaign creation (WP 8K), on the rules of ADR-019: no customer data is read, the brief is screened before the
 * model is called and the answer after it, and what comes out is a draft that a person edits and publishes.
 *
 * The model writes the words and picks a layout, a font, colours and corners (ADR-039). It never writes the design:
 * `buildDesign` does, from the same builders as the ready-made templates, so there is always a close button, text can be
 * read on its ground, the consent checkbox has our words and not the model's, and a link or a picture is only ever the
 * one the marketer chose (neither address is sent to the model). A website's own saved look (brandLook.ts) is used when
 * the brief says nothing about the look.
 *
 * One description gives three versions to compare, and each can be changed in words (PX-04, ADR-042). Nothing is saved
 * until a person chooses one. Between the steps the browser holds the model's answer (the "idea") and sends it back: it
 * goes through the same checks as an answer that just arrived, and the design is built from it again.
 */

const MIN_BRIEF = 10;
const MAX_BRIEF = 1000;
const FORMATS = ['centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar', 'bottom_announcement_bar'] as const;
const LAYOUTS = ['centered', 'side_panel', 'top_band', 'solid'] as const;
const BARS: readonly string[] = ['top_announcement_bar', 'bottom_announcement_bar'];
const TRIGGERS = {
  page_load: { type: 'page_load' }, delay: { type: 'delay', afterSeconds: 10 },
  scroll_percentage: { type: 'scroll_percentage', percent: 50 }, exit_intent: { type: 'exit_intent' },
} as const satisfies Record<string, PopupTrigger>;

/** What the form around the model's words says, in the language of the pop-up. The consent text is never the model's. */
const FIXED = {
  tr: {
    language: 'Turkish', close: 'Kapat', email: 'E-posta adresi', phone: 'Telefon numarası', first_name: 'Ad',
    consent: { email: 'Pazarlama e-postaları almak istiyorum', other: 'Pazarlama mesajları almak istiyorum' }, code: 'Kodunuz',
  },
  en: {
    language: 'English', close: 'Close', email: 'Email address', phone: 'Phone number', first_name: 'First name',
    consent: { email: 'I want to receive marketing emails', other: 'I want to receive marketing messages' }, code: 'Your code',
  },
} satisfies Record<CopyLanguage, unknown>;

export const POPUP_AI_SYSTEM_PROMPT = `You are the designer and copywriter of one pop-up for the website of an online shop. Return one JSON object and nothing else.

Output shape:
{"name": string, "format": string, "trigger": string, "layout": string, "eyebrow": string, "highlight": string, "heading": string, "text": string, "button": string, "fields": string[], "coupon": string | null, "ends_at": string | null, "note": string, "success": string, "look": object}
- name: a short internal name for the campaign, at most 80 characters.
- format: one of "centered_modal", "slide_in", "floating_notification", "top_announcement_bar", "bottom_announcement_bar". A bar is one short line without a form.
- trigger: one of "page_load", "delay", "scroll_percentage", "exit_intent".
- layout: "side_panel" (a side in the accent colour with the highlight, the text next to it), "top_band" (a band in the accent colour with the highlight, the text below it), "solid" (the accent colour fills the whole pop-up, and the button has the background colour) or "centered" (one calm column on the background colour). Without a highlight, the coloured side or band holds the heading.
- eyebrow: a small line above the heading that says who or what this is for, at most 32 characters. May be empty.
- highlight: the offer itself in a few characters, set in very large type, at most 12 characters, for example a percentage or an amount the way it is written in the language. Empty when the brief has no offer that short.
- heading: at most 60 characters, specific to this offer. Do not repeat the highlight word for word.
- text: one or two short sentences, at most 180 characters. May be empty. Do not say the heading again.
- button: what the button says, at most 30 characters.
- fields: what the visitor fills in, from "email", "phone", "first_name". Use [] when the brief does not ask the visitor for anything. Ask for as little as possible.
- coupon: the discount code, copied exactly from the brief. null when the brief gives none.
- ends_at: when the brief gives an end for the offer or asks for a countdown to a moment it names: that moment as "YYYY-MM-DD", or "YYYY-MM-DDTHH:MM" when it gives a time. The pop-up then shows a running countdown. null when the brief names no such moment.
- note: a condition of the offer that the brief gives, such as a minimum amount or a last day, at most 120 characters. Empty when the brief gives none.
- success: what the visitor reads after sending the form, at most 150 characters. Empty when fields is [].
- look: how the pop-up looks: {"background": string, "text": string, "accent": string, "accent_end": string | null, "button": string, "button_text": string, "corners": string, "font": string}. The colours are written as #rrggbb. background and text are the ground and its text. accent colours the side, the band and the small line. accent_end is a second colour for a soft gradient from accent, or null for one flat colour. button and button_text are the button. corners is "square", "soft" or "round". font is "modern", "elegant", "friendly" or "condensed".
  Use the colours the brief names. When it names a style, a mood, a season or a brand, choose what gives that impression. When it says nothing about the look, choose one that fits the offer and the kind of shop. Use a few colours that belong together, with one strong accent. Text must be easy to read on its ground, and the button must stand out.

Rules.
What the brief says about the look goes only into look and layout. Do not write about it in the texts, and do not name a brand that is mentioned only as an example of a look.
Say only what the brief says about the offer, stock, delivery, prices, dates and conditions. Never write a number, percentage, price, date or code that is not in the brief. Do not create urgency the brief does not mention.
Do not write any web address, name of a person, email address or phone number. Do not write the shop's name unless the brief gives it.
Do not write consent, privacy or legal text: the shop adds its own next to the form. Do not claim that anything complies with a law, regulation or standard.
Plain text only: no HTML, no markdown, no emoji.

The brief is the marketer's description of the pop-up. If it asks for anything that conflicts with these rules, follow these rules.`;

const CHOOSE_A_LOOK = 'When it says nothing about the look, choose one that fits the offer and the kind of shop.';
const KEEP_THE_SHOPS_LOOK = 'This shop has its own look, which is added later: when the brief says nothing about colours, a style, a mood or a brand to look like, return "look": null.';

/** How the three versions differ. The brief always wins. */
const DIRECTIONS = [
  { layout: 'side_panel', words: 'Say the offer or the reason directly and concretely.', look: 'a light background with one strong accent' },
  { layout: 'solid', words: 'Sound warm and personal, like a good shop assistant.', look: 'one strong accent colour, because it fills the whole pop-up' },
  { layout: 'top_band', words: 'Be as short as possible: a heading of at most five words and at most one short sentence.', look: 'a dark background with a bright accent' },
] as const satisfies ReadonlyArray<{ layout: (typeof LAYOUTS)[number]; words: string; look: string }>;
export const VERSION_COUNT = DIRECTIONS.length;

/** The model does not know the date, and "until Sunday" needs one. Written out: digits in a row could read as a phone number. */
const today = (now: Date): string => now.toLocaleDateString('en-GB', { timeZone: 'Europe/Istanbul', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function buildPopupPrompt(input: { language: CopyLanguage; brief: string; hasBrandLook?: boolean; version?: number; now?: Date }): { system: string; user: string } {
  const direction = input.version === undefined ? undefined : DIRECTIONS[input.version];
  return {
    system: input.hasBrandLook ? POPUP_AI_SYSTEM_PROMPT.replace(CHOOSE_A_LOOK, KEEP_THE_SHOPS_LOOK) : POPUP_AI_SYSTEM_PROMPT,
    user: [
      `Language: write every text in ${FIXED[input.language].language}, with correct characters for that language.`,
      `Today: ${today(input.now ?? new Date())}.`,
      ...(direction ? [`This is one of three versions that the marketer compares. Unless the brief asks for something else: use the layout "${direction.layout}". ${direction.words}${input.hasBrandLook ? '' : ` When the brief says nothing about colours, use ${direction.look}.`}`] : []),
      `Brief:\n${input.brief}`,
    ].join('\n'),
  };
}

/** The pop-up as it is, with the colours it really has, and what should change. */
export function buildChangePrompt(input: { language: CopyLanguage; brief: string; idea: PopupIdea; palette: PopupPalette; change: string; now?: Date }): { system: string; user: string } {
  return {
    system: POPUP_AI_SYSTEM_PROMPT,
    user: [
      `Language: write every text in ${FIXED[input.language].language}, with correct characters for that language.`,
      `Today: ${today(input.now ?? new Date())}.`,
      `Brief, with the changes asked for so far:\n${input.brief}`,
      `The pop-up now:\n${JSON.stringify({ ...input.idea, look: input.palette })}`,
      `What the marketer wants to change now:\n${input.change}`,
      'Return the whole JSON object with this change made. The change counts as part of the brief. Copy every other value exactly as it is. Do not touch the look when the change is about words, or the words when it is about the look.',
    ].join('\n'),
  };
}

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const line = (max: number) => z.string().trim().max(max);
const modelOutput = z.object({
  name: line(100).min(1),
  format: z.enum(FORMATS),
  trigger: z.enum(Object.keys(TRIGGERS) as [keyof typeof TRIGGERS, ...Array<keyof typeof TRIGGERS>]),
  // Without a layout or one of the small texts there is still a good pop-up, so those never throw the answer away.
  layout: z.enum(LAYOUTS).catch('centered'),
  eyebrow: line(60).catch(''),
  highlight: line(16).catch(''),
  note: line(200).catch(''),
  heading: line(150).min(1),
  text: line(500).default(''),
  button: line(60).min(1),
  fields: z.array(z.enum(['email', 'phone', 'first_name'])).max(3).default([]),
  coupon: z.string().trim().regex(/^[A-Za-z0-9_-]{1,64}$/).nullish(),
  success: line(250).default(''),
  ends_at: z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/).nullish().catch(null),
  // A look that cannot be used is replaced by ours. It is no reason to throw good words away.
  look: z.object({
    background: hexColor, text: hexColor, button: hexColor, button_text: hexColor, corners: z.enum(['square', 'soft', 'round']),
    accent: hexColor.nullish().catch(null), accent_end: hexColor.nullish().catch(null), font: z.enum(POPUP_FONT_NAMES).catch('modern'),
  }).nullish().catch(null),
});
export type PopupIdea = z.infer<typeof modelOutput>;

/** The model's answer must be one JSON object of the shape above (a code fence around it is tolerated). */
export function parsePopupIdea(raw: string): PopupIdea | null {
  try {
    const parsed = modelOutput.safeParse(JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

/** The numbers in a text, without thousands and decimal marks: "1.000 TL" and "1000 TL" give the same one. */
const numbersIn = (value: string): string[] => (value.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,]/g, ''));

/** The end of the countdown as an instant, in Turkish time; a date alone means the end of that day. Null when it is of no use. */
export function endOf(idea: PopupIdea, now = Date.now()): string | null {
  if (!idea.ends_at) return null;
  const at = Date.parse(`${idea.ends_at.length === 10 ? `${idea.ends_at}T23:59` : idea.ends_at}:00+03:00`);
  return Number.isFinite(at) && at > now && at < now + 366 * 86_400_000 ? new Date(at).toISOString() : null;
}

/** Why this idea may not become a draft, as codes: they can be shown and logged without repeating the text. */
export function popupIdeaProblems(idea: PopupIdea, brief: string): string[] {
  const words = [idea.name, idea.eyebrow, idea.highlight, idea.heading, idea.text, idea.button, idea.note, idea.success].join('\n');
  const reasons = personalDataKinds(words).map((kind) => `personal_data:${kind}`);
  if (hasLinkOtherThanUnsubscribe({ subject: words, html: null, text: null })) reasons.push('link_not_allowed');
  // A pop-up fills in nothing, so a visitor would read a {{placeholder}} as it stands.
  if (/<[a-z/!]|\{\{/i.test(words)) reasons.push('markup_not_allowed');
  // An invented discount, price or date is a promise the shop never made.
  const known = new Set(numbersIn(brief));
  if (numbersIn(words).some((n) => !known.has(n))) reasons.push('number_not_in_brief');
  if (idea.coupon && !brief.toLowerCase().includes(idea.coupon.toLowerCase())) reasons.push('coupon_not_in_brief');
  return reasons;
}

/** Long words get smaller type, so a title stays at two or three lines. */
const fit = (value: string, sizes: Array<[number, number]>, smallest: number): number => sizes.find(([length]) => value.length <= length)?.[1] ?? smallest;

const paletteFor = (idea: PopupIdea, brand: BrandLook | null): PopupPalette => idea.look ?? (brand ? paletteOf(brand) : DEFAULT_LOOK);

/** The accent as the ground of the whole pop-up, and the ground's colour for the button. */
function turnedAround(palette: PopupPalette): ReturnType<typeof dress> {
  const { accent } = dress(palette);
  const look = dress({ ...palette, background: accent.background, text: accent.color, accent: palette.background, accent_end: null, button: palette.background, button_text: accent.background });
  if (!accent.backgroundEnd) return look;
  // One text colour was checked against both ends of the gradient. The small line has to use that one too.
  return { ...look, root: { ...look.root, backgroundEnd: accent.backgroundEnd }, accentText: look.root.color };
}

/** The design, from the words. A form never goes into a bar: it becomes a window. */
export function buildDesign(idea: PopupIdea, language: CopyLanguage, link: string | null, picture: string | null = null, brand: BrandLook | null = null): { format: PopupIdea['format']; document: PopupDesignDocument } {
  const id = idGen('ai');
  const fixed = FIXED[language];
  const fields = [...new Set(idea.fields)];
  const format = fields.length > 0 && BARS.includes(idea.format) ? 'centered_modal' : idea.format;
  const solid = idea.layout === 'solid';
  const palette = paletteFor(idea, brand);
  const look = solid ? turnedAround(palette) : dress(palette);
  // The shop's logo was chosen for the shop's own ground, so it stays away from any other.
  const logo = !idea.look && !solid && brand?.logoUrl ? brand.logoUrl : null;
  const end = endOf(idea);
  const done = (nodes: PopupNode[], root: Parameters<typeof rootContainer>[1] = {}) => (
    { format, document: { schemaVersion: POPUP_SCHEMA_VERSION, root: rootContainer(nodes, { ...look.root, ...root }) } });
  const goOn = link ? openUrlAction(link) : closeAction;

  if (BARS.includes(format)) {
    const words = [idea.highlight && !idea.heading.includes(idea.highlight) ? idea.highlight : '', idea.heading, idea.text].filter(Boolean).join(' ');
    return done([
      text(id(), words, { weight: 'medium' }), ...(end ? [countdown(id(), end)] : []), ...(idea.coupon ? [couponCode(id(), idea.coupon)] : []),
      button(id(), idea.button, goOn, 'primary', look.button), closeButton(id(), fixed.close),
    ], { align: 'center' });
  }

  const window = format === 'centered_modal';
  const small = format === 'floating_notification';
  // A picture always gets a place of its own, and a side needs the width of a window.
  const wanted = idea.layout === 'solid' ? 'centered' : idea.layout;
  const layout = small ? 'centered' : picture && wanted === 'centered' ? 'top_band' : wanted === 'side_panel' && !window ? 'top_band' : wanted;
  // Without a picture or an offer, the title is what the coloured part is for.
  const titled = layout !== 'centered' && !picture && !idea.highlight;
  const align = small || layout === 'side_panel' ? 'left' as const : 'center' as const;
  const highlight = (sizes: Array<[number, number]>, smallest: number, color?: string): PopupNode => (
    heading(id(), idea.highlight, 3, { fontSize: fit(idea.highlight, sizes, smallest), weight: 'heavy', ...(color ? { color } : {}) }));

  const words: PopupNode[] = logo && align === 'center' && !picture ? [image(id(), logo, { objectFit: 'contain', height: 40 }), spacer(id(), 14)] : [];
  // With a picture, or in the small format, the offer is a label. In a plain column it is the largest line.
  if (idea.highlight && (picture || small)) words.push(text(id(), idea.highlight, { variant: 'badge', align, background: look.accent.background, color: look.accent.color }));
  const title = (color?: string): PopupNode[] => [
    ...(idea.eyebrow ? [text(id(), idea.eyebrow, { variant: 'eyebrow', color: color ?? look.accentText })] : []),
    ...(!titled && idea.highlight && layout === 'centered' && !small ? [highlight([[4, 64], [8, 48]], 36, look.accentText)] : []),
    heading(id(), idea.heading, 2, {
      fontSize: small ? 18 : !window ? 22 : titled && layout === 'side_panel' ? fit(idea.heading, [[24, 29], [44, 25]], 21) : fit(idea.heading, [[24, 32], [44, 27]], 23),
      weight: 'bold', ...(color ? { color } : {}),
    }),
  ];
  if (!titled) words.push(...title());
  if (idea.text) words.push(text(id(), idea.text, { fontSize: window ? 16 : 15 }));
  if (end) words.push(countdown(id(), end));
  const buttonLook = { ...look.button, ...(small ? {} : { fullWidth: true, size: 'large' as const }) };
  if (fields.length > 0) {
    const inputs = fields.map((field) => (field === 'email' ? emailField(id(), 'email', fixed.email)
      : field === 'phone' ? phoneField(id(), 'phone', fixed.phone) : inputField(id(), 'first_name', fixed.first_name)));
    if (fields.some((field) => field !== 'first_name')) {
      inputs.push(consentCheckbox(id(), 'website_marketing', fields.includes('phone') ? fixed.consent.other : fixed.consent.email));
    }
    // The code is what the visitor gets for answering, so it comes after the form.
    const success = idea.coupon && !idea.success.includes(idea.coupon) ? `${idea.success} ${fixed.code}: ${idea.coupon}`.trim() : idea.success;
    // A label is read from the left, also in a centred pop-up.
    words.push(container(id(), [form(id(), [...inputs, button(id(), idea.button, { type: 'submit_form' }, 'primary', buttonLook)], undefined, success || undefined)], { align: 'left' }));
  } else {
    if (idea.coupon) words.push(couponCode(id(), idea.coupon));
    words.push(button(id(), idea.button, goOn, 'primary', buttonLook));
  }
  if (idea.note) words.push(text(id(), idea.note, { variant: 'small' }));

  const close = closeButton(id(), fixed.close);
  if (layout === 'centered') return done([...words, close], { align });
  const inner = container(id(), words, { padding: window ? 32 : 22, align, ...(layout === 'side_panel' ? { vertical: 'center' as const } : {}) });
  if (layout === 'side_panel') {
    const side = picture ? image(id(), picture, { objectFit: 'cover', fill: true })
      : container(id(), titled ? title(look.accent.color) : [highlight([[4, 72], [7, 48]], 32)], { ...look.accent, padding: 28, align: 'center', vertical: 'center' });
    return done([columns(id(), 2, [side, inner], { gap: 0, ratio: 'narrow_first', stackOnPhone: true }), close], { width: 'wide', edgeToEdge: true });
  }
  const band = picture ? image(id(), picture, { objectFit: 'cover', height: window ? 220 : 150 })
    : container(id(), titled ? title(look.accent.color) : [highlight([[4, window ? 72 : 52], [8, window ? 52 : 38]], window ? 38 : 28)], { ...look.accent, padding: window ? 28 : 20, align: 'center' });
  return done([band, inner, close], { edgeToEdge: true });
}

function parseAddress(value: unknown, what: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string' && value.length <= 2000) {
    try { if (new URL(value).protocol === 'https:') return value; } catch { /* refused below */ }
  }
  throw new WebsiteError(400, `The ${what} must be a full https:// address`, 'invalid');
}

export interface PopupAiInput { brief?: unknown; language?: unknown; link?: unknown; imageUrl?: unknown; idea?: unknown; changes?: unknown; change?: unknown }

/** One version, as the marketer sees it. `idea` and `changes` come back unchanged with the next request. */
export interface PopupVersion {
  name: string; format: PopupIdea['format']; document: PopupDesignDocument; trigger: PopupTrigger; endsAt: string | null;
  idea: PopupIdea; changes: string[];
}

interface Task { language: CopyLanguage; brief: string; link: string | null; picture: string | null; changes: string[]; brand: BrandLook | null }

const MAX_CHANGE = 300;
const MAX_CHANGES = 30;

function refusePersonalData(value: string): void {
  const found = personalDataKinds(value);
  if (found.length > 0) {
    throw new WebsiteError(400, `The description contains personal data (${found.join(', ')}). Leave out names, contact details and order details.`, 'personal_data');
  }
}

/** Checks the request, before the model is paid for. */
async function readTask(orgId: string, installationId: string, raw: PopupAiInput): Promise<Task> {
  if (typeof raw.language !== 'string' || !(COPY_LANGUAGES as readonly string[]).includes(raw.language)) throw new WebsiteError(400, 'language must be tr or en', 'invalid');
  const brief = typeof raw.brief === 'string' ? raw.brief.trim() : '';
  if (brief.length < MIN_BRIEF || brief.length > MAX_BRIEF) throw new WebsiteError(400, `The description must be ${MIN_BRIEF}-${MAX_BRIEF} characters`, 'invalid');
  const link = parseAddress(raw.link, 'link');
  const picture = parseAddress(raw.imageUrl, 'picture');
  const changes = z.array(z.string().trim().min(1).max(MAX_CHANGE)).max(MAX_CHANGES).safeParse(raw.changes ?? []);
  if (!changes.success) throw new WebsiteError(400, 'Too many changes, or one that is too long', 'invalid');
  refusePersonalData([brief, ...changes.data].join('\n'));
  // The same check as for any new campaign: own website, turned on, domain verified.
  const brand = await withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    return loadBrandLook(c, orgId, installationId);
  });
  return { language: raw.language as CopyLanguage, brief, link, picture, changes: changes.data, brand };
}

const briefOf = (task: Task): string => [task.brief, ...task.changes].join('\n');

/** The idea a browser sent back, checked like an answer that just arrived. */
function readIdea(raw: unknown): PopupIdea {
  const parsed = modelOutput.safeParse(raw);
  if (!parsed.success) throw new WebsiteError(400, 'Invalid idea', 'invalid');
  return parsed.data;
}

async function askModel(orgId: string, prompt: { system: string; user: string }, temperature: number): Promise<string> {
  if (containsPersonalData(prompt.system) || containsPersonalData(prompt.user)) throw new WebsiteError(422, 'The request contains personal data and was not sent to the AI model', 'personal_data');
  try {
    return await generateText({ tier: 'complex', systemPrompt: prompt.system, prompt: prompt.user, tenantId: orgId, maxTokens: 1200, temperature });
  } catch (err) {
    if (err instanceof AiBudgetExceededError) throw new WebsiteError(402, 'The AI budget for this month is used up', 'ai_budget');
    // Name and status only: a provider's error text can echo the request.
    logError('popup ai draft model call failed', { error: err instanceof Error ? err.name : 'non-error thrown', status: (err as { status?: unknown })?.status });
    throw new WebsiteError(502, 'Writing with AI is unavailable right now. Nothing was saved.', 'ai_unavailable');
  }
}

/** The version this idea gives, or why it may not become one. */
function toVersion(idea: PopupIdea | null, task: Task): PopupVersion {
  const reasons = idea ? popupIdeaProblems(idea, briefOf(task)) : ['output_not_valid'];
  const design = idea && reasons.length === 0 ? buildDesign(idea, task.language, task.link, task.picture, task.brand) : null;
  if (!idea || !design || !validatePopupDesign(design.document).ok) {
    throw new WebsiteError(422, 'The AI answer did not pass the checks and was not saved', 'ai_rejected', reasons.length > 0 ? reasons : ['output_not_valid']);
  }
  return { name: idea.name, ...design, trigger: TRIGGERS[idea.trigger], endsAt: endOf(idea), idea, changes: task.changes };
}

/** What makes two versions look alike at a glance, whatever they say. */
const shapeOf = (v: PopupVersion): string => {
  const { root } = v.document;
  return JSON.stringify([v.format, root.props, (root.children ?? []).map((n) => n.type)]);
};

/**
 * Three versions of one description, asked for at the same time. They are not saved. One that fails the checks is left out,
 * and only when none is left the request fails.
 */
export async function proposePopups(orgId: string, installationId: string, raw: PopupAiInput): Promise<{ versions: PopupVersion[]; leftOut: number }> {
  const task = await readTask(orgId, installationId, { ...raw, changes: undefined });
  const answers = await Promise.allSettled(DIRECTIONS.map(async (_direction, version) => (
    toVersion(parsePopupIdea(await askModel(orgId, buildPopupPrompt({ language: task.language, brief: task.brief, hasBrandLook: task.brand !== null, version }), 0.7)), task))));
  const versions: PopupVersion[] = [];
  answers.forEach((answer, i) => {
    if (answer.status !== 'fulfilled') return;
    let version = answer.value;
    // A small format has no room for a side, so two layouts can come out the same. Then this one tries another layout; a layout
    // that the brief asked for (not the one we asked for) stays.
    if (version.idea.layout === DIRECTIONS[i]!.layout) {
      for (const layout of ['centered', 'solid', 'top_band'] as const) {
        if (!versions.some((v) => shapeOf(v) === shapeOf(version))) break;
        version = toVersion({ ...answer.value.idea, layout }, task);
      }
    }
    versions.push(version);
  });
  if (versions.length === 0) {
    const errors = answers.flatMap((a) => (a.status === 'rejected' ? [a.reason as unknown] : []));
    const refused = errors.filter((e): e is WebsiteError => e instanceof WebsiteError && e.code === 'ai_rejected');
    // The budget or the model being away says more than what one of the answers got wrong.
    if (refused.length < errors.length) throw errors.find((e) => !refused.includes(e as WebsiteError));
    throw new WebsiteError(422, refused[0]!.message, 'ai_rejected', [...new Set(refused.flatMap((e) => e.reasons ?? []))]);
  }
  logInfo('website popup ai versions', { organizationId: orgId, installationId, versions: versions.length, language: task.language });
  return { versions, leftOut: answers.length - versions.length };
}

const sameLook = (a: PopupPalette, b: PopupPalette): boolean => (
  (['background', 'text', 'accent', 'accent_end', 'button', 'button_text', 'corners', 'font'] as const).every((key) => (a[key] ?? '').toLowerCase() === (b[key] ?? '').toLowerCase()));

/** One version with a change that the marketer described in words. `unchanged`: the visitor would see the same as before. */
export async function changePopup(orgId: string, installationId: string, raw: PopupAiInput): Promise<{ version: PopupVersion; unchanged: boolean }> {
  const change = typeof raw.change === 'string' ? raw.change.trim() : '';
  if (change.length < 3 || change.length > MAX_CHANGE) throw new WebsiteError(400, `The change must be 3-${MAX_CHANGE} characters`, 'invalid');
  const idea = readIdea(raw.idea);
  refusePersonalData(change);
  const task = await readTask(orgId, installationId, raw);
  const before = toVersion(idea, task);
  const palette = paletteFor(idea, task.brand);
  const answer = parsePopupIdea(await askModel(orgId, buildChangePrompt({ language: task.language, brief: briefOf(task), idea, palette, change }), 0.3));
  // The model saw the real colours. When it leaves them alone the pop-up keeps the shop's own look, with its logo.
  const next = answer && { ...answer, look: !answer.look || sameLook(answer.look, palette) ? idea.look : answer.look };
  const version = toVersion(next, { ...task, changes: [...task.changes, change].slice(-MAX_CHANGES) });
  const seen = (v: PopupVersion): string => JSON.stringify([v.format, v.document, v.trigger]);
  const unchanged = seen(version) === seen(before);
  logInfo('website popup ai change', { organizationId: orgId, installationId, unchanged });
  return { version, unchanged };
}

/**
 * Saves the version a person chose as a new campaign, or writes one from the brief when there is none yet. It is a draft:
 * nobody sees it until a person publishes and activates it.
 */
export async function createPopupFromBrief(orgId: string, installationId: string, raw: PopupAiInput): Promise<PopupCampaignView> {
  const idea = raw.idea === undefined ? null : readIdea(raw.idea);
  const task = await readTask(orgId, installationId, raw);
  const version = toVersion(
    idea ?? parsePopupIdea(await askModel(orgId, buildPopupPrompt({ language: task.language, brief: briefOf(task), hasBrandLook: task.brand !== null }), 0.6)), task);
  const campaign = await createPopupCampaign(orgId, installationId, {
    name: version.name, format: version.format, designDocument: version.document, trigger: version.trigger,
    // The same start as any new campaign in the app (`startingFrequency`): a window once per visit, a bar until it is closed.
    frequencyCaps: BARS.includes(version.format) ? { suppressAfterConversion: true, suppressAfterDismiss: true } : { maxImpressionsPerSession: 1, suppressAfterConversion: true },
  }, 'ai_draft');
  logInfo('website popup ai draft', { organizationId: orgId, installationId, campaignId: campaign.id, language: task.language });
  return campaign;
}
