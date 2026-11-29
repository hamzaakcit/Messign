import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { WebsiteError } from './errors.js';
import { WEBSITE_ENVIRONMENTS, type WebsiteEnvironment } from './environment.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^(mvi_|msk_|mbt_|mke_|msv_)/i;
const HASH_RE = /^[0-9a-f]{64}$/i;

export const VISITOR_SORTS = ['created_at', 'last_seen', 'expires_at'] as const;
export type VisitorSort = (typeof VISITOR_SORTS)[number];
export const VISITOR_STATUSES = ['active', 'expired', 'revoked'] as const;
export type VisitorStatus = (typeof VISITOR_STATUSES)[number];

const SORT_COLUMN: Record<VisitorSort, string> = {
  created_at: 'v.created_at',
  last_seen: 'v.last_seen_at',
  expires_at: 'v.expires_at',
};

const STATUS_SQL = `CASE
  WHEN v.revoked_at IS NOT NULL THEN 'revoked'
  WHEN v.expires_at <= now() THEN 'expired'
  ELSE 'active'
END`;

export interface VisitorCursor {
  sort: VisitorSort;
  value: string | null;
  id: string;
}

export interface VisitorListItem {
  id: string;
  installationId: string;
  origin: string;
  label: string | null;
  environment: WebsiteEnvironment;
  createdAt: string;
  firstSeenAt: string;
  lastSeenAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
  storageWithdrawnAt: string | null;
  status: VisitorStatus;
}

export interface VisitorDetail extends VisitorListItem {
  recoveryState: 'open' | 'closed';
  recoveryExpiresAt: string | null;
  revokedBy: string | null;
  deletesAt: string;
}

export interface VisitorRevokeResult {
  id: string;
  status: 'revoked';
  revokedAt: string;
  revokedBy: string | null;
  alreadyRevoked: boolean;
}

export interface VisitorListResult {
  visitors: VisitorListItem[];
  nextCursor: string | null;
}

interface ListRow {
  id: string;
  installation_id: string;
  origin: string;
  label: string | null;
  environment: WebsiteEnvironment;
  created_at: Date;
  first_seen_at: Date;
  last_seen_at: Date | null;
  expires_at: Date;
  revoked_at: Date | null;
  storage_withdrawn_at: Date | null;
  status: VisitorStatus;
}

interface DetailRow extends ListRow {
  recovery_open: boolean;
  recovery_expires_at: Date | null;
  revoked_by: string | null;
  deletes_at: Date;
}

function invalid(message: string): WebsiteError {
  return new WebsiteError(400, message, 'invalid');
}

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function isSort(value: string): value is VisitorSort {
  return (VISITOR_SORTS as readonly string[]).includes(value);
}

function columnOf(sort: VisitorSort): string {
  return SORT_COLUMN[sort];
}

/**
 * Keyset predicate for `column DESC NULLS LAST, id DESC`.
 * A non-null cursor is followed by earlier timestamps, the same timestamp
 * with a smaller id, and then every null. A null cursor is followed only by
 * nulls with a smaller id. The column name comes from the sort allowlist.
 */
export function visitorKeysetSql(sort: VisitorSort, valueRef: string, idRef: string): string {
  const column = columnOf(sort);
  return `(
    (${valueRef}::timestamptz IS NOT NULL AND (
      (${column} IS NOT NULL AND (${column} < ${valueRef}::timestamptz OR (${column} = ${valueRef}::timestamptz AND v.id < ${idRef}::uuid)))
      OR ${column} IS NULL
    ))
    OR (${valueRef}::timestamptz IS NULL AND ${column} IS NULL AND v.id < ${idRef}::uuid)
  )`;
}

/** Same order the list indexes use. DESC alone would be NULLS FIRST. */
export function visitorOrderSql(sort: VisitorSort): string {
  return `${columnOf(sort)} DESC NULLS LAST, v.id DESC`;
}

/** Cursor payload is sort, the timestamp or the word null, and the id. No sentinel date. */
export function encodeVisitorCursor(sort: VisitorSort, value: Date | null, id: string): string {
  const stamp = value ? value.toISOString() : 'null';
  return Buffer.from(`${sort}|${stamp}|${id}`).toString('base64url');
}

/** Rejects a cursor that is not the shape `encodeVisitorCursor` writes. */
export function decodeVisitorCursor(raw: string): VisitorCursor {
  let text: string;
  try {
    text = Buffer.from(raw, 'base64url').toString('utf8');
  } catch {
    throw invalid('Invalid cursor');
  }
  const parts = text.split('|');
  if (parts.length !== 3) throw invalid('Invalid cursor');
  const sort = parts[0] ?? '';
  const stamp = parts[1] ?? '';
  const id = parts[2] ?? '';
  if (!isSort(sort) || !UUID_RE.test(id)) throw invalid('Invalid cursor');
  if (stamp === 'null') return { sort, value: null, id: id.toLowerCase() };
  if (!Number.isFinite(Date.parse(stamp))) throw invalid('Invalid cursor');
  return { sort, value: new Date(stamp).toISOString(), id: id.toLowerCase() };
}

