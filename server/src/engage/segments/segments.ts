import { randomBytes } from 'node:crypto';
import { withEngageTenant } from '../db.js';
import { buildSegmentQuery } from './compile.js';
import { validateSegmentDefinition, type SegmentDefinition, type SegmentIssue } from './definition.js';

/** Segments (WP-36): named, versioned audiences. Reads and counts run in the tenant's own context. */

export class SegmentInputError extends Error {
  constructor(message: string, public readonly issues: SegmentIssue[] = []) { super(message); }
}
export class SegmentNotFoundError extends Error {}
export class SegmentConflictError extends Error {}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];
const iso = (v: unknown) => new Date(v as string).toISOString();

/**
 * What a version holds besides the rule (LW-05): the name the group has since then, and that it was removed. Groups and
 * their versions are append-only, so a change of name and a removal are versions too, with who did it and when.
 */
interface StoredDefinition extends SegmentDefinition { name?: string; removed?: true }
/** The newest version of the segment `s`: its name and its rule now, and whether it is still there. */
export const LATEST_VERSION = `JOIN LATERAL (
    SELECT v.id, v.version, v.definition->>'name' AS renamed, v.definition ? 'removed' AS removed,
           jsonb_build_object('where', v.definition->'where') AS definition
      FROM engage.segment_versions v WHERE v.organization_id = s.organization_id AND v.segment_id = s.id ORDER BY v.version DESC LIMIT 1) l ON NOT l.removed`;

/** The groups that every shop has (groups.ts). They are stored when they are first used, under these keys. */
export const READY_KEY = /^ready-/;

export interface SegmentVersionView { id: string; version: number; definition: SegmentDefinition; createdBy: string | null; createdAt: string }
export interface SegmentView { id: string; key: string; name: string; createdAt: string; latestVersion: number }

function check(definition: unknown): SegmentDefinition {
  const v = validateSegmentDefinition(definition);
  if (!v.ok) throw new SegmentInputError('The segment definition is not valid', v.errors);
  return v.definition;
}
const lock = (c: Tx, orgId: string, id: string) => c.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`engage-segment:${orgId}:${id}`]);

async function insertVersion(c: Tx, orgId: string, segmentId: string, userId: string | null, def: StoredDefinition): Promise<SegmentVersionView> {
  await lock(c, orgId, segmentId);
  const n = (await c.query<{ n: number }>(`SELECT COALESCE(MAX(version), 0) + 1 AS n FROM engage.segment_versions WHERE organization_id = $1 AND segment_id = $2`, [orgId, segmentId])).rows[0]!.n;
  const r = await c.query(
    `INSERT INTO engage.segment_versions (organization_id, segment_id, version, definition, created_by) VALUES ($1, $2, $3, $4::jsonb, $5)
     RETURNING id, version, definition, created_by, created_at`, [orgId, segmentId, n, JSON.stringify(def), userId]);
  const x = r.rows[0];
  return { id: x.id, version: x.version, definition: { where: x.definition.where }, createdBy: x.created_by ?? null, createdAt: iso(x.created_at) };
}

/** A key for a group whose maker gave only a name: readable in a list of campaigns, and never one that exists. */
function keyFor(name: string): string {
  const words = name.normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '');
  return `${words && !READY_KEY.test(`${words}-`) ? words : 'group'}-${randomBytes(4).toString('hex')}`;
}
function checkName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name || name.length > 200) throw new SegmentInputError('name must be 1 to 200 characters');
  return name;
}

export async function createSegment(orgId: string, userId: string | null, input: { key?: string; name: string; definition: unknown }): Promise<{ segment: SegmentView; version: SegmentVersionView }> {
  const name = checkName(input.name);
  const key = input.key || keyFor(name);
  if (!KEY_RE.test(key) || READY_KEY.test(key)) throw new SegmentInputError('key must be lowercase letters, digits, - or _ (up to 64 characters), and not start with "ready-"');
  const def = check(input.definition);
  return withEngageTenant(orgId, async (c) => {
    const ins = await c.query<{ id: string; created_at: Date }>(
      `INSERT INTO engage.segments (organization_id, key, name, created_by) VALUES ($1, $2, $3, $4)
       ON CONFLICT (organization_id, key) DO NOTHING RETURNING id, created_at`, [orgId, key, name, userId]);
    if (!ins.rows[0]) throw new SegmentConflictError('A segment with this key already exists');
    const version = await insertVersion(c, orgId, ins.rows[0].id, userId, def);
    return { segment: { id: ins.rows[0].id, key, name, createdAt: iso(ins.rows[0].created_at), latestVersion: 1 }, version };
  });
}

