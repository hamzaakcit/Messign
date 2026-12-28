import { AiBudgetExceededError, generateText } from '../../services/ai/gateway.js';
import { hasLinkOtherThanUnsubscribe, type CopyLanguage } from '../copy/copyDraft.js';
import { containsPersonalData, personalDataKinds } from '../copy/personalData.js';
import { logError } from '../log.js';
import { WebsiteError } from './errors.js';

/**
 * What "Write with AI" has in common for pop-ups (popupAiDraft.ts) and push notifications (pushAiDraft.ts), on the rules
 * of ADR-019: no customer data is read, the description is screened before the model is called, and the answer after it.
 */

export const LANGUAGE_NAME = { tr: 'Turkish', en: 'English' } satisfies Record<CopyLanguage, string>;

/** The model does not know the date, and "until Sunday" needs one. Written out: digits in a row could read as a phone number. */
export const today = (now: Date): string => now.toLocaleDateString('en-GB', { timeZone: 'Europe/Istanbul', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export function refusePersonalData(value: string): void {
  const found = personalDataKinds(value);
  if (found.length > 0) {
    throw new WebsiteError(400, `The description contains personal data (${found.join(', ')}). Leave out names, contact details and order details.`, 'personal_data');
  }
}

/** The numbers in a text, without thousands and decimal marks: "1.000 TL" and "1000 TL" give the same one. */
const numbersIn = (value: string): string[] => (value.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,]/g, ''));

/** Why these words may not reach a visitor, as codes: they can be shown and logged without repeating the text. */
export function wordProblems(words: string, brief: string): string[] {
  const reasons = personalDataKinds(words).map((kind) => `personal_data:${kind}`);
  if (hasLinkOtherThanUnsubscribe({ subject: words, html: null, text: null })) reasons.push('link_not_allowed');
  // Nothing fills in a {{placeholder}} here, so a visitor would read it as it stands.
  if (/<[a-z/!]|\{\{/i.test(words)) reasons.push('markup_not_allowed');
  // An invented discount, price or date is a promise the shop never made.
  const known = new Set(numbersIn(brief));
  if (numbersIn(words).some((n) => !known.has(n))) reasons.push('number_not_in_brief');
  return reasons;
}

/** The one JSON object in an answer (a code fence around it is tolerated), or undefined. */
export function answerJson(raw: string): unknown {
  try { return JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) as unknown; } catch { return undefined; }
}

export async function askModel(orgId: string, prompt: { system: string; user: string }, temperature: number): Promise<string> {
  if (containsPersonalData(prompt.system) || containsPersonalData(prompt.user)) throw new WebsiteError(422, 'The request contains personal data and was not sent to the AI model', 'personal_data');
  try {
    return await generateText({ tier: 'complex', systemPrompt: prompt.system, prompt: prompt.user, tenantId: orgId, maxTokens: 1200, temperature });
  } catch (err) {
    if (err instanceof AiBudgetExceededError) throw new WebsiteError(402, 'The AI budget for this month is used up', 'ai_budget');
    // Name and status only: a provider's error text can echo the request.
    logError('website ai model call failed', { error: err instanceof Error ? err.name : 'non-error thrown', status: (err as { status?: unknown })?.status });
    throw new WebsiteError(502, 'Writing with AI is unavailable right now. Nothing was saved.', 'ai_unavailable');
  }
}
