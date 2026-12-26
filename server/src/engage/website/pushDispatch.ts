import * as webpush from 'web-push';
import type { PoolClient } from 'pg';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { decryptPushSubscription, type PushSubscriptionSecrets } from '../crypto.js';
import { logError, logInfo } from '../log.js';
import { JOB_NAMES, registerJobHandler, scheduleJob } from '../../services/jobQueue.js';
import { currentSendMode, webPushHold } from '../messaging/gate.js';
import { tracked } from '../ops/errors.js';
import { categoryGranted, publishedConsentVersion } from './consent.js';
import type { PushAction } from './pushCampaigns.js';
import { issueClickToken } from './pushClickToken.js';
import { deliverableInstallations, pushCampaignHold } from './pushHold.js';
import { deferQuietSends, lockVisitorWeek, QUIET_HOURS, quietUntilSql, reachedWeeklyLimit, WEEKLY_LIMIT } from './pushLimits.js';
import { loadVapidKeys, vapidSubject } from './pushVapid.js';

/**
 * Phase 7c: delivery only. No campaign or audience API here (7d) — a send row already in
 * engage.website_push_sends is this job's whole input, created directly (by tests) until 7d's campaign
 * API exists to create them for real. Consent and subscription status are re-read here, at send time,
 * never trusted from whenever the send was queued (the spec's own "revalidate at send time" requirement).
 *
 * Click tracking (Phase 7.1): each accepted send's payload carries a clickToken (pushClickToken.ts) and the
 * absolute URL of the public click endpoint (pushClick.ts), read from ENGAGE_WEBSITE_PUBLIC_API_ORIGIN —
 * unset in a dev/test environment with no public origin to give, which degrades to "deliverable, not
 * clickable-tracked" rather than failing the send. Pause (Phase 7.1) is enforced in claimDueSends: a send
 * whose campaign is paused is simply never claimed, queued or not — resuming needs no code of its own here,
 * since the same consent/subscription revalidation below already runs fresh on every claim regardless of
 * how long a send sat paused.
 *
 * `receipts` in the payload tells the worker that this server also takes "received" and "closed" (ADR-040). Without it
 * the worker stays quiet: a server from before it would count them as clicks.
 *
 * Send switches (ADR-004, `webPushHold` in messaging/gate.ts): campaigns go out only with SEND_MODE=live and the
 * tenant's send_enabled on. Otherwise nothing is claimed and the sends stay `queued`; the switches are read again
 * before every network call. As with a held message, a send more than 24 hours overdue when sending resumes is
 * failed as `expired` rather than delivered late.
 *
 * The website's own state holds in the same way (pushHold.ts): while it is turned off, its domain proof is not current,
 * or it is in test mode, its sends are not claimed. Other websites of the same tenant are not affected.
 *
 * Quiet hours and the weekly limit (pushLimits.ts, ADR-046) are read here too, right before the send: in the visitor's
 * quiet hours a send stays `queued` until they end, and over the weekly limit it is closed as `weekly_limit`.
 */

const ORG_BATCH = 50;
/** More than ORG_BATCH are listed, so that tenants with sending off cannot take every place in a tick. */
const ORG_SCAN = 1000;
/** The send gate's default message lifetime (engage.messages.expires_at, migration 117). */
const SEND_LIFETIME_HOURS = 24;
const SEND_BATCH_PER_ORG = 50;
const LEASE_SECONDS = 120;
const MAX_ATTEMPTS = 5;
const BACKOFF_BASE_SECONDS = 30;
const PUSH_TTL_SECONDS = 4 * 24 * 60 * 60; // 4 days: long enough to matter, short enough not to surprise someone days later

export interface DispatchStats {
  organizations: number;
  accepted: number;
  failed: number;
}

interface ClaimedSend {
  id: string;
  campaign_id: string;
  subscription_id: string;
  attempt_count: number;
  title: string;
  body: string | null;
  icon_url: string | null;
  image_url: string | null;
  destination_url: string | null;
  actions: PushAction[];
  installation_id: string;
  visitor_id: string;
  client_consent_id: string | null;
  secret_ciphertext: Buffer;
  key_id: string;
  sub_status: string;
  expired: boolean;
  quiet_until: Date | null;
}

/** A push service that never answers must not hold up every other website's notifications. Tried again like any other
 * network error. */
