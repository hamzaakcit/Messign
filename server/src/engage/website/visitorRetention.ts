import { withEngageScheduler, withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';

const ORG_BATCH = 100;
const ROW_BATCH = 500;

export interface VisitorRetentionCounts {
  wiped: number;
  deletedRevoked: number;
  deletedExpired: number;
  deletedWithdrawn: number;
}

export interface VisitorRetentionStats extends VisitorRetentionCounts {
  organizations: number;
  failed: number;
}

/** Tests replace the per-tenant delete to prove a later organization still commits and a retry finishes the rest. */
export const visitorRetentionDeps = {
  cleanOrganization: cleanVisitorOrganization,
};

/**
 * Hourly retention. The API already refuses an expired recovery blob; this deletes the ciphertext
 * and the rows that have been invalid for 30 days. Running it twice deletes nothing the second time.
 */
export async function runVisitorRetention(): Promise<VisitorRetentionStats> {
  const orgs = await withEngageScheduler(async (c) => {
    const r = await c.query<{ organization_id: string }>(
      `SELECT organization_id FROM engage.visitor_retention_work($1)`,
      [ORG_BATCH],
    );
    return r.rows.map((row) => row.organization_id);
  });
  const stats: VisitorRetentionStats = {
    organizations: orgs.length, wiped: 0, deletedRevoked: 0, deletedExpired: 0, deletedWithdrawn: 0, failed: 0,
  };
  for (const orgId of orgs) {
    try {
      const counts = await visitorRetentionDeps.cleanOrganization(orgId);
      stats.wiped += counts.wiped;
      stats.deletedRevoked += counts.deletedRevoked;
      stats.deletedExpired += counts.deletedExpired;
      stats.deletedWithdrawn += counts.deletedWithdrawn;
    } catch {
      stats.failed += 1;
    }
  }
  if (stats.wiped || stats.deletedRevoked || stats.deletedExpired || stats.deletedWithdrawn || stats.failed) {
    logInfo('visitor retention', {
      organizations: stats.organizations,
      wiped: stats.wiped,
      deletedRevoked: stats.deletedRevoked,
      deletedExpired: stats.deletedExpired,
      deletedWithdrawn: stats.deletedWithdrawn,
      failed: stats.failed,
    });
  }
  if (stats.failed > 0) throw new Error(`visitor retention failed for ${stats.failed} organization(s)`);
  return stats;
}

/** One tenant, one transaction, bounded deletes. A second call matches no remaining rows. */
export async function cleanVisitorOrganization(orgId: string): Promise<VisitorRetentionCounts> {
  return withEngageTenant(orgId, async (c) => {
    const wiped = await c.query(
      `WITH due AS (
         SELECT id FROM engage.website_visitors
          WHERE organization_id = $1 AND recovery_ciphertext IS NOT NULL AND recovery_expires_at <= now()
          LIMIT $2
       )
       UPDATE engage.website_visitors AS v
          SET recovery_ciphertext = NULL, recovery_key_id = NULL, recovery_expires_at = NULL
         FROM due
        WHERE v.id = due.id`,
      [orgId, ROW_BATCH],
    );
    const deletedRevoked = await c.query(
      `WITH due AS (
         SELECT id FROM engage.website_visitors
          WHERE organization_id = $1 AND revoked_at IS NOT NULL AND revoked_at < now() - interval '30 days'
          LIMIT $2
       )
       DELETE FROM engage.website_visitors AS v USING due WHERE v.id = due.id`,
      [orgId, ROW_BATCH],
    );
    const deletedExpired = await c.query(
      `WITH due AS (
         SELECT id FROM engage.website_visitors
          WHERE organization_id = $1 AND revoked_at IS NULL AND expires_at < now() - interval '30 days'
          LIMIT $2
       )
       DELETE FROM engage.website_visitors AS v USING due WHERE v.id = due.id`,
      [orgId, ROW_BATCH],
    );
    const deletedWithdrawn = await c.query(
      `WITH due AS (
         SELECT id FROM engage.website_visitors
          WHERE organization_id = $1 AND storage_withdrawn_at IS NOT NULL
            AND storage_withdrawn_at < now() - interval '30 days'
          LIMIT $2
       )
       DELETE FROM engage.website_visitors AS v USING due WHERE v.id = due.id`,
      [orgId, ROW_BATCH],
    );
    return {
      wiped: wiped.rowCount ?? 0,
      deletedRevoked: deletedRevoked.rowCount ?? 0,
      deletedExpired: deletedExpired.rowCount ?? 0,
      deletedWithdrawn: deletedWithdrawn.rowCount ?? 0,
    };
  });
}
