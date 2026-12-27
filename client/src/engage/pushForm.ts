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
  /** That time on each visitor's own clock. */
  visitorTime: boolean;
  /** A second text, and how the two are compared (PushTest.tsx). */
  test: { title: string; body: string; percent: number; waitHours: number } | null;
}

export const MAX_BUTTONS = 2;
const NO_AUDIENCE = { allEligible: true, combinator: 'and' as const, conditions: [] };
export const EMPTY_FORM: PushForm = { name: '', title: '', body: '', icon: null, image: '', page: '', buttons: [], ...NO_AUDIENCE, later: false, at: '', visitorTime: false, test: null };
export const NEW_TEST = { title: '', body: '', percent: 50, waitHours: 4 };

/** How many of them are in the test. As the server splits them. */
export const testPartOf = (audience: number, percent: number): number => Math.min(audience, Math.max(2, Math.round((audience * percent) / 100)));

export const myTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

const pad = (n: number): string => String(n).padStart(2, '0');
/** "2026-12-31T10:00", on the clock of `zone`: the hour a person chose stays that hour when someone opens the draft elsewhere. */
function timeIn(iso: string, zone: string): string {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`;
}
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
    ...audience, later: draft.scheduledAt !== null, visitorTime: draft.visitorTime,
    at: draft.scheduledAt ? (draft.visitorTime ? timeIn(draft.scheduledAt, draft.timezone) : localTime(draft.scheduledAt)) : '',
    test: draft.test ? { title: draft.test.title, body: draft.test.body ?? '', percent: draft.test.percent, waitHours: draft.test.waitHours } : null,
  };
}

/** Why this cannot be kept or sent yet, in words. `sending` also asks for a time that is still to come. */
export function pushFormProblem(form: PushForm, origin: string, sending: boolean): string | null {
  if (!form.title.trim()) return 'Write a title first.';
  if (form.test && !form.test.title.trim()) return 'Write the title of text B, or send only one text.';
  if (form.test && form.test.title.trim() === form.title.trim() && form.test.body.trim() === form.body.trim()) return 'Text A and text B are the same. Change one of them.';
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
    ...pushTarget(form),
    ...(form.test ? { test: { ...form.test, title: form.test.title.trim(), body: form.test.body.trim() || undefined } } : {}),
  };
}

/** Who gets it and when. */
export function pushTarget(form: PushForm): Pick<CreatePushCampaignInput, 'audienceRule' | 'scheduledAt' | 'timezone' | 'visitorTime'> {
  return {
    audienceRule: audienceRuleFrom(form.allEligible, form.combinator, form.conditions),
    ...(form.later && form.at ? { scheduledAt: new Date(form.at).toISOString(), ...(form.visitorTime ? { visitorTime: true, timezone: myTimeZone() } : {}) } : {}),
  };
}
