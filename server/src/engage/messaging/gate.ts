import { dailyRecipientLimit, isTemplateName } from '../whatsapp/format.js';
import { accountLineage } from '../whatsapp/lineage.js';
import { effectiveCategory, getTemplateStatusOn, isSendableStatus, mappingProblems } from '../whatsapp/templateStatus.js';
import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import type { Channel } from '../credentials.js';
import { isErasedOn } from '../erasedIdentifiers.js';
import type { JourneyDefinition } from '../journeys/definition.js';
import { exitEventOn, type ExitSubject } from '../journeys/exitEvents.js';
import { describeError, logError } from '../log.js';
import { sanitizeDisplayName } from './sesAdapter.js';
import { saysWhoSentIt } from './senderDetails.js';

/**
 * The send gate (WP-11, ADR-004). `evaluateGate` is the only writer of engage.send_decisions (a test enforces it),
 * and engage.claim_message refuses to start a send without a recent ALLOW decision, so no path reaches an adapter
 * without passing here. Every rule is evaluated and every failure is recorded; the first failure is the decision code.
 *
 * Rule order (ADR-004 item 4, plus expiry and the sandbox allow-list):
 *   SEND_MODE off -> hold (no row)           tenant send_enabled false -> hold (no row)
 *   live email whose DNS records are gone (and nothing else is missing) -> hold (no row): it waits until they are back (ADR-065)
 *   the automation it belongs to is over or was stopped (ADR-066) -> expiry -> account active and mode-compatible -> readiness (live only)
 *   -> a campaign email says who sent it and how to reach them (live only, ADR-067) -> recipient -> allow-list (sandbox only)
 *   -> suppression -> consent (marketing) -> quiet hours (marketing, defers) -> frequency cap (marketing)
 *   -> rate card + monthly budget -> content checks -> WhatsApp template (approved at Meta, category, mapping; WP-40a)
 *   -> WhatsApp account pacing (distinct recipients in 24 hours, defers; WP-40a)
 * Fails closed: an exception records a `gate_error` denial, and if even that cannot be written, the message is held.
 * Web push has no message row and goes through `webPushHold` (below) instead.
 */

export type SendMode = 'off' | 'sandbox' | 'live';
export function currentSendMode(env: NodeJS.ProcessEnv = process.env): SendMode {
  const v = env.SEND_MODE;
  return v === 'sandbox' || v === 'live' ? v : 'off';
}

/** Legal readiness items a tenant must have recorded before a live send on a channel (ADR-004 item 2). */
export const REQUIRED_READINESS: Record<Channel, readonly string[]> = {
  email: ['dpa_signed', 'email_domain_authenticated'],
  sms: ['dpa_signed', 'btk_sender_id', 'iys_brand_code'],
  whatsapp: ['dpa_signed', 'waba_verified'],
};

/**
 * The readiness item the email domain check (WP-39) sets, and how old a passing check may be in live mode. Other items
 * are what the tenant states and do not expire; this one reflects DNS, so a pass that nobody has renewed is not enough.
 */
export const EMAIL_DOMAIN_ITEM = 'email_domain_authenticated';
export const EMAIL_DOMAIN_CHECK_MAX_AGE_DAYS = 30;

const CHANNEL_IDENTIFIER: Record<Channel, 'email' | 'phone'> = { email: 'email', sms: 'phone', whatsapp: 'phone' };

/** Case-sensitive, whitespace-collapsed, so only the characters a reader would see decide a match. */
const comparable = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * One sender identity (ADR-019): the From display name an email goes out with must be the name its text is signed with.
 * True only when both names are set and differ. No sender name in Settings, or no display name on the account, is not a
 * mismatch: the message then carries no name at all, and a placeholder cannot be filled without the Settings name.
 */
export function senderIdentityMismatch(fromName: unknown, senderName: string | null): boolean {
  if (senderName === null) return false;
  const shown = sanitizeDisplayName(fromName);
  if (!shown) return false;
  return comparable(shown) !== comparable(sanitizeDisplayName(senderName));
}

