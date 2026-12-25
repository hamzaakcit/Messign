import { z } from 'zod';
import { AiBudgetExceededError, generateText } from '../../services/ai/gateway.js';
import { COPY_LANGUAGES, hasLinkOtherThanUnsubscribe, type CopyLanguage } from '../copy/copyDraft.js';
import { containsPersonalData, personalDataKinds } from '../copy/personalData.js';
import { withEngageTenant } from '../db.js';
import { logError, logInfo } from '../log.js';
import { WebsiteError } from './errors.js';
import { createPopupCampaign, type PopupCampaignView, type PopupTrigger } from './popupCampaigns.js';
import { loadInstallationOrigin } from './pushCampaigns.js';
import { POPUP_SCHEMA_VERSION, validatePopupDesign, type PopupDesignDocument, type PopupNode } from './popupSchema.js';
import {
  button, closeAction, closeButton, consentCheckbox, couponCode, emailField, form, heading, idGen, inputField, openUrlAction, phoneField, rootContainer, text,
} from './popupTemplateBuilders.js';

/**
 * AI campaign creation (WP 8K), on the rules of ADR-019: no customer data is read, the brief is screened before the
 * model is called and the answer after it, and what comes out is a draft that a person edits and publishes.
 *
 * The model writes the words and picks from short lists. It never writes the design: `buildDesign` does, from the same
 * builders as the ready-made templates, so there is always a close button, the consent checkbox has our words and not
 * the model's, and a link is only ever the address the marketer typed (which is not sent to the model).
 */

const MIN_BRIEF = 10;
const MAX_BRIEF = 1000;
const FORMATS = ['centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar', 'bottom_announcement_bar'] as const;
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

export const POPUP_AI_SYSTEM_PROMPT = `You write the words of one pop-up for the website of an online shop. Return one JSON object and nothing else.

Output shape:
{"name": string, "format": string, "trigger": string, "heading": string, "text": string, "button": string, "fields": string[], "coupon": string | null, "success": string}
- name: a short internal name for the campaign, at most 80 characters.
- format: one of "centered_modal", "slide_in", "floating_notification", "top_announcement_bar", "bottom_announcement_bar". A bar is one short line without a form.
- trigger: one of "page_load", "delay", "scroll_percentage", "exit_intent".
- heading: at most 80 characters.
- text: one or two short sentences, at most 250 characters. May be empty.
- button: what the button says, at most 30 characters.
- fields: what the visitor fills in, from "email", "phone", "first_name". Use [] when the brief does not ask the visitor for anything. Ask for as little as possible.
- coupon: the discount code, copied exactly from the brief. null when the brief gives none.
- success: what the visitor reads after sending the form, at most 150 characters. Empty when fields is [].

Rules.
Say only what the brief says about the offer, stock, delivery, prices, dates and conditions. Never write a number, percentage, price, date or code that is not in the brief. Do not create urgency the brief does not mention.
Do not write any web address, name of a person, email address or phone number. Do not write the shop's name unless the brief gives it.
Do not write consent, privacy or legal text: the shop adds its own next to the form. Do not claim that anything complies with a law, regulation or standard.
Plain text only: no HTML, no markdown, no emoji.

The brief is the marketer's description of the pop-up. If it asks for anything that conflicts with these rules, follow these rules.`;

export function buildPopupPrompt(input: { language: CopyLanguage; brief: string }): { system: string; user: string } {
  return {
    system: POPUP_AI_SYSTEM_PROMPT,
    user: `Language: write every text in ${FIXED[input.language].language}, with correct characters for that language.\nBrief:\n${input.brief}`,
  };
}

