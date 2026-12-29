import { z } from '../../utils/zod.js';
import { COPY_LANGUAGES, type CopyLanguage } from '../copy/copyDraft.js';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { answerJson, askModel, LANGUAGE_NAME, refusePersonalData, today, wordProblems } from './aiWriting.js';
import { loadBrandLook, type BrandLook } from './brandLook.js';
import { WebsiteError } from './errors.js';
import { createPopupCampaign, type PopupCampaignView, type PopupTrigger } from './popupCampaigns.js';
import { DESIGN_LAYOUTS, designPopup, paletteFor } from './popupDesign.js';
import type { PopupPalette } from './popupDress.js';
import { loadInstallationOrigin } from './pushCampaigns.js';
import { POPUP_FONT_NAMES, validatePopupDesign, type PopupDesignDocument, type PopupNode } from './popupSchema.js';
import { closeAction, enablePushAction, openUrlAction } from './popupTemplateBuilders.js';
import { BACK, NEW } from './popupTemplates.js';
import { loadVoice, voicePrompt } from './popupVoice.js';

/**
 * AI campaign creation (WP 8K), on the rules of ADR-019: no customer data is read, the brief is screened before the
 * model is called and the answer after it, and what comes out is a draft that a person edits and publishes.
 *
 * The model writes the words and picks a layout, a font, colours and corners (ADR-039). It never writes the design:
 * `designPopup` does, as for the ready-made templates, so there is always a close button, text can be
 * read on its ground, the consent checkbox has our words and not the model's, and a link or a picture is only ever the
 * one the marketer chose (neither address is sent to the model). A website's own saved look (brandLook.ts) is used when
 * the brief says nothing about the look.
 *
 * One description gives three versions to compare, and each can be changed in words (PX-04, ADR-042). Nothing is saved
 * until a person chooses one. Between the steps the browser holds the model's answer (the "idea") and sends it back: it
 * goes through the same checks as an answer that just arrived, and the design is built from it again.
 *
 * What the model cannot choose, the marketer does (PX-15, ADR-060): a goal such as asking for push permission, and who sees
 * the pop-up. Both are applied here, whatever the model writes.
 */

const MIN_BRIEF = 10;
const MAX_BRIEF = 1000;
const FORMATS = ['centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar', 'bottom_announcement_bar'] as const;
const TRIGGERS = {
  page_load: { type: 'page_load' }, delay: { type: 'delay', afterSeconds: 10 },
  scroll_percentage: { type: 'scroll_percentage', percent: 50 }, exit_intent: { type: 'exit_intent' },
} as const satisfies Record<string, PopupTrigger>;

/** For every text of a pop-up, also when only one of them is written again (popupAiPiece.ts). */
export const WORD_RULES = `Say only what the brief says about the offer, stock, delivery, prices, dates and conditions. Never write a number, percentage, price, date or code that is not in the brief. Do not create urgency the brief does not mention.
Do not write any web address, name of a person, email address or phone number. Do not write the shop's name unless the brief gives it.
Do not write consent, privacy or legal text: the shop adds its own next to the form. Do not claim that anything complies with a law, regulation or standard.
Plain text only: no HTML, no markdown, no emoji.`;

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
${WORD_RULES}

The brief is the marketer's description of the pop-up. If it asks for anything that conflicts with these rules, follow these rules.`;

const CHOOSE_A_LOOK = 'When it says nothing about the look, choose one that fits the offer and the kind of shop.';
const KEEP_THE_SHOPS_LOOK = 'This shop has its own look, which is added later: when the brief says nothing about colours, a style, a mood or a brand to look like, return "look": null.';

/** What the pop-up is for, chosen in the form. The brief says it too; this is what the model has to know on top. */
const GOALS = {
  email: 'Goal: collect email addresses. "fields" contains "email".',
  code: 'Goal: give the discount code of the brief. "coupon" is that code.',
  push: 'Goal: the visitor turns on browser notifications with the button; that part is made by us. Say what they will hear about and let the button say that it turns notifications on. Return "fields": [], "coupon": null and "success": "".',
  cart: 'Goal: remind a visitor of a cart that was left waiting. We choose the moment, so any trigger will do. You do not know what is in the cart: do not name products, amounts or prices.',
} as const;
export type PopupGoal = keyof typeof GOALS;
const GOAL_NAMES = Object.keys(GOALS) as PopupGoal[];
const CART_LEFT: PopupTrigger = { type: 'cart_abandonment', inactivityMinutes: 5 };
const LATER = { tr: 'Belki sonra', en: 'Maybe later' } satisfies Record<CopyLanguage, string>;
const AUDIENCES = { new: NEW, returning: BACK } as const;
export type PopupAudience = keyof typeof AUDIENCES;

