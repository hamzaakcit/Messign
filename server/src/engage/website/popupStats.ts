import { clearlyBetter } from '../analytics/stats.js';
import { withEngageTenant } from '../db.js';
import { WebsiteError } from './errors.js';

/**
 * Phase 8I: basic per-campaign analytics, extended Phase 8J with a per-variant breakdown for A/B testing,
 * and extended again (still 8J) with: unique impressions, a daily time-series, an installation-wide
 * breakdown by trigger type and audience-rule kind, and basic cross-campaign lead attribution ("assists").
 *
 * Impressions and clicks reuse the existing generic events pipeline (`popup.ts`'s `reportEvent` ->
 * POST /events -> engage.website_events), the same "no parallel analytics system" decision already made in
 * popupPublic.ts's header comment for Phase 8G - these functions add no new event collection, only reads
 * that group what's already there. Leads come from the Phase 8H table directly, which is already
 * deduplicated one row per visitor; it has no variant_id column of its own, so the per-variant breakdown
 * joins through `version_id` to the version's own `variant_id` (every version belongs to exactly one
 * variant — migration 166).
 *
 * An event from before Phase 8J (or a malformed/missing `variantId`) carries no variant attribution at
 * all; rather than silently dropping it from every total, it is folded into the campaign's primary
 * (lowest-position, "Control") variant — the only variant that existed before this phase, so this is
 * exactly where that history already belongs.
 *
 * Every metric below has a written denominator (phase8-popups-plan.md §3.9's explicit discipline):
 *  - `impressions` = count of `popup_impression` event rows. A page reload re-impresses, so this is "how
 *    many times a pop-up was shown", not "how many people saw it".
 *  - `uniqueImpressions` = count of *distinct visitors* with at least one `popup_impression` row — "how
 *    many people saw it", the number to trust for reach. Always <= impressions.
 *  - `clicks` = count of `popup_click` rows: a press on a button or a form submit. Closing is `dismissals`.
 *  - `dismissals` = count of `popup_dismiss` rows: closed with the ×, a close button or Escape.
 *  - `leads` = saved forms, from every visitor.
 *  - `conversionRate` = conversions / impressions (raw, not unique) for that same scope (campaign, variant,
 *    trigger-type bucket, audience-kind bucket, or day) — 0 when impressions is 0. `conversions` = count of
 *    `popup_convert` rows, which the SDK reports when the server has saved a form. It is an event like the
 *    impression, so both count the same visitors: those who accepted analytics. Leads / impressions would not:
 *    a form is also saved for visitors who are not counted in impressions, and the rate could pass 100%.
 *  - `assistedLeadCount` / `assistedByOtherCampaigns`: see getPopupCampaignStats's own comment below.
 *  No attributed-revenue metric exists anywhere here, on purpose: no reliable purchase event exists yet for
 *  a real tenant, so nothing here invents one (§3.9's explicit instruction).
 *
 * Lifetime totals and the time-series are both reads straight off `engage.website_events`/
 * `engage.website_popup_leads`, not `engage.website_event_daily_stats` (the existing rollup table) — that
 * table has no per-campaign breakdown, only (installation, day, event_name), so a correct per-campaign (or
 * per-trigger-type, per-audience-kind) count has to read the raw tables directly, scoped by name +
 * occurred_at via their existing indexes.
 */

export interface PopupVariantStatsView {
  variantId: string;
  name: string;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  conversions: number;
  conversionRate: number;
}
export interface PopupCampaignAssistView { campaignId: string; campaignName: string; assistCount: number }
export interface PopupCampaignStatsView {
  campaignId: string;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  conversions: number;
  conversionRate: number;
  variants: PopupVariantStatsView[];
  /** The variant whose conversion rate is clearly better than that of every other one that was shown, or null: the figures
   * do not show one (yet). Judged as figures that are watched while they grow (analytics/stats.ts). */
  clearWinner: string | null;
  /** Out of this campaign's own `leads` leads, how many were submitted by a visitor who had also seen (an
   * impression of) a *different* campaign at this installation first. `assistedByOtherCampaigns` breaks
   * that down by which other campaign(s) those were, counted as one assist per (lead, other campaign) pair
   * — a visitor who saw two other campaigns before converting here counts once toward each of them, and
   * once toward `assistedLeadCount`. This is a raw touch count, not a weighted or monetary credit model:
   * no attributed-revenue number is computed anywhere (see the file header). */
  assistedLeadCount: number;
  assistedByOtherCampaigns: PopupCampaignAssistView[];
}

