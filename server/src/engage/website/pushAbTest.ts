import type { PoolClient } from 'pg';
import { clearlyBetter, type Arm } from '../analytics/stats.js';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { errorFields, logError, logInfo } from '../log.js';
import { WebsiteError } from './errors.js';
import { BODY_MAX, isNonEmptyString, TITLE_MAX } from './pushCampaigns.js';
import { SEND_LIFETIME_HOURS } from './pushHandful.js';

/**
 * A/B test of a push campaign (PX-13, ADR-051). A random part of the audience gets text A or text B, half and half, and the
 * rest waits. The test is judged one time, `waitHours` after its last notification went out. If one text is clearly better,
 * the rest gets that one. If not, the rest gets both, half and half: nobody is told that a text won by chance.
 *
 * Only the text differs, so a difference in clicks has one cause. Everything else about the sends is the dispatcher's
 * (pushDispatch.ts): consent, quiet hours and the weekly limit are asked for the rest when the rest goes out.
 */

export interface PushTestInput { title: string; body: string | null; percent: number; waitHours: number }

/** Clicks of the notifications that the push service took. */
export interface TextFigures { sent: number; clicked: number }
export interface PushTestResult { winner: 'a' | 'b' | null; a: TextFigures; b: TextFigures }

export interface PushTestView extends PushTestInput {
  /** The test itself, as it is now. Clicks still come in after it was judged. */
  a: TextFigures;
  b: TextFigures;
  rest: { waiting: number; a: TextFigures; b: TextFigures };
  /** When it will be judged. Null while its notifications are still going out, and once it is judged or stopped. */
  decidesAt: string | null;
  decidedAt: string | null;
  /** What it was judged on. */
  result: PushTestResult | null;
  /** No winner then: whether everything sent by now, the rest included, shows one. */
  laterWinner: 'a' | 'b' | null;
}

const isWhole = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

export function parsePushTest(raw: unknown, first: { title: string; body: string | null; visitorTime: boolean }): PushTestInput | null {
  if (raw === undefined || raw === null) return null;
  const { title, body, percent, waitHours } = (typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!isNonEmptyString(title, TITLE_MAX) || !(body === undefined || body === null || isNonEmptyString(body, BODY_MAX))
    || !isWhole(percent, 10, 100) || !isWhole(waitHours, 1, 24)) throw new WebsiteError(400, 'Invalid test', 'invalid');
  if (first.visitorTime) throw new WebsiteError(400, 'A test cannot go out at each visitor\'s own hour', 'test_visitor_time');
  const text = { title: title.trim(), body: body ?? null };
  if (text.title === first.title && (text.body ?? '').trim() === (first.body ?? '').trim()) throw new WebsiteError(400, 'The two texts are the same', 'test_same_text');
  return { ...text, percent, waitHours };
}

/** SQL for the sends of a new test, over `audience(id, due)`: who is in the test is drawn by lot, and both halves are equal. */
export const testSplitSql = (percent: string): string => `
  SELECT id, CASE WHEN n > size THEN 'infinity'::timestamptz ELSE due END AS due, CASE WHEN n > size THEN 'rest' WHEN n % 2 = 1 THEN 'a' ELSE 'b' END AS variant
    FROM (SELECT id, due, row_number() OVER (ORDER BY random()) AS n, greatest(2, round(count(*) OVER () * ${percent}::int / 100.0)) AS size FROM audience) drawn`;

const FIGURES = `count(*) FILTER (WHERE status IN ('accepted', 'clicked'))::int AS sent, count(*) FILTER (WHERE status = 'clicked')::int AS clicked`;
const none: TextFigures = { sent: 0, clicked: 0 };
const arm = (...parts: TextFigures[]): Arm => ({ n: parts.reduce((n, p) => n + p.sent, 0), converted: parts.reduce((n, p) => n + p.clicked, 0) });

