import type { PoolClient } from 'pg';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { errorFields, logError, logInfo } from '../log.js';

/**
 * Keeps the daily figures of the pop-ups (WP-46, ADR-056). Each website has a mark, `counted_through`: events received up
 * to it are in engage.website_popup_daily_stats and engage.website_popup_viewers, later ones are not. The results screens
 * (popupStats.ts) add the later ones themselves, so they are always exact, and only read the events since the last run.
 * The figures and the mark change in one transaction: a run that breaks off has counted nothing, and none counts twice.
 */

export const POPUP_EVENT_NAMES = `('popup_impression', 'popup_click', 'popup_dismiss', 'popup_convert')`;
/** Stands in daily figures for "names no version of this pop-up" (an event from before versions, or a made-up id). */
export const NO_VARIANT = '00000000-0000-0000-0000-000000000000';
/** An event carries the time its transaction began and is seen when it ends. No request takes near this long to store one. */
const SETTLE_MINUTES = 15;
const SITE_BATCH = 1000;
const VIEWER_BATCH = 20_000;
/** Viewers are kept as long as website events: 13 months (the months are dropped when they are 401 days old). */
const VIEWER_DAYS = 401;

export interface PopupCountOptions {
  /** Narrows a run to some shops, and counts events that have just arrived (tests, which wait for nobody's transaction). */
  onlyOrganizations?: string[];
  settleMinutes?: number;
}
export interface PopupCountStats { websites: number; events: number; failed: number }

/** Tests replace this to prove that a later website is still counted after one fails. */
export const popupCountDeps = { countWebsite: countWebsitePopups };

export async function runPopupCounts(opts: PopupCountOptions = {}): Promise<PopupCountStats> {
  const sites = await withEngageScheduler(async (c) => (await c.query<{ organization_id: string; installation_id: string }>(
    `SELECT organization_id, installation_id FROM engage.website_popup_count_work(CASE WHEN $2::uuid[] IS NULL THEN $1::int END)
      WHERE $2::uuid[] IS NULL OR organization_id = ANY($2::uuid[])`, [SITE_BATCH, opts.onlyOrganizations ?? null])).rows);
  const stats: PopupCountStats = { websites: sites.length, events: 0, failed: 0 };
  for (const s of sites) {
    try {
      stats.events += await popupCountDeps.countWebsite(s.organization_id, s.installation_id, opts.settleMinutes ?? SETTLE_MINUTES);
    } catch (err) {
      stats.failed += 1;
      logError('pop-up counts: website failed', { organizationId: s.organization_id, installationId: s.installation_id, ...errorFields(err) });
    }
  }
  if (stats.events || stats.failed) logInfo('pop-up counts', { ...stats });
  if (stats.failed > 0) throw new Error(`pop-up counts failed for ${stats.failed} website(s)`);
  return stats;
}

