import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { assertInstallation } from './consentAdmin.js';
import { WebsiteError } from './errors.js';

/**
 * How visitors become subscribers, step by step, and how long nobody is asked again (PX-08, ADR-048).
 *
 * The steps come from events, so they count browsers that accepted analytics: shown is `popup_impression` of a version with
 * an "enable_push" button, pressed is `popup_click` of that button, and the end is `push_opt_in` (sdk/src/runtime.ts).
 * Every browser is counted once per source, with the furthest end it reached, so the ends add up to `pressed`. The
 * subscribers come from website_push_subscriptions and count everybody.
 */

/** From the nearest to the furthest; `unknown`: the button was pressed and nothing more was heard. */
const ENDS = ['unknown', 'home_screen', 'unanswered', 'refused', 'no_file', 'failed', 'subscribed'] as const;
export type PushOptInEnd = typeof ENDS[number];

export interface PushOptInSteps { shown: number; pressed: number; ends: Record<PushOptInEnd, number> }
export interface PushOptInView {
  days: number;
  askAgainDays: number;
  subscribers: { now: number; added: number; ended: number; renewed: number };
  /** All pop-ups together: a browser that saw two of them counts once. */
  total: PushOptInSteps;
  popups: Array<PushOptInSteps & { campaignId: string; name: string }>;
  /** The website's own button, without a pop-up. Nobody reports when it is shown, so `shown` is `pressed`. */
  ownButton: PushOptInSteps | null;
}

export const ASK_AGAIN_MAX_DAYS = 365;
const RANGES = [7, 30, 90];

export function parseOptInDays(raw: unknown): number {
  const days = raw === undefined ? 30 : Number(raw);
  if (!RANGES.includes(days)) throw new WebsiteError(400, 'Days is 7, 30 or 90', 'invalid');
  return days;
}

const none = (): PushOptInSteps => ({ shown: 0, pressed: 0, ends: Object.fromEntries(ENDS.map((end) => [end, 0])) as Record<PushOptInEnd, number> });

export async function getPushOptIn(orgId: string, installationId: string, days: number): Promise<PushOptInView> {
  return withEngageTenant(orgId, async (c) => {
    await assertInstallation(c, orgId, installationId);
    const site = (await c.query<{ ask_again: number; now: number; added: number; ended: number; renewed: number }>(
      `SELECT inst.push_ask_again_days AS ask_again,
              count(sub.id) FILTER (WHERE sub.status = 'active')::int AS now,
              count(sub.id) FILTER (WHERE sub.created_at >= now() - make_interval(days => $3))::int AS added,
              count(sub.id) FILTER (WHERE sub.status <> 'active' AND COALESCE(sub.revoked_at, sub.updated_at) >= now() - make_interval(days => $3))::int AS ended,
              count(sub.id) FILTER (WHERE sub.renewed_at >= now() - make_interval(days => $3))::int AS renewed
         FROM engage.website_installations inst
         LEFT JOIN engage.website_push_subscriptions sub ON sub.organization_id = inst.organization_id AND sub.installation_id = inst.id
        WHERE inst.organization_id = $1 AND inst.id = $2
        GROUP BY inst.id`, [orgId, installationId, days])).rows[0]!;

    // An event comes from a browser: one that names a campaign this website does not have is left out.
    const rows = (await c.query<{ source: string; name: string | null; furthest: number | null; browsers: number }>(
      `WITH campaigns AS (
         SELECT id::text AS id, name FROM engage.website_popup_campaigns WHERE organization_id = $1 AND installation_id = $2
       ), offers AS (
         SELECT v.id::text AS id FROM engage.website_popup_campaign_versions v JOIN campaigns k ON k.id = v.campaign_id::text
          WHERE v.organization_id = $1 AND jsonb_path_exists(v.design_document, '$.**.type ? (@ == "enable_push")')
       ), seen AS (
         SELECT client_consent_id AS browser, properties ->> 'campaignId' AS campaign,
                CASE WHEN name <> 'popup_impression' THEN COALESCE(array_position($4::text[], CASE WHEN name = 'push_opt_in' THEN properties ->> 'step' END), 1) END AS reached
           FROM engage.website_events
          WHERE organization_id = $1 AND installation_id = $2 AND name IN ('popup_impression', 'popup_click', 'push_opt_in')
            AND occurred_at >= now() - make_interval(days => $3)
            AND CASE name WHEN 'popup_impression' THEN properties ->> 'versionId' IN (SELECT id FROM offers)
                          WHEN 'popup_click' THEN properties ->> 'action' = 'enable_push' AND properties ->> 'campaignId' IS NOT NULL
                          ELSE true END
       ), browsers AS (
         SELECT source, browser, max(reached) AS furthest
           FROM seen CROSS JOIN LATERAL unnest(CASE WHEN campaign IS NULL THEN ARRAY['own'] ELSE ARRAY[campaign, 'total'] END) AS source
          WHERE campaign IS NULL OR campaign IN (SELECT id FROM campaigns)
          GROUP BY source, browser
       )
       SELECT b.source, k.name, b.furthest, count(*)::int AS browsers
         FROM browsers b LEFT JOIN campaigns k ON k.id = b.source
        GROUP BY b.source, k.name, b.furthest`, [orgId, installationId, days, ENDS])).rows;

    const sources = new Map<string, PushOptInSteps & { name: string }>();
    for (const row of rows) {
      const steps = sources.get(row.source) ?? { ...none(), name: row.name ?? '' };
      sources.set(row.source, steps);
      steps.shown += row.browsers;
      if (row.furthest === null) continue;
      steps.pressed += row.browsers;
      steps.ends[ENDS[row.furthest - 1]!] += row.browsers;
    }
    const plain = (source: string): PushOptInSteps | null => {
      const steps = sources.get(source);
      return steps ? { shown: steps.shown, pressed: steps.pressed, ends: steps.ends } : null;
    };
    const popups = [...sources].filter(([source]) => source !== 'own' && source !== 'total')
      .map(([campaignId, steps]) => ({ campaignId, ...steps }))
      .sort((a, b) => b.shown - a.shown || a.name.localeCompare(b.name));
    return {
      days, askAgainDays: site.ask_again,
      subscribers: { now: site.now, added: site.added, ended: site.ended, renewed: site.renewed },
      total: plain('total') ?? none(), popups, ownButton: plain('own'),
    };
  });
}

export async function savePushAskAgain(orgId: string, installationId: string, raw: unknown): Promise<{ askAgainDays: number }> {
  const days = (raw as { askAgainDays?: unknown } | null | undefined)?.askAgainDays;
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > ASK_AGAIN_MAX_DAYS) {
    throw new WebsiteError(400, `Ask again after 1 to ${ASK_AGAIN_MAX_DAYS} days`, 'invalid');
  }
  return withEngageTenant(orgId, async (c) => {
    await assertInstallation(c, orgId, installationId);
    await c.query(`UPDATE engage.website_installations SET push_ask_again_days = $3, updated_at = now() WHERE organization_id = $1 AND id = $2`, [orgId, installationId, days]);
    logInfo('website push ask again saved', { organizationId: orgId, installationId, days });
    return { askAgainDays: days };
  });
}
