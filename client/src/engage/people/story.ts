import { isOwnId, type CustomerTrail, type TrailDecision, type TrailEnrollment, type TrailMessage } from '../customersApi';
import { money, onDay } from './words';

/**
 * What happened with one person, in plain words (LW-04): what they got, what they did not get and why, what they agreed to
 * and what they bought. It is read from the audit trail, which keeps every message with the decision that was taken on it.
 */

export type StoryKind = 'got' | 'waiting' | 'not' | 'back' | 'yes' | 'no' | 'order' | 'cart' | 'joined' | 'other';
export interface StoryItem { id: string; at: string; kind: StoryKind; title: string; detail: string | null }

const CHANNEL: Record<string, { a: string; to: string }> = {
  email: { a: 'an email', to: 'emails' }, whatsapp: { a: 'a WhatsApp message', to: 'WhatsApp messages' }, sms: { a: 'a text message', to: 'text messages' }, call: { a: 'a call', to: 'phone calls' },
};
const channel = (c: string): { a: string; to: string } => CHANNEL[c] ?? CHANNEL.email!;
const start = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const last = <T>(list: readonly T[]): T | undefined => list[list.length - 1];

// ---------------------------------------------------------------------------------------------------- why not

/** Reasons that lie with the person come first: they are the answer even when the shop's setup was not complete either. */
const ABOUT_THE_PERSON = ['no_longer_needed', 'suppressed', 'no_consent', 'no_recipient', 'frequency_cap'];
const WHY: Record<string, string> = {
  frequency_cap: 'They had just got other messages from you',
  expired: 'It was too late for it by then',
  journey_stopped: 'You had stopped this automatic message',
  budget_exceeded: 'Your spending limit for the month was reached',
  not_allowlisted: 'Sending was in test mode, and this address was not on the test list',
  sender_identity_mismatch: 'Your sender name was not the same everywhere',
  company_missing: 'It did not say which company it was from, or how to reach you',
  gate_error: 'The checks before sending did not work, so it was held back',
  template_not_approved: 'WhatsApp had not approved this message',
  template_status_unknown: 'WhatsApp did not know this message',
  account_limit_reached: 'WhatsApp lets you write to only so many new people a day',
  content_no_unsubscribe: 'It had no unsubscribe link',
  content_no_one_click_unsubscribe: 'It had no unsubscribe link',
  content_no_opt_out: 'It did not say how to stop these messages',
  content_missing_subject: 'It had no subject',
  content_missing_body: 'It was empty',
};
const SETUP = 'Sending was not completely set up yet';

function blockedWhy(t: CustomerTrail, m: TrailMessage): string {
  const blocks = t.suppressions.filter((s) => s.channel === m.channel);
  /** An address they had before can be blocked for another reason. */
  const now = blocks.filter((s) => s.value === t.profile.identifiers.email || s.value === t.profile.identifiers.phone);
  const mine = (now.length ? now : blocks).map((s) => s.reason);
  if (mine.includes('hard_bounce') || mine.includes('invalid')) return 'Their address does not work';
  if (mine.includes('manual')) return 'You had stopped emails to them';
  if (mine.includes('complaint')) return 'They had marked an email as spam';
  if (mine.includes('erased')) return 'Their data was deleted once, so this address gets nothing';
  return 'They had unsubscribed';
}

/** Why one message did not go out, from the decision that stopped it. */
export function whyNot(t: CustomerTrail, m: TrailMessage): string {
  const d: TrailDecision | undefined = last(m.decisions);
  const codes = d ? [d.code, ...d.reasons.map((r) => r.code ?? '')] : [m.errorCode ?? ''];
  const code = ABOUT_THE_PERSON.find((c) => codes.includes(c)) ?? codes[0]!;
  if (code === 'no_longer_needed') return d?.reasons.some((r) => r.code === code && r.event === 'order_completed') ? 'They had already ordered by then' : 'It was not needed any more by then';
  if (code === 'suppressed') return blockedWhy(t, m);
  if (code === 'no_consent') return `They had ${d?.consentInForce?.status === 'revoked' ? 'said no' : 'not said yes'} to ${channel(m.channel).to}`;
  if (code === 'no_recipient') return m.channel === 'email' ? 'There was no email address' : 'There was no phone number';
  if (WHY[code]) return WHY[code]!;
  if (code.startsWith('render_')) return 'Something it says about the person was missing';
  if (code.startsWith('content_') || code.startsWith('template_')) return 'The message itself was not complete';
  return SETUP;
}

// ---------------------------------------------------------------------------------------------------- messages