export interface ParsedVisitorListQuery {
  limit: number;
  sort: VisitorSort;
  cursor: VisitorCursor | null;
  installationId: string | null;
  environment: WebsiteEnvironment | null;
  status: VisitorStatus | null;
  visitorId: string | null;
}

function one(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return undefined;
}

/**
 * Reads the list query. A visitor id must be a UUID. A token, a hash, or any
 * other identifier is rejected and is not looked up. organizationId is ignored.
 */
export function parseVisitorListQuery(query: Record<string, unknown>): ParsedVisitorListQuery {
  const sortRaw = one(query.sort) ?? 'created_at';
  if (!isSort(sortRaw)) throw invalid('Invalid sort');
  const limitRaw = one(query.limit);
  let limit = 50;
  if (limitRaw !== undefined) {
    if (!/^[1-9][0-9]*$/.test(limitRaw)) throw invalid('Invalid limit');
    limit = Number(limitRaw);
    if (limit > 100) throw invalid('Invalid limit');
  }
  const cursorRaw = one(query.cursor);
  const cursor = cursorRaw ? decodeVisitorCursor(cursorRaw) : null;
  if (cursor && cursor.sort !== sortRaw) throw invalid('Invalid cursor');
  const installationRaw = one(query.installationId);
  if (installationRaw !== undefined && !UUID_RE.test(installationRaw)) throw invalid('Invalid installation');
  const environmentRaw = one(query.environment);
  if (environmentRaw !== undefined && !(WEBSITE_ENVIRONMENTS as readonly string[]).includes(environmentRaw)) {
    throw invalid('Invalid environment');
  }
  const statusRaw = one(query.status);
  if (statusRaw !== undefined && !(VISITOR_STATUSES as readonly string[]).includes(statusRaw)) throw invalid('Invalid status');
  const search = one(query.q)?.trim();
  let visitorId: string | null = null;
  if (search) {
    if (TOKEN_RE.test(search) || HASH_RE.test(search) || !UUID_RE.test(search)) throw invalid('Invalid visitor search');
    visitorId = search.toLowerCase();
  }
  return {
    limit,
    sort: sortRaw,
    cursor,
    installationId: installationRaw ? installationRaw.toLowerCase() : null,
    environment: environmentRaw ? (environmentRaw as WebsiteEnvironment) : null,
    status: statusRaw ? (statusRaw as VisitorStatus) : null,
    visitorId,
  };
}

function toListItem(row: ListRow): VisitorListItem {
  return {
    id: row.id,
    installationId: row.installation_id,
    origin: row.origin,
    label: row.label,
    environment: row.environment,
    createdAt: row.created_at.toISOString(),
    firstSeenAt: row.first_seen_at.toISOString(),
    lastSeenAt: iso(row.last_seen_at),
    expiresAt: row.expires_at.toISOString(),
    revokedAt: iso(row.revoked_at),
    storageWithdrawnAt: iso(row.storage_withdrawn_at),
    status: row.status,
  };
}

const LIST_COLUMNS = `v.id, v.installation_id, i.origin, i.label, v.environment,
  v.created_at, v.first_seen_at, v.last_seen_at, v.expires_at, v.revoked_at, v.storage_withdrawn_at,
  ${STATUS_SQL} AS status`;

/**
 * One page of this organization's visitors. The installation filter is a
 * predicate, not an existence check: an unknown id is an empty page.
 */
export async function listVisitors(orgId: string, query: ParsedVisitorListQuery): Promise<VisitorListResult> {
  return withEngageTenant(orgId, async (c) => {
    const params: unknown[] = [orgId];
    const where = ['v.organization_id = $1'];
    if (query.installationId) {
      params.push(query.installationId);
      where.push(`v.installation_id = $${params.length}::uuid`);
    }
    if (query.environment) {
      params.push(query.environment);
      where.push(`v.environment = $${params.length}`);
    }
    if (query.status) {
      params.push(query.status);
      where.push(`${STATUS_SQL} = $${params.length}`);
    }
    if (query.visitorId) {
      params.push(query.visitorId);
      where.push(`v.id = $${params.length}::uuid`);
    }
    if (query.cursor) {
      params.push(query.cursor.value, query.cursor.id);
      const valueRef = `$${params.length - 1}`;
      const idRef = `$${params.length}`;
      where.push(visitorKeysetSql(query.sort, valueRef, idRef));
    }
    params.push(query.limit + 1);
    const sql = `SELECT ${LIST_COLUMNS}
      FROM engage.website_visitors v
      JOIN engage.website_installations i
        ON i.id = v.installation_id AND i.organization_id = v.organization_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${visitorOrderSql(query.sort)}
     LIMIT $${params.length}`;
    const result = await c.query<ListRow>(sql, params);
    const page = result.rows.slice(0, query.limit);
    const last = page.at(-1);
    const nextCursor = result.rows.length > query.limit && last
      ? encodeVisitorCursor(query.sort, sortValue(query.sort, last), last.id)
      : null;
    return { visitors: page.map(toListItem), nextCursor };
  });
}

