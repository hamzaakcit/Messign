import { withEngageTenant } from '../db.js';
import { readinessOn, type ReadinessProblem } from '../campaigns/campaigns.js';
import { iysSlaReport } from '../iys/report.js';
import { SENDER_DETAILS_COLS, senderDetailsOf, type SenderDetails, type SenderDetailsRow } from '../messaging/senderDetails.js';
import { currentSendMode, emailDomainProven, priceOn, spentThisMonth, type SendMode } from '../messaging/gate.js';
import { verificationOpen } from '../website/audience.js';
import { processWebsiteEnvironment } from '../website/environment.js';
import { websitesLosingVerification } from '../website/verificationAttention.js';
import { getEmailDomain } from './emailDomain.js';

/**
 * Whether emails go out, how the four connections of a shop are doing (LW-06), and the rules every email follows (LW-07): the
 * website, the store, the sending address and İYS; the monthly limit, the quiet hours and how often. Everybody in the shop may read it, so it holds states, dates, the shop's own domains and counts: no keys, no people.
 * Nothing here is a rule of its own. What stops an email is the gate's business (gate.ts); this says what the gate would say.
 */

export type ConnectionState = 'ok' | 'wait' | 'bad' | 'none';
type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];

export interface SiteState {
  id: string; origin: string; state: ConnectionState;
  /** Why it is not `ok`. */
  reason: 'unconfirmed' | 'proof_ended' | 'proof_ending' | 'test_mode' | 'no_visit' | null;
  /** Why the proof could not be renewed (website/verification.ts), and when it ends or ended. */
  proof: { code: string; method: 'dns' | 'file' | null; endsAt: string } | null;
  lastVisitAt: string | null;
}
export interface StateView {
  /** `stopped`: an admin turned sending off after it had been on. `never`: it has not been turned on yet. */
  sending: 'on' | 'stopped' | 'never';
  stopped: { at: string; by: 'you' | 'admin' | 'messign' } | null;
  sendMode: SendMode;
  /** What else keeps emails from going out: the campaigns' own check, without the two switches above. */
  missing: ReadinessProblem[];
  /** Messages that could leave now and are not too old yet. At most WAITING_MAX + 1 are counted. */
  waiting: { email: number; other: number };
  whatsapp: boolean;
  /** Where answers go and who an email is from (LW-08). It stands in every email, so everybody may see it. */
  sender: SenderDetails;
  rules: {
    /** In minor units. `reached`: the next campaign email does not fit any more. `renewsOn`: the first day of the next month, in the shop's time zone. */
    limit: { capMinor: number; spentMinor: number; currency: string; reached: boolean; renewsOn: string } | null;
    /** What one campaign email costs. */
    price: { unitMinor: number; currency: string } | null;
    /** `now`: it is quiet at this moment, so campaigns and reminders wait until `end`. */
    quiet: { start: string; end: string; now: boolean } | null;
    often: { max: number; windowHours: number };
    timezone: string;
  };
  connections: {
    website: { state: ConnectionState; sites: SiteState[] };
    /** `no_order`: baskets arrive but no order does, so nothing would stop a reminder. */
    store: { state: ConnectionState; reason: 'quiet' | 'no_order' | null; lastOrderAt: string | null; lastCartAt: string | null };
    email: {
      state: ConnectionState; domain: string | null;
      /** What a customer sees as the sender. */
      from: string | null; senderName: string | null;
      reason: 'no_account' | 'several_accounts' | 'not_checked' | 'check_old' | 'records_missing' | null;
      checkedAt: string | null;
      /** What the last check of this domain found, as its codes (emailDomain.ts): `found`, or why not. */
      records: { spf: string; dkim: Array<{ selector: string; code: string }>; dmarc: string } | null;
    };
    iys: { state: ConnectionState; lastPullAt: string | null; data: Record<string, unknown> | null };
  };
}

