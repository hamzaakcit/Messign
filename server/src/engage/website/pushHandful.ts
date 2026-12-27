import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { decryptPushSubscription, PushSubscriptionInvalidError, type PushSubscriptionSecrets } from '../crypto.js';
import { errorFields, logError } from '../log.js';
import { consentGrantedSql, publishedConsentVersion } from './consent.js';
import type { PushAction } from './pushCampaigns.js';
import type { SendOutcome } from './pushDispatch.js';
import { pushCampaignHold } from './pushHold.js';
import { lockVisitorWeeks, PUSH_LEASE_SECONDS, QUIET_HOURS, quietUntilSql, WEEKLY_LIMIT, weekStates } from './pushLimits.js';
import { loadVapidKeysOn, type VapidKeyPair } from './pushVapid.js';

/**
 * The database half of sending a push campaign (ADR-047): a few sends of one campaign are judged and taken in one short
 * transaction, handed to the push service with no transaction open (pushDispatch.ts), and recorded in another one.
 *
 * Every rule is asked in the transaction right before the hand-over: the send switches, the website's own state, paused or
 * cancelled, 24 hours, the subscription, consent, quiet hours, and the weekly limit under the visitor's lock. That
 * transaction also commits "handed over", so whatever happens afterwards, no other server sends the same one again.
 */

/** The send gate's default message lifetime (engage.messages.expires_at, migration 117). */
export const SEND_LIFETIME_HOURS = 24;
const MAX_ATTEMPTS = 5;
const BACKOFF_BASE_SECONDS = 30;
/** A stopped server had this one in its hands. It may have been delivered, so it is closed and not sent again. */
export const RESULT_UNKNOWN = 'result_unknown';

export interface ReadySend {
  id: string; subscriptionId: string; visitorId: string; clientConsentId: string; attemptCount: number; secrets: PushSubscriptionSecrets;
  /** The text of this one: a campaign with a test has two (pushAbTest.ts). */
  title: string; body: string | null;
}
export interface PushContent { icon_url: string | null; image_url: string | null; destination_url: string | null; actions: PushAction[] }
export interface Handful {
  installationId: string;
  content: PushContent;
  policyVersion: number;
  keys: VapidKeyPair | null;
  /** How many due sends were looked at: fewer than asked for means that no more are due. */
  found: number;
  ready: ReadySend[];
  /** Closed without sending: no consent any more, over the weekly limit, a day late... */
  closed: number;
  /** Moved to the end of the visitor's quiet hours. */
  quiet: number;
  /** Left as they are: another campaign is on its way to the same visitor, and it decides whether there is room for this one. */
  waiting: string[];
}

interface Change {
  id: string; status: 'queued' | 'sending' | 'accepted' | 'failed';
  code?: string; statusCode?: number; attempt?: boolean; at?: Date; delayMs?: number;
}

async function write(c: PoolClient, orgId: string, changes: Change[]): Promise<void> {
  if (changes.length === 0) return;
  await c.query(
    `UPDATE engage.website_push_sends s
        SET status = x.status, error_code = x.code, provider_status_code = x.status_code, updated_at = now(),
            attempt_count = s.attempt_count + x.attempt,
            next_attempt_at = COALESCE(x.at, now() + x.delay_ms * interval '1 millisecond', s.next_attempt_at),
            claimed_at = CASE x.status WHEN 'sending' THEN now() WHEN 'queued' THEN NULL ELSE s.claimed_at END,
            handed_over_at = CASE x.status WHEN 'sending' THEN now() WHEN 'queued' THEN NULL ELSE s.handed_over_at END,
            accepted_at = CASE WHEN x.status = 'accepted' THEN now() ELSE s.accepted_at END
       FROM unnest($2::uuid[], $3::text[], $4::text[], $5::int[], $6::int[], $7::timestamptz[], $8::float8[]) AS x(id, status, code, status_code, attempt, at, delay_ms)
      WHERE s.id = x.id AND s.organization_id = $1 AND s.status IN ('queued', 'sending')`,
    [orgId, changes.map((x) => x.id), changes.map((x) => x.status), changes.map((x) => x.code ?? null), changes.map((x) => x.statusCode ?? null),
      changes.map((x) => (x.attempt ? 1 : 0)), changes.map((x) => x.at ?? null), changes.map((x) => x.delayMs ?? null)]);
}

async function invalidate(c: PoolClient, subscriptionIds: string[]): Promise<void> {
  if (subscriptionIds.length === 0) return;
  await c.query(
    `UPDATE engage.website_push_subscriptions SET status = 'invalid', updated_at = now() WHERE id = ANY($1::uuid[]) AND status <> 'revoked'`, [subscriptionIds]);
}

