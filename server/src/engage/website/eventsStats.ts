import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { WebsiteError } from './errors.js';
import { assertInstallation } from './consentAdmin.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** node-pg returns a DATE column as a JS Date at local midnight; toISOString() would convert to UTC
 * and roll the day back whenever the server's local offset is positive, so read the fields directly. */
function dayOnly(value: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}
const MAX_RANGE_DAYS = 92;
const DEFAULT_RANGE_DAYS = 30;

export interface DayStats {
  day: string;
  events: Array<{ name: string; count: number; uniqueVisitors: number }>;
}

export interface EventsStatsView {
  installationId: string;
  from: string;
  to: string;
  days: DayStats[];
}

/** `from`/`to` as `YYYY-MM-DD`. Defaults to the last 30 days; refuses a range over 92 days. */
export function parseStatsRangeQuery(query: Record<string, unknown>): { from: string; to: string } {
  const today = new Date().toISOString().slice(0, 10);
  const toRaw = typeof query.to === 'string' ? query.to : today;
  if (!DATE_RE.test(toRaw) || !Number.isFinite(Date.parse(toRaw))) throw new WebsiteError(400, 'Invalid date range', 'invalid');
  const defaultFrom = new Date(Date.parse(toRaw) - (DEFAULT_RANGE_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  const fromRaw = typeof query.from === 'string' ? query.from : defaultFrom;
  if (!DATE_RE.test(fromRaw) || !Number.isFinite(Date.parse(fromRaw))) throw new WebsiteError(400, 'Invalid date range', 'invalid');
  if (fromRaw > toRaw) throw new WebsiteError(400, 'Invalid date range', 'invalid');
  const spanDays = Math.round((Date.parse(toRaw) - Date.parse(fromRaw)) / 86_400_000) + 1;
  if (spanDays > MAX_RANGE_DAYS) throw new WebsiteError(400, `Date range must be ${MAX_RANGE_DAYS} days or fewer`, 'range_too_large');
  return { from: fromRaw, to: toRaw };
}

/** Reads only the daily rollup (engage.website_event_daily_stats) — never raw events. */
export async function getEventsStats(orgId: string, installationId: string, from: string, to: string): Promise<EventsStatsView> {
  return withEngageTenant(orgId, async (c: PoolClient) => {
    await assertInstallation(c, orgId, installationId);
    const r = await c.query<{ day: Date; event_name: string; event_count: number; unique_visitors: number }>(
      `SELECT day, event_name, event_count, unique_visitors
         FROM engage.website_event_daily_stats
        WHERE organization_id = $1 AND installation_id = $2 AND day >= $3::date AND day <= $4::date
        ORDER BY day ASC, event_name ASC`,
      [orgId, installationId, from, to],
    );
    const byDay = new Map<string, DayStats['events']>();
    for (const row of r.rows) {
      const day = dayOnly(row.day);
      const list = byDay.get(day) ?? [];
      list.push({ name: row.event_name, count: row.event_count, uniqueVisitors: row.unique_visitors });
      byDay.set(day, list);
    }
    const days = [...byDay.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([day, events]) => ({ day, events }));
    return { installationId, from, to, days };
  });
}