export const WAITING_MAX = 10_000;
/** A store that sent something and then nothing for this long is worth a look. */
export const STORE_QUIET_DAYS = 14;
/** How far back the last order or cart is looked for. */
const STORE_LOOK_DAYS = 90;
const DAY = 24 * 3600_000;
const iso = (d: Date | null | undefined): string | null => d?.toISOString() ?? null;

/** The switch, and who turned it off when. The log is written by the database itself (audit.ts), so it is what happened. */
async function sendingOn(c: Tx, orgId: string, userId: string): Promise<Pick<StateView, 'sending' | 'stopped'>> {
  const on = (await c.query<{ send_enabled: boolean }>('SELECT send_enabled FROM engage.tenant_settings WHERE organization_id = $1', [orgId])).rows[0]?.send_enabled;
  if (on) return { sending: 'on', stopped: null };
  const off = (await c.query<{ occurred_at: Date; actor: string }>(
    `SELECT occurred_at, actor FROM engage.audit_log WHERE organization_id = $1 AND action = 'sending.turned_off' ORDER BY seq DESC LIMIT 1`, [orgId])).rows[0];
  if (!off) return { sending: 'never', stopped: null };
  const by = off.actor === `user:${userId}` ? 'you' : off.actor.startsWith('user:') ? 'admin' : 'messign';
  return { sending: 'stopped', stopped: { at: off.occurred_at.toISOString(), by } };
}

/** The three rules, and how much of the month is used. The sums are the gate's own (gate.ts). */
async function rulesOn(c: Tx, orgId: string, emailConfig: Record<string, unknown> | undefined, now: Date): Promise<StateView['rules']> {
  const s = (await c.query<{ timezone: string; start: string | null; end: string | null; max: number; hours: number; quiet_now: boolean; renews: string }>(
    `SELECT timezone, to_char(quiet_hours_start, 'HH24:MI') AS start, to_char(quiet_hours_end, 'HH24:MI') AS "end", frequency_cap_max AS max, frequency_cap_window_hours AS hours,
            engage.quiet_hours_end($2::timestamptz, timezone, quiet_hours_start, quiet_hours_end) IS NOT NULL AS quiet_now,
            to_char(date_trunc('month', $2::timestamptz AT TIME ZONE timezone) + interval '1 month', 'YYYY-MM-DD') AS renews
       FROM engage.tenant_settings WHERE organization_id = $1`, [orgId, now])).rows[0]!;
  const cap = (await c.query<{ cap: string; currency: string }>(
    `SELECT monthly_cap_minor::text AS cap, currency FROM engage.budget_caps WHERE organization_id = $1 AND channel = 'email'`, [orgId])).rows[0];
  const price = await priceOn(c, orgId, 'email', 'marketing', emailConfig, now);
  const spentMinor = cap ? await spentThisMonth(c, orgId, 'email', cap.currency, s.timezone, now) : 0;
  return {
    limit: cap ? {
      capMinor: Number(cap.cap), spentMinor, currency: cap.currency, renewsOn: s.renews,
      reached: price?.currency === cap.currency && spentMinor + Number(price.unit_cost_minor) > Number(cap.cap),
    } : null,
    price: price ? { unitMinor: Number(price.unit_cost_minor), currency: price.currency } : null,
    quiet: s.start && s.end ? { start: s.start, end: s.end, now: s.quiet_now } : null,
    often: { max: s.max, windowHours: s.hours }, timezone: s.timezone,
  };
}

