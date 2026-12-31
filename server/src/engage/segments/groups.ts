import { withEngageTenant } from '../db.js';
import { ADDRESSES, NAME, STATUS } from '../people.js';
import { ORDERS_CTE, compileCondition, readsOrders } from './compile.js';
import { validateSegmentDefinition, type SegmentCondition, type SegmentDefinition } from './definition.js';
import { LATEST_VERSION, READY_KEY, SegmentInputError, SegmentNotFoundError, USED_BY, storeReadySegment, type SegmentView } from './segments.js';

/**
 * Groups as the Customers page shows them (LW-05): the ones every shop has, the shop's own, and for each how many people are
 * in it and how many of those get emails. "Gets emails" is the rule of the people list (people.ts), so the numbers agree.
 */

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** More groups than anybody looks at; each one costs a comparison for every person. */
export const MAX_GROUPS = 60;

const has: SegmentCondition = { field: 'contact.email', op: 'exists' };
/** Together the three groups about orders are everybody: each person is in exactly one of them. */
export const READY_GROUPS: ReadonlyArray<{ key: string; name: string; definition: SegmentDefinition }> = [
  { key: 'ready-everyone', name: 'Everyone', definition: { where: { any: [has, { not: has }] } } },
  { key: 'ready-recent', name: 'Bought in the last six months', definition: { where: { field: 'orders.count_180d', op: 'gte', value: 1 } } },
  { key: 'ready-quiet', name: 'Have not bought for six months', definition: { where: { all: [{ field: 'orders.count', op: 'gte', value: 1 }, { field: 'orders.count_180d', op: 'eq', value: 0 }] } } },
  { key: 'ready-never', name: 'Never bought anything', definition: { where: { field: 'orders.count', op: 'eq', value: 0 } } },
];
const ready = (key: string) => READY_GROUPS.find((g) => g.key === key);

export interface GroupSize { count: number; emailable: number; faces: Array<{ id: string; name: string }> }

/** All groups in one statement: the orders are added up once, and every person is looked at once. */
async function sizesOn(c: Tx, orgId: string, definitions: SegmentDefinition[], at: Date): Promise<GroupSize[]> {
  const params: unknown[] = [orgId, at.toISOString()];
  const orders = definitions.some((d) => readsOrders(d.where));
  const flags = definitions.map((d, i) => {
    const q = compileCondition(d.where, params.length + 1);
    params.push(...q.params);
    return `(${q.where}) AS g${i}`;
  });
  const r = await c.query<{ n: number[]; y: number[]; faces: Array<Array<{ id: string; name: string }> | null> }>(
    `${orders ? `${ORDERS_CTE},` : 'WITH'} m AS MATERIALIZED (
       SELECT p.id, ${NAME} AS name, p.created_at, st.status = 'yes' AS yes, ${flags.join(', ')}
         FROM engage.profiles p ${orders ? 'LEFT JOIN o ON o.profile_id = p.id' : ''} ${ADDRESSES} ${STATUS}
        WHERE p.organization_id = $1 AND p.erased_at IS NULL AND $2::timestamptz IS NOT NULL)
     SELECT ARRAY[${definitions.map((_, i) => `count(*) FILTER (WHERE g${i})::int`).join(', ')}] AS n,
            ARRAY[${definitions.map((_, i) => `count(*) FILTER (WHERE g${i} AND yes)::int`).join(', ')}] AS y,
            ARRAY[${definitions.map((_, i) => `(SELECT jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name)) FROM (
              SELECT id, name FROM m WHERE g${i} AND yes AND name <> '' ORDER BY created_at DESC, id LIMIT 3) x)`).join(', ')}] AS faces
       FROM m`, params);
  const x = r.rows[0]!;
  return definitions.map((_, i) => ({ count: x.n[i]!, emailable: x.y[i]!, faces: x.faces[i] ?? [] }));
}

export interface GroupView extends GroupSize {
  /** What the list of people and a campaign call it: its id, or the key of a group that every shop has. */
  ref: string; name: string; ready: boolean; definition: SegmentDefinition;
  /** Automations that are on and start from this group. */
  usedBy: string[];
}
export interface GroupsView {
  groups: GroupView[];
  /** False while no order is known: then every group about orders would only say what we do not know. */
  hasOrders: boolean;
  /** Of the newest order, to write amounts with. */
  currency: string | null;
}

export async function listGroups(orgId: string, at: Date = new Date()): Promise<GroupsView> {
  return withEngageTenant(orgId, async (c) => {
    const order = (await c.query<{ currency: string | null }>(
      `SELECT properties->>'currency' AS currency FROM engage.events WHERE organization_id = $1 AND name = 'order_completed' ORDER BY occurred_at DESC LIMIT 1`, [orgId])).rows[0];
    const own = (await c.query<{ id: string; key: string; name: string; definition: SegmentDefinition; used_by: string[] }>(
      `SELECT s.id, s.key, COALESCE(l.renamed, s.name) AS name, l.definition, ${USED_BY} AS used_by
         FROM engage.segments s ${LATEST_VERSION} WHERE s.organization_id = $1 ORDER BY s.created_at DESC, s.id`, [orgId])).rows;
    const usedBy = new Map(own.map((s) => [s.key, s.used_by]));
    const all: Array<Omit<GroupView, keyof GroupSize>> = [
      ...(order ? READY_GROUPS : READY_GROUPS.slice(0, 1)).map((g) => ({ ref: g.key, name: g.name, ready: true, definition: g.definition, usedBy: usedBy.get(g.key) ?? [] })),
      ...own.filter((s) => !READY_KEY.test(s.key)).map((s) => ({ ref: s.id, name: s.name, ready: false, definition: s.definition, usedBy: s.used_by })),
    ].slice(0, MAX_GROUPS);
    const sizes = await sizesOn(c, orgId, all.map((g) => g.definition), at);
    return { groups: all.map((g, i) => ({ ...g, ...sizes[i]! })), hasOrders: Boolean(order), currency: order?.currency ?? null };
  });
}

/** How many people a rule finds now, while somebody is still making it. Stores nothing. */
export async function sizeOf(orgId: string, definition: unknown, at: Date = new Date()): Promise<GroupSize> {
  const v = validateSegmentDefinition(definition);
  if (!v.ok) throw new SegmentInputError('The segment definition is not valid', v.errors);
  return withEngageTenant(orgId, async (c) => (await sizesOn(c, orgId, [v.definition], at))[0]!);
}

/** The rule behind a `ref`, for the list of people. */
export async function ruleOfGroup(orgId: string, ref: string): Promise<SegmentDefinition> {
  const known = ready(ref);
  if (known) return known.definition;
  const s = UUID_RE.test(ref) ? await withEngageTenant(orgId, async (c) => (await c.query<{ definition: SegmentDefinition }>(
    `SELECT l.definition FROM engage.segments s ${LATEST_VERSION} WHERE s.organization_id = $1 AND s.id = $2`, [orgId, ref])).rows[0]) : undefined;
  if (!s) throw new SegmentNotFoundError('Group not found');
  return s.definition;
}

export async function storeReadyGroup(orgId: string, userId: string | null, key: string): Promise<SegmentView> {
  const g = ready(key);
  if (!g) throw new SegmentNotFoundError('Group not found');
  return storeReadySegment(orgId, userId, g);
}