export interface PopupStatsDayView {
  date: string;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  conversions: number;
  conversionRate: number;
}

export interface PopupTriggerTypeStatsView {
  triggerType: string;
  campaignCount: number;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  conversions: number;
  conversionRate: number;
}
export interface PopupAudienceKindStatsView {
  audienceKind: string;
  campaignCount: number;
  impressions: number;
  uniqueImpressions: number;
  clicks: number;
  dismissals: number;
  leads: number;
  conversions: number;
  conversionRate: number;
}
export interface PopupAnalyticsSummaryView {
  byTriggerType: PopupTriggerTypeStatsView[];
  byAudienceKind: PopupAudienceKindStatsView[];
}

function conversionRateOf(b: Pick<Bucket, 'impressions' | 'conversions'>): number {
  return b.impressions > 0 ? b.conversions / b.impressions : 0;
}

function clearWinnerOf(variants: PopupVariantStatsView[]): string | null {
  const shown = variants.filter((v) => v.impressions > 0).sort((a, b) => b.conversionRate - a.conversionRate);
  const [best, ...others] = shown;
  const arm = (v: PopupVariantStatsView) => ({ n: v.impressions, converted: Math.min(v.conversions, v.impressions) });
  return best && others.length > 0 && others.every((o) => clearlyBetter(arm(best), arm(o), 'watched', others.length) === 'a') ? best.variantId : null;
}

interface Bucket { impressions: number; uniqueImpressions: number; clicks: number; dismissals: number; leads: number; conversions: number }
const emptyBucket = (): Bucket => ({ impressions: 0, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 0, conversions: 0 });

const EVENT_NAMES = `('popup_impression', 'popup_click', 'popup_dismiss', 'popup_convert')`;
/** The counted columns of every query below, over `engage.website_events e`. */
const EVENT_COUNTS = `count(*) FILTER (WHERE e.name = 'popup_impression') AS impressions,
              count(DISTINCT e.visitor_id) FILTER (WHERE e.name = 'popup_impression') AS unique_impressions,
              count(*) FILTER (WHERE e.name = 'popup_click') AS clicks,
              count(*) FILTER (WHERE e.name = 'popup_dismiss') AS dismissals,
              count(*) FILTER (WHERE e.name = 'popup_convert') AS conversions`;