export interface GateReason {
  rule: string;
  code: string;
  [k: string]: string | number | string[];
}

export type GateResult =
  | { kind: 'hold'; code: 'send_mode_off' | 'tenant_send_disabled' | 'email_domain_missing' | 'gate_unavailable' }
  | { kind: 'allow'; decisionId: string; recipient: string }
  | { kind: 'defer'; decisionId: string; code: DeferCode; retryAt: Date }
  | { kind: 'deny'; decisionId: string; code: string; reasons: GateReason[] };

/** Rules that only delay a message: when every failing rule is one of these, the message waits instead of being blocked. */
export type DeferCode = 'quiet_hours' | 'account_pacing';
const DEFERRING_RULES = new Set(['quiet_hours', 'pacing']);

export interface GateOptions {
  /** Evaluate as of this instant (tests). Defaults to the database clock. */
  now?: Date;
}

/** Content rules. Codes only. These are checks for an obvious omission, not a statement that a message is lawful. */
export function checkContent(channel: Channel, purpose: 'marketing' | 'transactional', content: Record<string, unknown>, accountConfig: Record<string, unknown>): string[] {
  const codes: string[] = [];
  const str = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : null);
  // A templated message whose render failed (WP-14): denied with the render's own reason, never sent blank.
  const renderError = content.render_error as { code?: unknown } | undefined;
  if (renderError && typeof renderError === 'object') {
    const code = typeof renderError.code === 'string' && /^[a-z_]{1,40}$/.test(renderError.code) ? renderError.code : 'failed';
    return [`render_${code}`];
  }
  if (channel === 'email') {
    if (!str(content.subject)) codes.push('content_missing_subject');
    const body = `${str(content.html) ?? ''}\n${str(content.text) ?? ''}`;
    if (!str(content.html) && !str(content.text)) codes.push('content_missing_body');
    if (purpose === 'marketing') {
      const url = str(content.unsubscribe_url);
      if (!url || !/^https:\/\/\S+$/.test(url) || !body.includes(url)) codes.push('content_no_unsubscribe');
      // The RFC 8058 target that goes into the List-Unsubscribe header (WP-13): mailbox providers ask bulk senders for it.
      const oneClick = str(content.unsubscribe_one_click_url);
      if (!oneClick || !/^https:\/\/\S+$/.test(oneClick)) codes.push('content_no_one_click_unsubscribe');
    }
  } else if (channel === 'sms') {
    const text = str(content.text);
    if (!text) codes.push('content_missing_body');
    const sender = str(content.sender_id) ?? str(accountConfig.sender_id);
    if (!sender || !/^[A-Za-z0-9 .-]{3,11}$/.test(sender)) codes.push('sender_id_invalid');
    if (purpose === 'marketing' && text) {
      const folded = text.toLocaleLowerCase('tr').replace(/ı/g, 'i');
      if (!/(^|[^a-z0-9])(iptal|stop)([^a-z0-9]|$)/.test(folded)) codes.push('content_no_opt_out');
    }
  } else if (channel === 'whatsapp') {
    if (purpose === 'marketing' && !str(content.template)) codes.push('content_no_template');
    if (!str(content.template) && !str(content.text)) codes.push('content_missing_body');
    // A template is named the way WhatsApp Manager names it (lower-case letters, digits, underscores); anything else cannot exist.
    if (content.template !== undefined && str(content.template) && !isTemplateName(content.template)) codes.push('content_template_invalid');
  }
  return codes;
}

/** Is there a check of the email domain that passed and still counts? Only live sending asks. */
export async function emailDomainProven(c: PoolClient, orgId: string, now: Date | string): Promise<boolean> {
  return (await c.query(
    `SELECT 1 FROM engage.tenant_readiness WHERE organization_id = $1 AND channel = 'email' AND item = $2 AND recorded_at > $4::timestamptz - make_interval(days => $3)`,
    [orgId, EMAIL_DOMAIN_ITEM, EMAIL_DOMAIN_CHECK_MAX_AGE_DAYS, now])).rows.length > 0;
}