function messageItem(t: CustomerTrail, m: TrailMessage): StoryItem {
  const from = t.enrollments.find((e) => e.id === m.journey?.enrollmentId)?.journeyName ?? null;
  const what = m.subject ? `“${m.subject}”` : from ? `${channel(m.channel).a.replace(/^an? /, 'the ')} of “${from}”` : channel(m.channel).a;
  const where = from && m.subject && from !== m.subject ? `From “${from}”` : null;
  const at = last(m.events.filter((e) => e.type === 'sent'))?.occurredAt ?? last(m.decisions)?.createdAt ?? m.createdAt;
  const item = (kind: StoryKind, title: string, detail: string | null = where): StoryItem => ({ id: m.id, at, kind, title, detail });
  switch (m.status) {
    case 'delivered': return item('got', `Got ${what}`);
    case 'sent': return item('got', `Was sent ${what}`);
    case 'bounced': return item('back', `${start(what)} came back`, 'Their address did not take it');
    case 'failed': return item('back', `${start(what)} could not be sent`, 'Something went wrong on the way');
    case 'blocked': return item('not', `Did not get ${what}`, whyNot(t, m));
    default: {
      const d = last(m.decisions);
      const until = d?.decision === 'defer' && d.retryAt ? ` It goes out ${onDay(d.retryAt)}.` : '';
      return item('waiting', `${start(what)} is waiting`, d?.code === 'quiet_hours' ? `You send nothing at this hour.${until}` : d?.code === 'account_pacing' ? `${WHY.account_limit_reached}.${until}` : 'It has not gone out yet');
    }
  }
}

// ---------------------------------------------------------------------------------------------------- automatic messages and campaigns

const ENDED: Record<string, string> = {
  journey_stopped: 'It was turned off, so nothing more goes out',
  code_ended: 'Its discount code had ended',
  too_late_for_reminder: 'Their discount code was about to end, so there was no reminder',
  no_codes_left: 'There was no discount code left for them',
  template_missing: 'The message it wanted to send was not there any more',
};

function enrollmentItem(t: CustomerTrail, e: TrailEnrollment): StoryItem | null {
  const item = (at: string, kind: StoryKind, title: string, detail: string | null): StoryItem => ({ id: e.id, at, kind, title, detail });
  const heldOut = e.steps.find((s) => s.outcome === 'held_out');
  if (e.cohort === 'holdout') return heldOut ? item(heldOut.doneAt ?? heldOut.startedAt, 'not', `Did not get “${e.journeyName}”`, 'Left out on purpose, to compare') : null;
  if (e.status === 'active') {
    const next = e.steps.find((s) => s.status !== 'done')?.wakeAt;
    return item(e.enteredAt, 'waiting', `“${e.journeyName}” has started`, next ? `The next step is ${onDay(next)}` : null);
  }
  const at = e.endedAt ?? e.enteredAt;
  if (e.endReason === 'exit_event') {
    const ordered = t.events.some((ev) => ev.name === 'order_completed' && ev.occurredAt >= e.enteredAt && ev.occurredAt <= at);
    return item(at, 'other', `“${e.journeyName}” stopped`, ordered ? 'They ordered, so nothing more goes out' : 'It was not needed any more');
  }
  if (e.endReason && ENDED[e.endReason]) return item(at, 'not', `“${e.journeyName}” stopped`, ENDED[e.endReason]!);
  return e.status === 'failed' ? item(at, 'not', `“${e.journeyName}” stopped`, /account/.test(e.endReason ?? '') ? SETUP : 'Something went wrong') : null;
}

// ---------------------------------------------------------------------------------------------------- what they agreed to

type Consent = CustomerTrail['consents'][number];
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** The shop took back a yes it had no proof of. The person never said no. */
export const wasNeverGiven = (c: Consent): boolean => c.status === 'revoked' && c.source === 'import' && c.evidence.reason === 'the shop has no yes for this customer';
export const stoppedByShop = (c: Consent): boolean => c.evidence.method === 'stopped_in_app';

/** Where an answer came from: "On your website", "Your file says: At checkout". */
export function sourceOf(c: Consent): string | null {
  const said = text(c.evidence.note) ?? text(c.evidence.evidence_ref);
  if (c.evidence.method === 'manual_entry') return said ? `You wrote: ${said}` : 'You added it';
  if (c.source === 'web') return c.evidence.via === 'popup' ? 'In a form on your website' : 'On your website';
  if (c.source === 'import') return said ? `Your file says: ${said}` : 'From your file';
  if (c.source === 'iys') return 'In İYS';
  return c.source === 'api' ? 'Your store says so' : null;
}

function consentItem(c: Consent): StoryItem {
  const { to } = channel(c.channel);
  const item = (kind: StoryKind, title: string, detail: string | null): StoryItem => ({ id: c.id, at: c.recordedAt, kind, title, detail });
  if (c.status === 'granted') return item('yes', `Said yes to ${to}`, sourceOf(c));
  if (stoppedByShop(c)) return item('no', 'You stopped emails to them', null);
  if (wasNeverGiven(c)) return item('no', `No ${to} until they say yes`, 'Your file has no yes from them');
  if (c.source === 'unsubscribe_link') return item('no', 'Unsubscribed', 'With the link in an email');
  if (c.source === 'stop_keyword') return item('no', `Asked for no more ${to}`, 'In an answer to you');
  return item('no', `Said no to ${to}`, sourceOf(c));
}

