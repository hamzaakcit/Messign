import { count, dayOf, plural } from '../people/words';
import type { ShopRecord } from '../settingsApi';
import { amount, WEEK } from './rules';

/**
 * What changed in the shop, in plain words (LW-09). The server sends the codes of the log with the names beside them
 * (server/src/engage/settings/records.ts); every code it can write has a sentence here, and the test compares the two lists.
 */

export type RecordIcon = 'emails' | 'rules' | 'money' | 'people' | 'popup' | 'website' | 'bell' | 'automation' | 'connection' | 'key' | 'text' | 'list' | 'person' | 'start' | 'signin' | 'warn';
export interface RecordWords {
  title: string;
  /** More that changed at the same moment, or what it was before. */
  more: string[];
  icon: RecordIcon;
}

type Details = Record<string, unknown>;
interface Change { from?: unknown; to?: unknown }
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const time = (v: unknown): string => str(v).slice(0, 5);
const named = (name: string | null, kind: string): string => (name ? `The ${kind} “${name}”` : `A ${kind} that is gone now`);
const day = (at: unknown, now: Date): string => { const d = dayOf(str(at), now); return /^\d/.test(d) ? d : d.toLowerCase(); };

const ACCOUNT: Record<string, string> = { email: 'Your sending address', iys: 'İYS', whatsapp: 'WhatsApp', sms: 'Your text messages' };
const MESSAGE: Record<string, string> = { email: 'an email', whatsapp: 'a WhatsApp message', sms: 'a text message' };
const LIMIT: Record<string, string> = { email: 'The monthly limit', whatsapp: 'The monthly limit for WhatsApp', sms: 'The monthly limit for text messages' };
const ROWS: Record<string, [string, string]> = { profiles: ['person', 'people'], orders: ['order', 'orders'] };
const STEP: Record<string, string> = {
  dpa_signed: 'The agreement about your customers’ data was noted', email_domain_authenticated: 'The records of your sending address were confirmed',
};

/** Each setting that changed is one sentence. */
function settings(d: Details): string[] {
  const out: string[] = [];
  const at = (key: string): Change | null => (d[key] && typeof d[key] === 'object' ? d[key] as Change : null);
  const [start, end] = [at('quiet_hours_start'), at('quiet_hours_end')];
  if (start || end) {
    if ((start && start.to === null) || (end && end.to === null)) out.push('The quiet hours were turned off');
    else if (start && end) out.push(`It is quiet from ${time(start.to)} to ${time(end.to)}`);
    else out.push(start ? `The quiet hours start at ${time(start.to)}` : `The quiet hours end at ${time(end!.to)}`);
  }
  const [max, hours] = [at('frequency_cap_max'), at('frequency_cap_window_hours')];
  if (max) out.push(`Nobody gets more than ${plural(num(max.to), 'email', 'emails')}${hours ? hours.to === WEEK ? ' a week' : ` in ${plural(Math.round(num(hours.to) / 24), 'day', 'days')}` : ''}, before it was ${count(num(max.from))}`);
  else if (hours) out.push('How often somebody may get an email was changed');
  const sender = at('sender_name');
  if (sender) out.push(sender.to ? `Your emails come from “${str(sender.to)}”` : 'The sender name was taken out');
  if (at('reply_to')) out.push('Where answers go was changed');
  if (at('company')) out.push('The company details under your emails were changed');
  const zone = at('timezone');
  if (zone) out.push(`The time zone is ${str(zone.to).slice(str(zone.to).lastIndexOf('/') + 1).replace(/_/g, ' ')}`);
  const keep = at('event_retention_days');
  if (keep) out.push(`What customers do is kept for ${plural(num(keep.to), 'day', 'days')}`);
  return out;
}

function websiteSettings(d: Details): string[] {
  const out: string[] = [];
  if (d.push_quiet_start || d.push_quiet_end) out.push('The quiet hours of its notifications were changed');
  if (d.push_weekly_max) out.push('How many notifications somebody gets a week was changed');
  if (d.push_ask_again_days) out.push('When visitors are asked again was changed');
  if (d.brand_look) out.push('The colors and the logo were changed');
  return out;
}