/** When the tenant's month began, for `$at` and `$zone`. The monthly limit counts from here, and so does what Settings shows. */
const monthStart = (at: string, zone: string): string => `date_trunc('month', ${at}::timestamptz AT TIME ZONE ${zone}) AT TIME ZONE ${zone}`;

/** What the gate has allowed this month on a channel, in minor units. */
export async function spentThisMonth(c: PoolClient, orgId: string, channel: Channel, currency: string, timezone: string, now: Date | string): Promise<number> {
  return Number((await c.query<{ s: string }>(
    `SELECT COALESCE(sum(amount_minor), 0)::text AS s FROM engage.spend_buckets
      WHERE organization_id = $1 AND channel = $2 AND currency = $3 AND bucket >= ${monthStart('$4', '$5')}`, [orgId, channel, currency, now, timezone])).rows[0]!.s);
}

interface PriceRow { id: string; unit_cost_minor: string; currency: string }
/** The price in effect: the newest rate whose date has come. */
export async function priceOn(c: PoolClient, orgId: string, channel: Channel, category: 'marketing' | 'transactional', accountConfig: Record<string, unknown> | undefined, now: Date | string): Promise<PriceRow | undefined> {
  const route = typeof accountConfig?.route === 'string' && /^[a-z0-9_]{1,32}$/.test(accountConfig.route) ? accountConfig.route : 'default';
  return (await c.query<PriceRow>(
    `SELECT id, unit_cost_minor::text, currency FROM engage.rate_cards
      WHERE organization_id = $1 AND channel = $2 AND category = $3 AND route = $4 AND effective_from <= $5::timestamptz
      ORDER BY effective_from DESC, created_at DESC LIMIT 1`, [orgId, channel, category, route, now])).rows[0];
}

/** The automation a message belongs to. Null for a message that was made on its own. */
interface FromJourney extends ExitSubject { exit_when: JourneyDefinition['exit_when'] | null; running: boolean }
/**
 * A message can wait for hours: for the end of the night, for an admin, for a DNS record. Meanwhile the customer may have ordered,
 * or the shop may have stopped the automation. Pushes that wait are taken back in both cases (ADR-059); this does it for the rest.
 */
async function journeyOver(c: PoolClient, orgId: string, j: FromJourney | null): Promise<GateReason | null> {
  if (!j) return null;
  if (!j.running) return { rule: 'journey', code: 'journey_stopped' };
  const event = await exitEventOn(c, orgId, j, j.exit_when);
  return event ? { rule: 'journey', code: 'no_longer_needed', event } : null;
}

interface MessageRow {
  from_journey: FromJourney | null;
  id: string; profile_id: string; channel: Channel; purpose: 'marketing' | 'transactional'; channel_account_id: string;
  content: Record<string, unknown>; status: string; expired: boolean; expires_at: Date; gate_allowed_at: Date | null;
  cost_estimate_minor: string | null; currency: string | null; rate_card_id: string | null;
}

