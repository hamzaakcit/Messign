import { AUDIT_PAGE_MAX, verifyAuditChain } from '../audit.js';
import { withEngageTenant } from '../db.js';
import { teamOn } from './people.js';

/**
 * What changed in the shop, and who did it (LW-09): the audit log (audit.ts) with the names of people and things, for the page.
 * The log itself holds ids only and cannot be changed. The names are looked up when it is read, so a thing that is gone has none.
 */

export type RecordKind = 'changes' | 'signins';
export interface ShopRecord {
  seq: number; at: string; action: string;
  /** Codes, numbers and settings, as the log has them. */
  details: Record<string, unknown>;
  /** `gone`: somebody who does not work here any more, with their name for two years after they were removed. `store`: the shop's own system, with a key. */
  who: { kind: 'you' | 'person' | 'gone' | 'store' | 'messign'; name: string | null };
  /** The name of the automation, pop-up, website or person it is about. */
  about: string | null;
  /** A campaign only: how many people it was for. */
  people?: number;
}
export interface RecordsView {
  records: ShopRecord[];
  /** There are older ones. */
  more: boolean;
  /** With the first page only. `intact`: no entry was changed or taken out since it was written. `agreement`: when the agreement about customers' data was noted. */
  first?: { intact: boolean; agreement: string | null };
}

interface Row {
  seq: string; occurred_at: Date; actor: string; action: string; subject_type: string; subject_id: string | null; details: Record<string, unknown>;
  about: string | null; people: number | null;
}

const clamp = (limit: number | undefined): number => Math.min(Math.max(Math.trunc(limit ?? 30) || 30, 1), AUDIT_PAGE_MAX);

/** An id in the log is text. What is not an id finds nothing, without stopping the whole list. */
const ID = `CASE WHEN l.subject_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN l.subject_id::uuid END`;
const ABOUT = `CASE l.subject_type
  WHEN 'journey_version' THEN (SELECT j.name FROM engage.journey_versions v JOIN engage.journeys j ON j.organization_id = v.organization_id AND j.id = v.journey_id WHERE v.organization_id = $1 AND v.id = x.id)
  WHEN 'campaign' THEN (SELECT t.name FROM engage.campaigns k JOIN engage.templates t ON t.organization_id = k.organization_id AND t.key = k.template_key WHERE k.organization_id = $1 AND k.id = x.id)
  WHEN 'popup' THEN (SELECT p.name FROM engage.website_popup_campaigns p WHERE p.organization_id = $1 AND p.id = x.id)
  WHEN 'push_campaign' THEN (SELECT p.name FROM engage.website_push_campaigns p WHERE p.organization_id = $1 AND p.id = x.id)
  WHEN 'code_list' THEN (SELECT c.name FROM engage.code_lists c WHERE c.organization_id = $1 AND c.id = x.id)
  END`;

export async function listRecords(orgId: string, userId: string, o: { kind?: RecordKind; limit?: number; beforeSeq?: number } = {}): Promise<RecordsView> {
  const limit = clamp(o.limit);
  const before = o.beforeSeq === undefined ? null : Math.trunc(o.beforeSeq);
  const { rows, team, former, invited, agreement } = await withEngageTenant(orgId, async (c) => ({
    rows: (await c.query<Row>(
      `SELECT l.seq::text, l.occurred_at, l.actor, l.action, l.subject_type, l.subject_id, l.details, ${ABOUT} AS about,
              CASE WHEN l.subject_type = 'campaign' THEN (SELECT k.enrolled FROM engage.campaigns k WHERE k.organization_id = $1 AND k.id = x.id) END AS people
         FROM engage.audit_log l CROSS JOIN LATERAL (SELECT ${ID} AS id) x
        WHERE l.organization_id = $1 AND ($2::bigint IS NULL OR l.seq < $2) AND (l.action LIKE 'auth.%') = $3
        ORDER BY l.seq DESC LIMIT $4`, [orgId, before, o.kind === 'signins', limit + 1])).rows,
    team: new Map((await teamOn(c, orgId)).map((m) => [m.id, m.name ?? m.email])),
    former: new Map((await c.query<{ id: string; name: string }>('SELECT user_id AS id, full_name AS name FROM engage.former_people WHERE organization_id = $1', [orgId])).rows.map((p) => [p.id, p.name])),
    invited: new Map((await c.query<{ id: string; email: string }>('SELECT id, email FROM engage.invitations WHERE organization_id = $1', [orgId])).rows.map((i) => [i.id, i.email])),
    agreement: before === null ? (await c.query<{ at: Date | null }>(
      `SELECT min(recorded_at) AS at FROM engage.tenant_readiness WHERE organization_id = $1 AND item = 'dpa_signed'`, [orgId])).rows[0]?.at ?? null : null,
  }));

  const whoOf = (actor: string): ShopRecord['who'] => {
    const [kind, id] = [actor.slice(0, actor.indexOf(':')), actor.slice(actor.indexOf(':') + 1)];
    if (kind === 'api_key') return { kind: 'store', name: null };
    if (kind !== 'user') return { kind: 'messign', name: null };
    if (id === userId) return { kind: 'you', name: null };
    const name = team.get(id);
    return name ? { kind: 'person', name } : { kind: 'gone', name: former.get(id) ?? null };
  };
  /** The id of an invitation becomes the id of the person, so one entry finds them before, while and after they work here. */
  const person = (id: string): string | null => team.get(id) ?? invited.get(id) ?? former.get(id) ?? null;
  const records = rows.slice(0, limit).map((r): ShopRecord => ({
    seq: Number(r.seq), at: r.occurred_at.toISOString(), action: r.action, details: r.details, who: whoOf(r.actor),
    about: r.subject_type === 'user' ? person(r.subject_id ?? '') : r.about,
    ...(r.people === null ? {} : { people: r.people }),
  }));
  return {
    records, more: rows.length > limit,
    ...(before === null ? { first: { intact: (await verifyAuditChain(orgId)).ok, agreement: agreement?.toISOString() ?? null } } : {}),
  };
}
