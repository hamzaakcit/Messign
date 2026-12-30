import { BRIEF_MAX } from '../copyDraftText';
import { trackCode, type AiPopupAudience, type AiPopupGoal, type AiShoppingDay } from '../websiteApi';

/**
 * The guided description (PX-15, ADR-060): a marketer answers a few questions and this writes the description that the AI
 * reads. The marketer sees that text and can take it over as their own. No rules live here that the server does not have:
 * the goal and the audience also go along as fields of their own.
 */

export type BriefGoal = AiPopupGoal | 'tell';
export type Offer = 'none' | 'percent' | 'amount' | 'shipping' | 'gift';
export type Tone = 'none' | 'warm' | 'short' | 'elegant' | 'playful' | 'urgent';

export interface BriefAnswers {
  goal: BriefGoal;
  /** The id of a shopping day, or empty. */
  day: string;
  offer: Offer; amount: string; gift: string; code: string;
  /** The last day of the offer, as a date field gives it: 2027-02-14. */
  until: string;
  tone: Tone; audience: 'all' | AiPopupAudience; about: string;
}
export const NO_ANSWERS: BriefAnswers = {
  goal: 'email', day: '', offer: 'none', amount: '', gift: '', code: '', until: '', tone: 'none', audience: 'all', about: '',
};

export const GOALS: ReadonlyArray<{ value: BriefGoal; label: string; note: string }> = [
  { value: 'email', label: 'Collect email addresses', note: 'The pop-up gets a form with an email field.' },
  { value: 'code', label: 'Give a discount code', note: 'The pop-up shows your code, which a visitor can copy. The code has to exist in your shop already: Messign does not create it.' },
  { value: 'push', label: 'Ask for browser notifications', note: 'The button turns on notifications. Only visitors whose browser can do that, who accepted marketing and who have not turned them on yet see this pop-up.' },
  { value: 'cart', label: 'Remind of a cart left waiting', note: `This pop-up stays closed until your website reports carts: ${trackCode('cart_add')} No shop system does that by itself yet, so ask your developer first. You can make the design now.` },
  { value: 'tell', label: 'Announce something', note: 'A sale, a day or something new. The button can lead to a page of your shop.' },
];
export const OFFERS: ReadonlyArray<{ value: Offer; label: string }> = [
  { value: 'none', label: 'No offer' },
  { value: 'percent', label: 'Percent off' },
  { value: 'amount', label: 'Amount off (TL)' },
  { value: 'shipping', label: 'Free shipping' },
  { value: 'gift', label: 'A gift' },
];
export const TONES: ReadonlyArray<{ value: Tone; label: string }> = [
  { value: 'none', label: 'Let the AI choose' },
  { value: 'warm', label: 'Warm and personal' },
  { value: 'short', label: 'Short and direct' },
  { value: 'elegant', label: 'Calm and elegant' },
  { value: 'playful', label: 'Cheerful and playful' },
  { value: 'urgent', label: 'Energetic, like a sale' },
];
export const AUDIENCES: ReadonlyArray<{ value: BriefAnswers['audience']; label: string }> = [
  { value: 'all', label: 'Everyone' },
  { value: 'new', label: 'New visitors' },
  { value: 'returning', label: 'Visitors who come back' },
];

const GOAL_LINES: Record<BriefGoal, string> = {
  email: 'Ask for the email address.',
  code: 'Give the visitor a discount code.',
  push: 'Invite the visitor to turn on browser notifications.',
  cart: 'Remind the visitor of the cart that is still waiting.',
  tell: 'Tell the visitor about something in the shop.',
};
const TONE_LINES: Record<Tone, string> = {
  none: '', warm: 'Tone: warm and personal.', short: 'Tone: short and direct.', elegant: 'Tone: calm and elegant.',
  playful: 'Tone: cheerful and playful.', urgent: 'Tone: energetic, like a sale, but without inventing a deadline.',
};
const AUDIENCE_LINES = { all: '', new: 'For visitors who are here for the first time.', returning: 'For visitors who have been here before.' } as const;

const CODE = /^[A-Za-z0-9_-]{1,64}$/;
/** Turning notifications on gives the visitor nothing by itself, so a pop-up for it may not promise an offer. */
export const asksForOffer = (a: BriefAnswers): boolean => a.goal !== 'push';
export const asksForCode = (a: BriefAnswers): boolean => a.goal === 'code' || (asksForOffer(a) && a.offer !== 'none' && a.offer !== 'shipping');

function amountOf(a: BriefAnswers): number | null {
  const text = a.amount.trim().replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(text)) return null;
  const n = Number(text);
  return n > 0 && (a.offer !== 'percent' || n <= 100) ? n : null;
}
const dateInWords = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function offerLine(a: BriefAnswers): string {
  switch (a.offer) {
    case 'percent': return `Offer: ${a.amount.trim()}% off.`;
    case 'amount': return `Offer: ${a.amount.trim()} TL off.`;
    case 'shipping': return 'Offer: free shipping.';
    case 'gift': return `Offer: a gift, ${a.gift.trim()}.`;
    default: return a.goal === 'code' ? '' : a.goal === 'push' ? 'Do not promise a discount or a gift.' : 'There is no discount and no other offer.';
  }
}

export interface GuidedBrief {
  brief: string;
  goal: AiPopupGoal | null;
  audience: AiPopupAudience | null;
  /** What is missing or cannot be right, or null when the description can be sent. */
  problem: string | null;
}

/** `today` is the day in Türkiye, as a date field writes it. */
export function guidedBrief(answers: BriefAnswers, days: readonly AiShoppingDay[], today: string): GuidedBrief {
  const a: BriefAnswers = asksForOffer(answers) ? answers : { ...answers, offer: 'none' };
  const day = days.find((d) => d.id === a.day);
  const code = asksForCode(a) ? a.code.trim() : '';
  const about = a.about.trim();
  const brief = [
    GOAL_LINES[a.goal],
    day?.line ?? '',
    offerLine(a),
    code ? `The code is ${code}.` : '',
    a.offer !== 'none' && a.until ? `The offer ends on ${dateInWords(a.until)}.` : '',
    AUDIENCE_LINES[a.audience],
    TONE_LINES[a.tone],
    about,
  ].filter(Boolean).join('\n');
  return {
    brief, goal: a.goal === 'tell' ? null : a.goal, audience: a.audience === 'all' ? null : a.audience,
    problem: problemOf(a, day, code, about, today) ?? (brief.length > BRIEF_MAX ? 'Your own words are too long. Shorten them a little.' : null),
  };
}

function problemOf(a: BriefAnswers, day: AiShoppingDay | undefined, code: string, about: string, today: string): string | null {
  if (a.goal === 'tell' && !day && about.length < 5) return 'Choose a day, or say in your own words what the pop-up is about.';
  if (day?.sale && a.offer === 'none' && asksForOffer(a)) return `Visitors expect an offer on ${day.name}. Choose which one, so that the AI does not have to leave it open.`;
  if ((a.offer === 'percent' || a.offer === 'amount') && amountOf(a) === null) {
    return a.offer === 'percent' ? 'Write how many percent, from 1 to 100.' : 'Write the amount in TL.';
  }
  if (a.offer === 'gift' && a.gift.trim().length < 2) return 'Say what the gift is.';
  if (a.goal === 'code' && !code) return 'Write the discount code, as it is in your shop.';
  if (code && !CODE.test(code)) return 'A code has only letters without Turkish characters, digits, - and _.';
  if (a.offer !== 'none' && a.until && a.until < today) return 'The last day of the offer is in the past.';
  return null;
}
