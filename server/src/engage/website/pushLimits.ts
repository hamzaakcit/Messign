import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { WebsiteError } from './errors.js';

/**
 * Quiet hours and the weekly limit of push campaigns (PX-07, ADR-046), per website. Quiet hours make a notification wait
 * until they end on the visitor's own clock; the weekly limit leaves out who already got enough. Both are decided right
 * before a send (pushDispatch.ts), so no campaign can pass them, whenever it was made. A test send to one chosen browser
 * asks for neither.
 */

export interface PushLimits {
  /** On the visitor's clock. Null: at any hour. */
  quietHours: { start: string; end: string } | null;
  /** Campaigns in seven days for one subscriber. Null: no limit. */
  weeklyMax: number | null;
  /** The shop's time zone, for visitors whose own is not known. */
  timeZone: string;
}

export const WEEKLY_MAX_LIMIT = 50;
export const QUIET_HOURS = 'quiet_hours';
export const WEEKLY_LIMIT = 'weekly_limit';
/** A send taken longer ago than this belongs to a server that stopped. Also written in engage.due_push_lanes (migration 175). */
export const PUSH_LEASE_SECONDS = 120;
const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** SQL: the end of the quiet hours a visitor is in at `at`, or null. Needs `inst` (website), `sub` (subscription) and `ts` (tenant settings, may be missing). */
export const quietUntilSql = (at: string): string =>
  `engage.quiet_hours_end(${at}, COALESCE(sub.time_zone, ts.timezone, 'Europe/Istanbul'), inst.push_quiet_start, inst.push_quiet_end)`;

/** SQL: how many other campaigns the visitor of `sub` got in the seven days before `at`. A campaign on two of the visitor's
 * browsers counts once. `updated_at` is for sends from before `accepted_at` existed. `onTheWay`: also those that the push
 * service has not answered yet. */
export const weekCountSql = (at: string, campaign: string, onTheWay = false): string =>
  `(SELECT count(DISTINCT s2.campaign_id)::int
      FROM engage.website_push_subscriptions sub2
      JOIN engage.website_push_sends s2 ON s2.subscription_id = sub2.id
     WHERE sub2.installation_id = sub.installation_id AND sub2.visitor_id = sub.visitor_id
       AND s2.campaign_id IS DISTINCT FROM ${campaign}
       AND ((s2.status IN ('accepted', 'clicked') AND COALESCE(s2.accepted_at, s2.updated_at) > ${at} - interval '7 days')
         ${onTheWay ? `OR (s2.status = 'sending' AND s2.claimed_at > now() - interval '${PUSH_LEASE_SECONDS} seconds')` : ''}))`;

/** True when both the browser's list and the database know the zone: an unknown name would stop every later query with it. */
export async function isTimeZone(c: PoolClient, name: unknown): Promise<boolean> {
  if (typeof name !== 'string' || name.length < 1 || name.length > 64) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: name }); } catch { return false; }
  await c.query('SAVEPOINT time_zone');
  try {
    await c.query('SELECT now() AT TIME ZONE $1', [name]);
    await c.query('RELEASE SAVEPOINT time_zone');
    return true;
  } catch {
    await c.query('ROLLBACK TO SAVEPOINT time_zone');
    return false;
  }
}

async function load(c: PoolClient, orgId: string, installationId: string): Promise<PushLimits> {
  const r = await c.query<{ start: string | null; end: string | null; weekly: number | null; tz: string }>(
    `SELECT to_char(inst.push_quiet_start, 'HH24:MI') AS start, to_char(inst.push_quiet_end, 'HH24:MI') AS end,
            inst.push_weekly_max AS weekly, COALESCE(ts.timezone, 'Europe/Istanbul') AS tz
       FROM engage.website_installations inst
       LEFT JOIN engage.tenant_settings ts ON ts.organization_id = inst.organization_id
      WHERE inst.organization_id = $1 AND inst.id = $2`, [orgId, installationId]);
  const row = r.rows[0];
  if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
  return { quietHours: row.start && row.end ? { start: row.start, end: row.end } : null, weeklyMax: row.weekly, timeZone: row.tz };
}

export function getPushLimits(orgId: string, installationId: string): Promise<PushLimits> {
  return withEngageTenant(orgId, (c) => load(c, orgId, installationId));
}