async function requireSegment(c: Tx, orgId: string, id: string): Promise<{ id: string; key: string; name: string; created_at: Date }> {
  if (!UUID_RE.test(id)) throw new SegmentNotFoundError('Segment not found');
  const r = await c.query(`SELECT s.id, s.key, COALESCE(l.renamed, s.name) AS name, s.created_at FROM engage.segments s ${LATEST_VERSION} WHERE s.organization_id = $1 AND s.id = $2`, [orgId, id]);
  if (!r.rows[0]) throw new SegmentNotFoundError('Segment not found');
  return r.rows[0];
}

export async function addSegmentVersion(orgId: string, userId: string | null, segmentId: string, definition: unknown): Promise<SegmentVersionView> {
  const def = check(definition);
  return withEngageTenant(orgId, async (c) => {
    const s = await requireSegment(c, orgId, segmentId);
    return insertVersion(c, orgId, segmentId, userId, { ...def, name: s.name });
  });
}

/** One group a person may change: not one that every shop has. */
async function requireOwn(c: Tx, orgId: string, id: string): Promise<{ id: string; key: string; name: string; version: number; definition: SegmentDefinition }> {
  if (!UUID_RE.test(id)) throw new SegmentNotFoundError('Segment not found');
  await lock(c, orgId, id);
  const s = (await c.query(
    `SELECT s.id, s.key, COALESCE(l.renamed, s.name) AS name, l.version, l.definition FROM engage.segments s ${LATEST_VERSION} WHERE s.organization_id = $1 AND s.id = $2`, [orgId, id])).rows[0];
  if (!s) throw new SegmentNotFoundError('Segment not found');
  if (READY_KEY.test(s.key)) throw new SegmentConflictError('Every shop has this group, so it cannot be changed');
  return s;
}

/** A new name, a new rule, or both. An automation that already uses the group keeps the version it was approved with. */
export async function changeSegment(orgId: string, userId: string | null, id: string, input: { name: unknown; definition: unknown }): Promise<SegmentView> {
  const name = checkName(input.name);
  const def = check(input.definition);
  return withEngageTenant(orgId, async (c) => {
    const s = await requireOwn(c, orgId, id);
    const same = s.name === name && (await c.query<{ same: boolean }>(`SELECT $1::jsonb = $2::jsonb AS same`, [JSON.stringify(s.definition), JSON.stringify(def)])).rows[0]!.same;
    const version = same ? s.version : (await insertVersion(c, orgId, id, userId, { ...def, name })).version;
    const at = (await c.query<{ created_at: Date }>(`SELECT created_at FROM engage.segments WHERE organization_id = $1 AND id = $2`, [orgId, id])).rows[0]!.created_at;
    return { id, key: s.key, name, createdAt: iso(at), latestVersion: version };
  });
}

/** SQL: the names of the automations that are on and start from the segment `s`. */
export const USED_BY = `(SELECT COALESCE(array_agg(j.name ORDER BY j.name), '{}') FROM engage.journey_versions jv
    JOIN engage.journeys j ON j.organization_id = jv.organization_id AND j.id = jv.journey_id
   WHERE jv.organization_id = s.organization_id AND jv.activated_at IS NOT NULL AND jv.deactivated_at IS NULL
     AND jv.definition->'trigger'->>'type' = 'segment' AND jv.definition->'trigger'->>'segment' = s.key)`;

/** The group is gone from every list. What was sent to it, and by whom it was removed, stays on record. */
export async function removeSegment(orgId: string, userId: string | null, id: string): Promise<void> {
  await withEngageTenant(orgId, async (c) => {
    const s = await requireOwn(c, orgId, id);
    const [user] = (await c.query<{ names: string[] }>(`SELECT ${USED_BY} AS names FROM engage.segments s WHERE s.organization_id = $1 AND s.id = $2`, [orgId, id])).rows[0]!.names;
    if (user) throw new SegmentConflictError(`“${user}” goes to this group. Turn that off first.`);
    await insertVersion(c, orgId, id, userId, { ...s.definition, name: s.name, removed: true });
  });
}

