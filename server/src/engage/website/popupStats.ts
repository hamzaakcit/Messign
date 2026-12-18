import { withEngageTenant } from '../db.js';

/**
 * Phase 8I: basic per-campaign analytics. Impressions and clicks reuse the existing generic events
 * pipeline (`popup.ts`'s `reportEvent` -> POST /events -> engage.website_events), the same "no parallel
 * analytics system" decision already made in popupPublic.ts's header comment for Phase 8G - this file adds
 * no new event collection, only a read that groups what's already there by campaignId. Leads come from
 * the Phase 8H table directly, which is already deduplicated one row per visitor.
 *
 * Lifetime totals, not a time-series: "basic" analytics for an MVP is a dashboard number, not a chart.
 * engage.website_event_daily_stats (the existing rollup table) is not used here - it has no per-campaign
 * breakdown, only (installation, day, event_name), so a correct per-campaign count has to read
 * engage.website_events directly, scoped by name + occurred_at via its existing name_idx.
 */

export interface PopupCampaignStatsView {
  campaignId: string;
  impressions: number;
  clicks: number;
  leads: number;
  conversionRate: number;
}

export async function getPopupCampaignStats(orgId: string, installationId: string, campaignId: string): Promise<PopupCampaignStatsView> {
  return withEngageTenant(orgId, async (c) => {
    const events = await c.query<{ name: string; count: string }>(
      `SELECT name, count(*) AS count
         FROM engage.website_events
        WHERE organization_id = $1 AND installation_id = $2
          AND name IN ('popup_impression', 'popup_click')
          AND properties ->> 'campaignId' = $3
        GROUP BY name`,
      [orgId, installationId, campaignId],
    );
    const byName = new Map(events.rows.map((r) => [r.name, Number(r.count)]));
    const leads = await c.query<{ count: string }>(
      `SELECT count(*) AS count FROM engage.website_popup_leads WHERE organization_id = $1 AND installation_id = $2 AND campaign_id = $3`,
      [orgId, installationId, campaignId],
    );
    const impressions = byName.get('popup_impression') ?? 0;
    const clicks = byName.get('popup_click') ?? 0;
    const leadCount = Number(leads.rows[0]?.count ?? 0);
    const conversionRate = impressions > 0 ? leadCount / impressions : 0;
    return { campaignId, impressions, clicks, leads: leadCount, conversionRate };
  });
}