/** How the three versions differ. The brief always wins. */
const DIRECTIONS = [
  { layout: 'side_panel', words: 'Say the offer or the reason directly and concretely.', look: 'a light background with one strong accent' },
  { layout: 'solid', words: 'Sound warm and personal, like a good shop assistant.', look: 'one strong accent colour, because it fills the whole pop-up' },
  { layout: 'top_band', words: 'Be as short as possible: a heading of at most five words and at most one short sentence.', look: 'a dark background with a bright accent' },
] as const satisfies ReadonlyArray<{ layout: (typeof DESIGN_LAYOUTS)[number]; words: string; look: string }>;
export const VERSION_COUNT = DIRECTIONS.length;

interface PromptExtras { goal?: PopupGoal | null; voice?: readonly string[] }

export function buildPopupPrompt(input: { language: CopyLanguage; brief: string; hasBrandLook?: boolean; version?: number; now?: Date } & PromptExtras): { system: string; user: string } {
  const direction = input.version === undefined ? undefined : DIRECTIONS[input.version];
  return {
    system: input.hasBrandLook ? POPUP_AI_SYSTEM_PROMPT.replace(CHOOSE_A_LOOK, KEEP_THE_SHOPS_LOOK) : POPUP_AI_SYSTEM_PROMPT,
    user: [
      `Language: write every text in ${LANGUAGE_NAME[input.language]}, with correct characters for that language.`,
      `Today: ${today(input.now ?? new Date())}.`,
      ...(direction ? [`This is one of three versions that the marketer compares. Unless the brief asks for something else: use the layout "${direction.layout}". ${direction.words}${input.hasBrandLook ? '' : ` When the brief says nothing about colours, use ${direction.look}.`}`] : []),
      ...voicePrompt(input.voice ?? []),
      ...(input.goal ? [GOALS[input.goal]] : []),
      `Brief:\n${input.brief}`,
    ].join('\n'),
  };
}