async function recordDecision(c: PoolClient, orgId: string, messageId: string, d: {
  decision: 'allow' | 'deny' | 'defer'; code: string; reasons: GateReason[]; mode: 'sandbox' | 'live';
  cost?: string | null; currency?: string | null; rateCardId?: string | null; retryAt?: Date | null;
}): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.send_decisions (organization_id, message_id, decision, code, reasons, send_mode, cost_estimate_minor, currency, rate_card_id, retry_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10) RETURNING id`,
    [orgId, messageId, d.decision, d.code, JSON.stringify(d.reasons), d.mode, d.cost ?? null, d.currency ?? null, d.rateCardId ?? null, d.retryAt ?? null]);
  return String(r.rows[0]!.id);
}

export type WebPushHold = 'send_mode_off' | 'send_mode_sandbox' | 'tenant_send_disabled';

export const WEB_PUSH_HOLD_MESSAGE: Record<WebPushHold, string> = {
  send_mode_off: 'Sending is switched off on this server (SEND_MODE).',
  send_mode_sandbox: 'This server is in sandbox mode: push campaigns are not delivered to visitors.',
  tenant_send_disabled: 'Sending is off for your shop. An admin can turn it on in Settings.',
};

/**
 * The gate's two switches for web push. A push goes to a website visitor, not a CRM profile, so it has no engage.messages
 * row for evaluateGate to judge; both push paths ask here instead (website/pushDispatch.ts, website/pushTestSend.ts).
 * Sandbox: push has no test account, mock adapter or allow-list, so a campaign waits for live. A test send goes to the
 * one subscription an admin picked, which stands in for the allow-list.
 */
export async function webPushHold(c: PoolClient, orgId: string, kind: 'campaign' | 'test'): Promise<WebPushHold | null> {
  const mode = currentSendMode();
  if (mode === 'off') return 'send_mode_off';
  if (mode === 'sandbox' && kind === 'campaign') return 'send_mode_sandbox';
  const s = (await c.query<{ send_enabled: boolean }>(
    `SELECT send_enabled FROM engage.tenant_settings WHERE organization_id = $1`, [orgId])).rows[0];
  return s?.send_enabled ? null : 'tenant_send_disabled';
}

export async function evaluateGate(orgId: string, messageId: string, opts: GateOptions = {}): Promise<GateResult> {
  const mode = currentSendMode();
  if (mode === 'off') return { kind: 'hold', code: 'send_mode_off' };
  try {
    return await withEngageTenant(orgId, (c) => evaluateIn(c, orgId, messageId, mode, opts));
  } catch (err) {
    logError('send gate error, denying', { messageId, error: describeError(err) });
    try {
      const id = await withEngageTenant(orgId, (c) => recordDecision(c, orgId, messageId, {
        decision: 'deny', code: 'gate_error', reasons: [{ rule: 'gate', code: 'gate_error' }], mode }));
      return { kind: 'deny', decisionId: id, code: 'gate_error', reasons: [{ rule: 'gate', code: 'gate_error' }] };
    } catch {
      return { kind: 'hold', code: 'gate_unavailable' };
    }
  }
}

async function evaluateIn(c: PoolClient, orgId: string, messageId: string, mode: 'sandbox' | 'live', opts: GateOptions): Promise<GateResult> {
  const now = (opts.now ?? (await c.query<{ now: Date }>('SELECT now() AS now')).rows[0]!.now).toISOString();
  const settings = (await c.query<{ send_enabled: boolean; sender_name: string | null; timezone: string; quiet_hours_start: string | null; quiet_hours_end: string | null; frequency_cap_max: number; frequency_cap_window_hours: number }>(
    `SELECT send_enabled, sender_name, timezone, quiet_hours_start::text, quiet_hours_end::text, frequency_cap_max, frequency_cap_window_hours
       FROM engage.tenant_settings WHERE organization_id = $1`, [orgId])).rows[0];
  if (!settings?.send_enabled) return { kind: 'hold', code: 'tenant_send_disabled' };

  const m = (await c.query<MessageRow>(
    `SELECT m.id, m.profile_id, m.channel, m.purpose, m.channel_account_id, m.content, m.status, m.expires_at <= $3::timestamptz AS expired, m.expires_at,
            m.gate_allowed_at, m.cost_estimate_minor::text, m.currency, m.rate_card_id,
            (SELECT jsonb_build_object('profile_id', e.profile_id, 'trigger_kind', e.trigger_kind, 'trigger_key', e.trigger_key, 'entered_at', e.entered_at,
                      'payload', e.payload, 'attributes', p.attributes, 'exit_when', v.definition->'exit_when',
                      'running', EXISTS (SELECT 1 FROM engage.journey_versions a WHERE a.organization_id = e.organization_id AND a.journey_id = e.journey_id
                                            AND a.activated_at IS NOT NULL AND a.deactivated_at IS NULL))
               FROM engage.enrollment_steps s
               JOIN engage.enrollments e ON e.organization_id = s.organization_id AND e.id = s.enrollment_id
               JOIN engage.journey_versions v ON v.organization_id = e.organization_id AND v.id = e.journey_version_id
               JOIN engage.profiles p ON p.organization_id = e.organization_id AND p.id = e.profile_id
              WHERE s.organization_id = m.organization_id AND s.message_id = m.id) AS from_journey
       FROM engage.messages m WHERE m.organization_id = $1 AND m.id = $2`, [orgId, messageId, now])).rows[0];
  if (!m) throw new Error('message not found');
  // Budget and frequency are counted against other messages: serialise decisions per tenant and channel.
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 7041101))', [`${orgId}:${m.channel}`]);

  const reasons: GateReason[] = [];
  const marketing = m.purpose === 'marketing';

  const over = await journeyOver(c, orgId, m.from_journey);
  if (over) reasons.push(over);
  if (m.expired) reasons.push({ rule: 'expiry', code: 'expired' });

  const acct = (await c.query<{ mode: string; status: string; config: Record<string, unknown> }>(
    `SELECT mode, status, config FROM engage.channel_accounts WHERE organization_id = $1 AND id = $2`, [orgId, m.channel_account_id])).rows[0];
  if (!acct || acct.status !== 'active') reasons.push({ rule: 'account', code: 'account_inactive' });
  else if (acct.mode !== (mode === 'sandbox' ? 'test' : 'live')) reasons.push({ rule: 'account', code: 'account_mode_mismatch' });

  if (mode === 'live') {
    const have = new Set((await c.query<{ item: string }>(
      `SELECT item FROM engage.tenant_readiness WHERE organization_id = $1 AND channel = $2
          AND (item <> $3 OR recorded_at > $5::timestamptz - make_interval(days => $4))`,
      [orgId, m.channel, EMAIL_DOMAIN_ITEM, EMAIL_DOMAIN_CHECK_MAX_AGE_DAYS, now])).rows.map((r) => r.item));
    const missing = REQUIRED_READINESS[m.channel].filter((i) => !have.has(i));
    // The records can vanish and come back by themselves, so the email waits, as it does while an admin has stopped sending. One
    // that is too old by now is refused like any other. Everything else that is missing was never there: refused, with the reason.
    if (missing.length === 1 && missing[0] === EMAIL_DOMAIN_ITEM && reasons.length === 0) return { kind: 'hold', code: 'email_domain_missing' };
    if (missing.length) reasons.push({ rule: 'readiness', code: 'readiness_missing', missing });
  }

  const to = (await c.query<{ value_normalized: string }>(
    `SELECT i.value_normalized FROM engage.identifiers i JOIN engage.profiles p ON p.organization_id = i.organization_id AND p.id = i.profile_id
      WHERE i.organization_id = $1 AND i.profile_id = $2 AND i.type = $3 AND i.is_active AND p.erased_at IS NULL`,
    [orgId, m.profile_id, CHANNEL_IDENTIFIER[m.channel]])).rows[0]?.value_normalized ?? null;
  if (!to) {
    reasons.push({ rule: 'recipient', code: 'no_recipient' });
  } else {
    if (mode === 'sandbox') {
      const listed = await c.query(
        `SELECT 1 FROM engage.send_allowlist WHERE organization_id = $1 AND channel = $2 AND value_normalized = $3 AND removed_at IS NULL`, [orgId, m.channel, to]);
      if (!listed.rowCount) reasons.push({ rule: 'allowlist', code: 'not_allowlisted' });
    }
    // Address-level: applies to every purpose and to every profile that ever holds this address.
    const sup = await c.query(
      `SELECT 1 FROM engage.suppressions WHERE organization_id = $1 AND channel = $2 AND value_normalized = $3`, [orgId, m.channel, to]);
    // An erased person's address is known only by its hash (WP-35); asked here too, so no path that stores an address can miss it.
    if (sup.rowCount || await isErasedOn(c, orgId, CHANNEL_IDENTIFIER[m.channel], to)) reasons.push({ rule: 'suppression', code: 'suppressed' });
  }

  if (marketing) {
    const consent = await c.query<{ status: string }>(
      `SELECT status FROM engage.consent_state WHERE organization_id = $1 AND profile_id = $2 AND channel = $3 AND purpose = 'marketing'`,
      [orgId, m.profile_id, m.channel]);
    if (consent.rows[0]?.status !== 'granted') reasons.push({ rule: 'consent', code: 'no_consent' });
  }

  let quietEnd: Date | null = null;
  if (marketing) {
    quietEnd = (await c.query<{ e: Date | null }>('SELECT engage.quiet_hours_end($1::timestamptz, $2, $3::time, $4::time) AS e',
      [now, settings.timezone, settings.quiet_hours_start, settings.quiet_hours_end])).rows[0]!.e;
    if (quietEnd) reasons.push({ rule: 'quiet_hours', code: 'quiet_hours' });

    const recent = (await c.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM engage.messages
        WHERE organization_id = $1 AND profile_id = $2 AND channel = $3 AND purpose = 'marketing' AND id <> $4
          AND gate_allowed_at > $5::timestamptz - make_interval(hours => $6)
          AND NOT (status = 'blocked' OR (status = 'failed' AND provider_message_id IS NULL))`,
      [orgId, m.profile_id, m.channel, m.id, now, settings.frequency_cap_window_hours])).rows[0]!.n;
    if (recent >= settings.frequency_cap_max) reasons.push({ rule: 'frequency', code: 'frequency_cap', recent, max: settings.frequency_cap_max });
  }

  // Cost: a message the gate already allowed keeps its reservation (a retry is not charged twice).
  const card = m.gate_allowed_at
    ? (m.rate_card_id ? { id: m.rate_card_id, unit_cost_minor: m.cost_estimate_minor!, currency: m.currency! } : undefined)
    : await priceOn(c, orgId, m.channel, m.purpose, acct?.config, now);
  const cap = (await c.query<{ monthly_cap_minor: string; currency: string }>(
    `SELECT monthly_cap_minor::text, currency FROM engage.budget_caps WHERE organization_id = $1 AND channel = $2`, [orgId, m.channel])).rows[0];
  if (!card) reasons.push({ rule: 'budget', code: 'no_rate_card' });
  if (!cap) reasons.push({ rule: 'budget', code: 'no_budget_cap' });
  if (card && cap) {
    if (card.currency !== cap.currency) {
      reasons.push({ rule: 'budget', code: 'currency_mismatch' });
    } else {
      // The month's sum is kept per quarter of an hour (migration 173). This message's own reservation, on a retry, is taken out.
      const spent = BigInt((await c.query<{ s: string }>(
        `WITH month AS (SELECT ${monthStart('$5', '$6')} AS starts)
         SELECT (COALESCE((SELECT sum(b.amount_minor) FROM engage.spend_buckets b
                            WHERE b.organization_id = $1 AND b.channel = $2 AND b.currency = $4 AND b.bucket >= month.starts), 0)
               - COALESCE((SELECT engage.message_spend(o.gate_allowed_at, o.status, o.provider_message_id, o.cost_estimate_minor) FROM engage.messages o
                            WHERE o.organization_id = $1 AND o.id = $3 AND o.currency = $4 AND o.gate_allowed_at >= month.starts), 0))::text AS s
           FROM month`,
        [orgId, m.channel, m.id, cap.currency, now, settings.timezone])).rows[0]!.s);
      const estimate = BigInt(card.unit_cost_minor);
      if (spent + estimate > BigInt(cap.monthly_cap_minor)) {
        reasons.push({ rule: 'budget', code: 'budget_exceeded', spent_minor: spent.toString(), estimate_minor: estimate.toString(), cap_minor: cap.monthly_cap_minor });
      }
    }
  }

  for (const code of checkContent(m.channel, m.purpose, m.content, acct?.config ?? {})) reasons.push({ rule: 'content', code });
  if (m.channel === 'email' && senderIdentityMismatch(acct?.config?.from_name, settings.sender_name)) {
    reasons.push({ rule: 'sender', code: 'sender_identity_mismatch' });
  }
  // Who it is from, and how to reach them, belong in every campaign email to a real customer (ADR-067).
  if (mode === 'live' && marketing && m.channel === 'email' && !m.content.render_error && !saysWhoSentIt(m.content)) reasons.push({ rule: 'sender', code: 'company_missing' });

  let pacingRetry: Date | null = null;
  if (m.channel === 'whatsapp' && typeof m.content.template === 'string' && !m.content.render_error) {
    reasons.push(...await whatsappTemplateReasons(c, orgId, m, mode, acct?.config ?? {}));
    const pacing = await whatsappPacing(c, orgId, m, now, acct?.config ?? {});
    // Waiting only makes sense if the message is still alive when the account has room again; otherwise it is refused now, with
    // the reason, rather than expiring silently later.
    if (pacing && pacing.retryAt.getTime() >= new Date(m.expires_at).getTime()) reasons.push({ ...pacing.reason, rule: 'whatsapp_limit', code: 'account_limit_reached' });
    else if (pacing) { reasons.push(pacing.reason); pacingRetry = pacing.retryAt; }
  }

  if (reasons.length === 0) {
    const decisionId = await recordDecision(c, orgId, m.id, { decision: 'allow', code: 'allowed', reasons, mode, cost: card!.unit_cost_minor, currency: card!.currency, rateCardId: card!.id });
    await c.query(
      `UPDATE engage.messages SET gate_allowed_at = $3::timestamptz, cost_estimate_minor = $4, currency = $5, rate_card_id = $6
        WHERE organization_id = $1 AND id = $2 AND gate_allowed_at IS NULL`, [orgId, m.id, now, card!.unit_cost_minor, card!.currency, card!.id]);
    return { kind: 'allow', decisionId, recipient: to! };
  }
  if (reasons.every((r) => DEFERRING_RULES.has(r.rule))) {
    // Waiting, not refused: until the later of the end of quiet hours and the moment the account has room again.
    const retryAt = [quietEnd, pacingRetry].filter((d): d is Date => d !== null).reduce((a, b) => (a.getTime() >= b.getTime() ? a : b));
    const code = reasons[0]!.code as DeferCode;
    const decisionId = await recordDecision(c, orgId, m.id, { decision: 'defer', code, reasons, mode, retryAt });
    await c.query(`UPDATE engage.messages SET next_attempt_at = $3 WHERE organization_id = $1 AND id = $2`, [orgId, m.id, retryAt]);
    return { kind: 'defer', decisionId, code, retryAt };
  }
  const code = reasons[0]!.code;
  const decisionId = await recordDecision(c, orgId, m.id, { decision: 'deny', code, reasons, mode });
  return { kind: 'deny', decisionId, code, reasons };
}

