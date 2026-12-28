import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';

/**
 * Discount codes of a person's own (PX-11, ADR-050). The shop makes single-use codes in its own shop system, where the discount
 * and the end date are really checked, and puts them here in a list. A journey gives each customer one of them.
 *
 * One customer gets one code from a list, however often a journey asks. A given code never goes to anybody else.
 */

export class CodeInputError extends Error {}
export class CodeListNotFoundError extends Error {}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_CODES_AT_ONCE = 10_000;
export const MAX_LISTS = 100;

export interface CodeListView {
  id: string; name: string;
  /** Until when a code works: days after it was given, or one last day (YYYY-MM-DD). Both null: no end. */
  validDays: number | null; endsOn: string | null;
  /** The last day has passed: nothing is given from it any more. */
  ended: boolean;
  total: number; given: number; left: number;
  /** Customers standing at a step that gives a code from this list, while there is none. */
  waiting: number;
  createdAt: string;
}

const LIST = `
  SELECT l.id, l.name, l.valid_days, l.ends_on::text, l.created_at,
         l.ends_on IS NOT NULL AND (now() AT TIME ZONE s.timezone)::date > l.ends_on AS ended,
         (SELECT count(*) FROM engage.discount_codes d WHERE d.organization_id = l.organization_id AND d.list_id = l.id)::int AS total,
         (SELECT count(*) FROM engage.discount_codes d WHERE d.organization_id = l.organization_id AND d.list_id = l.id AND d.profile_id IS NOT NULL)::int AS given,
         (SELECT count(*) FROM engage.enrollments e
            JOIN engage.enrollment_steps st ON st.organization_id = e.organization_id AND st.enrollment_id = e.id AND st.step_type = 'code' AND st.status = 'started'
            JOIN engage.journey_versions v ON v.organization_id = e.organization_id AND v.id = e.journey_version_id
            CROSS JOIN LATERAL jsonb_array_elements(v.definition->'steps') def
           WHERE e.organization_id = l.organization_id AND e.status = 'active' AND def->>'id' = st.step_id AND def->>'list' = l.id::text)::int AS waiting
    FROM engage.code_lists l JOIN engage.tenant_settings s ON s.organization_id = l.organization_id
   WHERE l.organization_id = $1`;

const toView = (r: Record<string, unknown>): CodeListView => ({
  id: String(r.id), name: String(r.name), validDays: (r.valid_days as number | null) ?? null, endsOn: (r.ends_on as string | null) ?? null,
  ended: r.ended === true, total: Number(r.total), given: Number(r.given), left: Number(r.total) - Number(r.given), waiting: Number(r.waiting),
  createdAt: new Date(r.created_at as string).toISOString(),
});

export function listCodeLists(orgId: string): Promise<CodeListView[]> {
  return withEngageTenant(orgId, async (c) => (await c.query(`${LIST} ORDER BY l.created_at DESC, l.id`, [orgId])).rows.map(toView));
}

async function viewOf(c: PoolClient, orgId: string, id: string): Promise<CodeListView> {
  const row = UUID_RE.test(id) ? (await c.query(`${LIST} AND l.id = $2`, [orgId, id])).rows[0] : undefined;
  if (!row) throw new CodeListNotFoundError('Code list not found');
  return toView(row);
}

/** The codes as given, once each. One that cannot be a code stops everything: half a list helps nobody. */
function readCodes(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new CodeInputError('codes must be a list');
  if (raw.length > MAX_CODES_AT_ONCE) throw new CodeInputError(`Add at most ${MAX_CODES_AT_ONCE.toLocaleString('en')} codes at once`);
  const codes = [...new Set(raw.map((x) => (typeof x === 'string' ? x.trim() : '')))];
  const bad = codes.filter((x) => !CODE_RE.test(x));
  if (bad.length) throw new CodeInputError(`These are not codes: ${bad.slice(0, 3).map((x) => `"${x.slice(0, 40)}"`).join(', ')}. A code has letters, digits, - and _ only`);
  if (!codes.length) throw new CodeInputError('Add at least one code');
  return codes;
}

