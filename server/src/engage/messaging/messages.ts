import { createHash } from 'crypto';
import { withEngageTenant } from '../db.js';
import type { Channel } from '../credentials.js';
import { getAdapter, type RawWebhook, type ProviderEvent } from './adapter.js';
import { loadAccountSecrets, messagingChannel } from '../credentials.js';
import { normalizeEmail } from '../profiles.js';
import { ingestInbound, revokeFromRecipient, type InboundSummary } from '../whatsapp/inbound.js';
import { applyTemplateUpdates } from '../whatsapp/templateStatus.js';
import { SENDER_DETAILS_COLS, senderDetailsOf, withSenderDetails, type SenderDetailsRow } from './senderDetails.js';

/**
 * The messages ledger (WP-10). Creating a message only records the intent; nothing is sent until dispatch (dispatch.ts),
 * and dispatch is the only code that calls an adapter. Idempotency: a repeated key with the same request returns the
 * existing row, with a different request it is an error (a bug or an attack, never a silent overwrite).
 */

export const PURPOSES = ['marketing', 'transactional'] as const;
export type Purpose = (typeof PURPOSES)[number];
export type MessageStatus = 'queued' | 'sending' | 'sent' | 'delivered' | 'failed' | 'bounced' | 'blocked';
export type MessageEventType = 'sending' | 'retry_scheduled' | 'sent' | 'delivered' | 'failed' | 'bounced' | 'blocked';

export class MessageInputError extends Error {}
export class MessageNotFoundError extends Error {}
export class IdempotencyConflictError extends Error {
  constructor() { super('This idempotency key was already used for a different message request'); this.name = 'IdempotencyConflictError'; }
}

export interface CreateMessageInput {
  profileId: string;
  channel: Channel;
  purpose: Purpose;
  channelAccountId: string;
  idempotencyKey: string;
  /** Already rendered (WP-14). Email: {subject, html?, text?}, and who it is from is added here (LW-08). SMS and WhatsApp: {text} or {template, variables}. */
  content: Record<string, unknown>;
  maxAttempts?: number;
  /** One of many made for a whole audience (a campaign, a scheduled segment): it goes after what single customers wait for. */
  bulk?: boolean;
  /** The gate refuses to send after this many seconds (default 24 h, 60 s to 30 days). A message held by a kill switch
   *  is therefore not sent days later. */
  ttlSeconds?: number;
  /**
   * What the idempotency check compares instead of `content` (WP-14). A templated message is rendered from profile
   * attributes that may change between a first attempt and a retry; the request (template, version, payload) is what
   * identifies it, not the rendered text.
   */
  requestBasis?: unknown;
}

export interface MessageRow {
  id: string;
  profileId: string;
  channel: Channel;
  purpose: Purpose;
  channelAccountId: string;
  provider: string;
  idempotencyKey: string;
  status: MessageStatus;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: string;
  providerMessageId: string | null;
  errorCode: string | null;
  createdAt: string;
  statusChangedAt: string;
}

export interface MessageEventRow {
  id: string;
  type: MessageEventType;
  source: 'system' | 'provider' | 'simulator';
  providerEventId: string | null;
  occurredAt: string;
  errorCode: string | null;
  applied: boolean;
}

const COLS = `id, profile_id, channel, purpose, channel_account_id, provider, idempotency_key, status, attempt_count, max_attempts,
  next_attempt_at, provider_message_id, error_code, created_at, status_changed_at`;

function toRow(r: Record<string, unknown>): MessageRow {
  return {
    id: r.id as string, profileId: r.profile_id as string, channel: r.channel as Channel, purpose: r.purpose as Purpose,
    channelAccountId: r.channel_account_id as string, provider: r.provider as string, idempotencyKey: r.idempotency_key as string,
    status: r.status as MessageStatus, attemptCount: r.attempt_count as number, maxAttempts: r.max_attempts as number,
    nextAttemptAt: new Date(r.next_attempt_at as string).toISOString(), providerMessageId: (r.provider_message_id as string | null) ?? null,
    errorCode: (r.error_code as string | null) ?? null, createdAt: new Date(r.created_at as string).toISOString(),
    statusChangedAt: new Date(r.status_changed_at as string).toISOString(),
  };
}