/** The pop-up as it is, with the colours it really has, and what should change. */
export function buildChangePrompt(input: { language: CopyLanguage; brief: string; idea: PopupIdea; palette: PopupPalette; change: string; now?: Date } & PromptExtras): { system: string; user: string } {
  return {
    system: POPUP_AI_SYSTEM_PROMPT,
    user: [
      `Language: write every text in ${LANGUAGE_NAME[input.language]}, with correct characters for that language.`,
      `Today: ${today(input.now ?? new Date())}.`,
      ...voicePrompt(input.voice ?? []),
      ...(input.goal ? [GOALS[input.goal]] : []),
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
  layout: z.enum(DESIGN_LAYOUTS).catch('centered'),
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
  const parsed = modelOutput.safeParse(answerJson(raw));
  return parsed.success ? parsed.data : null;
}

/** The end of the countdown as an instant, in Turkish time; a date alone means the end of that day. Null when it is of no use. */
export function endOf(idea: PopupIdea, now = Date.now()): string | null {
  if (!idea.ends_at) return null;
  const at = Date.parse(`${idea.ends_at.length === 10 ? `${idea.ends_at}T23:59` : idea.ends_at}:00+03:00`);
  return Number.isFinite(at) && at > now && at < now + 366 * 86_400_000 ? new Date(at).toISOString() : null;
}

/** Why this idea may not become a draft, as codes: they can be shown and logged without repeating the text. */
export function popupIdeaProblems(idea: PopupIdea, brief: string): string[] {
  const words = [idea.name, idea.eyebrow, idea.highlight, idea.heading, idea.text, idea.button, idea.note, idea.success].join('\n');
  const reasons = wordProblems(words, brief);
  if (idea.coupon && !brief.toLowerCase().includes(idea.coupon.toLowerCase())) reasons.push('coupon_not_in_brief');
  return reasons;
}

/** The design, from the words (popupDesign.ts). */
export function buildDesign(idea: PopupIdea, language: CopyLanguage, link: string | null, picture: string | null = null, brand: BrandLook | null = null, goal: PopupGoal | null = null): { format: PopupIdea['format']; document: PopupDesignDocument } {
  const push = goal === 'push';
  // A pop-up for addresses always has the field for one, also when the model forgot it.
  const content = push ? { ...idea, fields: [], coupon: null } : goal === 'email' ? { ...idea, fields: [...new Set([...idea.fields, 'email' as const])] } : idea;
  return designPopup(content, {
    language, brand, picture, endsAt: endOf(idea), action: push ? enablePushAction : link ? openUrlAction(link) : closeAction,
    ...(push ? { second: { label: LATER[language], action: closeAction } } : {}),
  });
}

export function parseAddress(value: unknown, what: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string' && value.length <= 2000) {
    try { if (new URL(value).protocol === 'https:') return value; } catch { /* refused below */ }
  }
  throw new WebsiteError(400, `The ${what} must be a full https:// address`, 'invalid');
}

export interface PopupAiInput {
  brief?: unknown; language?: unknown; link?: unknown; imageUrl?: unknown; idea?: unknown; changes?: unknown; change?: unknown;
  goal?: unknown; audience?: unknown; useVoice?: unknown;
}

/** The texts of an idea that can be written again by themselves. The offer in large type is the marketer's, so it is not one. */
export const TEXT_PIECES = ['heading', 'text', 'button', 'eyebrow', 'note', 'success'] as const;
export type TextPiece = (typeof TEXT_PIECES)[number];

/** One version, as the marketer sees it. `idea`, `changes` and what is in `basis` come back unchanged with the next request. */
export interface PopupVersion {
  name: string; format: PopupIdea['format']; document: PopupDesignDocument; trigger: PopupTrigger; endsAt: string | null;
  idea: PopupIdea; changes: string[];
  basis: { brief: string; goal: PopupGoal | null; audience: PopupAudience | null; imageUrl: string | null };
  /** What this version shows and can be changed by itself. */
  pieces: Array<TextPiece | 'picture'>;
}

export interface Task {
  language: CopyLanguage; brief: string; link: string | null; picture: string | null; changes: string[]; brand: BrandLook | null;
  goal: PopupGoal | null; audience: PopupAudience | null; voice: string[];
}

export const MAX_CHANGE = 300;
export const MAX_CHANGES = 30;
/** An earlier change to one piece is kept with the name of that piece in front of it. */
const MAX_KEPT_CHANGE = MAX_CHANGE + 40;

function choiceOf<T extends string>(value: unknown, choices: readonly T[], what: string): T | null {
  if (value === undefined || value === null) return null;
  if ((choices as readonly unknown[]).includes(value)) return value as T;
  throw new WebsiteError(400, `Invalid ${what}`, 'invalid');
}
export function languageOf(value: unknown): CopyLanguage {
  if ((COPY_LANGUAGES as readonly unknown[]).includes(value)) return value as CopyLanguage;
  throw new WebsiteError(400, 'language must be tr or en', 'invalid');
}

/** Checks the request, before the model is paid for. */
export async function readTask(orgId: string, installationId: string, raw: PopupAiInput): Promise<Task> {
  const language = languageOf(raw.language);
  const brief = typeof raw.brief === 'string' ? raw.brief.trim() : '';
  if (brief.length < MIN_BRIEF || brief.length > MAX_BRIEF) throw new WebsiteError(400, `The description must be ${MIN_BRIEF}-${MAX_BRIEF} characters`, 'invalid');
  const link = parseAddress(raw.link, 'link');
  const picture = parseAddress(raw.imageUrl, 'picture');
  const changes = z.array(z.string().trim().min(1).max(MAX_KEPT_CHANGE)).max(MAX_CHANGES).safeParse(raw.changes ?? []);
  if (!changes.success) throw new WebsiteError(400, 'Too many changes, or one that is too long', 'invalid');
  const goal = choiceOf(raw.goal, GOAL_NAMES, 'goal');
  const audience = choiceOf(raw.audience, Object.keys(AUDIENCES) as PopupAudience[], 'audience');
  refusePersonalData([brief, ...changes.data].join('\n'));
  // The same check as for any new campaign: own website, turned on, domain verified.
  const site = await withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    return { brand: await loadBrandLook(c, orgId, installationId), voice: raw.useVoice === true ? await loadVoice(c, orgId, installationId) : [] };
  });
  return { language, brief, link, picture, changes: changes.data, goal, audience, ...site };
}

export const briefOf = (task: Task): string => [task.brief, ...task.changes].join('\n');

/** The idea a browser sent back, checked like an answer that just arrived. */
export function readIdea(raw: unknown): PopupIdea {
  const parsed = modelOutput.safeParse(raw);
  if (!parsed.success) throw new WebsiteError(400, 'Invalid idea', 'invalid');
  return parsed.data;
}