const PUSH_TIMEOUT_MS = 10_000;

export type SendOutcome =
  | { kind: 'accepted'; statusCode: number }
  | { kind: 'retry'; code: string; retryAfterMs: number | null }
  | { kind: 'failed'; code: string; invalidateSubscription: boolean };

/** The actual network call, swappable in tests the same way eventsRollupDeps/engage's other job
 * dependencies already are — nothing here should ever make a real HTTPS call in CI. Exported so the
 * test-send feature (pushTestSend.ts) sends through the exact same path, never a second implementation. */
export const pushDispatchDeps = {
  sendWebPush: (subscription: webpush.PushSubscription, payload: string, options: webpush.RequestOptions) =>
    webpush.sendNotification(subscription, payload, options),
};

/** The public click endpoint's absolute URL, or null when this deployment hasn't configured one — a send
 * still goes out either way; it just carries no clickToken, so a click on it is simply never recorded. */
export function websitePushClickEndpoint(env: NodeJS.ProcessEnv = process.env): string | null {
  const origin = env.ENGAGE_WEBSITE_PUBLIC_API_ORIGIN?.trim();
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return new URL('/api/engage/website/v1/push/click', url).toString();
  } catch {
    return null;
  }
}

export async function runPushDispatch(): Promise<DispatchStats> {
  const stats: DispatchStats = { organizations: 0, accepted: 0, failed: 0 };
  if (currentSendMode() !== 'live') return stats; // before anything is read or claimed
  const orgs = await withEngageScheduler(async (c) => {
    const r = await c.query<{ organization_id: string }>(`SELECT organization_id FROM engage.website_push_dispatch_work($1)`, [ORG_SCAN]);
    return r.rows.map((row) => row.organization_id);
  });
  for (const orgId of orgs) {
    if (stats.organizations >= ORG_BATCH) break;
    try {
      const result = await dispatchOrganization(orgId);
      if (!result) continue; // held, or nothing to claim: does not use up a place in this tick
      stats.organizations += 1;
      stats.accepted += result.accepted;
      stats.failed += result.failed;
    } catch (err) {
      stats.failed += 1;
      logError('website push dispatch: organization failed', { organizationId: orgId, error: (err as Error).message });
    }
  }
  if (stats.accepted || stats.failed) logInfo('website push dispatch', { ...stats });
  return stats;
}

/**
 * Each send is processed under its own savepoint. `claimDueSends` already committed the `sending` claim
 * (within this same transaction, before any savepoint exists) for every row in the batch, so an exception
 * rolling one send's own writes back can never undo another send's already-finished outcome — including,
 * critically, one whose push the external service already accepted. A send left claimed by a thrown error
 * is picked up again once its lease expires (claimDueSends's stale-`sending` clause), the same recovery
 * dispatch.ts already relies on for a crashed worker.
 */
async function dispatchOrganization(orgId: string): Promise<{ accepted: number; failed: number } | null> {
  return withEngageTenant(orgId, async (c) => {
    if (await webPushHold(c, orgId, 'campaign')) return null;
    const installationIds = await deliverableInstallations(c, orgId);
    if (installationIds.length === 0) return null;
    await deferQuietSends(c, orgId, installationIds, SEND_LIFETIME_HOURS);
    const claimed = await claimDueSends(c, orgId, installationIds);
    if (claimed.length === 0) return null;
    let accepted = 0;
    let failed = 0;
    for (const row of claimed) {
      await c.query('SAVEPOINT push_send_process');
      try {
        const ok = await processSend(c, orgId, row);
        await c.query('RELEASE SAVEPOINT push_send_process');
        if (ok === true) accepted += 1; else if (ok === false) failed += 1;
      } catch (err) {
        await c.query('ROLLBACK TO SAVEPOINT push_send_process');
        failed += 1;
        logError('website push dispatch: send failed', { sendId: row.id, error: (err as Error).message });
      }
    }
    return { accepted, failed };
  });
}

/**
 * Claims up to SEND_BATCH_PER_ORG rows: due (`queued`, `next_attempt_at` past) or abandoned by a crashed
 * worker (`sending` past its lease). `SKIP LOCKED` lets concurrent workers split a batch without
 * blocking each other, the same concurrency shape dispatch.ts's claim_message already relies on.
 */
