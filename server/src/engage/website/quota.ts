import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';

/** UTC day, so a quota window does not depend on the server's local zone. */
export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Atomically consume one resolve against the daily cap.
 * The insert-then-conditional-update runs in one transaction, so concurrent callers cannot pass the cap.
 * Returns false when the cap is already reached. The row is unchanged in that case.
 */
export async function consumeResolveQuota(orgId: string, installationId: string, day: string, limit: number): Promise<boolean> {
  if (!Number.isInteger(limit) || limit < 1) return false;
  return withEngageTenant(orgId, async (c) => {
    await c.query(
      `INSERT INTO engage.website_quota_buckets (organization_id, installation_id, day, resolve_count, event_count)
       VALUES ($1, $2, $3::date, 0, 0)
       ON CONFLICT (installation_id, day) DO NOTHING`,
      [orgId, installationId, day],
    );
    const r = await c.query(
      `UPDATE engage.website_quota_buckets
          SET resolve_count = resolve_count + 1
        WHERE organization_id = $1 AND installation_id = $2 AND day = $3::date AND resolve_count < $4
        RETURNING resolve_count`,
      [orgId, installationId, day, limit],
    );
    return (r.rowCount ?? 0) > 0;
  });
}

/**
 * Consume one visitor create against the daily cap, on the caller's transaction.
 * A rollback of that transaction undoes the increment. Replays must not call this.
 */
export async function consumeVisitorQuotaOn(c: PoolClient, orgId: string, installationId: string, day: string, limit: number): Promise<boolean> {
  if (!Number.isInteger(limit) || limit < 1) return false;
  await c.query(
    `INSERT INTO engage.website_quota_buckets (organization_id, installation_id, day, resolve_count, event_count, visitor_count)
     VALUES ($1, $2, $3::date, 0, 0, 0)
     ON CONFLICT (installation_id, day) DO NOTHING`,
    [orgId, installationId, day],
  );
  const r = await c.query(
    `UPDATE engage.website_quota_buckets
        SET visitor_count = visitor_count + 1
      WHERE organization_id = $1 AND installation_id = $2 AND day = $3::date AND visitor_count < $4
      RETURNING visitor_count`,
    [orgId, installationId, day, limit],
  );
  return (r.rowCount ?? 0) > 0;
}