/** JSON with sorted keys, so equal requests hash equally (also used by the journey trigger API). */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

export function requestHash(input: CreateMessageInput): string {
  return createHash('sha256').update(canonical({
    profileId: input.profileId, channel: input.channel, purpose: input.purpose, channelAccountId: input.channelAccountId,
    content: input.requestBasis === undefined ? input.content : { requestBasis: input.requestBasis },
  })).digest('hex');
}

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];

export async function createMessage(orgId: string, input: CreateMessageInput): Promise<{ message: MessageRow; created: boolean }> {
  return withEngageTenant(orgId, (c) => createMessageOn(c, orgId, input));
}

/** createMessage inside the caller's tenant transaction (WP-17: a journey step records its message atomically). */
export async function createMessageOn(c: Tx, orgId: string, input: CreateMessageInput): Promise<{ message: MessageRow; created: boolean }> {
  if (!input.idempotencyKey || input.idempotencyKey.length > 200) throw new MessageInputError('idempotencyKey must be 1 to 200 characters');
  if (!PURPOSES.includes(input.purpose)) throw new MessageInputError('purpose must be marketing or transactional');
  if (input.maxAttempts !== undefined && (!Number.isInteger(input.maxAttempts) || input.maxAttempts < 1 || input.maxAttempts > 10)) {
    throw new MessageInputError('maxAttempts must be an integer from 1 to 10');
  }
  if (input.ttlSeconds !== undefined && (!Number.isInteger(input.ttlSeconds) || input.ttlSeconds < 60 || input.ttlSeconds > 30 * 86400)) {
    throw new MessageInputError('ttlSeconds must be an integer from 60 to 2592000');
  }
  if (!input.content || typeof input.content !== 'object' || Array.isArray(input.content)) throw new MessageInputError('content must be an object');
  const hash = requestHash(input);
  {
    const acct = await c.query<{ provider: string } & SenderDetailsRow>(
      `SELECT a.provider, ${SENDER_DETAILS_COLS} FROM engage.channel_accounts a LEFT JOIN engage.tenant_settings s ON s.organization_id = a.organization_id
        WHERE a.organization_id = $1 AND a.id = $2 AND a.channel = $3 AND a.status = 'active'`,
      [orgId, input.channelAccountId, input.channel]);
    if (!acct.rows[0]) throw new MessageInputError('No active account of that channel for this tenant');
    // Here, because every email passes here. The hash above is over the request without it, so a retry after the shop changed
    // its details is still the same request.
    const content = input.channel === 'email' ? withSenderDetails(input.content, senderDetailsOf(acct.rows[0])) : input.content;
    const ins = await c.query(
      `INSERT INTO engage.messages (organization_id, profile_id, channel, purpose, channel_account_id, provider, idempotency_key, request_hash, content, max_attempts, expires_at, send_priority)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, COALESCE($10, 5), now() + make_interval(secs => COALESCE($11, 86400)), $12)
       ON CONFLICT (organization_id, idempotency_key) DO NOTHING RETURNING ${COLS}`,
      [orgId, input.profileId, input.channel, input.purpose, input.channelAccountId, acct.rows[0].provider, input.idempotencyKey, hash,
        JSON.stringify(content), input.maxAttempts ?? null, input.ttlSeconds ?? null, input.bulk ? 2 : input.purpose === 'transactional' ? 0 : 1]);
    if (ins.rows[0]) return { message: toRow(ins.rows[0]), created: true };
    const existing = await c.query(
      `SELECT ${COLS}, request_hash FROM engage.messages WHERE organization_id = $1 AND idempotency_key = $2`, [orgId, input.idempotencyKey]);
    if (existing.rows[0].request_hash !== hash) throw new IdempotencyConflictError();
    return { message: toRow(existing.rows[0]), created: false };
  }
}

