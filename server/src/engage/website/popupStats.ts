import { withEngageTenant } from '../db.js';

/**
 * Phase 8I: basic per-campaign analytics, extended Phase 8J with a per-variant breakdown for A/B testing.
 * Impressions and clicks reuse the existing generic events pipeline (`popup.ts`'s `reportEvent` ->
 * POST /events -> engage.website_events), the same "no parallel analytics system" decision already made in
 * popupPublic.ts's header comment for Phase 8G - this file adds no new event collection, only a read that
 * groups what's already there by campaignId (and now `properties->>'variantId'`, which the SDK has sent
 * since Phase 8J — see popup.ts's attribution object). Leads come from the Phase 8H table directly, which
 * is already deduplicated one row per visitor; it has no variant_id column of its own, so the per-variant
 * breakdown joins through `version_id` to the version's own `variant_id` (every version belongs to exactly
 * one variant — migration 166).
 *
 * An event from before Phase 8J (or a malformed/missing `variantId`) carries no variant attribution at
 * all; rather than silently dropping it from every total, it is folded into the campaign's primary
 * (lowest-position, "Control") variant — the only variant that existed before this phase, so this is
 * exactly where that history already belongs.
 *
 * Lifetime totals, not a time-series: "basic" analytics for an MVP is a dashboard number, not a chart.
 * engage.website_event_daily_stats (the existing rollup table) is not used here - it has no per-campaign
 * breakdown, only (installation, day, event_name), so a correct per-campaign count has to read
 * engage.website_events directly, scoped by name + occurred_at via its existing name_idx.
 */

export interface PopupVariantStatsView {
  variantId: string;
  name: string;
  impressions: number;
  clicks: number;
  leads: number;
  conversionRate: number;
}
export interface PopupCampaignStatsView {
  campaignId: string;
  impressions: number;
  clicks: number;
  leads: number;
  conversionRate: number;
  variants: PopupVariantStatsView[];
}

function conversionRateOf(impressions: number, leads: number): number {
  return impressions > 0 ? leads / impressions : 0;
}

export async function getPopupCampaignStats(orgId: string, installationId: string, campaignId: string): Promise<PopupCampaignStatsView> {
  return withEngageTenant(orgId, async (c) => {
    const variantRows = await c.query<{ id: string; name: string }>(
      `SELECT id, name FROM engage.website_popup_campaign_variants
        WHERE organization_id = $1 AND campaign_id = $2
        ORDER BY position ASC`,
      [orgId, campaignId],
    );
    const primaryVariantId = variantRows.rows[0]?.id ?? null;

    // A NULL/unmatched `variantId` (an event from before Phase 8J, or a stray value that is not one of
    // this campaign's own variant ids) is folded into the primary variant — see the header comment above.
    const events = await c.query<{ variant_id: string | null; name: string; count: string }>(
      `SELECT variants.id AS variant_id, e.name, count(*) AS count
         FROM engage.website_events e
         LEFT JOIN engage.website_popup_campaign_variants variants
           ON variants.organization_id = e.organization_id
          AND variants.campaign_id = $3::uuid
          AND variants.id::text = (e.properties ->> 'variantId')
        WHERE e.organization_id = $1 AND e.installation_id = $2
          AND e.name IN ('popup_impression', 'popup_click')
          AND e.properties ->> 'campaignId' = $3::text
        GROUP BY variant_id, e.name`,
      [orgId, installationId, campaignId],
    );
    const leadsByVariant = await c.query<{ variant_id: string | null; count: string }>(
      `SELECT versions.variant_id AS variant_id, count(*) AS count
         FROM engage.website_popup_leads leads
         JOIN engage.website_popup_campaign_versions versions
           ON versions.organization_id = leads.organization_id AND versions.id = leads.version_id
        WHERE leads.organization_id = $1 AND leads.installation_id = $2 AND leads.campaign_id = $3
        GROUP BY versions.variant_id`,
      [orgId, installationId, campaignId],
    );

    const perVariant = new Map<string, { impressions: number; clicks: number; leads: number }>();
    const bucketFor = (variantId: string | null): { impressions: number; clicks: number; leads: number } | null => {
      const key = variantId ?? primaryVariantId;
      if (!key) return null;
      let bucket = perVariant.get(key);
      if (!bucket) {
        bucket = { impressions: 0, clicks: 0, leads: 0 };
        perVariant.set(key, bucket);
      }
      return bucket;
    };
    for (const row of events.rows) {
      const bucket = bucketFor(row.variant_id);
      if (!bucket) continue;
      if (row.name === 'popup_impression') bucket.impressions += Number(row.count);
      else if (row.name === 'popup_click') bucket.clicks += Number(row.count);
    }
    for (const row of leadsByVariant.rows) {
      const bucket = bucketFor(row.variant_id);
      if (bucket) bucket.leads += Number(row.count);
    }

    const variants: PopupVariantStatsView[] = variantRows.rows.map((v) => {
      const bucket = perVariant.get(v.id) ?? { impressions: 0, clicks: 0, leads: 0 };
      return { variantId: v.id, name: v.name, ...bucket, conversionRate: conversionRateOf(bucket.impressions, bucket.leads) };
    });

    const impressions = variants.reduce((sum, v) => sum + v.impressions, 0);
    const clicks = variants.reduce((sum, v) => sum + v.clicks, 0);
    const leadCount = variants.reduce((sum, v) => sum + v.leads, 0);
    return { campaignId, impressions, clicks, leads: leadCount, conversionRate: conversionRateOf(impressions, leadCount), variants };
  });
}
