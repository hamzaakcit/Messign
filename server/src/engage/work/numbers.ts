import { withEngageTenant } from '../db.js';
import { countedThrough } from '../website/popupCounts.js';
import { WebsiteError } from '../website/errors.js';
import type { WorkKind } from './list.js';

/**
 * The one number of one thing (LW-11): how many people it reached, answered, or pressed. Asked when a row is about to be seen,
 * because counting a large email takes a moment and the list must not wait for it. Whether an email helped is a question the
 * results already answer (GET /journeys/:id/analytics).
 */
export interface WorkNumber {
  /** People who got it, or saw it. */
  people: number;
  /** ... in the last seven days. */
  week: number;
  /** Still to get it. */
  waiting: number;
  /** People who answered a pop-up or pressed a notification. */
  acted: number;
  actedWeek: number;
}

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];
const NONE: WorkNumber = { people: 0, week: 0, waiting: 0, acted: 0, actedWeek: 0 };
const WEEK = `now() - interval '7 days'`;

async function messages(c: Tx, orgId: string, journeyId: string): Promise<Partial<WorkNumber>> {
  return (await c.query<Partial<WorkNumber>>(
    `SELECT count(DISTINCT e.profile_id) FILTER (WHERE m.status IN ('sent', 'delivered'))::int AS people,
            count(DISTINCT e.profile_id) FILTER (WHERE m.status IN ('sent', 'delivered') AND m.gate_allowed_at > ${WEEK})::int AS week,
            (count(*) FILTER (WHERE m.status IN ('queued', 'sending')))::int AS waiting
       FROM engage.enrollments e
       JOIN engage.enrollment_steps s ON s.organization_id = e.organization_id AND s.enrollment_id = e.id
       JOIN engage.messages m ON m.organization_id = s.organization_id AND m.id = s.message_id
      WHERE e.organization_id = $1 AND e.journey_id = $2`, [orgId, journeyId])).rows[0]!;
}

const PUSH_COUNTS = `
  count(DISTINCT s.subscription_id) FILTER (WHERE s.status IN ('accepted', 'clicked'))::int AS people,
  count(DISTINCT s.subscription_id) FILTER (WHERE s.status IN ('accepted', 'clicked') AND s.accepted_at > ${WEEK})::int AS week,
  (count(*) FILTER (WHERE s.status IN ('queued', 'sending')))::int AS waiting,
  count(DISTINCT s.subscription_id) FILTER (WHERE s.status = 'clicked')::int AS acted,
  count(DISTINCT s.subscription_id) FILTER (WHERE s.clicked_at > ${WEEK})::int AS "actedWeek"`;

const NUMBER: Record<WorkKind, (c: Tx, orgId: string, id: string) => Promise<Partial<WorkNumber> | undefined>> = {
  design: async () => ({}),
  email: async (c, orgId, id) => {
    const k = (await c.query<{ journey_id: string; left: number }>(
      `SELECT journey_id, CASE WHEN status = 'sending' THEN GREATEST(COALESCE(audience_total, 0) - matched, 0) ELSE 0 END AS left
         FROM engage.campaigns WHERE organization_id = $1 AND id = $2`, [orgId, id])).rows[0];
    if (!k) return undefined;
    const m = await messages(c, orgId, k.journey_id);
    // Who is on the list and not in it yet, and who is in it and has no email yet (the ones left out on purpose never get one).
    const entering = (await c.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM engage.enrollments WHERE organization_id = $1 AND journey_id = $2 AND status = 'active' AND cohort = 'treatment'`, [orgId, k.journey_id])).rows[0]!.n;
    return { ...m, waiting: m.waiting! + k.left + entering };
  },
  automatic: async (c, orgId, id) => {
    if (!(await c.query(`SELECT 1 FROM engage.journeys WHERE organization_id = $1 AND id = $2`, [orgId, id])).rowCount) return undefined;
    const m = await messages(c, orgId, id);
    const p = (await c.query<Partial<WorkNumber>>(
      `SELECT ${PUSH_COUNTS} FROM engage.journey_versions v
         JOIN engage.website_push_campaigns k ON k.organization_id = v.organization_id AND k.journey_version_id = v.id
         JOIN engage.website_push_sends s ON s.campaign_id = k.id
        WHERE v.organization_id = $1 AND v.journey_id = $2`, [orgId, id])).rows[0]!;
    return { people: m.people! + p.people!, week: m.week! + p.week!, waiting: m.waiting! + p.waiting!, acted: p.acted, actedWeek: p.actedWeek };
  },
  popup: async (c, orgId, id) => {
    const k = (await c.query<{ installation_id: string }>(
      `SELECT installation_id FROM engage.website_popup_campaigns WHERE organization_id = $1 AND id = $2`, [orgId, id])).rows[0];
    if (!k) return undefined;
    // Counted days first, and what came in since the last count on top (popupCounts.ts). Somebody who saw it on both sides counts once.
    return (await c.query<Partial<WorkNumber>>(
      `WITH recent AS (
         SELECT DISTINCT e.visitor_id FROM engage.website_events e
          WHERE e.organization_id = $1 AND e.installation_id = $2 AND e.name = 'popup_impression' AND e.received_at > $4::timestamptz
            AND e.properties ->> 'campaignId' = $3::uuid::text AND e.visitor_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM engage.website_popup_viewers w WHERE w.campaign_id = $3 AND w.visitor_id = e.visitor_id)),
       days AS (
         SELECT COALESCE(sum(new_visitors), 0)::int AS people, COALESCE(sum(new_visitors) FILTER (WHERE day > (${WEEK})::date), 0)::int AS week
           FROM engage.website_popup_daily_stats WHERE organization_id = $1 AND installation_id = $2 AND campaign_id = $3),
       answers AS (
         SELECT count(*)::int AS acted, (count(*) FILTER (WHERE created_at > ${WEEK}))::int AS "actedWeek"
           FROM engage.website_popup_leads WHERE organization_id = $1 AND campaign_id = $3)
       SELECT days.people + r.n AS people, days.week + r.n AS week, acted, "actedWeek" FROM days, answers, (SELECT count(*)::int AS n FROM recent) r`,
      [orgId, k.installation_id, id, await countedThrough(c, k.installation_id)])).rows[0]!;
  },
  notification: async (c, orgId, id) => {
    if (!(await c.query(`SELECT 1 FROM engage.website_push_campaigns WHERE organization_id = $1 AND id = $2 AND journey_version_id IS NULL`, [orgId, id])).rowCount) return undefined;
    return (await c.query<Partial<WorkNumber>>(`SELECT ${PUSH_COUNTS} FROM engage.website_push_sends s WHERE s.campaign_id = $1`, [id])).rows[0]!;
  },
};

/** A number nobody waits longer for. In the first minutes after a very large send the database has not counted its tables yet. */
const PATIENCE = '8s';
const tooSlow = (err: unknown): boolean => (err as { code?: string }).code === '57014';

export async function numberOf(orgId: string, kind: WorkKind, id: string): Promise<WorkNumber> {
  const n = await withEngageTenant(orgId, async (c) => {
    await c.query(`SET LOCAL statement_timeout = '${PATIENCE}'`);
    return NUMBER[kind](c, orgId, id);
  }).catch((err) => { throw tooSlow(err) ? new WebsiteError(503, 'Counting takes too long right now', 'still_counting') : err; });
  if (!n) throw new WebsiteError(404, 'There is nothing with this id', 'not_found');
  return { ...NONE, ...n };
}
