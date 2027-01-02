import { proofReason } from '../attentionText';
import { count, onDay, plural } from '../people/words';
import type { AttentionItem, ConnectionState, ShopState, SiteState } from '../settingsApi';
import { almostUsed, amount, city, nextMonth } from './rules';

/**
 * How the state of a shop is said (LW-06): one sentence for the whole, a few words for each connection. The server decides what
 * is true (server/src/engage/settings/state.ts); nothing here is a rule.
 */

export type ConnectionId = 'website' | 'store' | 'email' | 'iys';
export const CONNECTIONS: ReadonlyArray<{ id: ConnectionId; name: string }> = [
  { id: 'website', name: 'Your website' }, { id: 'store', name: 'Your store' }, { id: 'email', name: 'Your sending address' }, { id: 'iys', name: 'İYS' },
];

export interface Sentence {
  tone: 'good' | 'calm' | 'red';
  title: string;
  text: string;
  /** What is still missing, one per line. */
  list?: string[];
  action?: { label: string; do: 'let-go' | 'turn-on' | 'rules' | 'limit' | 'reply' | 'company' | ConnectionId };
}

export const ADDRESS_ITEM = 'email_domain_authenticated';
export const site = (origin: string): string => origin.replace(/^https?:\/\//, '');
const clock = (at: string): string => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** "today", "yesterday", "14 March". */
const plainDay = (at: string, now: Date): string => onDay(at, now).replace(/^on /, '');
/** Short, for a tile: "08:38" today, "yesterday", "14 March". */
export function when(at: string, now = new Date()): string {
  const day = plainDay(at, now);
  return day === 'today' ? clock(at) : day;
}
/** In a sentence: "today at 08:10", "yesterday at 14:20", "on 14 March at 09:00". */
export const moment = (at: string, now = new Date()): string => `${onDay(at, now)} at ${clock(at)}`;

const MISSING: Record<string, string> = {
  no_email_account: 'Your sending address is not connected.',
  email_account_ambiguous: 'Two sending addresses are active. Only one can be.',
  no_rate_card: 'The price of an email is not set.',
  no_budget_cap: 'Your monthly limit is not set.',
  currency_mismatch: 'Your monthly limit and the price of an email are in different currencies.',
  no_company: 'Your company details are not at the bottom of your emails.',
  no_reply_address: 'Nobody has chosen where answers go.',
  public_links_missing: 'The unsubscribe links are not ready. Your Messign contact does this.',
};
const ITEMS: Record<string, string> = {
  dpa_signed: 'The agreement about your customers’ data is not signed.',
  [ADDRESS_ITEM]: 'The records of your sending address are not confirmed.',
};
/** What keeps emails from going out, in plain words. */
export function missingWords(s: Pick<ShopState, 'missing' | 'sendMode'>): string[] {
  return s.missing.flatMap((p) => {
    if (p.code === 'account_mode_mismatch') return [s.sendMode === 'live' ? 'Your sending address is still set up for tests. Your Messign contact changes this.' : 'Your sending address is set up for real emails, but Messign is in test mode here.'];
    if (p.code === 'readiness_missing' && p.items) return p.items.map((i) => ITEMS[i] ?? p.message);
    return [MISSING[p.code] ?? p.message];
  });
}

/** The first thing somebody in the shop can do about it: the limit is a choice, the address needs their domain, the rest is on the page behind. */
function helps(s: ShopState): Sentence['action'] {
  const codes = s.missing.map((p) => p.code);
  if (codes.includes('no_budget_cap')) return { label: 'Set the limit', do: 'limit' };
  if (codes.includes('currency_mismatch')) return { label: 'Set the limit again', do: 'limit' };
  if (codes.includes('no_rate_card')) return { label: 'Set the price', do: 'rules' };
  if (codes.includes('no_company')) return { label: 'Add your company', do: 'company' };
  if (codes.includes('no_reply_address')) return { label: 'Choose where answers go', do: 'reply' };
  if (codes.some((c) => c === 'no_email_account' || c === 'email_account_ambiguous') || s.missing.some((p) => p.items?.includes(ADDRESS_ITEM))) return { label: 'Show the address', do: 'email' };
  return { label: 'Open more settings', do: 'rules' };
}

/** Live emails wait for nothing but the records of the address (ADR-065). */
const waitsForRecords = (s: ShopState): boolean => s.sending === 'on' && s.sendMode === 'live' && s.missing.length === 1
  && s.missing[0]!.code === 'readiness_missing' && s.missing[0]!.items?.length === 1 && s.missing[0]!.items[0] === ADDRESS_ITEM;

const WHO = { you: 'You stopped all emails', admin: 'An admin stopped all emails', messign: 'Messign stopped all emails' } as const;
const waitingWords = (n: number): string => (n > 10_000 ? 'More than 10,000 emails wait' : `${plural(n, 'email waits', 'emails wait')}`);

/** Why nothing goes out although it was on: also said on the first page and on Campaigns. Null when emails go out or were never turned on. */
export function holdOf(s: ShopState, now = new Date()): Sentence | null {
  if (s.sending === 'stopped') {
    const { email } = s.waiting;
    return {
      tone: 'red', title: s.stopped ? WHO[s.stopped.by] : 'All emails are stopped',
      text: `${s.stopped ? `That was ${moment(s.stopped.at, now)}. ` : ''}${email ? `${waitingWords(email)}.` : 'No email goes out, not even a reminder.'} Your pop-ups keep working.`,
      action: { label: 'Let emails go out again', do: 'let-go' },
    };
  }
  if (waitsForRecords(s)) {
    const gone = s.connections.email.reason === 'records_missing';
    const n = badRecords(s.connections.email.records).length;
    return {
      tone: 'red', title: 'Your emails are on hold',
      text: `${gone ? (n > 1 ? `${n} records of your sending address are missing.` : 'A record of your sending address is missing.') : 'The records of your sending address have to be checked again.'}${s.waiting.email ? ` ${waitingWords(s.waiting.email)}.` : ''} Your pop-ups keep working.`,
      action: { label: !gone ? 'Check them now' : n > 1 ? 'Show the missing records' : 'Show the missing record', do: 'email' },
    };
  }
  if (s.sending === 'on' && s.sendMode !== 'off' && s.missing.length) {
    return { tone: 'red', title: 'Your emails cannot go out', text: 'This is missing:', list: missingWords(s), action: helps(s) };
  }
  const { limit } = s.rules;
  if (s.sending === 'on' && s.sendMode !== 'off' && limit?.reached) {
    return {
      tone: 'red', title: 'Your monthly limit is reached',
      text: `${amount(limit.spentMinor, limit.currency)} of ${amount(limit.capMinor, limit.currency)} are used. No email goes out until ${nextMonth(limit)}, and what is due before then is not sent later. Your pop-ups keep working.`,
      action: { label: 'Raise the limit', do: 'limit' },
    };
  }
  return null;
}

/** Not a problem, but somebody who sends something now would wonder: it goes out when the night is over. Null by day. */
export function quietNow(s: ShopState, here = Intl.DateTimeFormat().resolvedOptions().timeZone): string | null {
  const { quiet, timezone } = s.rules;
  if (!quiet?.now || s.sending !== 'on' || s.sendMode === 'off' || holdOf(s)) return null;
  return `It is quiet until ${quiet.end}${timezone === here ? '' : `, ${city(timezone)} time`}. Campaigns and reminders go out then.`;
}

/** Of the three a shop connects itself. İYS comes with Messign. */
function connected(s: ShopState): Record<'website' | 'store' | 'email', boolean> {
  const { website, store, email } = s.connections;
  return {
    website: website.sites.some((w) => w.reason !== 'unconfirmed'),
    store: store.state !== 'none',
    email: email.state === 'ok' || email.reason === 'check_old' || email.reason === 'records_missing',
  };
}

/** Works today, but somebody should look. The first one is said, the tile shows each. */
function look(s: ShopState, now: Date): { text: string; what: ConnectionId | 'limit' } | null {
  const { website, store, iys } = s.connections;
  const { limit } = s.rules;
  const ending = website.sites.find((w) => w.reason === 'proof_ending');
  if (ending) return { text: `The proof that ${site(ending.origin)} is yours ends ${onDay(ending.proof!.endsAt, now)}. Then your pop-ups stop.`, what: 'website' };
  if (almostUsed(limit)) return { text: `${amount(limit.spentMinor, limit.currency)} of ${amount(limit.capMinor, limit.currency)} are used this month. At the limit no more emails go out until ${nextMonth(limit)}.`, what: 'limit' };
  if (iys.state === 'wait') return { text: `İYS: ${tileText('iys', s, now).toLowerCase()}.`, what: 'iys' };
  if (store.reason === 'no_order') return { text: 'Your store tells me about baskets, but not about orders. A reminder could reach somebody who already bought.', what: 'store' };
  if (store.reason === 'quiet') return { text: `Your store has sent nothing since ${lastFromStore(store, now).at}.`, what: 'store' };
  if (website.state === 'wait' && website.sites.some((w) => w.reason === 'test_mode')) return { text: 'Your website is still in test mode, so visitors see no pop-ups.', what: 'website' };
  return null;
}

const NUMBER = ['Nothing', 'One', 'Two', 'Three'];
const NOT_YET = { website: 'your website', store: 'your store', email: 'your sending address' };
/** "Your website and your store are not connected yet." */
function notYet(has: Record<'website' | 'store' | 'email', boolean>): string {
  const names = (['website', 'store', 'email'] as const).filter((k) => !has[k]).map((k) => NOT_YET[k]);
  const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are` : `${names[0]} is`;
  return `${all[0]!.toUpperCase()}${all.slice(1)} not connected yet.`;
}

/** `critical`: how many other things need an admin, listed under the sentence. `byEmail`: this person also gets an email when something breaks. */
export function sentenceOf(s: ShopState, critical = 0, now = new Date(), byEmail = false): Sentence {
  const hold = holdOf(s, now);
  if (hold) return hold;
  const { website, iys } = s.connections;
  const lost = website.sites.find((w) => w.reason === 'proof_ended');
  if (lost) return { tone: 'red', title: 'Your pop-ups are not shown', text: `I can no longer see the proof that ${site(lost.origin)} is yours. Emails are not affected.`, action: { label: 'Show me what to do', do: 'website' } };
  if (iys.state === 'bad') return { tone: 'red', title: 'İYS needs a look', text: `${tileText('iys', s, now)}.`, action: { label: 'Show me', do: 'iys' } };
  if (critical) return { tone: 'red', title: critical === 1 ? 'One thing needs you' : `${count(critical)} things need you`, text: 'You find it right below, with what to do.' };

  const has = connected(s);
  const n = Object.values(has).filter(Boolean).length;
  const later = 'That is fine. Start with the one you need. No email goes out yet.';
  if (s.sending !== 'on') {
    if (n === 0) return { tone: 'calm', title: 'Nothing is connected yet', text: later };
    if (s.sendMode !== 'off' && !s.missing.length) return { tone: 'calm', title: 'Your emails are ready', text: 'Nothing goes out until you turn them on.', action: { label: 'Turn emails on', do: 'turn-on' } };
    if (n < 3) return { tone: 'calm', title: `${NUMBER[n]} of three ${n === 1 ? 'is' : 'are'} connected`, text: later };
  }
  if (s.sendMode === 'off') return { tone: 'calm', title: 'Emails do not go out yet', text: 'Messign has not turned on sending here. You can prepare everything until then.' };
  if (s.sending !== 'on') return { tone: 'calm', title: 'Emails are not turned on yet', text: 'This is still missing:', list: missingWords(s), action: helps(s) };
  if (s.sendMode === 'sandbox') return { tone: 'calm', title: 'Messign is in test mode', text: 'Emails go only to the addresses on your test list.' };
  const see = look(s, now);
  if (see) return { tone: 'calm', title: 'Your emails go out', text: see.text, action: { label: 'Show me', do: see.what } };
  if (n < 3) return { tone: 'good', title: 'Your emails go out', text: `${notYet(has)} That is fine.` };
  return { tone: 'good', title: 'Everything works', text: `I check this all day. If something breaks, I tell you here${byEmail ? ' and by email' : ''}.` };
}

/** With more than one website the one that needs somebody speaks, then the one that works. */
export const mainSite = (sites: SiteState[]): SiteState | undefined =>
  sites.find((w) => w.state === 'bad') ?? sites.find((w) => w.reason === 'proof_ending') ?? sites.find((w) => w.state === 'ok') ?? sites[0];

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
function lastFromStore({ lastOrderAt, lastCartAt }: ShopState['connections']['store'], now: Date): { what: 'order' | 'basket'; at: string } {
  const order = lastOrderAt !== null && (lastCartAt === null || lastOrderAt >= lastCartAt);
  return { what: order ? 'order' : 'basket', at: when((order ? lastOrderAt : lastCartAt)!, now) };
}

export function tileText(id: ConnectionId, s: ShopState, now = new Date()): string {
  const c = s.connections;
  if (id === 'website') {
    const w = mainSite(c.website.sites);
    if (!w) return 'Not connected yet';
    switch (w.reason) {
      case 'unconfirmed': return 'Not finished yet';
      case 'test_mode': return 'In test, visitors see nothing';
      case 'no_visit': return 'Waiting for the first visit';
      case 'proof_ended': return 'The proof is gone';
      case 'proof_ending': return `The proof ends ${onDay(w.proof!.endsAt, now)}`;
      default: return `Last visit ${when(w.lastVisitAt!, now)}`;
    }
  }
  if (id === 'store') {
    if (c.store.state === 'none') return 'Not connected yet';
    if (c.store.reason === 'no_order') return 'Baskets arrive, no order yet';
    const { what, at } = lastFromStore(c.store, now);
    return c.store.reason === 'quiet' ? `Nothing since ${at}` : `Last ${what} ${at}`;
  }
  if (id === 'email') {
    const { reason, checkedAt, records } = c.email;
    switch (reason) {
      case 'no_account': return 'Not connected yet';
      case 'several_accounts': return 'Two are active';
      case 'not_checked': return 'Not checked yet';
      case 'check_old': return 'Has to be checked again';
      case 'records_missing': { const n = badRecords(records).length; return n > 1 ? `${n} records are missing` : 'A record is missing'; }
      default: return `Checked ${when(checkedAt!, now)}`;
    }
  }
  const d = c.iys.data;
  if (c.iys.state === 'none' || !d) return 'Not connected yet';
  if (c.iys.state === 'ok') return 'Everything is reported';
  if (d.pullStatus === 'critical') return 'No answer for days';
  if (num(d.breached) + num(d.deadlineMissed) > 0) return 'Some reports were too late';
  if (num(d.failed) > 0) return 'Some reports were refused';
  if (num(d.late) + num(d.atRisk) > 0) return 'Some reports are late';
  return d.pullStatus === 'never' ? 'Waiting for the first answer' : 'No answer for a while';
}

export const stateOf = (id: ConnectionId, s: ShopState): ConnectionState => s.connections[id].state;

// ---------------------------------------------------------------------------------------------------- the records of the address

type Records = NonNullable<ShopState['connections']['email']['records']>;
export interface RecordLine { id: 'spf' | 'dkim' | 'dmarc'; plain: string; tech: string; ok: boolean; problem: string | null; add: Array<{ type: string; name: string; value: string }> }

const FROM_CONTACT = 'Your Messign contact has the exact value';
const PROBLEM: Record<string, string> = {
  spf_missing: 'I cannot find this record.', spf_multiple: 'There are two of them. Inboxes then trust neither: keep one.',
  dkim_missing: 'I cannot find this record.', dkim_selectors_not_set: 'I do not know the name of this record yet. Enter it below.',
  dmarc_missing: 'I cannot find this record.', dmarc_multiple: 'There are two of them. Keep one.', dmarc_invalid: 'The record is there, but it does not say what to do (p=).',
  lookup_failed: 'I could not reach your domain service just now. Check again in a few minutes.',
};

/** What inboxes look for, in the order of the approved design, and what to add where something is missing. */
export function recordLines(domain: string, r: Records): RecordLine[] {
  const lacks = (code: string): boolean => code.endsWith('_missing') || code === 'dmarc_invalid';
  const badDkim = r.dkim.filter((d) => d.code !== 'found');
  const dkim = r.dkim.length === 0 ? 'dkim_selectors_not_set' : badDkim[0]?.code ?? 'found';
  const line = (id: RecordLine['id'], plain: string, code: string, add: RecordLine['add']): RecordLine =>
    ({ id, plain, tech: id.toUpperCase(), ok: code === 'found', problem: code === 'found' ? null : PROBLEM[code] ?? 'This record is not right.', add });
  return [
    line('spf', 'This address may send in your name', r.spf, lacks(r.spf) ? [{ type: 'TXT', name: domain, value: FROM_CONTACT }] : []),
    line('dkim', 'Every email carries your signature', dkim, badDkim.filter((d) => lacks(d.code)).map((d) => ({ type: 'CNAME', name: `${d.selector}._domainkey.${domain}`, value: FROM_CONTACT }))),
    line('dmarc', 'Inboxes know what to do with fakes', r.dmarc, lacks(r.dmarc) ? [{ type: 'TXT', name: `_dmarc.${domain}`, value: 'v=DMARC1; p=none' }] : []),
  ];
}
const badRecords = (r: Records | null): string[] => (r ? recordLines('x', r).filter((l) => !l.ok).map((l) => l.id) : []);

/** For the person who looks after the domain: everything they need, without a login. */
export function recordsNote(domain: string, lines: RecordLine[]): string {
  const add = lines.flatMap((l) => l.add);
  const other = lines.filter((l) => !l.ok && !l.add.length);
  return [
    'Hi,', '', `our emails are sent from ${domain}. For inboxes to trust them, these records are needed where the domain is managed:`, '',
    ...add.map((a) => `Type: ${a.type}\nName: ${a.name}\nValue: ${a.value}\n`),
    ...other.map((l) => `${l.tech}: ${l.problem}\n`),
    'Please do not remove them afterwards. It can take up to a day until they are visible.', '', 'Thank you!',
  ].join('\n');
}

export const STORE_NOTE = [
  'Hi,', '', 'we use Messign to write to our customers. Can you connect our store to it? Messign needs two messages from the store’s server:', '',
  '1. When somebody changes their basket (cart_updated)', '2. When somebody orders (order_completed)', '',
  'Our Messign contact sends you the instructions and the key. The key belongs on the server, never in a web page.', '', 'Thank you!',
].join('\n');

/** Why a website does not work yet, and what helps. */
export function siteHelp(w: SiteState, now = new Date()): string | null {
  switch (w.reason) {
    case 'unconfirmed': return 'I do not know yet that this website is yours, or it is not turned on. The setup shows the next step.';
    case 'test_mode': return 'Only your own test browsers see pop-ups. Turn on live mode in the setup when you are ready.';
    case 'no_visit': return 'The website is on. As soon as somebody visits and agrees to being counted, you see it here.';
    case 'proof_ending': case 'proof_ended': {
      const { code, method, endsAt } = w.proof ?? { code: 'no_proof', method: null, endsAt: '' };
      const until = w.reason === 'proof_ended' ? 'Visitors see no pop-ups until this is solved.' : `It counts until ${plainDay(endsAt, now)}. After that visitors see no pop-ups.`;
      if (code === 'no_proof' || code === 'not_checked') return `I cannot renew the proof that this website is yours. ${until} Get a new code in the setup.`;
      return `I cannot renew the proof that this website is yours, because ${proofReason(code)}. ${until} Put the ${method === 'file' ? 'file' : 'record'} back as it was, or get a new code in the setup.`;
    }
    default: return null;
  }
}

/** İYS in numbers, only what is not as it should be. */
export function iysHelp(d: Record<string, unknown> | null): string[] {
  if (!d) return [];
  const out: string[] = [];
  if (d.pullStatus === 'never') out.push('I have not heard from İYS yet. The first answer comes within the hour.');
  if (d.pullStatus === 'stale') out.push('İYS has not answered for a few hours. I keep trying.');
  if (d.pullStatus === 'critical') out.push('İYS has not answered for days, so I may not know about everybody who said no there. İYS keeps answers for only seven days: tell your Messign contact.');
  const late = num(d.breached) + num(d.deadlineMissed);
  if (late) out.push(`${plural(late, 'unsubscribe', 'unsubscribes')} did not reach İYS within three working days.`);
  if (num(d.atRisk)) out.push(`${plural(num(d.atRisk), 'unsubscribe is', 'unsubscribes are')} close to the limit of three working days.`);
  if (num(d.late)) out.push(`${plural(num(d.late), 'unsubscribe has', 'unsubscribes have')} waited for more than a day.`);
  if (num(d.failed)) out.push(`İYS refused ${plural(num(d.failed), 'report', 'reports')}.`);
  return out;
}

/** What a tile or the sentence already says is not said again in the list below it. */
const ON_A_TILE = ['email_domain_lost', 'iys_sync', 'website_verification_lapsing', 'limit_near', 'limit_reached'];
export const otherAttention = (items: AttentionItem[]): AttentionItem[] => items.filter((i) => !ON_A_TILE.includes(i.code));