// --- WhatsApp templates (WP-40a, ADR-025) -----------------------------------------------------------------------------------------

const WA_LANGUAGE_RE = /^[a-z]{2,3}(_[A-Z]{2})?$/;

/**
 * A WhatsApp template message is judged against the tenant's mirror of Meta's state (whatsapp/templateStatus.ts):
 *   template_not_approved      Meta's status is not APPROVED (pending, rejected, paused, disabled, deleted ...)
 *   template_status_unknown    the template was never seen at Meta: denied in live mode; allowed in sandbox, where a Meta test
 *                              number's sample templates may not be registered
 *   template_mapping_mismatch  the values the message carries do not fit the shape Meta reports (Meta would refuse it)
 *   template_category_mismatch a MARKETING template sent as transactional: transactional skips consent, and Meta's category says
 *                              what the message is
 *   template_category_unsupported  an AUTHENTICATION template (one-time codes are not a Messign use)
 *   content_no_opt_out         marketing from a template whose version declares no way to stop
 * The values are those of the message itself, so a message built by hand is judged the same way as one built from a registration.
 */
async function whatsappTemplateReasons(c: PoolClient, orgId: string, m: MessageRow, mode: 'sandbox' | 'live', config: Record<string, unknown>): Promise<GateReason[]> {
  const out: GateReason[] = [];
  const content = m.content;
  const language = typeof content.language === 'string' ? content.language : typeof config.default_language === 'string' ? config.default_language : 'tr';
  if (!WA_LANGUAGE_RE.test(language)) return [{ rule: 'whatsapp_template', code: 'content_template_invalid' }];
  const status = await getTemplateStatusOn(c, orgId, content.template as string, language);
  if (!status) {
    if (mode === 'live') out.push({ rule: 'whatsapp_template', code: 'template_status_unknown' });
  } else if (!isSendableStatus(status.status)) {
    out.push({ rule: 'whatsapp_template', code: 'template_not_approved', status: status.status });
  }
  if (status) {
    const mapping = {
      body: Array.isArray(content.body_parameters) ? content.body_parameters.length : 0,
      header: content.header_parameter !== undefined ? 1 : 0,
      urlButton: content.url_button_parameter !== undefined ? 1 : 0,
    };
    const problems = mappingProblems(mapping, status.shape);
    if (problems.length) out.push({ rule: 'whatsapp_template', code: 'template_mapping_mismatch', problems });
  }
  const declared = content.declared_category === 'marketing' || content.declared_category === 'utility' ? content.declared_category : null;
  const category = status || declared ? effectiveCategory(status, declared ?? 'utility') : null;
  if (category === 'authentication') out.push({ rule: 'whatsapp_template', code: 'template_category_unsupported' });
  else if (category === 'marketing' && m.purpose === 'transactional') out.push({ rule: 'whatsapp_template', code: 'template_category_mismatch' });
  if (m.purpose === 'marketing' && content.opt_out === 'none') out.push({ rule: 'content', code: 'content_no_opt_out' });
  return out;
}

