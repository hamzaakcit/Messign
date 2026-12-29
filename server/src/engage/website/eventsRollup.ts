import { withEngageScheduler, withEngageTenant } from '../db.js';
import { logError, logInfo } from '../log.js';
import { JOB_NAMES, registerJobHandler, scheduleJob } from '../../services/jobQueue.js';
import { tracked } from '../ops/errors.js';
import { runPopupCounts } from './popupCounts.js';

const ORG_BATCH = 100;
const TOUCHED_WINDOW = "interval '2 hours'";

export interface RollupStats {
  organizations: number;
  bucketsUpdated: number;
  failed: number;
}

export interface RollupOptions {
  /** Narrows a run to some shops (tests running in parallel, whose shops may be deleted at any moment). */
  onlyOrganizations?: string[];
}

/** Tests replace this to prove a later organization still commits after one fails. */
export const eventsRollupDeps = { rollupOrganization };

/**
 * Hourly. Recomputes, not increments: finds (installation, day, name) buckets with anything newly
 * *received* in the last two hours (not occurred_at — a retried or backdated submission still needs
 * its bucket recounted even though its own event time is not recent), then fully recounts each touched
 * bucket from every matching row and upserts it. Re-running this twice in a row changes nothing, since
 * the second run finds nothing newly received and so has no touched buckets to recompute.
 */
export async function runEventsRollup(opts: RollupOptions = {}): Promise<RollupStats> {
  const orgs = await withEngageScheduler(async (c) => {
    const r = await c.query<{ organization_id: string }>(
      // Narrowed from the whole list: the function takes its limit before this filter, in no particular order.
      `SELECT organization_id FROM engage.website_events_rollup_work(CASE WHEN $2::uuid[] IS NULL THEN $1::int END)
        WHERE $2::uuid[] IS NULL OR organization_id = ANY($2::uuid[])`,
      [ORG_BATCH, opts.onlyOrganizations ?? null],
    );
    return r.rows.map((row) => row.organization_id);
  });
  const stats: RollupStats = { organizations: orgs.length, bucketsUpdated: 0, failed: 0 };
  for (const orgId of orgs) {
    try {
      stats.bucketsUpdated += await eventsRollupDeps.rollupOrganization(orgId);
    } catch (err) {
      stats.failed += 1;
      logError('website events rollup: organization failed', { organizationId: orgId, ...reason(err) });
    }
  }
  if (stats.bucketsUpdated || stats.failed) {
    logInfo('website events rollup', { organizations: stats.organizations, bucketsUpdated: stats.bucketsUpdated, failed: stats.failed });
  }
  // Every organization still gets a turn (the loop above never stops early); this surfaces the
  // failure count to the caller only after that full pass, matching runVisitorRetention's contract.
  if (stats.failed > 0) throw new Error(`website events rollup failed for ${stats.failed} organization(s)`);
  return stats;
}

/** What failed, in the database's own code and the rule's name. Not the message: that can quote a row. */
function reason(err: unknown): { error: string; detail?: string } {
  if (!(err instanceof Error)) return { error: 'non-error thrown' };
  const { code, constraint } = err as { code?: unknown; constraint?: unknown };
  const detail = [code, constraint].filter((x) => typeof x === 'string').join(' ');
  return { error: err.name, ...(detail ? { detail } : {}) };
}

async function rollupOrganization(orgId: string): Promise<number> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `INSERT INTO engage.website_event_daily_stats (organization_id, installation_id, day, event_name, event_count, unique_visitors, updated_at)
       SELECT $1, t.installation_id, t.day, t.name, x.events, x.visitors, now()
         FROM (SELECT DISTINCT installation_id, (occurred_at AT TIME ZONE 'UTC')::date AS day, name
                 FROM engage.website_events
                WHERE organization_id = $1 AND received_at >= now() - ${TOUCHED_WINDOW}) t
         -- LATERAL: one bucket at a time through the index, so the history before those days is never read.
        CROSS JOIN LATERAL (
          SELECT count(*)::int AS events, count(DISTINCT e.visitor_id)::int AS visitors FROM engage.website_events e
           WHERE e.organization_id = $1 AND e.installation_id = t.installation_id AND e.name = t.name
             AND e.occurred_at >= t.day::timestamp AT TIME ZONE 'UTC' AND e.occurred_at < (t.day + 1)::timestamp AT TIME ZONE 'UTC') x
        ON CONFLICT (installation_id, day, event_name) DO UPDATE
          SET event_count = EXCLUDED.event_count, unique_visitors = EXCLUDED.unique_visitors, updated_at = EXCLUDED.updated_at`,
      [orgId],
    );
    return r.rowCount ?? 0;
  });
}

export async function registerEngageWebsiteEventsRollupJob(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_WEBSITE_EVENTS_ROLLUP, tracked('website_events_rollup_job', async () => {
    // Both always get their turn; a failure of either still reaches the operators.
    const done = await Promise.allSettled([runEventsRollup(), runPopupCounts()]);
    for (const d of done) if (d.status === 'rejected') throw d.reason;
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_WEBSITE_EVENTS_ROLLUP, '17 * * * *');
  logInfo('website events rollup job registered');
}