interface EventCounts { impressions: string; unique_impressions: string; clicks: string; dismissals: string; conversions: string }
function addEvents(b: Bucket, row: EventCounts): void {
  b.impressions += Number(row.impressions);
  b.uniqueImpressions += Number(row.unique_impressions);
  b.clicks += Number(row.clicks);
  b.dismissals += Number(row.dismissals);
  b.conversions += Number(row.conversions);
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
    const events = await c.query<{ variant_id: string | null } & EventCounts>(
      `SELECT variants.id AS variant_id,
              ${EVENT_COUNTS}
         FROM engage.website_events e
         LEFT JOIN engage.website_popup_campaign_variants variants
           ON variants.organization_id = e.organization_id
          AND variants.campaign_id = $3::uuid
          AND variants.id::text = (e.properties ->> 'variantId')
        WHERE e.organization_id = $1 AND e.installation_id = $2
          AND e.name IN ${EVENT_NAMES}
          AND e.properties ->> 'campaignId' = $3::text
        GROUP BY variant_id`,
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

    const perVariant = new Map<string, Bucket>();
    const bucketFor = (variantId: string | null): Bucket | null => {
      const key = variantId ?? primaryVariantId;
      if (!key) return null;
      let bucket = perVariant.get(key);
      if (!bucket) {
        bucket = emptyBucket();
        perVariant.set(key, bucket);
      }
      return bucket;
    };
    for (const row of events.rows) {
      const bucket = bucketFor(row.variant_id);
      if (!bucket) continue;
      addEvents(bucket, row);
    }
    for (const row of leadsByVariant.rows) {
      const bucket = bucketFor(row.variant_id);
      if (bucket) bucket.leads += Number(row.count);
    }

    const variants: PopupVariantStatsView[] = variantRows.rows.map((v) => {
      const bucket = perVariant.get(v.id) ?? emptyBucket();
      return { variantId: v.id, name: v.name, ...bucket, conversionRate: conversionRateOf(bucket) };
    });

    const impressions = variants.reduce((sum, v) => sum + v.impressions, 0);
    // Unique impressions cannot be summed across variants (the same visitor could in principle appear
    // under more than one bucket only if variantId were ever rewritten, which it never is) — summing per
    // variant is safe here because a visitor is assigned to exactly one variant for this campaign
    // (sdk's pickVariant, stable per visitor), so no double-counting is possible across variant buckets.
    const uniqueImpressions = variants.reduce((sum, v) => sum + v.uniqueImpressions, 0);
    const sum = (key: keyof Bucket): number => variants.reduce((total, v) => total + v[key], 0);
    const conversions = sum('conversions');

    // Basic attribution (8J): for each of this campaign's own leads, did the same visitor see a *different*
    // campaign's impression first? One row per (lead, other campaign) pair they saw before converting here.
    const assistRows = await c.query<{ lead_id: string; assisting_campaign_id: string }>(
      `SELECT DISTINCT leads.id AS lead_id, e.properties ->> 'campaignId' AS assisting_campaign_id
         FROM engage.website_popup_leads leads
         JOIN engage.website_events e
           ON e.organization_id = leads.organization_id AND e.installation_id = leads.installation_id
          AND e.visitor_id = leads.visitor_id AND e.name = 'popup_impression' AND e.occurred_at < leads.created_at
        WHERE leads.organization_id = $1 AND leads.installation_id = $2 AND leads.campaign_id = $3
          AND e.properties ->> 'campaignId' IS NOT NULL
          AND e.properties ->> 'campaignId' != $3::text`,
      [orgId, installationId, campaignId],
    );
    const assistedLeadIds = new Set(assistRows.rows.map((r) => r.lead_id));
    const assistCountByCampaign = new Map<string, number>();
    for (const row of assistRows.rows) {
      assistCountByCampaign.set(row.assisting_campaign_id, (assistCountByCampaign.get(row.assisting_campaign_id) ?? 0) + 1);
    }
    const assistingIds = [...assistCountByCampaign.keys()];
    const assistingNames = assistingIds.length > 0
      ? await c.query<{ id: string; name: string }>(
        `SELECT id, name FROM engage.website_popup_campaigns WHERE organization_id = $1 AND id = ANY($2::uuid[])`,
        [orgId, assistingIds],
      )
      : { rows: [] as { id: string; name: string }[] };
    const nameById = new Map(assistingNames.rows.map((r) => [r.id, r.name] as const));
    const assistedByOtherCampaigns: PopupCampaignAssistView[] = assistingIds
      .filter((id) => nameById.has(id))
      .map((id) => ({ campaignId: id, campaignName: nameById.get(id)!, assistCount: assistCountByCampaign.get(id)! }))
      .sort((a, b) => b.assistCount - a.assistCount);

    return {
      campaignId, impressions, uniqueImpressions, clicks: sum('clicks'), dismissals: sum('dismissals'), leads: sum('leads'),
      conversions, conversionRate: conversionRateOf({ impressions, conversions }), variants, clearWinner: clearWinnerOf(variants),
      assistedLeadCount: assistedLeadIds.size, assistedByOtherCampaigns,
    };
  });
}

const MIN_TIMESERIES_DAYS = 1;
const MAX_TIMESERIES_DAYS = 90;
const DEFAULT_TIMESERIES_DAYS = 30;