/**
 * Meta limits how many distinct customers a business can start conversations with in a moving 24 hours (250 at the start, then
 * 2,000, 10,000, 100,000, unlimited). Over the account's limit (config daily_recipient_limit, else the starting tier) a message to a
 * customer not already messaged in that window waits until the oldest one leaves the window: deferred, never denied, so a large
 * campaign continues the next day instead of losing customers. Counted per account and per customer, over the messages the gate
 * allowed (sent or about to be).
 */
async function whatsappPacing(c: PoolClient, orgId: string, m: MessageRow, now: string, config: Record<string, unknown>): Promise<{ reason: GateReason; retryAt: Date } | null> {
  const limit = dailyRecipientLimit(config);
  // The same number before a rotation counts too (a rotation creates a new account id for the same business number at Meta).
  const accountIds = await accountLineage(c, orgId, m.channel_account_id);
  const r = (await c.query<{ n: number; already: boolean | null; oldest: Date | null }>(
    `WITH recent AS (
       SELECT profile_id, min(gate_allowed_at) AS first_at FROM engage.messages
        WHERE organization_id = $1 AND channel_account_id = ANY($2::uuid[]) AND gate_allowed_at > $3::timestamptz - interval '24 hours' AND id <> $4
          AND NOT (status = 'blocked' OR (status = 'failed' AND provider_message_id IS NULL))
        GROUP BY profile_id)
     SELECT count(*)::int AS n, bool_or(profile_id = $5) AS already, min(first_at) AS oldest FROM recent`,
    [orgId, accountIds, now, m.id, m.profile_id])).rows[0]!;
  if (r.already || r.n < limit) return null;
  const nowMs = new Date(now).getTime();
  const free = r.oldest ? new Date(r.oldest).getTime() + 24 * 3_600_000 : nowMs;
  return { reason: { rule: 'pacing', code: 'account_pacing', recent: r.n, limit }, retryAt: new Date(Math.max(free, nowMs + 60_000)) };
}