async function claimDueSends(c: PoolClient, orgId: string, installationIds: string[]): Promise<ClaimedSend[]> {
  const ids = await c.query<{ id: string }>(
    // NO KEY, so that a browser's receipt can point at a send that is still in this batch (pushClick.ts). `OF s` locks only website_push_sends rows, never the joined campaign row — an admin
    // pausing or resuming a campaign (a plain UPDATE on website_push_campaigns) never blocks on, or is
    // blocked by, a dispatch tick claiming that campaign's sends, or the reverse.
    `WITH due AS (
       SELECT s.id FROM engage.website_push_sends s
       JOIN engage.website_push_campaigns cmp ON cmp.id = s.campaign_id
        WHERE s.organization_id = $1
          AND cmp.status <> 'paused'
          AND cmp.installation_id = ANY($4::uuid[])
          AND ((s.status = 'queued' AND s.next_attempt_at <= now())
            OR (s.status = 'sending' AND s.claimed_at < now() - ($2::text || ' seconds')::interval))
        ORDER BY s.next_attempt_at
        LIMIT $3
        FOR NO KEY UPDATE OF s SKIP LOCKED
     )
     UPDATE engage.website_push_sends s
        SET status = 'sending', claimed_at = now(), updated_at = now()
       FROM due
      WHERE s.id = due.id
    RETURNING s.id`,
    [orgId, LEASE_SECONDS, SEND_BATCH_PER_ORG, installationIds],
  );
  if (ids.rows.length === 0) return [];
  const rows = await c.query<ClaimedSend>(
    `SELECT s.id, s.campaign_id, s.subscription_id, s.attempt_count,
            cmp.title, cmp.body, cmp.icon_url, cmp.image_url, cmp.destination_url, cmp.actions,
            sub.installation_id, sub.visitor_id, sub.client_consent_id, sub.secret_ciphertext, sub.key_id, sub.status AS sub_status,
            s.next_attempt_at < now() - make_interval(hours => $2) AS expired,
            ${quietUntilSql('now()')} AS quiet_until
       FROM engage.website_push_sends s
       JOIN engage.website_push_campaigns cmp ON cmp.id = s.campaign_id
       JOIN engage.website_push_subscriptions sub ON sub.id = s.subscription_id
       JOIN engage.website_installations inst ON inst.id = sub.installation_id
       LEFT JOIN engage.tenant_settings ts ON ts.organization_id = s.organization_id
      WHERE s.id = ANY($1::uuid[])`,
    [ids.rows.map((row) => row.id), SEND_LIFETIME_HOURS],
  );
  return rows.rows;
}

/** True on success (including a permanent failure that is still a handled, finished outcome) — false only
 * counts as "failed" in the stats, not as a crash; a retry schedules the next attempt and returns true. Null when the
 * claim is released and nothing is counted: sending or the website was switched off while the batch was running, it is
 * night for the visitor, or another server is busy with the same visitor. */