/** Null: nothing of this campaign may go out now (paused, cancelled, a switch, the website). `except` are left alone. */
export async function takeHandful(c: PoolClient, orgId: string, campaignId: string, limit: number, except: string[]): Promise<Handful | null> {
  const campaign = (await c.query<PushContent & { installation_id: string; title: string; body: string | null; test_title: string | null; test_body: string | null }>(
    `SELECT installation_id, title, body, test_title, test_body, icon_url, image_url, destination_url, actions
       FROM engage.website_push_campaigns WHERE organization_id = $1 AND id = $2 AND status NOT IN ('paused', 'canceled')`, [orgId, campaignId])).rows[0];
  if (!campaign || await pushCampaignHold(c, orgId, campaign.installation_id)) return null;
  const { installation_id: installationId, title, body, test_title: titleB, test_body: bodyB, ...content } = campaign;

  // SKIP LOCKED: two servers never look at the same send. NO KEY, so that a browser's receipt can point at it (pushClick.ts).
  // Only sends are locked, never the campaign: pausing it waits for nobody.
  const ids = (await c.query<{ id: string }>(
    `WITH due AS (
       SELECT id FROM engage.website_push_sends
        WHERE organization_id = $1 AND campaign_id = $2 AND status = 'queued' AND next_attempt_at <= now() AND id <> ALL($4::uuid[])
        ORDER BY next_attempt_at LIMIT $3 FOR NO KEY UPDATE SKIP LOCKED
     ), left_behind AS (
       SELECT id FROM engage.website_push_sends
        WHERE organization_id = $1 AND campaign_id = $2 AND status = 'sending' AND claimed_at < now() - make_interval(secs => $5) AND id <> ALL($4::uuid[])
        ORDER BY claimed_at LIMIT $3 FOR NO KEY UPDATE SKIP LOCKED
     )
     SELECT id FROM due UNION ALL SELECT id FROM left_behind LIMIT $3`,
    [orgId, campaignId, limit, except, PUSH_LEASE_SECONDS])).rows.map((r) => r.id);
  const policyVersion = await publishedConsentVersion(c, orgId, installationId);
  const handful: Handful = { installationId, content, policyVersion: policyVersion ?? 0, keys: null, found: ids.length, ready: [], closed: 0, quiet: 0, waiting: [] };
  if (ids.length === 0) return handful;

  const rows = (await c.query<{
    id: string; subscription_id: string; attempt_count: number; visitor_id: string; client_consent_id: string; secret_ciphertext: Buffer; key_id: string;
    weekly_max: number | null; refusal: string | null; quiet_until: Date | null; variant: string | null;
  }>(
    `SELECT s.id, s.subscription_id, s.attempt_count, s.variant, sub.visitor_id, sub.client_consent_id, sub.secret_ciphertext, sub.key_id, inst.push_weekly_max AS weekly_max,
            CASE WHEN s.status = 'sending' AND s.handed_over_at IS NOT NULL THEN '${RESULT_UNKNOWN}'
                 WHEN s.next_attempt_at < now() - make_interval(hours => $2) THEN 'expired'
                 WHEN sub.status <> 'active' THEN 'subscription_not_active'
                 WHEN NOT ${consentGrantedSql('sub', '$3::int')} THEN 'consent_required' END AS refusal,
            ${quietUntilSql('now()')} AS quiet_until
       FROM engage.website_push_sends s
       JOIN engage.website_push_subscriptions sub ON sub.id = s.subscription_id
       JOIN engage.website_installations inst ON inst.id = sub.installation_id
       LEFT JOIN engage.tenant_settings ts ON ts.organization_id = s.organization_id
      WHERE s.id = ANY($1::uuid[])
      ORDER BY s.next_attempt_at`, [ids, SEND_LIFETIME_HOURS, policyVersion])).rows;

  const open = rows.filter((r) => !r.refusal && !r.quiet_until);
  const weekly = open.some((r) => r.weekly_max !== null);
  const locked = weekly ? await lockVisitorWeeks(c, open.map((r) => r.visitor_id)) : null;
  // After the locks, in a statement of its own: it sees what the other server wrote before it let go.
  const weeks = weekly ? await weekStates(c, open.map((r) => r.subscription_id), campaignId) : null;
  handful.keys = open.length > 0 ? await loadVapidKeysOn(c, orgId, installationId) : null;

  const changes: Change[] = [];
  const broken: string[] = [];
  const close = (id: string, code: string): void => { changes.push({ id, status: 'failed', code, attempt: true }); handful.closed += 1; };
  for (const r of rows) {
    if (r.refusal) { close(r.id, r.refusal); continue; }
    if (r.quiet_until) { changes.push({ id: r.id, status: 'queued', code: QUIET_HOURS, at: r.quiet_until }); handful.quiet += 1; continue; }
    if (locked && !locked.has(r.visitor_id)) { handful.waiting.push(r.id); continue; }
    const week = weeks?.get(r.subscription_id);
    if (week === 'reached') { close(r.id, WEEKLY_LIMIT); continue; }
    if (week === 'undecided') { handful.waiting.push(r.id); continue; }
    if (!handful.keys) { close(r.id, 'vapid_unavailable'); continue; }
    try {
      const secrets = decryptPushSubscription(r.secret_ciphertext, r.key_id, { organizationId: orgId, installationId, visitorId: r.visitor_id });
      handful.ready.push({ id: r.id, subscriptionId: r.subscription_id, visitorId: r.visitor_id, clientConsentId: r.client_consent_id, attemptCount: r.attempt_count, secrets,
        ...(titleB !== null && (r.variant === 'b' || r.variant === 'rest_b') ? { title: titleB, body: bodyB } : { title, body }) });
      changes.push({ id: r.id, status: 'sending' });
    } catch (err) {
      // A key this server does not have is the server's fault: nothing is taken, and no subscriber is lost over it.
      if (!(err instanceof PushSubscriptionInvalidError)) throw err;
      close(r.id, 'subscription_corrupt');
      broken.push(r.subscription_id);
    }
  }
  await write(c, orgId, changes);
  await invalidate(c, broken);
  return handful;
}

