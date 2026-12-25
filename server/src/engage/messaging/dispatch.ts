import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { messagingChannel, openAccount, sealedAccountOn, type Channel } from '../credentials.js';
import { errorFields, logError, logInfo } from '../log.js';
import { getAdapter, type AdapterAccount } from './adapter.js';
import { currentSendMode, evaluateGate, type DeferCode } from './gate.js';
import { listDueMessageIds } from './messages.js';
import { pauseAccount } from './pace.js';
import { revokeFromRecipient } from '../whatsapp/inbound.js';

export { currentSendMode, type SendMode } from './gate.js';

/**
 * Dispatch: the ONLY code that calls an adapter's send() (a test enforces it). Every attempt goes through the send gate
 * (gate.ts) first; engage.claim_message then refuses to start without the gate's ALLOW decision for this message.
 * SEND_MODE is read again for every message, so switching it off stops a running batch at the next message.
 */

export type DispatchOutcome =
  | { outcome: 'sent'; providerMessageId: string }
  | { outcome: 'retry_scheduled'; attempt: number; code: string }
  | { outcome: 'failed'; code: string }
  | { outcome: 'blocked'; code: string }
  | { outcome: 'held'; code: string }
  | { outcome: 'deferred'; code: DeferCode; retryAt: Date }
  | { outcome: 'skipped'; code: 'not_due_or_claimed' };

export interface DispatchOptions {
  /** A claim older than this is taken over (crashed worker). Default 5 minutes. */
  leaseSeconds?: number;
  /** Retry delay is base * 2^(attempt-1) seconds, capped at one hour. Default 30. */
  backoffBaseSeconds?: number;
}

/** A message as the dispatcher needs it. Nothing here decides anything: the gate and the claim read the row again. */
export interface DispatchableMessage {
  id: string; profile_id: string; channel: Channel; channel_account_id: string; provider: string;
  idempotency_key: string; content: Record<string, unknown>; attempt_count: number; max_attempts: number;
}
export const DISPATCHABLE_COLS = 'id, profile_id, channel, channel_account_id, provider, idempotency_key, content, attempt_count, max_attempts';

async function recordEvent(orgId: string, messageId: string, type: string, errorCode: string | null, detail: Record<string, unknown> = {}, after?: (c: PoolClient) => Promise<void>): Promise<void> {
  await withEngageTenant(orgId, async (c) => {
    if (after) await after(c);
    await c.query(
      `INSERT INTO engage.message_events (organization_id, message_id, type, source, error_code, detail) VALUES ($1, $2, $3, 'system', $4, $5::jsonb)`,
      [orgId, messageId, type, errorCode, JSON.stringify(detail)]);
  });
}

/**
 * The provider has the message. Whatever goes wrong from here on, it is not sent again: a failed write is tried a few times,
 * and if the database stays away the message stays in 'sending', which no dispatcher picks up and the ops check reports.
 */
async function recordSent(orgId: string, messageId: string, attempt: number, providerMessageId: string): Promise<void> {
  for (let n = 1; ; n++) {
    try {
      return await recordEvent(orgId, messageId, 'sent', null, { attempt }, async (c) => {
        await c.query(`UPDATE engage.messages SET provider_message_id = $3 WHERE organization_id = $1 AND id = $2`, [orgId, messageId, providerMessageId]);
      });
    } catch (err) {
      if (n === 3) throw err;
      await new Promise((r) => { setTimeout(r, 250 * n); });
    }
  }
}

/** The adapter's own figure for messages per second, used when the account has none. */
export const usualRate = (provider: string): number | undefined => getAdapter(provider)?.capabilities().maxTps;

export interface Allowed { decisionId: string; recipient: string }

/** The first half: the send gate's judgement. Either the outcome, when the message does not go now, or what the second half needs. */
export async function judgeMessage(orgId: string, messageId: string): Promise<{ allowed: Allowed } | { outcome: DispatchOutcome }> {
  const gate = await evaluateGate(orgId, messageId);
  if (gate.kind === 'hold') return { outcome: { outcome: 'held', code: gate.code } };
  if (gate.kind === 'defer') return { outcome: { outcome: 'deferred', code: gate.code, retryAt: gate.retryAt } };
  if (gate.kind === 'deny') {
    await recordEvent(orgId, messageId, 'blocked', gate.code, { decision_id: gate.decisionId });
    return { outcome: { outcome: 'blocked', code: gate.code } };
  }
  return { allowed: { decisionId: gate.decisionId, recipient: gate.recipient } };
}

/**
 * The second half: claim the message (one caller wins), hand it to the provider, record the result. Both switches are asked once
 * more here, SEND_MODE by this line and the shop's by claim_message, so a message the gate allowed a moment earlier still stays.
 */