/** Validates and clamps the `days` query param shared by the time-series endpoint — not silently clamped
 * in the route layer, so a caller that asks for an out-of-range value gets a clear 400 instead of a
 * silently-different window than the one it asked for. */
export function parseTimeseriesDays(raw: unknown): number {
  if (raw === undefined) return DEFAULT_TIMESERIES_DAYS;
  const n = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < MIN_TIMESERIES_DAYS || n > MAX_TIMESERIES_DAYS) {
    throw new WebsiteError(400, `days must be an integer between ${MIN_TIMESERIES_DAYS} and ${MAX_TIMESERIES_DAYS}`, 'invalid');
  }
  return n;
}

/**
 * Daily breakdown of the same lifetime metrics `getPopupCampaignStats` reports, for the last `days` days
 * (default 30, capped at 90 — the window phase8-popups-plan.md §3.9 calls a "basic" analytics need, not a
 * full historical warehouse). One zero-filled row per calendar day in the window, oldest first, so a
 * client can render a table or chart with no gaps to paper over itself.
 *
 * Scoped to one campaign's totals across all its variants by default; pass `variantId` to scope to just
 * that variant's own slice (it must belong to this campaign — a 404 otherwise, same as every other
 * variant-scoped call in this codebase).
 */
export async function getPopupCampaignTimeseries(
  orgId: string, installationId: string, campaignId: string, days: number, variantId?: string,
): Promise<PopupStatsDayView[]> {
  return withEngageTenant(orgId, async (c) => {
    if (variantId !== undefined) {
      const owned = await c.query(
        `SELECT 1 FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 AND id = $3`,
        [orgId, campaignId, variantId],
      );
      if (!owned.rows[0]) throw new WebsiteError(404, 'Variant not found', 'not_found');
    }

    const events = await c.query<{ day: string } & EventCounts>(
      `SELECT to_char(e.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              ${EVENT_COUNTS}
         FROM engage.website_events e
        WHERE e.organization_id = $1 AND e.installation_id = $2
          AND e.name IN ${EVENT_NAMES}
          AND e.properties ->> 'campaignId' = $3::text
          AND e.occurred_at >= now() - ($4 || ' days')::interval
          ${variantId !== undefined ? "AND e.properties ->> 'variantId' = $5::text" : ''}
        GROUP BY day`,
      variantId !== undefined ? [orgId, installationId, campaignId, days, variantId] : [orgId, installationId, campaignId, days],
    );
    const leads = await c.query<{ day: string; count: string }>(
      `SELECT to_char(leads.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, count(*) AS count
         FROM engage.website_popup_leads leads
         ${variantId !== undefined ? 'JOIN engage.website_popup_campaign_versions versions ON versions.organization_id = leads.organization_id AND versions.id = leads.version_id' : ''}
        WHERE leads.organization_id = $1 AND leads.installation_id = $2 AND leads.campaign_id = $3
          AND leads.created_at >= now() - ($4 || ' days')::interval
          ${variantId !== undefined ? 'AND versions.variant_id = $5' : ''}
        GROUP BY day`,
      variantId !== undefined ? [orgId, installationId, campaignId, days, variantId] : [orgId, installationId, campaignId, days],
    );

    const byDay = new Map<string, Bucket>();
    const dayKey = (d: Date): string => d.toISOString().slice(0, 10);
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() - i);
      byDay.set(dayKey(d), emptyBucket());
    }
    for (const row of events.rows) {
      const bucket = byDay.get(row.day);
      if (!bucket) continue;
      addEvents(bucket, row);
    }
    for (const row of leads.rows) {
      const bucket = byDay.get(row.day);
      if (bucket) bucket.leads += Number(row.count);
    }

    return [...byDay.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([date, bucket]) => ({ date, ...bucket, conversionRate: conversionRateOf(bucket) }));
  });
}