/** Both settings are always sent, so an old screen cannot switch one off by leaving it out. */
export async function savePushLimits(orgId: string, installationId: string, raw: unknown): Promise<PushLimits> {
  const { quietHours, weeklyMax } = (raw ?? {}) as { quietHours?: unknown; weeklyMax?: unknown };
  let quiet: { start: string; end: string } | null = null;
  if (quietHours !== null) {
    const { start, end } = (quietHours ?? {}) as { start?: unknown; end?: unknown };
    if (typeof start !== 'string' || typeof end !== 'string' || !HHMM.test(start) || !HHMM.test(end) || start === end) {
      throw new WebsiteError(400, 'Quiet hours need a start and a different end, as HH:MM', 'invalid');
    }
    quiet = { start, end };
  }
  if (weeklyMax !== null && !(typeof weeklyMax === 'number' && Number.isInteger(weeklyMax) && weeklyMax >= 1 && weeklyMax <= WEEKLY_MAX_LIMIT)) {
    throw new WebsiteError(400, `The weekly limit is a number from 1 to ${WEEKLY_MAX_LIMIT}`, 'invalid');
  }
  return withEngageTenant(orgId, async (c) => {
    await c.query(
      `UPDATE engage.website_installations SET push_quiet_start = $3::time, push_quiet_end = $4::time, push_weekly_max = $5, updated_at = now()
        WHERE organization_id = $1 AND id = $2`,
      [orgId, installationId, quiet?.start ?? null, quiet?.end ?? null, weeklyMax]);
    const limits = await load(c, orgId, installationId);
    logInfo('website push limits saved', { organizationId: orgId, installationId, quietHours: quiet !== null, weeklyMax });
    return limits;
  });
}

export const QUIET_BATCH = 5000;

/** Moves what is due in someone's quiet hours to their end, QUIET_BATCH at a time, so that it does not take the places of
 * visitors who can get theirs now. What is overdue is left for the dispatcher to close as expired. */
export async function deferQuietSends(c: PoolClient, orgId: string, installationIds: string[], lifetimeHours: number, limit = QUIET_BATCH): Promise<number> {
  const r = await c.query(
    `WITH quiet AS (
       SELECT s.id, ${quietUntilSql('now()')} AS until
         FROM engage.website_push_sends s
         JOIN engage.website_push_campaigns cmp ON cmp.id = s.campaign_id
         JOIN engage.website_push_subscriptions sub ON sub.id = s.subscription_id
         JOIN engage.website_installations inst ON inst.id = cmp.installation_id
         LEFT JOIN engage.tenant_settings ts ON ts.organization_id = s.organization_id
        WHERE s.organization_id = $1 AND cmp.installation_id = ANY($2::uuid[]) AND cmp.status <> 'paused'
          AND s.status = 'queued' AND s.next_attempt_at <= now() AND s.next_attempt_at >= now() - make_interval(hours => $3)
          AND inst.push_quiet_start IS NOT NULL AND ${quietUntilSql('now()')} IS NOT NULL
        ORDER BY s.next_attempt_at
        LIMIT $4
        FOR NO KEY UPDATE OF s SKIP LOCKED
     )
     UPDATE engage.website_push_sends s SET next_attempt_at = quiet.until, error_code = '${QUIET_HOURS}', updated_at = now()
       FROM quiet WHERE s.id = quiet.id`,
    [orgId, installationIds, lifetimeHours, limit]);
  return r.rowCount ?? 0;
}

/** One at a time per visitor until the transaction ends, or two servers could each count the same week and both send.
 * Returns the visitors that are ours; another one is at the others, so what is for them waits. */
export async function lockVisitorWeeks(c: PoolClient, visitorIds: string[]): Promise<Set<string>> {
  const r = await c.query<{ id: string; locked: boolean }>(
    `SELECT id, pg_try_advisory_xact_lock(hashtextextended('engage-push-week:' || id, 0)) AS locked FROM unnest($1::text[]) AS id`, [[...new Set(visitorIds)]]);
  return new Set(r.rows.filter((x) => x.locked).map((x) => x.id));
}

/** `reached`: no room this week. `undecided`: no room if the other campaigns on their way to the visitor arrive. */
export type WeekState = 'free' | 'reached' | 'undecided';

/** By subscription. After lockVisitorWeeks, so in a statement of its own that sees what the other server wrote. */
export async function weekStates(c: PoolClient, subscriptionIds: string[], campaignId: string): Promise<Map<string, WeekState>> {
  const r = await c.query<{ id: string; state: WeekState }>(
    `SELECT sub.id, CASE WHEN ${weekCountSql('now()', '$2::uuid')} >= inst.push_weekly_max THEN 'reached'
                         WHEN ${weekCountSql('now()', '$2::uuid', true)} >= inst.push_weekly_max THEN 'undecided' ELSE 'free' END AS state
       FROM engage.website_push_subscriptions sub JOIN engage.website_installations inst ON inst.id = sub.installation_id
      WHERE sub.id = ANY($1::uuid[])`, [subscriptionIds, campaignId]);
  return new Map(r.rows.map((x) => [x.id, x.state]));
}