function say(r: ShopRecord, now: Date): { title: string; more?: string[]; icon: RecordIcon } | null {
  const { details: d, about } = r;
  const channel = str(d.channel) || 'email';
  const site = str(d.origin).replace(/^https?:\/\//, '') || 'A website';
  const automation = named(about, 'automation');
  const [popup, push] = [named(about, 'pop-up'), named(about, 'notification')];
  switch (r.action) {
    case 'tenant.created': return { title: 'Your shop was set up here', icon: 'start' };
    case 'sending.turned_on': return { title: 'Emails may go out', icon: 'emails' };
    case 'sending.turned_off': return { title: 'All emails were stopped', icon: 'emails' };
    case 'settings.changed': { const [title = 'A setting was changed', ...more] = settings(d); return { title, more, icon: 'rules' }; }
    case 'budget_cap.set': return {
      title: `${LIMIT[channel] ?? LIMIT.email} is ${amount(num(d.monthly_cap_minor), str(d.currency))}`,
      more: typeof d.was_minor === 'number' ? [`Before it was ${amount(d.was_minor, str(d.was_currency))}`] : [], icon: 'money',
    };
    case 'rate_card.added': return { title: `The price of ${MESSAGE[channel] ?? 'a message'} is ${amount(num(d.unit_cost_minor), str(d.currency))}`, more: d.category === 'transactional' ? ['For confirmations and the like'] : [], icon: 'money' };

    case 'channel_account.created': return { title: d.supersedes_id ? `${ACCOUNT[channel] ?? 'A connection'} got a new key` : `${ACCOUNT[channel] ?? 'A connection'} was connected`, icon: 'connection' };
    case 'channel_account.disabled': return { title: 'A connection was turned off', more: [ACCOUNT[channel] ?? channel], icon: 'connection' };
    case 'channel_account.rewrapped': return { title: 'Messign renewed the protection of a stored key', icon: 'key' };
    case 'api_key.created': return { title: 'A key for your store’s system was made', more: str(d.name) ? [`Its name is “${str(d.name)}”`] : [], icon: 'key' };
    case 'api_key.revoked': return { title: 'A key for your store’s system was turned off', more: str(d.name) ? [`Its name was “${str(d.name)}”`] : [], icon: 'key' };
    case 'readiness.recorded': return { title: STEP[str(d.item)] ?? 'A step of the setup was noted', icon: 'connection' };
    case 'allowlist.added': return { title: 'An address was put on the test list', icon: 'list' };
    case 'allowlist.removed': return { title: 'An address was taken off the test list', icon: 'list' };

    case 'campaign.started': return { title: `${named(about, 'campaign')} was sent${r.people ? ` to ${plural(r.people, 'person', 'people')}` : ''}`, icon: 'emails' };
    case 'journey.version_created': return { title: `${automation} got a new version`, icon: 'automation' };
    case 'journey.version_approved': return { title: `${automation} was approved`, icon: 'automation' };
    case 'journey.version_activated': return { title: `${automation} was turned on`, icon: 'automation' };
    case 'journey.version_deactivated': return { title: `${automation} was turned off`, icon: 'automation' };
    case 'copy_draft.approved': return { title: 'A text from Lucy was accepted', icon: 'text' };
    case 'copy_draft.rejected': return { title: 'A text from Lucy was turned down', icon: 'text' };

    case 'popup.live': return { title: `${popup} went live`, icon: 'popup' };
    case 'popup.planned': return { title: `${popup} was planned${d.at ? ` for ${day(d.at, now)}` : ''}`, icon: 'popup' };
    case 'popup.unplanned': return { title: `${popup} is not planned any more`, icon: 'popup' };
    case 'popup.paused': return { title: `${popup} was paused`, icon: 'popup' };
    case 'popup.archived': return { title: `${popup} was put away`, icon: 'popup' };
    case 'popup.changed': return { title: `${popup} was changed while it is live`, icon: 'popup' };
    case 'push.sent': return { title: `${push} was sent`, icon: 'bell' };
    case 'push.planned': return { title: `${push} was planned${d.at ? ` for ${day(d.at, now)}` : ''}`, icon: 'bell' };
    case 'push.paused': return { title: `${push} was paused`, icon: 'bell' };
    case 'push.resumed': return { title: `${push} goes on`, icon: 'bell' };
    case 'push.canceled': return { title: `${push} was called off`, icon: 'bell' };

    case 'website.added': return { title: `${site} was added`, icon: 'website' };
    case 'website.confirmed': return { title: `${site} was confirmed as yours`, icon: 'website' };
    case 'website.turned_on': return { title: `${site} was turned on`, icon: 'website' };
    case 'website.turned_off': return { title: `${site} was turned off`, icon: 'website' };
    case 'website.live': return { title: `Visitors of ${site} see your pop-ups`, icon: 'website' };
    case 'website.test': return { title: `${site} went back to test mode`, more: ['Visitors see no pop-ups there'], icon: 'website' };
    case 'website.settings_changed': { const [title = 'A setting was changed', ...more] = websiteSettings(d); return { title, more: [...more, site], icon: 'website' }; }

    case 'customers.loaded': case 'customers.load_stopped': {
      const [one, many] = ROWS[str(d.kind)] ?? ['row', 'rows'];
      const rows = plural(num(d.rows), one, many);
      return r.action === 'customers.loaded' ? { title: `A file with ${rows} was added`, icon: 'people' } : { title: `A file stopped after ${rows}`, more: ['What came before that was added'], icon: 'people' };
    }
    case 'customer.exported': return { title: 'The data of one person was downloaded', icon: 'people' };
    case 'customer.erased': return { title: 'The data of one person was deleted', icon: 'people' };
    case 'codes.added': return { title: `${plural(num(d.codes), 'code was', 'codes were')} added${about ? ` to “${about}”` : ''}`, icon: 'list' };
    case 'codes.removed': return { title: `${plural(num(d.codes), 'code was', 'codes were')} taken out${about ? ` of “${about}”` : ''}`, icon: 'list' };

    case 'alerts.turned_on': return { title: `${about ?? 'Somebody'} gets an email when something breaks`, icon: 'person' };
    case 'alerts.turned_off': return { title: `${about ?? 'Somebody'} gets no more emails when something breaks`, icon: 'person' };

    case 'team.invited': return { title: `${about ?? 'Somebody'} was invited${d.role === 'admin' ? ' as an admin' : ''}`, icon: 'person' };
    case 'team.invited_again': return { title: `${about ?? 'Somebody'} got a new invitation`, more: ['The link before it stopped working'], icon: 'person' };
    case 'team.invitation_taken_back': return { title: about ? `The invitation of ${about} was taken back` : 'An invitation was taken back', icon: 'person' };
    case 'team.joined': return { title: `${about ?? 'Somebody'} joined${d.role === 'admin' ? ' as an admin' : ''}`, icon: 'person' };
    case 'team.role_changed': return { title: `${about ?? 'Somebody'} is ${d.role === 'admin' ? 'an admin' : 'a member'} now`, icon: 'person' };
    case 'team.removed': return { title: `${about ?? 'Somebody'} was removed from the team`, icon: 'person' };

    case 'auth.signed_in': return { title: 'Signed in', icon: 'signin' };
    case 'auth.sign_in_failed': return { title: 'A wrong password', more: num(d.attempts) > 1 ? [`For the ${ordinal(num(d.attempts))} time in a row`] : [], icon: 'warn' };
    case 'auth.account_locked': return { title: 'Too many wrong passwords', more: [`Nobody could sign in with this account for ${plural(num(d.minutes), 'minute', 'minutes')}`], icon: 'warn' };
    case 'auth.session_ended_token_reuse': return { title: 'Signed out to be safe', more: ['The same session was used from two places'], icon: 'warn' };
    case 'auth.password_changed': return { title: 'Chose a new password', icon: 'key' };
    default: return null;
  }
}
const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** Something this page does not know yet (a newer server) is still listed, without guessing what it was. */
export function recordWords(r: ShopRecord, now = new Date()): RecordWords {
  const w = say(r, now) ?? { title: 'Something was changed', icon: 'rules' as const };
  return { title: w.title, more: w.more ?? [], icon: w.icon };
}

export const whoWords = ({ kind, name }: ShopRecord['who']): string =>
  (kind === 'you' ? 'You' : kind === 'person' ? name! : kind === 'gone' ? (name ? `${name}, no longer here` : 'Somebody who left') : kind === 'store' ? 'Your store’s system' : 'Messign');
export const clock = (at: string): string => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** One heading for each day, newest first. */
export function byDay(records: ShopRecord[], now = new Date()): Array<{ day: string; records: ShopRecord[] }> {
  const out: Array<{ day: string; records: ShopRecord[] }> = [];
  for (const r of records) {
    const d = dayOf(r.at, now);
    const last = out[out.length - 1];
    if (last?.day === d) last.records.push(r); else out.push({ day: d, records: [r] });
  }
  return out;
}

/** "Last: the monthly limit is 2,500 TL. You, today" */
export function lastWords(r: ShopRecord, now = new Date()): string {
  const d = dayOf(r.at, now);
  return `Last: ${recordWords(r, now).title}. ${whoWords(r.who)}, ${/^\d/.test(d) ? d : d.toLowerCase()}`;
}
