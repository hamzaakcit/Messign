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
 * Reserves `count` events against the daily cap, on the caller's transaction, all or nothing: a batch
 * that would cross the cap is rejected whole, before any event is inserted, so a 429 never leaves a
 * partial batch committed. A rollback of that transaction undoes the increment. Replays (already-deduplicated
 * events) must not be counted here — the caller passes only the count of events not yet in website_event_keys.
 */
export async function consumeEventQuotaOn(c: PoolClient, orgId: string, installationId: string, day: string, count: number, limit: number): Promise<boolean> {
  if (count <= 0) return true;
  if (!Number.isInteger(limit) || limit < 1) return false;
  await c.query(
    `INSERT INTO engage.website_quota_buckets (organization_id, installation_id, day, resolve_count, event_count)
     VALUES ($1, $2, $3::date, 0, 0)
     ON CONFLICT (installation_id, day) DO NOTHING`,
    [orgId, installationId, day],
  );
  const r = await c.query(
    `UPDATE engage.website_quota_buckets
        SET event_count = event_count + $4
      WHERE organization_id = $1 AND installation_id = $2 AND day = $3::date AND event_count + $4 <= $5
      RETURNING event_count`,
    [orgId, installationId, day, count, limit],
  );
  return (r.rowCount ?? 0) > 0;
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

/**
 * Consume one push subscribe against the daily cap, on the caller's transaction (Phase 7a).
 * Only a new subscription counts — re-subscribing the same endpoint (an upsert) must not call this.
 */
export async function consumePushSubscribeQuotaOn(c: PoolClient, orgId: string, installationId: string, day: string, limit: number): Promise<boolean> {
  if (!Number.isInteger(limit) || limit < 1) return false;
  await c.query(
    `INSERT INTO engage.website_quota_buckets (organization_id, installation_id, day, resolve_count, event_count, push_subscribe_count)
     VALUES ($1, $2, $3::date, 0, 0, 0)
     ON CONFLICT (installation_id, day) DO NOTHING`,
    [orgId, installationId, day],
  );
  const r = await c.query(
    `UPDATE engage.website_quota_buckets
        SET push_subscribe_count = push_subscribe_count + 1
      WHERE organization_id = $1 AND installation_id = $2 AND day = $3::date AND push_subscribe_count < $4
      RETURNING push_subscribe_count`,
    [orgId, installationId, day, limit],
  );
  return (r.rowCount ?? 0) > 0;
}

/**
 * Consume one pop-up lead submission against the daily cap, on the caller's transaction (Phase 8H).
 * Only a genuinely new lead counts — the dedup path (ON CONFLICT DO NOTHING on the unique visitor+campaign
 * row in website_popup_leads) must not call this for a resubmission that resolves to the existing row.
 */
export async function consumePopupLeadQuotaOn(c: PoolClient, orgId: string, installationId: string, day: string, limit: number): Promise<boolean> {
  if (!Number.isInteger(limit) || limit < 1) return false;
  await c.query(
    `INSERT INTO engage.website_quota_buckets (organization_id, installation_id, day, resolve_count, event_count, popup_lead_count)
     VALUES ($1, $2, $3::date, 0, 0, 0)
     ON CONFLICT (installation_id, day) DO NOTHING`,
    [orgId, installationId, day],
  );
  const r = await c.query(
    `UPDATE engage.website_quota_buckets
        SET popup_lead_count = popup_lead_count + 1
      WHERE organization_id = $1 AND installation_id = $2 AND day = $3::date AND popup_lead_count < $4
      RETURNING popup_lead_count`,
    [orgId, installationId, day, limit],
  );
  return (r.rowCount ?? 0) > 0;
}
