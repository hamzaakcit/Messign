import { audienceFormFrom, audienceRuleFrom, conditionIssue, type Condition } from './audienceBuilder';
import type { CreatePushCampaignInput, PushCampaign, SendTestPushInput } from './websiteApi';

/** What the push composer holds while a person writes (PX-06), and how it becomes a campaign and back. */

export interface PushForm {
  name: string; title: string; body: string;
  /** Null until someone chooses: the website's own icon. '' is no icon. */
  icon: string | null;
  image: string;
  /** As typed: an address on the website, or only its last part. */
  page: string;
  buttons: Array<{ label: string; page: string }>;
  allEligible: boolean; combinator: 'and' | 'or'; conditions: Condition[];
  later: boolean;
  /** For a date and time field: local time, without a zone. */
  at: string;
}

export const MAX_BUTTONS = 2;
const NO_AUDIENCE = { allEligible: true, combinator: 'and' as const, conditions: [] };
export const EMPTY_FORM: PushForm = { name: '', title: '', body: '', icon: null, image: '', page: '', buttons: [], ...NO_AUDIENCE, later: false, at: '' };

const pad = (n: number): string => String(n).padStart(2, '0');
function localTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The address of a page on the website, from what a person typed: a full address, "/sale" or "sale". Null for another website. */
export function pageAddress(typed: string, origin: string): string | null {
  const text = typed.trim();
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(text) && !/^[^/]+\.(html?|php|aspx?)$/i.test(text) ? `https://${text}` : `${origin}/${text.replace(/^\/+/, '')}`;
  try {
    const url = new URL(full);
    return url.origin === origin && !/\s/.test(text) ? url.href : null;
  } catch { return null; }
}

/** The short way to write it: the part after the website's address, and nothing for the home page. */
function shortPage(url: string | null | undefined, origin: string): string {
  if (!url || url === `${origin}/`) return '';
  return url.startsWith(`${origin}/`) ? url.slice(origin.length) : url;
}

/** Null when the audience has a shape this form cannot show (made through the API). */
export function formFromDraft(draft: PushCampaign, origin: string): PushForm | null {
  const audience = audienceFormFrom(draft.audienceRule);
  return audience && {
    name: draft.name === draft.title ? '' : draft.name, title: draft.title, body: draft.body ?? '',
    icon: draft.iconUrl ?? '', image: draft.imageUrl ?? '', page: shortPage(draft.destinationUrl, origin),
    buttons: draft.actions.map((a) => ({ label: a.title, page: shortPage(a.url, origin) })),
    ...audience, later: draft.scheduledAt !== null, at: draft.scheduledAt ? localTime(draft.scheduledAt) : '',
  };
}

/** Why this cannot be kept or sent yet, in words. `sending` also asks for a time that is still to come. */
export function pushFormProblem(form: PushForm, origin: string, sending: boolean): string | null {
  if (!form.title.trim()) return 'Write a title first.';
  if (pageAddress(form.page, origin) === null) return `The page must be on ${origin}.`;
  if (form.buttons.some((b) => !b.label.trim())) return 'Write what each button says, or remove it.';
  if (form.buttons.some((b) => pageAddress(b.page, origin) === null)) return `The page of a button must be on ${origin}.`;
  if (!form.allEligible && form.conditions.some((c) => conditionIssue(c))) return 'Fix the audience condition above first.';
  if (form.later && form.at && !Number.isFinite(Date.parse(form.at))) return 'Choose a full date and time.';
  if (sending && form.later && !form.at) return 'Choose when it goes out.';
  if (sending && form.later && Date.parse(form.at) <= Date.now()) return 'That time has passed. Choose a later one, or send it now.';
  return null;
}

type Content = Omit<SendTestPushInput, 'subscriptionId'>;

/** What the notification itself says and opens. */
export function pushContent(form: PushForm, origin: string, ownIcon: string): Content {
  return {
    title: form.title.trim(),
    body: form.body.trim() || undefined,
    iconUrl: (form.icon ?? ownIcon) || undefined,
    imageUrl: form.image || undefined,
    destinationUrl: pageAddress(form.page, origin) ?? undefined,
    // The ids come back with the clicks. A button without a page opens the notification's page.
    actions: form.buttons.filter((b) => b.label.trim()).map((b, i) => ({
      action: `button_${i + 1}`, title: b.label.trim(), ...(b.page.trim() ? { url: pageAddress(b.page, origin) ?? undefined } : {}),
    })),
  };
}

export function pushInput(form: PushForm, origin: string, ownIcon: string): CreatePushCampaignInput {
  return {
    ...pushContent(form, origin, ownIcon),
    name: form.name.trim() || form.title.trim(),
    audienceRule: audienceRuleFrom(form.allEligible, form.combinator, form.conditions),
    scheduledAt: form.later && form.at ? new Date(form.at).toISOString() : undefined,
  };
}