/** One website, one transaction. Returns how many events were counted. */
export async function countWebsitePopups(orgId: string, installationId: string, settleMinutes = SETTLE_MINUTES): Promise<number> {
  return withEngageTenant(orgId, async (c) => {
    await c.query(
      `INSERT INTO engage.website_popup_count_state (organization_id, installation_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [orgId, installationId]);
    // As text: a JavaScript date has no microseconds, and an event between two milliseconds would be lost or counted twice.
    const mark = (await c.query<{ from: string; upto: string; ahead: boolean }>(
      `SELECT counted_through::text AS from, (now() - make_interval(mins => $2))::text AS upto, now() - make_interval(mins => $2) > counted_through AS ahead
         FROM engage.website_popup_count_state WHERE installation_id = $1 FOR UPDATE`, [installationId, settleMinutes])).rows[0]!;
    if (!mark.ahead) return 0; // a second run at the same time was first

    const counted = (await c.query<{ days: string[] | null; events: string }>(
      `WITH fresh AS MATERIALIZED (
         SELECT k.id AS campaign_id, COALESCE(v.id, $5::uuid) AS variant_id, (e.occurred_at AT TIME ZONE 'UTC')::date AS day, e.name, e.visitor_id, e.occurred_at
           FROM engage.website_events e
           JOIN engage.website_popup_campaigns k ON k.organization_id = e.organization_id AND k.installation_id = e.installation_id AND k.id::text = e.properties ->> 'campaignId'
           LEFT JOIN engage.website_popup_campaign_variants v ON v.organization_id = k.organization_id AND v.campaign_id = k.id AND v.id::text = e.properties ->> 'variantId'
          WHERE e.organization_id = $1 AND e.installation_id = $2 AND e.name IN ${POPUP_EVENT_NAMES}
            AND e.received_at > $3::timestamptz AND e.received_at <= $4::timestamptz),
       viewers AS (
         INSERT INTO engage.website_popup_viewers AS w (organization_id, installation_id, campaign_id, variant_id, visitor_id, first_seen_at)
         SELECT $1, $2, campaign_id, variant_id, visitor_id, min(occurred_at) FROM fresh WHERE name = 'popup_impression' AND visitor_id IS NOT NULL GROUP BY 3, 4, 5
         ON CONFLICT (campaign_id, variant_id, visitor_id) DO UPDATE SET first_seen_at = EXCLUDED.first_seen_at WHERE EXCLUDED.first_seen_at < w.first_seen_at
         RETURNING campaign_id, variant_id, (first_seen_at AT TIME ZONE 'UTC')::date AS day, xmax = 0 AS is_new),
       added AS (
         SELECT campaign_id, variant_id, day, count(*) FILTER (WHERE name = 'popup_impression') AS impressions, count(*) FILTER (WHERE name = 'popup_click') AS clicks,
                count(*) FILTER (WHERE name = 'popup_dismiss') AS dismissals, count(*) FILTER (WHERE name = 'popup_convert') AS conversions, count(*) AS events
           FROM fresh GROUP BY 1, 2, 3),
       newcomers AS (SELECT campaign_id, variant_id, day, count(*) AS n FROM viewers WHERE is_new GROUP BY 1, 2, 3),
       written AS (
         INSERT INTO engage.website_popup_daily_stats AS d (organization_id, installation_id, campaign_id, variant_id, day, impressions, new_visitors, clicks, dismissals, conversions)
         SELECT $1, $2, a.campaign_id, a.variant_id, a.day, a.impressions, COALESCE(n.n, 0), a.clicks, a.dismissals, a.conversions
           FROM added a LEFT JOIN newcomers n USING (campaign_id, variant_id, day)
         ON CONFLICT (campaign_id, variant_id, day) DO UPDATE
           SET impressions = d.impressions + EXCLUDED.impressions, new_visitors = d.new_visitors + EXCLUDED.new_visitors, clicks = d.clicks + EXCLUDED.clicks,
               dismissals = d.dismissals + EXCLUDED.dismissals, conversions = d.conversions + EXCLUDED.conversions
         RETURNING 1)
       SELECT (SELECT array_agg(DISTINCT day::text) FROM added WHERE impressions > 0) AS days, (SELECT COALESCE(sum(events), 0) FROM added) AS events`,
      [orgId, installationId, mark.from, mark.upto, NO_VARIANT])).rows[0]!;

    // Different people of a day cannot be added up, so the days that got something new are counted again: today, as a rule.
    if (counted.days) {
      await c.query(
        `UPDATE engage.website_popup_daily_stats d SET visitors = x.n
           FROM unnest($3::date[]) AS u(day) CROSS JOIN LATERAL (
                 SELECT k.id AS campaign_id, COALESCE(v.id, $5::uuid) AS variant_id, count(DISTINCT e.visitor_id) AS n
                   FROM engage.website_events e
                   JOIN engage.website_popup_campaigns k ON k.organization_id = e.organization_id AND k.installation_id = e.installation_id AND k.id::text = e.properties ->> 'campaignId'
                   LEFT JOIN engage.website_popup_campaign_variants v ON v.organization_id = k.organization_id AND v.campaign_id = k.id AND v.id::text = e.properties ->> 'variantId'
                  WHERE e.organization_id = $1 AND e.installation_id = $2 AND e.name = 'popup_impression' AND e.received_at <= $4::timestamptz
                    AND e.occurred_at >= u.day::timestamp AT TIME ZONE 'UTC' AND e.occurred_at < (u.day + 1)::timestamp AT TIME ZONE 'UTC'
                  GROUP BY 1, 2) x
          WHERE d.campaign_id = x.campaign_id AND d.variant_id = x.variant_id AND d.day = u.day`,
        [orgId, installationId, counted.days, mark.upto, NO_VARIANT]);
    }
    await c.query(`UPDATE engage.website_popup_count_state SET counted_through = $2::timestamptz WHERE installation_id = $1`, [installationId, mark.upto]);
    await pruneViewers(c, orgId, installationId);
    return Number(counted.events);
  });
}

/** Their number stays in the daily figures (`new_visitors`); only the list of who it was goes. */
async function pruneViewers(c: PoolClient, orgId: string, installationId: string): Promise<void> {
  await c.query(
    `DELETE FROM engage.website_popup_viewers w USING (
       SELECT campaign_id, variant_id, visitor_id FROM engage.website_popup_viewers
        WHERE organization_id = $1 AND installation_id = $2 AND first_seen_at < now() - make_interval(days => $3) LIMIT $4) old
      WHERE w.campaign_id = old.campaign_id AND w.variant_id = old.variant_id AND w.visitor_id = old.visitor_id`,
    [orgId, installationId, VIEWER_DAYS, VIEWER_BATCH]);
}

/** What the results screens need beside the daily figures: the mark. Call it inside a snapshot, or a run in between counts twice. */
export async function countedThrough(c: PoolClient, installationId: string): Promise<string> {
  const r = await c.query<{ at: string }>(`SELECT counted_through::text AS at FROM engage.website_popup_count_state WHERE installation_id = $1`, [installationId]);
  return r.rows[0]?.at ?? '-infinity';
}