async function processSend(c: PoolClient, orgId: string, row: ClaimedSend): Promise<boolean | null> {
  if (row.expired) {
    await finish(c, row, { kind: 'failed', code: 'expired', invalidateSubscription: false });
    return false;
  }

  if (row.sub_status !== 'active') {
    await finish(c, row, { kind: 'failed', code: 'subscription_not_active', invalidateSubscription: false });
    return false;
  }

  const published = await publishedConsentVersion(c, orgId, row.installation_id);
  const granted = row.client_consent_id != null && published != null
    && await categoryGranted(c, orgId, row.installation_id, row.client_consent_id, 'website_marketing', published);
  if (!granted) {
    await finish(c, row, { kind: 'failed', code: 'consent_required', invalidateSubscription: false });
    return false;
  }

  if (row.quiet_until) {
    await release(c, row, row.quiet_until);
    return null;
  }
  if (!await lockVisitorWeek(c, row.visitor_id)) {
    await release(c, row);
    return null;
  }
  if (await reachedWeeklyLimit(c, row.subscription_id, row.campaign_id)) {
    await finish(c, row, { kind: 'failed', code: WEEKLY_LIMIT, invalidateSubscription: false });
    return false;
  }

  const keys = await loadVapidKeys(orgId, row.installation_id);
  if (!keys) {
    await finish(c, row, { kind: 'failed', code: 'vapid_unavailable', invalidateSubscription: false });
    return false;
  }

  let secrets: PushSubscriptionSecrets;
  try {
    secrets = decryptPushSubscription(row.secret_ciphertext, row.key_id, {
      organizationId: orgId, installationId: row.installation_id, visitorId: row.visitor_id,
    });
  } catch {
    await finish(c, row, { kind: 'failed', code: 'subscription_corrupt', invalidateSubscription: true });
    return false;
  }

  const clickEndpoint = websitePushClickEndpoint();
  const payload = JSON.stringify({
    title: row.title,
    body: row.body ?? undefined,
    icon: row.icon_url ?? undefined,
    image: row.image_url ?? undefined,
    url: row.destination_url ?? undefined,
    actions: row.actions.length > 0 ? row.actions : undefined,
    clickEndpoint: clickEndpoint ?? undefined,
    clickToken: clickEndpoint ? issueClickToken(row.id, orgId) : undefined,
    receipts: clickEndpoint ? true : undefined,
  });

  if (await pushCampaignHold(c, orgId, row.installation_id)) {
    await release(c, row);
    return null;
  }

  const outcome = await sendOne(secrets, payload, keys);
  if (outcome.kind === 'accepted') {
    await finish(c, row, outcome);
    await recordDeliveredEvent(c, orgId, row, published!);
    return true;
  }
  if (outcome.kind === 'failed') {
    await finish(c, row, outcome);
    return false;
  }
  return await scheduleRetry(c, row, outcome);
}

/** Gives a claimed send back untouched, or, with a time, for after the visitor's quiet hours. */
async function release(c: PoolClient, row: ClaimedSend, quietUntil: Date | null = null): Promise<void> {
  await c.query(
    `UPDATE engage.website_push_sends
        SET status = 'queued', claimed_at = NULL, updated_at = now(),
            next_attempt_at = COALESCE($2::timestamptz, next_attempt_at), error_code = CASE WHEN $2::timestamptz IS NULL THEN error_code ELSE $3 END
      WHERE id = $1`, [row.id, quietUntil, QUIET_HOURS]);
}

/** Exported for pushTestSend.ts — same network call and error classification as a real dispatch, so a test
 * send's "accepted"/"failed" result means exactly what it means for a real campaign. */