function sortValue(sort: VisitorSort, row: ListRow): Date | null {
  if (sort === 'created_at') return row.created_at;
  if (sort === 'expires_at') return row.expires_at;
  return row.last_seen_at;
}

/**
 * One visitor in this organization. Missing and cross-tenant ids are both
 * not found. The selected columns do not include the hash, the token prefix,
 * the creation id, the ciphertext, or the key id.
 */
export async function getVisitor(orgId: string, visitorId: string): Promise<VisitorDetail> {
  if (!UUID_RE.test(visitorId)) throw invalid('Invalid visitor');
  return withEngageTenant(orgId, async (c) => {
    const result = await c.query<DetailRow>(
      `SELECT ${LIST_COLUMNS},
              (v.recovery_ciphertext IS NOT NULL AND v.recovery_expires_at > now()) AS recovery_open,
              v.recovery_expires_at, v.revoked_by,
              (CASE
                 WHEN v.storage_withdrawn_at IS NULL THEN COALESCE(v.revoked_at, v.expires_at) + interval '30 days'
                 ELSE LEAST(COALESCE(v.revoked_at, v.expires_at), v.storage_withdrawn_at) + interval '30 days'
               END) AS deletes_at
         FROM engage.website_visitors v
         JOIN engage.website_installations i
           ON i.id = v.installation_id AND i.organization_id = v.organization_id
        WHERE v.organization_id = $1 AND v.id = $2::uuid`,
      [orgId, visitorId],
    );
    const row = result.rows[0];
    if (!row) throw new WebsiteError(404, 'Visitor not found', 'not_found');
    return {
      ...toListItem(row),
      recoveryState: row.recovery_open === true ? 'open' : 'closed',
      recoveryExpiresAt: iso(row.recovery_expires_at),
      revokedBy: row.revoked_by,
      deletesAt: row.deletes_at.toISOString(),
    };
  });
}

/**
 * Revokes one visitor. The update matches only a row whose revoked_at is null,
 * so a second or concurrent caller cannot replace the first actor or timestamp.
 * Validation locks the same row with FOR UPDATE and writes only where
 * revoked_at is null, so a revoke that has committed cannot leave the token valid.
 */
export async function revokeVisitor(orgId: string, userId: string, visitorId: string): Promise<VisitorRevokeResult> {
  if (!UUID_RE.test(visitorId)) throw invalid('Invalid visitor');
  return withEngageTenant(orgId, async (c) => {
    const updated = await c.query<{ id: string; revoked_at: Date; revoked_by: string | null }>(
      `UPDATE engage.website_visitors
          SET revoked_at = now(), revoked_by = $3
        WHERE organization_id = $1 AND id = $2::uuid AND revoked_at IS NULL
        RETURNING id, revoked_at, revoked_by`,
      [orgId, visitorId, userId],
    );
    const wrote = updated.rows[0];
    if (wrote) {
      logInfo('website visitor revoked', { organizationId: orgId, visitorId, result: 'revoked' });
      return {
        id: wrote.id,
        status: 'revoked',
        revokedAt: wrote.revoked_at.toISOString(),
        revokedBy: wrote.revoked_by,
        alreadyRevoked: false,
      };
    }
    const existing = await c.query<{ id: string; revoked_at: Date | null; revoked_by: string | null }>(
      `SELECT id, revoked_at, revoked_by
         FROM engage.website_visitors
        WHERE organization_id = $1 AND id = $2::uuid`,
      [orgId, visitorId],
    );
    const row = existing.rows[0];
    if (!row?.revoked_at) throw new WebsiteError(404, 'Visitor not found', 'not_found');
    logInfo('website visitor revoked', { organizationId: orgId, visitorId, result: 'already_revoked' });
    return {
      id: row.id,
      status: 'revoked',
      revokedAt: row.revoked_at.toISOString(),
      revokedBy: row.revoked_by,
      alreadyRevoked: true,
    };
  });
}