/** Stores a group that every shop has, or brings its rule up to date, so that a campaign can be sent to it. */
export async function storeReadySegment(orgId: string, userId: string | null, ready: { key: string; name: string; definition: SegmentDefinition }): Promise<SegmentView> {
  return withEngageTenant(orgId, async (c) => {
    await c.query(`INSERT INTO engage.segments (organization_id, key, name, created_by) VALUES ($1, $2, $3, $4) ON CONFLICT (organization_id, key) DO NOTHING`, [orgId, ready.key, ready.name, userId]);
    const s = (await c.query<{ id: string; created_at: Date }>(`SELECT id, created_at FROM engage.segments WHERE organization_id = $1 AND key = $2`, [orgId, ready.key])).rows[0]!;
    await lock(c, orgId, s.id);
    const now = (await c.query<{ version: number; same: boolean }>(
      `SELECT version, definition = $3::jsonb AS same FROM engage.segment_versions WHERE organization_id = $1 AND segment_id = $2 ORDER BY version DESC LIMIT 1`,
      [orgId, s.id, JSON.stringify({ ...ready.definition, name: ready.name })])).rows[0];
    const version = now?.same ? now.version : (await insertVersion(c, orgId, s.id, userId, { ...ready.definition, name: ready.name })).version;
    return { id: s.id, key: ready.key, name: ready.name, createdAt: iso(s.created_at), latestVersion: version };
  });
}

export async function listSegments(orgId: string): Promise<SegmentView[]> {
  return withEngageTenant(orgId, async (c) => (await c.query(
    `SELECT s.id, s.key, COALESCE(l.renamed, s.name) AS name, s.created_at, l.version AS latest
       FROM engage.segments s ${LATEST_VERSION} WHERE s.organization_id = $1 ORDER BY s.created_at DESC`, [orgId])).rows
    .map((r) => ({ id: r.id, key: r.key, name: r.name, createdAt: iso(r.created_at), latestVersion: r.latest })));
}

export async function getSegment(orgId: string, segmentId: string): Promise<{ segment: SegmentView; versions: SegmentVersionView[] }> {
  return withEngageTenant(orgId, async (c) => {
    const s = await requireSegment(c, orgId, segmentId);
    const v = (await c.query(`SELECT id, version, definition, created_by, created_at FROM engage.segment_versions WHERE organization_id = $1 AND segment_id = $2 ORDER BY version DESC`, [orgId, segmentId])).rows
      .map((x): SegmentVersionView => ({ id: x.id, version: x.version, definition: { where: x.definition.where }, createdBy: x.created_by ?? null, createdAt: iso(x.created_at) }));
    return { segment: { id: s.id, key: s.key, name: s.name, createdAt: iso(s.created_at), latestVersion: v[0]?.version ?? 0 }, versions: v };
  });
}

export interface SegmentPreview { count: number; sample: Array<{ id: string; externalId: string }>; evaluatedAt: string }

/** How many customers match, and a few of them (newest first), as of `at` (default: now). Stores nothing. */
export async function countSegmentOn(c: Tx, orgId: string, def: SegmentDefinition, at: Date, sampleSize = 10): Promise<SegmentPreview> {
  const count = buildSegmentQuery(def, orgId, at, { mode: 'count' });
  const n = (await c.query<{ n: number }>(count.text, count.params)).rows[0]!.n;
  const sample = sampleSize > 0 ? buildSegmentQuery(def, orgId, at, { mode: 'sample', limit: sampleSize }) : null;
  const rows = sample ? (await c.query<{ id: string; external_id: string }>(sample.text, sample.params)).rows : [];
  return { count: n, sample: rows.map((r) => ({ id: r.id, externalId: r.external_id })), evaluatedAt: at.toISOString() };
}

export async function previewSegment(orgId: string, definition: unknown, at: Date = new Date()): Promise<SegmentPreview> {
  const def = check(definition);
  return withEngageTenant(orgId, (c) => countSegmentOn(c, orgId, def, at));
}

export async function countSegmentVersion(orgId: string, segmentId: string, version: number, at: Date = new Date()): Promise<SegmentPreview> {
  return withEngageTenant(orgId, async (c) => {
    await requireSegment(c, orgId, segmentId);
    const r = await c.query(`SELECT definition FROM engage.segment_versions WHERE organization_id = $1 AND segment_id = $2 AND version = $3`, [orgId, segmentId, version]);
    if (!r.rows[0]) throw new SegmentNotFoundError('Segment version not found');
    return countSegmentOn(c, orgId, r.rows[0].definition as SegmentDefinition, at);
  });
}