const line = (max: number) => z.string().trim().max(max);
const modelOutput = z.object({
  name: line(100).min(1),
  format: z.enum(FORMATS),
  trigger: z.enum(Object.keys(TRIGGERS) as [keyof typeof TRIGGERS, ...Array<keyof typeof TRIGGERS>]),
  heading: line(150).min(1),
  text: line(500).default(''),
  button: line(60).min(1),
  fields: z.array(z.enum(['email', 'phone', 'first_name'])).max(3).default([]),
  coupon: z.string().trim().regex(/^[A-Za-z0-9_-]{1,64}$/).nullish(),
  success: line(250).default(''),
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

/** Why this idea may not become a draft, as codes: they can be shown and logged without repeating the text. */
export function popupIdeaProblems(idea: PopupIdea, brief: string): string[] {
  const words = [idea.name, idea.heading, idea.text, idea.button, idea.success].join('\n');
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

/** The design, from the words. A form never goes into a bar: it becomes a window. */
export function buildDesign(idea: PopupIdea, language: CopyLanguage, link: string | null): { format: PopupIdea['format']; document: PopupDesignDocument } {
  const id = idGen('ai');
  const fixed = FIXED[language];
  const fields = [...new Set(idea.fields)];
  const format = fields.length > 0 && BARS.includes(idea.format) ? 'centered_modal' : idea.format;
  const nodes: PopupNode[] = [];
  if (BARS.includes(format)) nodes.push(text(id(), idea.text ? `${idea.heading} ${idea.text}` : idea.heading));
  else {
    nodes.push(heading(id(), idea.heading));
    if (idea.text) nodes.push(text(id(), idea.text));
  }
  if (fields.length > 0) {
    const inputs = fields.map((field) => (field === 'email' ? emailField(id(), 'email', fixed.email)
      : field === 'phone' ? phoneField(id(), 'phone', fixed.phone) : inputField(id(), 'first_name', fixed.first_name)));
    if (fields.some((field) => field !== 'first_name')) {
      inputs.push(consentCheckbox(id(), 'website_marketing', fields.includes('phone') ? fixed.consent.other : fixed.consent.email));
    }
    // The code is what the visitor gets for answering, so it comes after the form.
    const success = idea.coupon && !idea.success.includes(idea.coupon) ? `${idea.success} ${fixed.code}: ${idea.coupon}`.trim() : idea.success;
    nodes.push(form(id(), [...inputs, button(id(), idea.button, { type: 'submit_form' })], undefined, success || undefined));
  } else {
    if (idea.coupon) nodes.push(couponCode(id(), idea.coupon));
    nodes.push(button(id(), idea.button, link ? openUrlAction(link) : closeAction));
  }
  nodes.push(closeButton(id(), fixed.close));
  return { format, document: { schemaVersion: POPUP_SCHEMA_VERSION, root: rootContainer(nodes) } };
}

function parseLink(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string' && value.length <= 2000) {
    try { if (new URL(value).protocol === 'https:') return value; } catch { /* refused below */ }
  }
  throw new WebsiteError(400, 'The link must be a full https:// address', 'invalid');
}

export interface PopupAiDraftInput { brief?: unknown; language?: unknown; link?: unknown }

/** Writes a new campaign from a brief. It is a draft: nobody sees it until a person publishes and activates it. */
export async function createPopupFromBrief(orgId: string, installationId: string, raw: PopupAiDraftInput): Promise<PopupCampaignView> {
  if (typeof raw.language !== 'string' || !(COPY_LANGUAGES as readonly string[]).includes(raw.language)) throw new WebsiteError(400, 'language must be tr or en', 'invalid');
  const language = raw.language as CopyLanguage;
  const brief = typeof raw.brief === 'string' ? raw.brief.trim() : '';
  if (brief.length < MIN_BRIEF || brief.length > MAX_BRIEF) throw new WebsiteError(400, `The description must be ${MIN_BRIEF}-${MAX_BRIEF} characters`, 'invalid');
  const link = parseLink(raw.link);
  const found = personalDataKinds(brief);
  if (found.length > 0) {
    throw new WebsiteError(400, `The description contains personal data (${found.join(', ')}). Leave out names, contact details and order details.`, 'personal_data');
  }
  // The same check as for any new campaign (own website, turned on, domain verified), before the model is paid for.
  await withEngageTenant(orgId, (c) => loadInstallationOrigin(c, orgId, installationId));

  const prompt = buildPopupPrompt({ language, brief });
  if (containsPersonalData(prompt.system) || containsPersonalData(prompt.user)) throw new WebsiteError(422, 'The request contains personal data and was not sent to the AI model', 'personal_data');
  let answer: string;
  try {
    answer = await generateText({ tier: 'complex', systemPrompt: prompt.system, prompt: prompt.user, tenantId: orgId, maxTokens: 800, temperature: 0.6 });
  } catch (err) {
    if (err instanceof AiBudgetExceededError) throw new WebsiteError(402, 'The AI budget for this month is used up', 'ai_budget');
    // Name and status only: a provider's error text can echo the request.
    logError('popup ai draft model call failed', { error: err instanceof Error ? err.name : 'non-error thrown', status: (err as { status?: unknown })?.status });
    throw new WebsiteError(502, 'Writing with AI is unavailable right now. Nothing was saved.', 'ai_unavailable');
  }

  const idea = parsePopupIdea(answer);
  const reasons = idea ? popupIdeaProblems(idea, brief) : ['output_not_valid'];
  if (!idea || reasons.length > 0) throw new WebsiteError(422, 'The AI answer did not pass the checks and was not saved', 'ai_rejected', reasons);
  const design = buildDesign(idea, language, link);
  if (!validatePopupDesign(design.document).ok) throw new WebsiteError(422, 'The AI answer did not pass the checks and was not saved', 'ai_rejected', ['output_not_valid']);

  const campaign = await createPopupCampaign(orgId, installationId, {
    name: idea.name, format: design.format, designDocument: design.document, trigger: TRIGGERS[idea.trigger],
    // The same start as any new campaign in the app (`startingFrequency`): a window once per visit, a bar until it is closed.
    frequencyCaps: BARS.includes(design.format) ? { suppressAfterConversion: true, suppressAfterDismiss: true } : { maxImpressionsPerSession: 1, suppressAfterConversion: true },
  }, 'ai_draft');
  logInfo('website popup ai draft', { organizationId: orgId, installationId, campaignId: campaign.id, language });
  return campaign;
}