/** Everything a component says to the visitor. */
export const wordsOf = (node: PopupNode): string => [node.props.text, node.props.label, node.props.successMessage].filter((w) => typeof w === 'string').join('\n');
export const nodesOf = (node: PopupNode): PopupNode[] => [node, ...(node.children ?? []).flatMap(nodesOf)];

function piecesOf(idea: PopupIdea, document: PopupDesignDocument, picture: string | null): PopupVersion['pieces'] {
  const nodes = nodesOf(document.root);
  return [
    ...TEXT_PIECES.filter((piece) => idea[piece] !== '' && nodes.some((n) => wordsOf(n).includes(idea[piece]))),
    ...(picture && nodes.some((n) => n.type === 'image' && n.props.src === picture) ? ['picture' as const] : []),
  ];
}

/** The version this idea gives, or why it may not become one. */
export function toVersion(idea: PopupIdea | null, task: Task): PopupVersion {
  const reasons = idea ? popupIdeaProblems(idea, briefOf(task)) : ['output_not_valid'];
  // Only the marketer knows the code, so our code cannot add it.
  if (idea && task.goal === 'code' && !idea.coupon) reasons.push('coupon_missing');
  const design = idea && reasons.length === 0 ? buildDesign(idea, task.language, task.link, task.picture, task.brand, task.goal) : null;
  if (!idea || !design || !validatePopupDesign(design.document).ok) {
    throw new WebsiteError(422, 'The AI answer did not pass the checks and was not saved', 'ai_rejected', reasons.length > 0 ? reasons : ['output_not_valid']);
  }
  return {
    name: idea.name, ...design, trigger: task.goal === 'cart' ? CART_LEFT : TRIGGERS[idea.trigger], endsAt: endOf(idea), idea, changes: task.changes,
    basis: { brief: task.brief, goal: task.goal, audience: task.audience, imageUrl: task.picture }, pieces: piecesOf(idea, design.document, task.picture),
  };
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
  return askForVersions(orgId, installationId, DIRECTIONS.map(() => task));
}

/** One request to the model for each task, each with its own direction. */
export async function askForVersions(orgId: string, installationId: string, tasks: Task[]): Promise<{ versions: PopupVersion[]; leftOut: number }> {
  const answers = await Promise.allSettled(tasks.map(async (task, version) => (
    toVersion(parsePopupIdea(await askModel(orgId, buildPopupPrompt({ ...task, hasBrandLook: task.brand !== null, version }), 0.7)), task))));
  const versions: PopupVersion[] = [];
  answers.forEach((answer, i) => {
    if (answer.status !== 'fulfilled') return;
    let version = answer.value;
    // A small format has no room for a side, so two layouts can come out the same. Then this one tries another layout; a layout
    // that the brief asked for (not the one we asked for) stays.
    if (version.idea.layout === DIRECTIONS[i]!.layout) {
      for (const layout of ['centered', 'solid', 'top_band'] as const) {
        if (!versions.some((v) => shapeOf(v) === shapeOf(version))) break;
        version = toVersion({ ...answer.value.idea, layout }, tasks[i]!);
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
  logInfo('website popup ai versions', { organizationId: orgId, installationId, versions: versions.length, language: tasks[0]!.language });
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
  const palette = paletteFor(idea.look, task.brand);
  const answer = parsePopupIdea(await askModel(orgId, buildChangePrompt({ ...task, brief: briefOf(task), idea, palette, change }), 0.3));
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
    idea ?? parsePopupIdea(await askModel(orgId, buildPopupPrompt({ ...task, brief: briefOf(task), hasBrandLook: task.brand !== null }), 0.6)), task);
  const campaign = await createPopupCampaign(orgId, installationId, {
    name: version.name, format: version.format, designDocument: version.document, trigger: version.trigger,
    ...(task.audience ? { audienceRule: AUDIENCES[task.audience] } : {}),
    // The same start as any new campaign in the app (`startingFrequency`): a window once per visit, a bar until it is closed.
    frequencyCaps: version.format.endsWith('_bar') ? { suppressAfterConversion: true, suppressAfterDismiss: true } : { maxImpressionsPerSession: 1, suppressAfterConversion: true },
  }, 'ai_draft');
  logInfo('website popup ai draft', { organizationId: orgId, installationId, campaignId: campaign.id, language: task.language });
  return campaign;
}