async function waitingOn(c: Tx, orgId: string): Promise<StateView['waiting']> {
  const m = (await c.query<{ email: number; other: number }>(
    `SELECT count(*) FILTER (WHERE channel = 'email')::int AS email, count(*) FILTER (WHERE channel <> 'email')::int AS other
       FROM (SELECT channel FROM engage.messages WHERE organization_id = $1 AND status = 'queued' AND next_attempt_at <= now() AND expires_at > now() LIMIT $2) w`,
    [orgId, WAITING_MAX + 1])).rows[0]!;
  // A notification that is a day late is not sent any more either (website/pushHandful.ts).
  const push = (await c.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM (SELECT 1 FROM engage.website_push_sends
      WHERE organization_id = $1 AND status = 'queued' AND next_attempt_at BETWEEN now() - interval '24 hours' AND now() LIMIT $2) w`, [orgId, WAITING_MAX + 1])).rows[0]!.n;
  return { email: m.email, other: m.other + push };
}

async function websiteOn(c: Tx, orgId: string, now: Date): Promise<StateView['connections']['website']> {
  const environment = processWebsiteEnvironment();
  if (!environment) return { state: 'none', sites: [] };
  const losing = new Map((await websitesLosingVerification(c, orgId, now)).map((w) => [w.id, w]));
  // A visit that said no to storage is not kept, so this is the last one that said yes.
  const rows = (await c.query<{ id: string; origin: string; status: string; mode: string; expires: Date | null; last_event: Date | null; last_visitor: Date | null }>(
    `SELECT i.id, i.origin, i.status, i.mode, i.verification_expires_at AS expires, e.at AS last_event, v.at AS last_visitor
       FROM engage.website_installations i
       LEFT JOIN LATERAL (SELECT occurred_at AS at FROM engage.website_events
                           WHERE organization_id = i.organization_id AND installation_id = i.id AND occurred_at <= $3 ORDER BY occurred_at DESC LIMIT 1) e ON true
       LEFT JOIN LATERAL (SELECT created_at AS at FROM engage.website_visitors
                           WHERE organization_id = i.organization_id AND installation_id = i.id ORDER BY created_at DESC LIMIT 1) v ON true
      WHERE i.organization_id = $1 AND i.environment = $2 AND i.status <> 'disabled' ORDER BY i.created_at DESC, i.id LIMIT 20`, [orgId, environment, now])).rows;
  const sites = rows.map((r): SiteState => {
    const visits = [r.last_event, r.last_visitor].filter((d): d is Date => d !== null).sort((a, b) => b.getTime() - a.getTime());
    const lost = losing.get(r.id);
    const [state, reason]: [ConnectionState, SiteState['reason']] = r.status !== 'active' ? ['wait', 'unconfirmed']
      : !verificationOpen(r.expires, now) ? ['bad', 'proof_ended']
        : lost ? ['wait', 'proof_ending']
          : r.mode !== 'live' ? ['wait', 'test_mode']
            : visits.length === 0 ? ['wait', 'no_visit'] : ['ok', null];
    return { id: r.id, origin: r.origin, state, reason, proof: lost ? { code: lost.reason, method: lost.method, endsAt: lost.expiresAt } : null, lastVisitAt: iso(visits[0]) };
  });
  const has = (s: ConnectionState): boolean => sites.some((x) => x.state === s);
  return { state: has('bad') ? 'bad' : sites.some((x) => x.reason === 'proof_ending') ? 'wait' : has('ok') ? 'ok' : sites.length ? 'wait' : 'none', sites };
}

/** What the store itself sends. Orders that came with a file say nothing about a connection. */
async function storeOn(c: Tx, orgId: string, now: Date): Promise<StateView['connections']['store']> {
  const last = async (name: string): Promise<Date | null> => (await c.query<{ at: Date }>(
    `SELECT occurred_at AS at FROM engage.events WHERE organization_id = $1 AND name = $2 AND occurred_at > $3 AND occurred_at <= $4
        AND properties->>'source' IS DISTINCT FROM 'import' ORDER BY occurred_at DESC LIMIT 1`,
    [orgId, name, new Date(now.getTime() - STORE_LOOK_DAYS * DAY), now])).rows[0]?.at ?? null;
  const [order, cart] = [await last('order_completed'), await last('cart_updated')];
  const newest = Math.max(order?.getTime() ?? 0, cart?.getTime() ?? 0);
  const reason = !newest ? null : now.getTime() - newest > STORE_QUIET_DAYS * DAY ? 'quiet' : !order ? 'no_order' : null;
  return { state: !newest ? 'none' : reason ? 'wait' : 'ok', reason, lastOrderAt: iso(order), lastCartAt: iso(cart) };
}

async function emailState(orgId: string, sender: { from: string | null; senderName: string | null }, proven: boolean): Promise<StateView['connections']['email']> {
  const { account, accountProblem, lastCheck } = await getEmailDomain(orgId);
  /** A check of another domain says nothing about this one. */
  const check = lastCheck && lastCheck.domain === account?.domain ? lastCheck : null;
  const base = {
    domain: account?.domain ?? null, from: account ? sender.from : null, senderName: sender.senderName, checkedAt: check?.checkedAt ?? null,
    records: check ? { spf: check.spf.code, dkim: check.dkim.map((d) => ({ selector: d.selector, code: d.code })), dmarc: check.dmarc.code } : null,
  };
  if (!account) return accountProblem === 'no_email_account' ? { ...base, state: 'none', reason: 'no_account' } : { ...base, state: 'bad', reason: 'several_accounts' };
  if (!check) return { ...base, state: 'wait', reason: 'not_checked' };
  if (proven) return { ...base, state: 'ok', reason: null };
  if (check.passed) return { ...base, state: 'wait', reason: 'check_old' };
  return { ...base, state: 'bad', reason: 'records_missing' };
}

export async function getState(orgId: string, userId: string, now: Date = new Date()): Promise<StateView> {
  const sendMode = currentSendMode();
  const s = await withEngageTenant(orgId, async (c) => {
    const accounts = (await c.query<{ channel: string; config: Record<string, unknown> }>(`SELECT channel, config FROM engage.channel_accounts WHERE organization_id = $1 AND status = 'active'`, [orgId])).rows;
    const own = (await c.query<{ sender_name: string | null } & SenderDetailsRow>(`SELECT s.sender_name, ${SENDER_DETAILS_COLS} FROM engage.tenant_settings s WHERE s.organization_id = $1`, [orgId])).rows[0];
    const email = accounts.find((a) => a.channel === 'email')?.config;
    return {
      channels: accounts.map((a) => a.channel), from: { from: typeof email?.from_address === 'string' ? email.from_address : null, senderName: own?.sender_name ?? null }, sender: senderDetailsOf(own), ...await sendingOn(c, orgId, userId),
      rules: await rulesOn(c, orgId, email, now),
      missing: (await readinessOn(c, orgId, sendMode)).problems.filter((p) => p.code !== 'tenant_send_disabled' && p.code !== 'send_mode_off'),
      waiting: await waitingOn(c, orgId), proven: await emailDomainProven(c, orgId, now),
      website: await websiteOn(c, orgId, now), store: await storeOn(c, orgId, now),
    };
  });
  const iys = s.channels.includes('iys') ? await iysSlaReport(orgId, now) : null;
  return {
    sending: s.sending, stopped: s.stopped, sendMode, missing: s.missing, waiting: s.waiting, whatsapp: s.channels.includes('whatsapp'), sender: s.sender, rules: s.rules,
    connections: {
      website: s.website, store: s.store, email: await emailState(orgId, s.from, s.proven),
      iys: !iys ? { state: 'none', lastPullAt: null, data: null } : {
        state: iys.health === 'ok' ? 'ok' : iys.health === 'critical' ? 'bad' : 'wait', lastPullAt: iys.pull.lastPullAt,
        data: { pullStatus: iys.pull.status, pullErrorCode: iys.pull.lastErrorCode, late: iys.push.late, atRisk: iys.push.atRisk, breached: iys.push.breached, failed: iys.push.failed, deadlineMissed: iys.push.deadlineMissed },
      },
    },
  };
}
