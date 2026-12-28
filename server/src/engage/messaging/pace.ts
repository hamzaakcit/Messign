import { withEngageTenant } from '../db.js';

/**
 * How fast an account may hand messages to its provider (WP-42, ADR-044). The limit belongs to the account at the provider, so
 * it is the account's config `max_per_second`; without it the adapter's careful default counts. The next free moment is kept in
 * the database (engage.account_pace), because during a deploy two server processes send for the same account.
 */

export const MAX_PER_SECOND = 500;
/** A provider that says "too fast" or "quota reached" gets no message of that account for this long. */
export const THROTTLE_PAUSE_SECONDS = 30;

/** Messages per second: the account's own `max_per_second`, else `usual`, its adapter's default. */
export function accountRate(usual: number | undefined, config: Record<string, unknown> | null | undefined): number {
  const v = config?.max_per_second;
  const own = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof own === 'number' && Number.isFinite(own) && own > 0) return Math.min(own, MAX_PER_SECOND);
  return Math.min(usual ?? MAX_PER_SECOND, MAX_PER_SECOND);
}

/** Reserves `count` places in the account's line. Milliseconds until the first one, or null when none is free within `maxWaitMs`. */
export async function reserveSlots(orgId: string, accountId: string, perSecond: number, count: number, maxWaitMs: number): Promise<number | null> {
  return withEngageTenant(orgId, async (c) => (await c.query<{ wait: number | null }>(
    'SELECT engage.reserve_send_slots($1, $2, $3, $4) AS wait', [accountId, perSecond, count, maxWaitMs])).rows[0]!.wait);
}

export async function pauseAccount(orgId: string, accountId: string, seconds = THROTTLE_PAUSE_SECONDS): Promise<void> {
  await withEngageTenant(orgId, (c) => c.query(
    `INSERT INTO engage.account_pace AS p (organization_id, channel_account_id, next_free_at) VALUES ($1, $2, now() + make_interval(secs => $3))
     ON CONFLICT (organization_id, channel_account_id) DO UPDATE SET next_free_at = GREATEST(p.next_free_at, EXCLUDED.next_free_at)`, [orgId, accountId, seconds]));
}