/** Codes that are already in one of the shop's lists are left where they are. */
async function insertCodes(c: PoolClient, orgId: string, listId: string, codes: string[]): Promise<number> {
  return (await c.query(
    `INSERT INTO engage.discount_codes (organization_id, list_id, code) SELECT $1, $2, unnest($3::text[]) ON CONFLICT (organization_id, code) DO NOTHING`,
    [orgId, listId, codes])).rowCount ?? 0;
}

const audit = (c: PoolClient, orgId: string, userId: string, action: string, listId: string, count: number) => c.query(
  `SELECT engage.audit_append($1, engage.audit_actor($2::uuid), $3, 'code_list', $4, jsonb_build_object('codes', $5::int))`, [orgId, userId, action, listId, count]);

export interface CodesAdded { list: CodeListView; added: number; alreadyThere: number }

export async function createCodeList(orgId: string, userId: string, raw: { name?: unknown; validDays?: unknown; endsOn?: unknown; codes?: unknown }): Promise<CodesAdded> {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || name.length > 100) throw new CodeInputError('Give the list a name of up to 100 characters');
  const validDays = raw.validDays ?? null;
  const endsOn = raw.endsOn ?? null;
  if (validDays !== null && endsOn !== null) throw new CodeInputError('Choose either a number of days or a last day');
  if (validDays !== null && !(Number.isInteger(validDays) && (validDays as number) >= 1 && (validDays as number) <= 365)) throw new CodeInputError('The number of days must be 1 to 365');
  if (endsOn !== null && !(typeof endsOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(endsOn) && !Number.isNaN(Date.parse(endsOn)) && new Date(endsOn).toISOString().startsWith(endsOn))) {
    throw new CodeInputError('The last day must be a date (YYYY-MM-DD)');
  }
  const codes = readCodes(raw.codes);
  return withEngageTenant(orgId, async (c) => {
    const { n, past } = (await c.query<{ n: number; past: boolean }>(
      `SELECT (SELECT count(*) FROM engage.code_lists WHERE organization_id = $1)::int AS n, COALESCE($2::date < (now() AT TIME ZONE timezone)::date, false) AS past
         FROM engage.tenant_settings WHERE organization_id = $1`, [orgId, endsOn])).rows[0]!;
    if (past) throw new CodeInputError('The last day has already passed');
    if (n >= MAX_LISTS) throw new CodeInputError(`A shop can have ${MAX_LISTS} code lists`);
    const { id } = (await c.query<{ id: string }>(
      `INSERT INTO engage.code_lists (organization_id, name, valid_days, ends_on, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [orgId, name, validDays, endsOn, userId])).rows[0]!;
    const added = await insertCodes(c, orgId, id, codes);
    if (!added) throw new CodeInputError('All of these codes are already in another list');
    await audit(c, orgId, userId, 'codes.added', id, added);
    return { list: await viewOf(c, orgId, id), added, alreadyThere: codes.length - added };
  });
}

export async function addCodes(orgId: string, userId: string, listId: string, raw: unknown): Promise<CodesAdded> {
  const codes = readCodes(raw);
  return withEngageTenant(orgId, async (c) => {
    await viewOf(c, orgId, listId); // 404 for another shop's list
    const added = await insertCodes(c, orgId, listId, codes);
    if (added) {
      await audit(c, orgId, userId, 'codes.added', listId, added);
      // Whoever waits for a code from this list does not have to wait for the next hourly try.
      await c.query(
        `UPDATE engage.enrollments e SET next_run_at = now(), updated_at = now()
           FROM engage.enrollment_steps st, engage.journey_versions v, LATERAL jsonb_array_elements(v.definition->'steps') def
          WHERE e.organization_id = $1 AND e.status = 'active' AND st.organization_id = $1 AND st.enrollment_id = e.id AND st.step_type = 'code' AND st.status = 'started'
            AND v.organization_id = $1 AND v.id = e.journey_version_id AND def->>'id' = st.step_id AND def->>'list' = $2`, [orgId, listId]);
    }
    return { list: await viewOf(c, orgId, listId), added, alreadyThere: codes.length - added };
  });
}

/** For a list that was pasted wrongly, or that no longer works in the shop. What customers have stays theirs. */
export async function removeFreeCodes(orgId: string, userId: string, listId: string): Promise<{ list: CodeListView; removed: number }> {
  return withEngageTenant(orgId, async (c) => {
    await viewOf(c, orgId, listId);
    const removed = (await c.query(`DELETE FROM engage.discount_codes WHERE organization_id = $1 AND list_id = $2 AND profile_id IS NULL`, [orgId, listId])).rowCount ?? 0;
    if (removed) await audit(c, orgId, userId, 'codes.removed', listId, removed);
    return { list: await viewOf(c, orgId, listId), removed };
  });
}

export type GivenCode = 'given' | 'already_given' | 'ended' | 'none_left';

/**
 * The customer's code from this list: the one they already have, or a free one. In the caller's transaction, so a code is given
 * exactly when the step that gives it is recorded. A day ends at midnight in the shop's time zone.
 */
export async function giveCodeOn(c: PoolClient, orgId: string, listId: string, profileId: string, now: Date): Promise<GivenCode> {
  // Two journeys may ask for the same customer at the same moment.
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`engage-code:${orgId}:${listId}:${profileId}`]);
  const had = (await c.query<{ over: boolean }>(
    `SELECT COALESCE(valid_until <= $4, false) AS over FROM engage.discount_codes WHERE organization_id = $1 AND list_id = $2 AND profile_id = $3`, [orgId, listId, profileId, now])).rows[0];
  if (had) return had.over ? 'ended' : 'already_given';
  const list = (await c.query<{ valid_until: Date | null; over: boolean }>(
    `SELECT u.valid_until, COALESCE(u.valid_until <= $3::timestamptz, false) AS over
       FROM engage.code_lists l JOIN engage.tenant_settings s ON s.organization_id = l.organization_id
       CROSS JOIN LATERAL (SELECT ((COALESCE(l.ends_on, ($3::timestamptz AT TIME ZONE s.timezone)::date + l.valid_days) + 1)::timestamp AT TIME ZONE s.timezone) AS valid_until) u
      WHERE l.organization_id = $1 AND l.id = $2`, [orgId, listId, now])).rows[0];
  if (!list) return 'none_left';
  if (list.over) return 'ended';
  const r = await c.query(
    `UPDATE engage.discount_codes SET profile_id = $3, given_at = $4, valid_until = $5
      WHERE organization_id = $1 AND id = (SELECT id FROM engage.discount_codes WHERE organization_id = $1 AND list_id = $2 AND profile_id IS NULL
                                            ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)`,
    [orgId, listId, profileId, now, list.valid_until]);
  return r.rowCount ? 'given' : 'none_left';
}

/** What a message can say about the customer's code: `payload.code`, and `payload.code_ends`, its last day as DD.MM.YYYY. */
export async function codePayloadOn(c: PoolClient, orgId: string, listId: string, profileId: string): Promise<Record<string, string>> {
  const row = (await c.query<{ code: string; ends: string | null }>(
    `SELECT d.code, to_char((d.valid_until - interval '1 second') AT TIME ZONE s.timezone, 'DD.MM.YYYY') AS ends
       FROM engage.discount_codes d JOIN engage.tenant_settings s ON s.organization_id = d.organization_id
      WHERE d.organization_id = $1 AND d.list_id = $2 AND d.profile_id = $3`, [orgId, listId, profileId])).rows[0];
  return row ? { code: row.code, ...(row.ends ? { code_ends: row.ends } : {}) } : {};
}

/** So many days before the code's last day, at this time in the shop's time zone. Null: no code, or one without an end. */
export async function beforeCodeEndsOn(c: PoolClient, orgId: string, listId: string, profileId: string, daysBefore: number, at: string): Promise<Date | null> {
  return (await c.query<{ at: Date | null }>(
    `SELECT ((((d.valid_until - interval '1 second') AT TIME ZONE s.timezone)::date - $4::int + $5::time) AT TIME ZONE s.timezone) AS at
       FROM engage.discount_codes d JOIN engage.tenant_settings s ON s.organization_id = d.organization_id
      WHERE d.organization_id = $1 AND d.list_id = $2 AND d.profile_id = $3`, [orgId, listId, profileId, daysBefore, at])).rows[0]?.at ?? null;
}