export async function deliverMessage(orgId: string, m: DispatchableMessage, allowed: Allowed, opts: DispatchOptions = {}): Promise<DispatchOutcome> {
  if (currentSendMode() === 'off') return { outcome: 'held', code: 'send_mode_off' };
  const claim = await withEngageTenant(orgId, async (c) => {
    const ok = (await c.query<{ ok: boolean }>('SELECT engage.claim_message($1, $2, make_interval(secs => $3), $4) AS ok',
      [orgId, m.id, opts.leaseSeconds ?? 300, allowed.decisionId])).rows[0]!.ok;
    return ok ? { sealed: await sealedAccountOn(c, m.channel_account_id) } : null;
  });
  if (!claim) return { outcome: 'skipped', code: 'not_due_or_claimed' };
  const attempt = m.attempt_count + 1;

  const adapter = getAdapter(m.provider);
  if (!adapter) { await recordEvent(orgId, m.id, 'failed', 'no_adapter'); return { outcome: 'failed', code: 'no_adapter' }; }
  if (!adapter.capabilities().channels.includes(m.channel)) { await recordEvent(orgId, m.id, 'failed', 'channel_unsupported'); return { outcome: 'failed', code: 'channel_unsupported' }; }

  let providerMessageId: string;
  try {
    const { account, secrets } = openAccount(orgId, m.channel_account_id, claim.sealed);
    const adapterAccount: AdapterAccount = { id: account.id, channel: messagingChannel(account), provider: account.provider, mode: account.mode, config: account.config, secrets };
    ({ providerMessageId } = await adapter.send({ idempotencyKey: m.idempotency_key, channel: m.channel, to: allowed.recipient, content: m.content }, adapterAccount));
  } catch (err) {
    const n = adapter.normalizeError(err);
    if (n.throttled) await pauseAccount(orgId, m.channel_account_id).catch((e: unknown) => logError('account pause failed', errorFields(e)));
    if (n.kind === 'transient' && attempt < m.max_attempts) {
      const base = opts.backoffBaseSeconds ?? 30;
      const delay = Math.min(3600, base * 2 ** (attempt - 1));
      await recordEvent(orgId, m.id, 'retry_scheduled', n.code, { attempt, delay_seconds: delay }, async (c) => {
        await c.query(`UPDATE engage.messages SET next_attempt_at = now() + make_interval(secs => $3) WHERE organization_id = $1 AND id = $2`, [orgId, m.id, delay]);
      });
      return { outcome: 'retry_scheduled', attempt, code: n.code };
    }
    await recordEvent(orgId, m.id, 'failed', n.code, { attempt });
    // The provider says the recipient has stopped this channel for the business (WhatsApp 131050): an opt-out to honour.
    if (n.optOut && m.channel === 'whatsapp') {
      await withEngageTenant(orgId, (c) => revokeFromRecipient(c, orgId, m.profile_id, 'whatsapp', { via: n.code, message_id: m.id }, new Date()));
    }
    logInfo('message failed', { messageId: m.id, code: n.code, attempt });
    return { outcome: 'failed', code: n.code };
  }
  await recordSent(orgId, m.id, attempt, providerMessageId);
  return { outcome: 'sent', providerMessageId };
}

/** One message, both halves. The scheduled dispatcher (dispatcher.ts) runs the halves itself, many messages at a time. */
export async function dispatchMessage(orgId: string, messageId: string, opts: DispatchOptions = {}): Promise<DispatchOutcome> {
  if (currentSendMode() === 'off') return { outcome: 'held', code: 'send_mode_off' }; // before anything is read or claimed
  const m = await withEngageTenant(orgId, async (c) => (await c.query<DispatchableMessage>(
    `SELECT ${DISPATCHABLE_COLS} FROM engage.messages WHERE organization_id = $1 AND id = $2 AND status IN ('queued', 'sending')`, [orgId, messageId])).rows[0]);
  if (!m) return { outcome: 'skipped', code: 'not_due_or_claimed' };
  const judged = await judgeMessage(orgId, m.id);
  return 'outcome' in judged ? judged.outcome : deliverMessage(orgId, m, judged.allowed, opts);
}

/** Dispatches every due message of one tenant once, one after the other: for tools and tests. Errors on one message never stop the rest. */
export async function dispatchDue(orgId: string, limit = 100, opts: DispatchOptions = {}): Promise<Record<string, number>> {
  const tally: Record<string, number> = {};
  for (const id of await listDueMessageIds(orgId, limit)) {
    let key: string;
    try { key = (await dispatchMessage(orgId, id, opts)).outcome; } catch (err) { key = 'error'; logError('dispatch error', { messageId: id, name: err instanceof Error ? err.name : 'error' }); }
    tally[key] = (tally[key] ?? 0) + 1;
  }
  return tally;
}