export async function loadPushTest(c: PoolClient, orgId: string, campaignId: string): Promise<PushTestView | null> {
  const row = (await c.query<{ title: string | null; body: string | null; percent: number; wait: number; decided_at: Date | null; result: PushTestResult | null; live: boolean }>(
    `SELECT test_title AS title, test_body AS body, test_percent AS percent, test_wait_hours AS wait, test_decided_at AS decided_at, test_result AS result,
            status IN ('scheduled', 'sending') AS live
       FROM engage.website_push_campaigns WHERE organization_id = $1 AND id = $2`, [orgId, campaignId])).rows[0];
  if (!row || row.title === null) return null;
  const parts = (await c.query<TextFigures & { variant: string; queued: number; open: number; last: Date | null }>(
    `SELECT variant, ${FIGURES}, count(*) FILTER (WHERE status = 'queued')::int AS queued,
            count(*) FILTER (WHERE status IN ('queued', 'sending'))::int AS open, max(accepted_at) AS last
       FROM engage.website_push_sends WHERE organization_id = $1 AND campaign_id = $2 AND variant IS NOT NULL GROUP BY variant`, [orgId, campaignId])).rows;
  const part = (variant: string): TextFigures => {
    const p = parts.find((x) => x.variant === variant);
    return p ? { sent: p.sent, clicked: p.clicked } : none;
  };
  const test = parts.filter((p) => p.variant === 'a' || p.variant === 'b');
  const last = Math.max(0, ...test.map((p) => p.last?.getTime() ?? 0));
  const waits = row.live && !row.decided_at && last > 0 && test.every((p) => p.open === 0);
  const [a, b, restA, restB] = [part('a'), part('b'), part('rest_a'), part('rest_b')];
  return {
    title: row.title, body: row.body, percent: row.percent, waitHours: row.wait, a, b,
    rest: { waiting: parts.find((p) => p.variant === 'rest')?.queued ?? 0, a: restA, b: restB },
    decidesAt: waits ? new Date(last + row.wait * 3_600_000).toISOString() : null,
    decidedAt: row.decided_at?.toISOString() ?? null, result: row.result,
    laterWinner: row.result && !row.result.winner ? clearlyBetter(arm(a, restA), arm(b, restB), 'watched') : null,
  };
}

/** Judges one test and lets its rest go. The row lock makes it happen once, whichever server is first. */
async function decide(c: PoolClient, orgId: string, campaignId: string): Promise<void> {
  const open = await c.query(
    `SELECT 1 FROM engage.website_push_campaigns WHERE organization_id = $1 AND id = $2 AND test_decided_at IS NULL AND status NOT IN ('draft', 'paused', 'canceled')
        FOR NO KEY UPDATE`, [orgId, campaignId]);
  if (open.rowCount === 0) return;
  const rows = (await c.query<TextFigures & { variant: 'a' | 'b' }>(
    `SELECT variant, ${FIGURES} FROM engage.website_push_sends WHERE organization_id = $1 AND campaign_id = $2 AND variant IN ('a', 'b') GROUP BY variant`, [orgId, campaignId])).rows;
  const of = (variant: 'a' | 'b'): TextFigures => {
    const r = rows.find((x) => x.variant === variant);
    return r ? { sent: r.sent, clicked: r.clicked } : none;
  };
  const [a, b] = [of('a'), of('b')];
  const result: PushTestResult = { winner: clearlyBetter(arm(a), arm(b), 'once'), a, b };
  // The rest is late, as any other send, 24 hours after it could have gone out: sending was off for a day. Resuming a paused
  // campaign sets updated_at, and starts these hours again.
  const late = (await c.query<{ late: boolean }>(
    `SELECT greatest(COALESCE((SELECT max(accepted_at) FROM engage.website_push_sends s WHERE s.campaign_id = k.id AND s.variant IN ('a', 'b')), k.scheduled_at)
              + make_interval(hours => k.test_wait_hours), k.updated_at) < now() - make_interval(hours => $3) AS late
       FROM engage.website_push_campaigns k WHERE k.organization_id = $1 AND k.id = $2`, [orgId, campaignId, SEND_LIFETIME_HOURS])).rows[0]!.late;
  await c.query(`UPDATE engage.website_push_campaigns SET test_decided_at = now(), test_result = $3::jsonb WHERE organization_id = $1 AND id = $2`,
    [orgId, campaignId, JSON.stringify(result)]);
  const rest = await c.query(
    `UPDATE engage.website_push_sends s
        SET variant = 'rest_' || COALESCE($3::text, CASE WHEN x.n % 2 = 1 THEN 'a' ELSE 'b' END), next_attempt_at = now(), updated_at = now(),
            status = CASE WHEN $4 THEN 'failed' ELSE s.status END, error_code = CASE WHEN $4 THEN 'expired' ELSE s.error_code END
       FROM (SELECT id, row_number() OVER (ORDER BY random()) AS n FROM engage.website_push_sends
              WHERE organization_id = $1 AND campaign_id = $2 AND variant = 'rest' AND status = 'queued') x
      WHERE s.id = x.id`, [orgId, campaignId, result.winner, late]);
  logInfo('website push test judged', { organizationId: orgId, campaignId, winner: result.winner ?? 'none', rest: rest.rowCount ?? 0, late });
}

/** Judges the tests whose time has come. One that fails does not hold up the others, and is tried again a minute later. */
export async function decidePushTests(onlyOrganizations?: string[]): Promise<void> {
  const due = (await withEngageScheduler((c) => c.query<{ organization_id: string; campaign_id: string }>(
    'SELECT organization_id, campaign_id FROM engage.due_push_tests($1::uuid[])', [onlyOrganizations ?? null]))).rows;
  for (const { organization_id: org, campaign_id: campaign } of due) {
    await withEngageTenant(org, (c) => decide(c, org, campaign))
      .catch((err: unknown) => logError('website push test not judged', { organizationId: org, campaignId: campaign, ...errorFields(err) }));
  }
}
