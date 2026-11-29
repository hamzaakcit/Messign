import { withEngageScheduler, withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { JOB_NAMES, registerJobHandler, scheduleJob } from '../../services/jobQueue.js';
import { tracked } from '../ops/errors.js';

const ORG_BATCH = 100;
const TOUCHED_WINDOW = "interval '2 hours'";

export interface RollupStats {
  organizations: number;
  bucketsUpdated: number;
  failed: number;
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
export async function runEventsRollup(): Promise<RollupStats> {
  const orgs = await withEngageScheduler(async (c) => {
    const r = await c.query<{ organization_id: string }>(
      `SELECT organization_id FROM engage.website_events_rollup_work($1)`,
      [ORG_BATCH],
    );
    return r.rows.map((row) => row.organization_id);
  });
  const stats: RollupStats = { organizations: orgs.length, bucketsUpdated: 0, failed: 0 };
  for (const orgId of orgs) {
    try {
      stats.bucketsUpdated += await eventsRollupDeps.rollupOrganization(orgId);
    } catch {
      stats.failed += 1;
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

async function rollupOrganization(orgId: string): Promise<number> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `INSERT INTO engage.website_event_daily_stats (organization_id, installation_id, day, event_name, event_count, unique_visitors, updated_at)
       SELECT $1, e.installation_id, (e.occurred_at AT TIME ZONE 'UTC')::date AS day, e.name,
              count(*)::int, count(DISTINCT e.visitor_id)::int, now()
         FROM engage.website_events e
        WHERE (e.installation_id, (e.occurred_at AT TIME ZONE 'UTC')::date, e.name) IN (
           SELECT DISTINCT installation_id, (occurred_at AT TIME ZONE 'UTC')::date, name
             FROM engage.website_events
            WHERE received_at >= now() - ${TOUCHED_WINDOW}
        )
        GROUP BY e.installation_id, (e.occurred_at AT TIME ZONE 'UTC')::date, e.name
        ON CONFLICT (installation_id, day, event_name) DO UPDATE
          SET event_count = EXCLUDED.event_count, unique_visitors = EXCLUDED.unique_visitors, updated_at = EXCLUDED.updated_at`,
      [orgId],
    );
    return r.rowCount ?? 0;
  });
}

export async function registerEngageWebsiteEventsRollupJob(): Promise<void> {
  await registerJobHandler(JOB_NAMES.ENGAGE_WEBSITE_EVENTS_ROLLUP, tracked('website_events_rollup_job', async () => {
    await runEventsRollup();
  }), { batchSize: 1 });
  await scheduleJob(JOB_NAMES.ENGAGE_WEBSITE_EVENTS_ROLLUP, '17 * * * *');
  logInfo('website events rollup job registered');
}
