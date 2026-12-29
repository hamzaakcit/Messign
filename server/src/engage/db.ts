import pg from 'pg';
import { errorFields, logError } from './log.js';
import { stripAmbientProductionCredentials } from '../db/prodCredentialGuard.js';
import { currentActor } from './actor.js';

/**
 * The only DB access for engage code (ADR-002). Uses its own pool on the dedicated messign_engage role.
 * There is deliberately no fallback to DATABASE_URL: on Railway that is the postgres superuser, which ignores RLS.
 */
let pool: pg.Pool | null = null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Rejects a value that is not a full connection string. pg silently ignores a malformed one (for example a bare
 * "host:5432") and connects to localhost instead, which fails with an unhelpful error. The message never includes the value.
 */
export function assertValidEngageUrl(value: string): void {
  let u: URL | null = null;
  try { u = new URL(value); } catch { /* handled below */ }
  const ok = u !== null && (u.protocol === 'postgresql:' || u.protocol === 'postgres:') && u.hostname !== '' && u.username !== '' && u.pathname.length > 1;
  if (!ok) {
    throw new Error('ENGAGE_DATABASE_URL must be a full connection string: postgresql://USER:PASSWORD@HOST:PORT/DATABASE');
  }
}

export function getEngagePool(): pg.Pool {
  if (pool) return pool;
  // Incident remediation (2026-12-02): see server/src/db/prodCredentialGuard.ts.
  stripAmbientProductionCredentials();
  let connectionString = process.env.ENGAGE_DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('ENGAGE_DATABASE_URL is required for engage (no fallback to DATABASE_URL).');
  }
  assertValidEngageUrl(connectionString);
  const railway = /rlwy\.net|railway\.app|railway\.net/.test(connectionString);
  if (railway) connectionString = connectionString.replace(/[?&]sslmode=[^&]*/g, '').replace(/\?$/, '');
  pool = new pg.Pool({
    connectionString,
    // The jobs' shares: messages 6, push 2, journeys 4 and one for looking (ADR-044, 047, 052). The rest is for requests.
    max: 16,
    ...(railway ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  pool.on('error', (err) => logError('pool idle client error', errorFields(err)));
  return pool;
}

export async function closeEngagePool(): Promise<void> {
  const p = pool;
  pool = null;
  if (p) await p.end();
}

/** Throws unless the engage connection is a role that cannot bypass RLS. */
export async function assertEngageRoleSafe(p: Pick<pg.Pool, 'query'> = getEngagePool()): Promise<string> {
  const r = await p.query<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean }>(
    'SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user',
  );
  const role = r.rows[0];
  if (!role) throw new Error('Could not determine the engage database role.');
  if (role.rolsuper || role.rolbypassrls) {
    throw new Error(
      `Engage database role "${role.rolname}" has SUPERUSER or BYPASSRLS, so RLS would not apply. ` +
        'Point ENGAGE_DATABASE_URL at the messign_engage role.',
    );
  }
  return role.rolname;
}

async function inTransaction<T>(setup: (client: pg.PoolClient) => Promise<void>, fn: (client: pg.PoolClient) => Promise<T>, begin = 'BEGIN'): Promise<T> {
  const client = await getEngagePool().connect();
  try {
    await client.query(begin);
    await setup(client);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** Runs fn in a transaction scoped to one organization. The setting is transaction-local, so it cannot leak across pooled use. */
export function withEngageTenant<T>(organizationId: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  return tenantTransaction(organizationId, fn, 'BEGIN');
}

/** The same for reading only, with every query seeing the database as it was at one moment (figures that are put together from several). */
export function withEngageTenantSnapshot<T>(organizationId: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  return tenantTransaction(organizationId, fn, 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
}

function tenantTransaction<T>(organizationId: string, fn: (client: pg.PoolClient) => Promise<T>, begin: string): Promise<T> {
  if (!UUID_RE.test(organizationId)) throw new Error('withEngageTenant requires a UUID organization id.');
  return inTransaction(
    async (client) => {
      await client.query("SELECT set_config('app.current_tenant', $1, true)", [organizationId]);
      // The audit log names who made each change (migration 158); withEngageTenant copies the request's actor in.
      const actor = currentActor();
      if (actor) await client.query("SELECT set_config('engage.actor', $1, true)", [actor]);
    },
    fn,
    begin,
  );
}

/**
 * Runs fn with no tenant at all, for the journey scheduler (WP-16). RLS shows it no rows of any table; it can only call
 * the SECURITY DEFINER work-listing functions of migration 121, which return tenant and row ids and nothing else.
 * Each piece of work is then done in its own withEngageTenant transaction.
 */
export function withEngageScheduler<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  return inTransaction(async () => undefined, fn);
}

/** Runs fn with no tenant but permission to read the one api_keys row whose hash is given (pre-auth lookup). */
export function withApiKeyLookup<T>(keyHash: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  return inTransaction(
    (client) => client.query("SELECT set_config('engage.lookup_key_hash', $1, true)", [keyHash]).then(() => undefined),
    fn,
  );
}

/** Runs fn with no tenant but permission to read the site_keys row whose hash is given. */
export function withSiteKeyLookup<T>(keyHash: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f]{64}$/.test(keyHash)) throw new Error('withSiteKeyLookup requires a sha256 hex hash.');
  return inTransaction(
    (client) => client.query("SELECT set_config('engage.lookup_site_key_hash', $1, true)", [keyHash]).then(() => undefined),
    fn,
  );
}

/** Runs fn with no tenant but permission to see non-disabled installations for one exact origin and environment. */
export function withOriginLookup<T>(origin: string, environment: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  return inTransaction(async (client) => {
    await client.query("SELECT set_config('engage.lookup_origin', $1, true)", [origin]);
    await client.query("SELECT set_config('engage.lookup_environment', $1, true)", [environment]);
  }, fn);
}

/** Runs fn with no tenant but permission to read the one channel_accounts row with this id (provider webhooks). */
export function withAccountLookup<T>(accountId: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  if (!UUID_RE.test(accountId)) throw new Error('withAccountLookup requires a UUID account id.');
  return inTransaction(
    (client) => client.query("SELECT set_config('engage.lookup_account_id', $1, true)", [accountId]).then(() => undefined),
    fn,
  );
}