/**
 * Installation-wide breakdown across *all* of this installation's pop-up campaigns (any status), grouped
 * two ways: by the campaign's own `trigger.type`, and by its `audienceRule`'s top-level kind (the rule's
 * own discriminant key — `all`, `new_visitors`, `and`, `or`, etc. — not an invented segment taxonomy: a
 * combinator rule like `and`/`or` is its own bucket, not unpacked into its children, since a campaign only
 * ever has one top-level rule). `campaignCount` in each bucket is literally "how many campaigns currently
 * have this trigger type / audience kind", independent of whether any of them have ever run traffic —
 * paired with `impressions` so a reader can tell "0 campaigns" apart from "some campaigns, no traffic yet".
 */
export async function getPopupAnalyticsSummary(orgId: string, installationId: string): Promise<PopupAnalyticsSummaryView> {
  return withEngageTenant(orgId, async (c) => {
    const campaigns = await c.query<{ id: string; trigger: { type?: string }; audience_rule: Record<string, unknown> }>(
      `SELECT id, trigger, audience_rule FROM engage.website_popup_campaigns WHERE organization_id = $1 AND installation_id = $2`,
      [orgId, installationId],
    );
    if (campaigns.rows.length === 0) return { byTriggerType: [], byAudienceKind: [] };

    const perCampaignEvents = await c.query<{ campaign_id: string } & EventCounts>(
      `SELECT e.properties ->> 'campaignId' AS campaign_id,
              ${EVENT_COUNTS}
         FROM engage.website_events e
        WHERE e.organization_id = $1 AND e.installation_id = $2
          AND e.name IN ${EVENT_NAMES}
          AND e.properties ->> 'campaignId' IS NOT NULL
        GROUP BY campaign_id`,
      [orgId, installationId],
    );
    const perCampaignLeads = await c.query<{ campaign_id: string; count: string }>(
      `SELECT campaign_id, count(*) AS count FROM engage.website_popup_leads
        WHERE organization_id = $1 AND installation_id = $2 GROUP BY campaign_id`,
      [orgId, installationId],
    );

    const statsByCampaign = new Map<string, Bucket>();
    const bucketFor = (id: string): Bucket => {
      let b = statsByCampaign.get(id);
      if (!b) { b = emptyBucket(); statsByCampaign.set(id, b); }
      return b;
    };
    for (const row of perCampaignEvents.rows) {
      addEvents(bucketFor(row.campaign_id), row);
    }
    for (const row of perCampaignLeads.rows) bucketFor(row.campaign_id).leads += Number(row.count);

    const byTrigger = new Map<string, { campaignCount: number } & Bucket>();
    const byAudience = new Map<string, { campaignCount: number } & Bucket>();
    const addTo = (map: Map<string, { campaignCount: number } & Bucket>, key: string, b: Bucket): void => {
      let entry = map.get(key);
      if (!entry) { entry = { campaignCount: 0, ...emptyBucket() }; map.set(key, entry); }
      entry.campaignCount += 1;
      for (const key of Object.keys(b) as Array<keyof Bucket>) entry[key] += b[key];
    };
    for (const row of campaigns.rows) {
      const b = statsByCampaign.get(row.id) ?? emptyBucket();
      const triggerType = row.trigger?.type ?? 'page_load';
      const audienceKind = Object.keys(row.audience_rule ?? {})[0] ?? 'all';
      addTo(byTrigger, triggerType, b);
      addTo(byAudience, audienceKind, b);
    }

    const byImpressionsDesc = <T extends { impressions: number }>(a: T, b: T): number => b.impressions - a.impressions;
    const byTriggerType: PopupTriggerTypeStatsView[] = [...byTrigger.entries()]
      .map(([triggerType, v]) => ({ triggerType, ...v, conversionRate: conversionRateOf(v) }))
      .sort(byImpressionsDesc);
    const byAudienceKind: PopupAudienceKindStatsView[] = [...byAudience.entries()]
      .map(([audienceKind, v]) => ({ audienceKind, ...v, conversionRate: conversionRateOf(v) }))
      .sort(byImpressionsDesc);

    return { byTriggerType, byAudienceKind };
  });
}