export async function sendOne(secrets: PushSubscriptionSecrets, payload: string, keys: { publicKey: string; privateKey: string }): Promise<SendOutcome> {
  if (currentSendMode() === 'off') throw new Error('send_mode_off'); // the one network call: closed whoever calls it
  try {
    const result = await pushDispatchDeps.sendWebPush(
      { endpoint: secrets.endpoint, keys: { p256dh: secrets.p256dh, auth: secrets.auth } },
      payload,
      { vapidDetails: { subject: vapidSubject(), publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: PUSH_TTL_SECONDS, timeout: PUSH_TIMEOUT_MS },
    );
    return { kind: 'accepted', statusCode: result.statusCode };
  } catch (err) {
    return classifyError(err);
  }
}

/** 404/410: the push service says this subscription will never work again — the protocol's own signal,
 * not a guess, so the subscription is invalidated immediately. 429/5xx: transient, retried with backoff
 * (honoring Retry-After when the service sent one). Anything else: a permanent failure for this send only.
 * Exported for pushTestSend.ts, which has no retry queue of its own but still needs the same classification
 * to decide, and report, "accepted" vs. "failed" and whether to invalidate the subscription. */
export function classifyError(err: unknown): SendOutcome {
  if (err instanceof webpush.WebPushError) {
    const status = err.statusCode;
    if (status === 404 || status === 410) return { kind: 'failed', code: 'gone', invalidateSubscription: true };
    if (status === 429) return { kind: 'retry', code: 'rate_limited', retryAfterMs: parseRetryAfter(err.headers) };
    if (status >= 500) return { kind: 'retry', code: `server_${status}`, retryAfterMs: null };
    return { kind: 'failed', code: `rejected_${status}`, invalidateSubscription: false };
  }
  return { kind: 'retry', code: 'network', retryAfterMs: null };
}

function parseRetryAfter(headers: Record<string, string> | undefined): number | null {
  const raw = headers?.['retry-after'];
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const when = Date.parse(raw);
  return Number.isFinite(when) ? Math.max(0, when - Date.now()) : null;
}

async function finish(c: PoolClient, row: ClaimedSend, outcome: Extract<SendOutcome, { kind: 'accepted' | 'failed' }>): Promise<void> {
  const status = outcome.kind === 'accepted' ? 'accepted' : 'failed';
  const code = outcome.kind === 'accepted' ? null : outcome.code;
  const statusCode = outcome.kind === 'accepted' ? outcome.statusCode : null;
  await c.query(
    `UPDATE engage.website_push_sends
        SET status = $2, provider_status_code = $3, error_code = $4, attempt_count = attempt_count + 1, updated_at = now(),
            accepted_at = CASE WHEN $2 = 'accepted' THEN now() ELSE accepted_at END
      WHERE id = $1`,
    [row.id, status, statusCode, code],
  );
  if (outcome.kind === 'failed' && outcome.invalidateSubscription) {
    await c.query(
      `UPDATE engage.website_push_subscriptions SET status = 'invalid', updated_at = now() WHERE id = $1 AND status <> 'revoked'`,
      [row.subscription_id],
    );
  }
}

/** Backoff doubles from BACKOFF_BASE_SECONDS, capped at one hour, same shape as dispatch.ts's own retry
 * schedule — a Retry-After from the push service wins when the service gave one. */
async function scheduleRetry(c: PoolClient, row: ClaimedSend, outcome: Extract<SendOutcome, { kind: 'retry' }>): Promise<boolean> {
  const nextAttempt = row.attempt_count + 1;
  if (nextAttempt >= MAX_ATTEMPTS) {
    await finish(c, row, { kind: 'failed', code: `${outcome.code}_exhausted`, invalidateSubscription: false });
    return false;
  }
  const backoffMs = outcome.retryAfterMs ?? Math.min(3_600_000, BACKOFF_BASE_SECONDS * 1000 * 2 ** row.attempt_count);
  await c.query(
    `UPDATE engage.website_push_sends
        SET status = 'queued', attempt_count = attempt_count + 1, next_attempt_at = now() + ($2::text || ' milliseconds')::interval,
            error_code = $3, updated_at = now()
      WHERE id = $1`,
    [row.id, backoffMs, outcome.code],
  );
  return true;
}

/**
 * engage.website_events gets the record, not website_push_sends alone — so "did a push lead to a purchase"
 * is one table to query, the same reasoning the architecture doc gives for this choice (§4). No fresh
 * consent check here: categoryGranted already passed moments ago in the same transaction. Writes
 * website_event_keys too, the same dedup convention every other website_events writer follows (events.ts's
 * insertOne) — the outer per-send savepoint should already keep one send from ever reaching this twice,
 * but the key makes that a guarantee rather than an inference.
 */
async function recordDeliveredEvent(c: PoolClient, orgId: string, row: ClaimedSend, policyVersion: number): Promise<void> {
  await c.query('SELECT engage.ensure_website_event_partition(now())');
  const clientEventId = `push-delivered-${row.id}`;
  await c.query('SAVEPOINT push_delivered_event');
  try {
    const inserted = await c.query<{ id: string }>(
      `INSERT INTO engage.website_events (
         organization_id, installation_id, visitor_id, client_consent_id, client_event_id,
         name, category, policy_version, properties, occurred_at
       ) VALUES ($1, $2, $3, $4, $5, 'push_delivered', 'website_marketing', $6, $7::jsonb, now())
       RETURNING id`,
      [orgId, row.installation_id, row.visitor_id, row.client_consent_id, clientEventId, policyVersion, JSON.stringify({ campaignId: row.campaign_id })],
    );
    await c.query(
      `INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at)
       VALUES ($1, $2, $3, $4, now())`,
      [orgId, row.installation_id, clientEventId, inserted.rows[0]!.id],
    );
    await c.query('RELEASE SAVEPOINT push_delivered_event');
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT push_delivered_event');
    if ((err as { code?: string }).code !== '23505') throw err; // a replayed dispatch tick for the same send: already recorded
  }
}

export async function registerEngageWebsitePushDispatchJob(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_WEBSITE_PUSH_DISPATCH, tracked('website_push_dispatch_job', async () => {
    await runPushDispatch();
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_WEBSITE_PUSH_DISPATCH, '* * * * *');
  logInfo('website push dispatch job registered');
}
