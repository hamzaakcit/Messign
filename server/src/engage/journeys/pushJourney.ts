import type { PoolClient } from 'pg';
import { errorFields, logError } from '../log.js';
import { isHttpsUrl, isSameOrigin } from '../website/pushCampaigns.js';
import { runsForBrowsers, type DefinitionIssue, type JourneyDefinition, type JourneyStep } from './definition.js';
import { enroll } from './enroll.js';

/**
 * Journeys for new push subscribers (PX-09, ADR-049): what starts them, and what a push step does. The push step is also that of
 * the journeys for a cart left on the website (cartJourney.ts).
 *
 * A push step does not send. It queues a send on a row of engage.website_push_campaigns that belongs to the step, and the push
 * dispatcher (website/pushDispatch.ts) does the rest as for any campaign: the send switches, the website's state, consent right
 * before the send, quiet hours, the weekly limit, retries and the browser's reports.
 */

type PushStep = Extract<JourneyStep, { type: 'push' }>;

/** The website exists, and every page a push opens is on it: the worker in the browser refuses any other. */
export async function websiteIssues(c: PoolClient, orgId: string, d: JourneyDefinition): Promise<DefinitionIssue[]> {
  if (!runsForBrowsers(d) || !('website' in d.trigger)) return [];
  const origin = (await c.query<{ origin: string }>(
    `SELECT origin FROM engage.website_installations WHERE organization_id = $1 AND id = $2`, [orgId, d.trigger.website])).rows[0]?.origin;
  if (!origin) return [{ path: 'trigger.website', message: 'no website with this id' }];
  return d.steps.flatMap((s) => (s.type !== 'push' ? [] : [
    ...(s.url && !isSameOrigin(s.url, origin) ? [{ path: `steps.${s.id}.url`, message: `must be a page on ${origin}` }] : []),
    ...(['icon', 'image'] as const).filter((k) => s[k] && !isHttpsUrl(s[k]!)).map((k) => ({ path: `steps.${s.id}.${k}`, message: 'must be an https address' })),
  ]));
}

/**
 * A browser has just subscribed: it enters every running journey that waits for that on this website. Inside the transaction
 * of the subscription; a failure here never costs the subscription. True when something started.
 */
export async function startPushJourneys(c: PoolClient, orgId: string, installationId: string, visitorId: string, subscriptionId: string): Promise<boolean> {
  await c.query('SAVEPOINT push_journeys');
  try {
    const running = (await c.query<{ journey_id: string; version_id: string; definition: JourneyDefinition }>(
      `SELECT journey_id, id AS version_id, definition FROM engage.journey_versions
        WHERE organization_id = $1 AND activated_at IS NOT NULL AND deactivated_at IS NULL
          AND definition->'trigger'->>'type' = 'push_subscribed' AND definition->'trigger'->>'website' = $2
        ORDER BY journey_id`, [orgId, installationId])).rows;
    const now = new Date();
    let started = false;
    for (const j of running) {
      const out = await enroll(c, orgId, {
        journeyId: j.journey_id, versionId: j.version_id, visitorId, kind: 'push_subscribed', key: `push:${subscriptionId}:${now.getTime()}`,
        requestHash: null, payload: {}, enteredAt: now, definition: j.definition, now,
      });
      if ('id' in out) started = true;
    }
    await c.query('RELEASE SAVEPOINT push_journeys');
    return started;
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT push_journeys');
    logError('journeys for a new push subscriber not started', { organizationId: orgId, installationId, ...errorFields(err) });
    return false;
  }
}

/**
 * Queues the step's push for the browser. In the enrollment's transaction, and the step is recorded in it too, so running it
 * again never queues a second one. The first time this step sends to a browser is round 1; a browser that entered the journey
 * again gets round 2. Each round is a row of its own, so the weekly limit counts each as one more notification.
 */
export async function queueStepPush(c: PoolClient, orgId: string, e: { versionId: string; visitorId: string }, step: PushStep): Promise<'queued' | 'no_subscription' | 'journey_stopped'> {
  const subs = (await c.query<{ id: string; installation_id: string }>(
    `SELECT id, installation_id FROM engage.website_push_subscriptions
      WHERE organization_id = $1 AND visitor_id = $2 AND status = 'active' ORDER BY id FOR NO KEY UPDATE`, [orgId, e.visitorId])).rows;
  if (!subs.length) return 'no_subscription';
  const ids = subs.map((s) => s.id);
  const round = (await c.query<{ n: number }>(
    `SELECT COALESCE(max(k.journey_round), 0) + 1 AS n
       FROM engage.website_push_campaigns k JOIN engage.website_push_sends s ON s.campaign_id = k.id
      WHERE k.organization_id = $1 AND k.journey_version_id = $2 AND k.journey_step = $3 AND s.subscription_id = ANY($4::uuid[])`,
    [orgId, e.versionId, step.id, ids])).rows[0]!.n;
  await c.query(
    `INSERT INTO engage.website_push_campaigns
       (organization_id, installation_id, name, title, body, icon_url, image_url, destination_url, status, scheduled_at, journey_version_id, journey_step, journey_round)
     SELECT $1, $2, j.name, $3, $4, $5, $6, $7, 'scheduled', now(), v.id, $9, $10
       FROM engage.journey_versions v JOIN engage.journeys j ON j.organization_id = v.organization_id AND j.id = v.journey_id
      WHERE v.organization_id = $1 AND v.id = $8
     ON CONFLICT (organization_id, journey_version_id, journey_step, journey_round) DO NOTHING`,
    [orgId, subs[0]!.installation_id, step.title, step.body ?? null, step.icon ?? null, step.image ?? null, step.url ?? null, e.versionId, step.id, round]);
  // Stopping the journey changes this row, so it either sees the send below or is seen here.
  const row = (await c.query<{ id: string }>(
    `SELECT id FROM engage.website_push_campaigns WHERE organization_id = $4 AND journey_version_id = $1 AND journey_step = $2 AND journey_round = $3 AND status <> 'canceled' FOR SHARE`,
    [e.versionId, step.id, round, orgId])).rows[0];
  if (!row) return 'journey_stopped';
  await c.query(
    `INSERT INTO engage.website_push_sends (organization_id, campaign_id, subscription_id) SELECT $1, $2, unnest($3::uuid[])`, [orgId, row.id, ids]);
  return 'queued';
}

/** A stopped journey sends nothing more, also not what it had queued. */
export async function stopJourneyPushes(c: PoolClient, orgId: string, journeyId: string): Promise<void> {
  const rows = (await c.query<{ id: string }>(
    `UPDATE engage.website_push_campaigns k SET status = 'canceled', updated_at = now()
       FROM engage.journey_versions v
      WHERE v.organization_id = $1 AND v.journey_id = $2 AND k.organization_id = $1 AND k.journey_version_id = v.id AND k.status <> 'canceled'
      RETURNING k.id`, [orgId, journeyId])).rows;
  if (!rows.length) return;
  await c.query(
    `UPDATE engage.website_push_sends SET status = 'failed', error_code = 'journey_stopped', updated_at = now()
      WHERE campaign_id = ANY($1::uuid[]) AND status = 'queued'`, [rows.map((r) => r.id)]);
}