// ---------------------------------------------------------------------------------------------------- what they did

/** Too many of these to be news, or only of use to a developer. */
const SILENT = new Set(['product_viewed', 'profile_attribute_changed']);

function eventItems(t: CustomerTrail): StoryItem[] {
  const orders = t.events.filter((e) => e.name === 'order_completed');
  const first = orders.length === t.orders.count ? last(orders)?.id : undefined;
  const days = new Set<string>();
  return t.events.flatMap((e): StoryItem[] => {
    const item = (kind: StoryKind, title: string, detail: string | null = null): StoryItem[] => [{ id: e.id, at: e.occurredAt, kind, title, detail }];
    if (SILENT.has(e.name)) return [];
    if (e.name === 'order_completed') {
      const total = Number(e.properties.total);
      const paid = e.properties.total !== null && e.properties.total !== '' && Number.isFinite(total) ? ` for ${money(total, text(e.properties.currency))}` : '';
      return item('order', `Ordered${paid}`, e.id === first ? 'Their first order' : null);
    }
    // A cart changes many times a day; one line a day says it.
    const day = `${e.name} ${new Date(e.occurredAt).toDateString()}`;
    if (days.has(day)) return [];
    days.add(day);
    if (e.name === 'cart_updated') return item('cart', 'Filled their cart');
    if (e.name === 'checkout_started') return item('cart', 'Started to check out');
    return item('other', `Your store sent “${e.name.replace(/_/g, ' ')}”`);
  });
}

/** Newest first. It ends where the records are not complete any more, so that a gap is never read as "nothing happened". */
export function storyOf(t: CustomerTrail): StoryItem[] {
  const p = t.profile;
  const items: StoryItem[] = [
    ...t.messages.map((m) => messageItem(t, m)),
    ...t.enrollments.map((e) => enrollmentItem(t, e)).filter((i): i is StoryItem => i !== null),
    ...t.consents.map(consentItem),
    ...eventItems(t),
    ...t.suppressions.filter((s) => s.channel === 'email' && s.reason === 'complaint')
      .map((s): StoryItem => ({ id: `spam-${s.value}`, at: s.createdAt, kind: 'no', title: 'Marked an email as spam', detail: null })),
    ...t.identifiers.filter((i) => i.type === 'email' && !i.active && i.deactivatedAt)
      .map((i): StoryItem => ({ id: `was-${i.value}-${i.deactivatedAt!}`, at: i.deactivatedAt!, kind: 'other', title: 'Their email address changed', detail: `Before: ${i.value}` })),
    { id: 'joined', at: p.createdAt, kind: 'joined', title: isOwnId(p.externalId) && p.externalId.startsWith('popup') ? 'Left their details on your website' : 'Added to your customers', detail: null },
  ];
  const from = t.completeFrom ? Date.parse(t.completeFrom) : -Infinity;
  return items.filter((i) => Date.parse(i.at) >= from).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

// ---------------------------------------------------------------------------------------------------- the short answer

/** One sentence under the status: since when, and why. */
export function whyStatus(t: CustomerTrail): string {
  const email = t.profile.identifiers.email;
  const answers = t.consents.filter((c) => c.channel === 'email');
  const blocked = t.suppressions.find((s) => s.channel === 'email' && s.value === email);
  switch (t.status) {
    case 'yes': {
      const c = answers.find((a) => a.status === 'granted');
      if (!c) return 'They said yes.';
      const from = sourceOf(c);
      const place = !from ? '' : from === 'From your file' ? ', your file says' : /^(In|On) /.test(from) ? `, ${from.charAt(0).toLowerCase()}${from.slice(1)}` : `. ${from}`;
      return `They said yes ${onDay(c.recordedAt)}${place}.`;
    }
    case 'ask': return 'You cannot send them campaigns until they say yes.';
    case 'none': return 'There is nowhere to send an email to.';
    case 'bad': return `${blocked ? `An email came back ${onDay(blocked.createdAt)}. ` : ''}Nothing is sent to this address any more.`;
    case 'no': {
      const c = answers.find((a) => a.status === 'revoked' && !wasNeverGiven(a));
      const what = blocked?.reason === 'complaint' ? `They marked an email as spam ${onDay(blocked.createdAt)}.`
        : blocked?.reason === 'erased' ? 'Their data was deleted once.'
          : c && stoppedByShop(c) ? `You stopped it ${onDay(c.recordedAt)}.`
            : c?.source === 'unsubscribe_link' ? `They unsubscribed ${onDay(c.recordedAt)}.`
              : c ? `They said no ${onDay(c.recordedAt)}${c.source === 'import' ? ', your file says' : c.source === 'api' ? ', your store says' : c.source === 'iys' ? ', in İYS' : ''}.`
                : blocked?.reason === 'manual' ? `It was stopped ${onDay(blocked.createdAt)}.` : 'They unsubscribed.';
      return `${what} They get no emails from you any more.`;
    }
  }
}
