import { randomInt } from 'crypto';
import type { withEngageTenant } from '../db.js';
import { DEFAULT_HOLDOUT_PERCENT, type JourneyDefinition } from './definition.js';

/**
 * Enrolling a customer, or a browser, in a journey (WP-16, WP-17; shared with the segment runner, WP-36): the re-entry rule and the
 * cohort draw, under one lock per (journey, customer), then an insert that the unique trigger key makes idempotent.
 */

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];

export interface EnrollInput {
  journeyId: string; versionId: string; kind: 'event' | 'api' | 'segment' | 'date' | 'push_subscribed' | 'popup_answered' | 'cart_left'; key: string;
  requestHash: string | null; payload: Record<string, unknown>; enteredAt: Date; definition: JourneyDefinition; now: Date;
  /** One of a whole audience (a campaign, a scheduled segment): it waits behind what single customers started. */
  bulk?: boolean;
}
/** Who it is for: a customer, or a browser that subscribed to push (PX-09, PX-10). */
export type EnrollSubject = { profileId: string } | { visitorId: string };
export type EnrollOutcome = { id: string } | { refused: 'already_in_journey' | 're_entry_not_allowed' };

/** treatment or holdout, drawn once per enrollment. */
export function drawCohort(holdoutPercent: number, draw: (max: number) => number = (max) => randomInt(max)): 'treatment' | 'holdout' {
  return draw(10_000) < Math.round(holdoutPercent * 100) ? 'holdout' : 'treatment';
}

/**
 * Inserts an enrollment unless one exists for this trigger key, the profile is already in the journey, or the
 * journey's re-entry rule refuses it. The lock per (journey, profile) makes the re-entry check and the insert one step.
 */
export async function enroll(c: Tx, orgId: string, e: EnrollInput & EnrollSubject): Promise<EnrollOutcome> {
  const [profileId, visitorId] = 'profileId' in e ? [e.profileId, null] : [null, e.visitorId];
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`engage-enroll:${orgId}:${e.journeyId}:${profileId ?? visitorId}`]);
  const prior = (await c.query<{ active: boolean }>(
    `SELECT bool_or(status = 'active') AS active FROM engage.enrollments WHERE organization_id = $1 AND journey_id = $2 AND ${profileId ? 'profile_id' : 'visitor_id'} = $3`,
    [orgId, e.journeyId, profileId ?? visitorId])).rows[0]?.active;
  if (prior === true) return { refused: 'already_in_journey' };
  if (prior === false && (e.definition.re_entry ?? 'never') === 'never') return { refused: 're_entry_not_allowed' };
  const cohort = drawCohort(e.definition.holdout_percent ?? DEFAULT_HOLDOUT_PERCENT);
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.enrollments (organization_id, journey_id, journey_version_id, profile_id, trigger_kind, trigger_key,
       request_hash, payload, entered_at, current_step, next_run_at, cohort, is_bulk, visitor_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14)
     ON CONFLICT DO NOTHING RETURNING id`,
    [orgId, e.journeyId, e.versionId, profileId, e.kind, e.key, e.requestHash, JSON.stringify(e.payload), e.enteredAt,
      e.definition.steps[0]!.id, e.now, cohort, e.bulk === true, visitorId]);
  return r.rows[0] ? { id: r.rows[0].id } : { refused: 'already_in_journey' };
}

/**
 * `enroll` for a whole chunk of customers with three statements instead of three per customer: the same locks (in the order
 * given, so pass the ids sorted), the same re-entry rule, a cohort drawn for each. `definition`, times and payload are the
 * same for everybody. Returns how many were enrolled; the others were refused or already there.
 */
export async function enrollMany(c: Tx, orgId: string, e: Omit<EnrollInput, 'profileId' | 'key'>, profileIds: readonly string[], keyOf: (profileId: string) => string): Promise<number> {
  if (profileIds.length === 0) return 0;
  await c.query(
    `SELECT pg_advisory_xact_lock(hashtextextended($1 || id, 0)) FROM unnest($2::text[]) WITH ORDINALITY AS t(id, n) ORDER BY n`,
    [`engage-enroll:${orgId}:${e.journeyId}:`, profileIds]);
  // A new statement, so it sees what whoever held a lock before us has written.
  const refused = new Set((await c.query<{ profile_id: string }>(
    `SELECT profile_id FROM engage.enrollments WHERE organization_id = $1 AND journey_id = $2 AND profile_id = ANY($3::uuid[])
      GROUP BY profile_id HAVING $4 OR bool_or(status = 'active')`,
    [orgId, e.journeyId, profileIds, (e.definition.re_entry ?? 'never') === 'never'])).rows.map((r) => r.profile_id));
  const ids = profileIds.filter((id) => !refused.has(id));
  const holdout = e.definition.holdout_percent ?? DEFAULT_HOLDOUT_PERCENT;
  const r = await c.query(
    `INSERT INTO engage.enrollments (organization_id, journey_id, journey_version_id, profile_id, trigger_kind, trigger_key,
       request_hash, payload, entered_at, current_step, next_run_at, cohort, is_bulk)
     SELECT $1, $2, $3, t.profile_id, $4, t.key, $5, $6::jsonb, $7, $8, $9, t.cohort, $10
       FROM unnest($11::uuid[], $12::text[], $13::text[]) WITH ORDINALITY AS t(profile_id, key, cohort, n) ORDER BY t.n
     ON CONFLICT DO NOTHING`,
    [orgId, e.journeyId, e.versionId, e.kind, e.requestHash, JSON.stringify(e.payload), e.enteredAt, e.definition.steps[0]!.id, e.now, e.bulk === true,
      ids, ids.map(keyOf), ids.map(() => drawCohort(holdout))]);
  return r.rowCount ?? 0;
}