export async function getMessage(orgId: string, messageId: string): Promise<{ message: MessageRow; events: MessageEventRow[] }> {
  return withEngageTenant(orgId, async (c) => {
    const m = await c.query(`SELECT ${COLS} FROM engage.messages WHERE organization_id = $1 AND id = $2`, [orgId, messageId]);
    if (!m.rows[0]) throw new MessageNotFoundError('Message not found');
    const e = await c.query(
      `SELECT id, type, source, provider_event_id, occurred_at, error_code, applied FROM engage.message_events
        WHERE organization_id = $1 AND message_id = $2 ORDER BY id`, [orgId, messageId]);
    return {
      message: toRow(m.rows[0]),
      events: e.rows.map((r): MessageEventRow => ({
        id: String(r.id), type: r.type, source: r.source, providerEventId: r.provider_event_id ?? null,
        occurredAt: new Date(r.occurred_at).toISOString(), errorCode: r.error_code ?? null, applied: r.applied,
      })),
    };
  });
}

export async function listDueMessageIds(orgId: string, limit = 100): Promise<string[]> {
  const n = Math.min(Math.max(Math.trunc(limit), 1), 1000);
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query<{ id: string }>(
      `SELECT id FROM engage.messages WHERE organization_id = $1 AND status = 'queued' AND next_attempt_at <= now() ORDER BY next_attempt_at LIMIT $2`,
      [orgId, n]);
    return r.rows.map((x) => x.id);
  });
}

export interface IngestResult {
  received: number;
  applied: number;
  duplicates: number;
  /** Reports for a message this tenant does not have (stale, forged id or another account). They are dropped. */
  unmatched: number;
  /** Stored but changed nothing (already further along, for example a late "sent" after "delivered"). */
  ignored: number;
  /** Addresses suppressed because of these reports (hard bounces, complaints). */
  suppressed: number;
  /** What customers sent in the same delivery (WhatsApp replies and preference changes), and what it did. */
  inbound?: InboundSummary;
  /** Template approval changes in the same delivery (WhatsApp): applied, out of date or repeated. */
  templates?: { applied: number; ignored: number; duplicates: number };
}

/**
 * Stores provider reports. Safe to call with duplicates, with reports out of order, and with the same batch twice.
 * The status follows from the events (trigger), never from the order they arrive in, except for two conflicting final
 * reports, where the first to arrive wins.
 */