/** Null: it was not handed over after all, and goes back untouched. */
export interface SendResult { send: ReadySend; outcome: SendOutcome | null }

function changeFor({ send, outcome }: SendResult, canceled: boolean): Change {
  if (outcome?.kind === 'accepted') return { id: send.id, status: 'accepted', statusCode: outcome.statusCode, attempt: true };
  if (outcome?.kind === 'failed') return { id: send.id, status: 'failed', code: outcome.code, attempt: true };
  if (canceled) return { id: send.id, status: 'failed', code: 'campaign_canceled', attempt: outcome !== null };
  if (!outcome) return { id: send.id, status: 'queued' };
  if (send.attemptCount + 1 >= MAX_ATTEMPTS) return { id: send.id, status: 'failed', code: `${outcome.code}_exhausted`, attempt: true };
  // Doubles from BACKOFF_BASE_SECONDS, at most an hour. A Retry-After of the push service wins.
  const delayMs = outcome.retryAfterMs ?? Math.min(3_600_000, BACKOFF_BASE_SECONDS * 1000 * 2 ** send.attemptCount);
  return { id: send.id, status: 'queued', code: outcome.code, attempt: true, delayMs };
}

async function record(orgId: string, campaignId: string, handful: Handful, results: SendResult[]): Promise<void> {
  await withEngageTenant(orgId, async (c) => {
    // Cancelling and resuming lock the campaign first too. So a send that goes back to the queue is seen by the
    // cancellation, or sees it, and never waits forever in a cancelled campaign.
    const status = (await c.query<{ status: string }>(`SELECT status FROM engage.website_push_campaigns WHERE id = $1 FOR SHARE`, [campaignId])).rows[0]?.status;
    await write(c, orgId, results.map((r) => changeFor(r, status === 'canceled')));
    await invalidate(c, results.filter((r) => r.outcome?.kind === 'failed' && r.outcome.invalidateSubscription).map((r) => r.send.subscriptionId));
    const accepted = results.filter((r) => r.outcome?.kind === 'accepted').map((r) => r.send);
    if (accepted.length === 0) return;
    await c.query('SAVEPOINT push_delivered_events');
    try {
      await recordDeliveredEvents(c, orgId, campaignId, handful, accepted);
    } catch (err) { // the figure is lost, not the fact that it was sent
      await c.query('ROLLBACK TO SAVEPOINT push_delivered_events');
      logError('website push: delivered events not recorded', { organizationId: orgId, campaignId, ...errorFields(err) });
    }
  });
}

/**
 * The push service has answered. Whatever goes wrong from here on, nothing is sent again: a failed write is tried a few
 * times, and if the database stays away the sends are closed as `result_unknown` once their lease is over.
 */
export async function recordResults(orgId: string, campaignId: string, handful: Handful, results: SendResult[]): Promise<void> {
  for (let n = 1; ; n++) {
    try { return await record(orgId, campaignId, handful, results); } catch (err) {
      if (n === 3) throw err;
      await new Promise((r) => { setTimeout(r, 250 * n); });
    }
  }
}

/**
 * engage.website_events gets the record, not website_push_sends alone, so "did a push lead to a purchase" is one table to
 * query (architecture doc §4). No fresh consent check: it passed moments ago. website_event_keys makes one send one event,
 * as for every other writer (events.ts).
 */
async function recordDeliveredEvents(c: PoolClient, orgId: string, campaignId: string, handful: Handful, sends: ReadySend[]): Promise<void> {
  await c.query('SELECT engage.ensure_website_event_partition(now())');
  await c.query(
    `WITH src AS (
       SELECT gen_random_uuid() AS id, 'push-delivered-' || x.send AS key, x.visitor, x.consent FROM unnest($3::uuid[], $4::uuid[], $5::uuid[]) AS x(send, visitor, consent)
     ), fresh AS (
       INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at)
       SELECT $1, $2, key, id, now() FROM src ON CONFLICT DO NOTHING RETURNING event_id
     )
     INSERT INTO engage.website_events (id, organization_id, installation_id, visitor_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at)
     SELECT src.id, $1, $2, src.visitor, src.consent, src.key, 'push_delivered', 'website_marketing', $6, $7::jsonb, now()
       FROM src JOIN fresh ON fresh.event_id = src.id`,
    [orgId, handful.installationId, sends.map((s) => s.id), sends.map((s) => s.visitorId), sends.map((s) => s.clientConsentId), handful.policyVersion, JSON.stringify({ campaignId })]);
}