export async function ingestProviderEvents(orgId: string, provider: string, events: ProviderEvent[], source: 'provider' | 'simulator' = 'provider'): Promise<IngestResult> {
  const out: IngestResult = { received: events.length, applied: 0, duplicates: 0, unmatched: 0, ignored: 0, suppressed: 0 };
  if (events.length === 0) return out;
  await withEngageTenant(orgId, async (c) => {
    for (const [i, ev] of events.entries()) {
      const m = await c.query<{ id: string; channel: string; profile_id: string; erased: boolean }>(
        `SELECT m.id, m.channel, m.profile_id, p.erased_at IS NOT NULL AS erased
           FROM engage.messages m JOIN engage.profiles p ON p.organization_id = m.organization_id AND p.id = m.profile_id
          WHERE m.organization_id = $1 AND m.provider = $2 AND m.provider_message_id = $3`,
        [orgId, provider, ev.providerMessageId]);
      if (!m.rows[0]) { out.unmatched++; continue; }
      // A repeat of a known provider event id is skipped by the unique index. The apply trigger runs first but cannot
      // change anything for a repeat, because a status only moves forward.
      const sp = `pe${i}`;
      await c.query(`SAVEPOINT ${sp}`);
      const ins = await c.query<{ applied: boolean }>(
        `INSERT INTO engage.message_events (organization_id, message_id, type, provider_event_id, source, occurred_at, error_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (organization_id, message_id, provider_event_id) WHERE provider_event_id IS NOT NULL DO NOTHING
         RETURNING applied`,
        [orgId, m.rows[0].id, ev.type, ev.providerEventId, source, ev.occurredAt, ev.errorCode ?? null]);
      // A hard bounce or complaint suppresses the address at once for this tenant and channel (R-3), whatever the
      // message status ended up as. Repeats are harmless (unique per tenant, channel and address).
      // An erased customer's address is blocked by its hash already; a late report must not store it again (WP-35).
      for (const address of ins.rows[0] && !m.rows[0].erased ? ev.suppress?.addresses ?? [] : []) {
        const value = normalizeEmail(address);
        if (!value || m.rows[0].channel !== 'email') continue;
        await c.query(
          `INSERT INTO engage.suppressions (organization_id, channel, value_normalized, reason) VALUES ($1, 'email', $2, $3)
           ON CONFLICT (organization_id, channel, value_normalized) DO NOTHING`, [orgId, value, ev.suppress!.reason]);
        out.suppressed++;
      }
      // The recipient stopped this channel for the business (WhatsApp 131050): an opt-out, once, for the message's customer.
      if (ins.rows[0] && ev.optOut && m.rows[0].channel === 'whatsapp') {
        await revokeFromRecipient(c, orgId, m.rows[0].profile_id, 'whatsapp', { via: ev.errorCode ?? 'provider_opt_out', provider_event_id: ev.providerEventId }, ev.occurredAt);
      }
      await c.query(`RELEASE SAVEPOINT ${sp}`);
      if (!ins.rows[0]) out.duplicates++;
      else if (ins.rows[0].applied) out.applied++;
      else out.ignored++;
    }
  });
  return out;
}

/** Verify and ingest one webhook delivery for an account. Throws WebhookSignatureError on a bad signature. */
export async function ingestWebhook(orgId: string, accountId: string, raw: RawWebhook): Promise<IngestResult> {
  const { account, secrets } = await loadAccountSecrets(orgId, accountId);
  const adapter = getAdapter(account.provider);
  if (!adapter) throw new MessageInputError('No adapter registered for this account provider');
  const adapterAccount = { id: account.id, channel: messagingChannel(account), provider: account.provider, mode: account.mode, config: account.config, secrets };
  const events = await adapter.parseWebhook(raw, adapterAccount);
  const result = await ingestProviderEvents(orgId, account.provider, events);
  // What customers sent in the same (signed) delivery: opt-out words and preference changes. It never makes the delivery
  // "unmatched": a reply from someone we cannot identify is not a report to retry for days.
  const inbound = adapter.parseInbound?.(raw, adapterAccount) ?? [];
  if (inbound.length > 0) result.inbound = await ingestInbound(orgId, account.provider, inbound);
  // Template approval changes from the same delivery (WhatsApp message_template_status_update, WP-40a): the gate reads the mirror.
  const templates = adapter.parseTemplateUpdates?.(raw, adapterAccount) ?? [];
  if (templates.length > 0) result.templates = await withEngageTenant(orgId, (c) => applyTemplateUpdates(c, orgId, templates));
  return result;
}

/**
 * The provider's handshake when its webhook is set up (WhatsApp: a GET with hub.verify_token). The text to answer with, or
 * null when the request does not know the account's verify token. An account whose provider has no handshake answers null.
 */
export async function answerWebhookChallenge(orgId: string, accountId: string, query: Record<string, string | undefined>): Promise<string | null> {
  const { account, secrets } = await loadAccountSecrets(orgId, accountId);
  const adapter = getAdapter(account.provider);
  if (!adapter?.verifyWebhookChallenge) return null;
  return adapter.verifyWebhookChallenge(query, { id: account.id, channel: messagingChannel(account), provider: account.provider, mode: account.mode, config: account.config, secrets });
}
