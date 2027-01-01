/**
 * Shared real-Postgres fixture for the engage isolation tests. Needs ENGAGE_TEST_ADMIN_URL pointing at a scratch
 * database (Postgres 17 + pgvector, role allowed to CREATE ROLE and CREATE EXTENSION). It builds the schema with the
 * real migration runner (production baseline + engage migrations), gives messign_engage a test-only login, and
 * provisions two tenants (A and B) plus a platform admin.
 */
import { randomUUID } from 'crypto';
import pg from 'pg';
import { runMigrations } from '../../../migrations/runner.js';
import { withRoleLock } from './roleLock.js';

const ENGAGE_PASSWORD = 'engage-test-only';

export const adminUrl = process.env.ENGAGE_TEST_ADMIN_URL;

export type Tenant = Awaited<ReturnType<typeof import('../../../engage/bootstrap/provisionOrganization.js').provisionOrganization>>;

export interface TenancyFixture {
  admin: pg.Pool;
  suffix: string;
  A: Tenant;
  B: Tenant;
  platformOrgId: string;
  platformUser: string;
  engage: typeof import('../../../engage/db.js');
  provision: typeof import('../../../engage/bootstrap/provisionOrganization.js');
  auth: typeof import('../../../engage/middleware/auth.js');
  keys: typeof import('../../../engage/apiKeys.js');
  /** `asNew`: with the quiet hours a new shop starts with. Without it there are none, so a test does not depend on the time of day. */
  provisionTenant: (name: string, opts?: { asNew?: boolean }) => Promise<Tenant>;
  teardown: (opts?: { keepOrganizations?: boolean }) => Promise<void>;
}

export async function setupTenancyFixture(): Promise<TenancyFixture> {
  const admin = new pg.Pool({ connectionString: adminUrl, max: 3 });
  const vector = await admin.query(`SELECT 1 FROM pg_available_extensions WHERE name = 'vector'`);
  if (vector.rowCount === 0) {
    throw new Error('ENGAGE_TEST_ADMIN_URL must point at a Postgres with pgvector (the production baseline needs it), e.g. pgvector/pgvector:pg17.');
  }
  await withRoleLock(adminUrl!, async () => {
    await runMigrations({ connectionString: adminUrl!, log: () => undefined });
    // Tried again too: what does not take the lock (the bench and e2e seed scripts, a suite of an older branch) can still
    // change the role at this moment.
    for (let attempt = 1; ; attempt++) {
      try {
        await admin.query(`ALTER ROLE messign_engage LOGIN PASSWORD '${ENGAGE_PASSWORD}'`);
        break;
      } catch (err) {
        if (attempt >= 8 || !/tuple concurrently updated/.test(String(err))) throw err;
        await new Promise((r) => setTimeout(r, 150 * attempt));
      }
    }
  });
  // Every month of the retention window exists before any test runs, for both tables that are kept in months. Creating one
  // needs an exclusive lock on the table, which waits for other files' long transactions while every other query on it queues
  // behind: under a fully parallel suite that turned into random timeouts far from the cause. And a test that writes an event
  // of some days ago must not depend on another file having made last month: early in a month, a fresh database has only this one.
  // The upper bound matches the functions' own accepted window (now() + 2 days, migrations 114 and 148). A fixture
  // that backdates a "future" event right up to that limit (engageSegments.integration.test.ts) needs next month's
  // partition to already exist near a month boundary; "+1 day" was one day short of that and failed only then.
  for (const ensure of ['ensure_event_partition', 'ensure_website_event_partition']) {
    await admin.query(`SELECT engage.${ensure}(GREATEST(m, now() - interval '399 days'))
                         FROM generate_series(date_trunc('month', now() - interval '399 days'), now() + interval '2 days', interval '1 month') AS m`);
  }

  const u = new URL(adminUrl!);
  u.username = 'messign_engage';
  u.password = ENGAGE_PASSWORD;
  process.env.ENGAGE_DATABASE_URL = u.toString();

  // The provisioning route uses the legacy pool. Point it at the scratch database before it can be imported, and
  // refuse to continue if it still resolves anywhere else (its default is the developer's local `messign` database).
  process.env.DATABASE_URL = adminUrl;
  delete process.env.PGBOUNCER_URL;
  delete process.env.DATABASE_PUBLIC_URL;
  const legacy = await import('../../../db/index.js');
  if ((legacy.pool as unknown as { options: { connectionString?: string } }).options.connectionString !== adminUrl) {
    throw new Error('Legacy pool does not point at ENGAGE_TEST_ADMIN_URL; refusing to run against another database.');
  }

  const engage = await import('../../../engage/db.js');
  const provision = await import('../../../engage/bootstrap/provisionOrganization.js');
  const auth = await import('../../../engage/middleware/auth.js');
  const keys = await import('../../../engage/apiKeys.js');

  const suffix = randomUUID().slice(0, 8);
  const created: string[] = [];
  const authUserIds: string[] = [];

  const platform = await admin.query<{ id: string }>(
    `INSERT INTO organizations (name, slug, product) VALUES ('Platform', $1, 'workspace') RETURNING id`, [`platform-${suffix}`]);
  const platformOrgId = platform.rows[0]!.id;
  created.push(platformOrgId);
  const platformUser = `platform-admin-${suffix}`;
  await admin.query(
    `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status)
     VALUES ($1, $1, $2, $3, 'Platform Admin', 'admin', 'active')`, [platformOrgId, platformUser, `root@platform-${suffix}.example.com`]);
  process.env.PLATFORM_ORG_SLUG = `platform-${suffix}`;

  async function provisionTenant(name: string, opts: { asNew?: boolean } = {}): Promise<Tenant> {
    const client = await admin.connect();
    try {
      const t = await provision.provisionOrganization(client, {
        name, slug: `${name.toLowerCase()}-${suffix}`, adminEmail: `admin@${name.toLowerCase()}-${suffix}.example.com`, adminFullName: `${name} Admin`,
      });
      created.push(t.organization.id);
      authUserIds.push(t.admin.authUserId);
      if (!opts.asNew) await client.query('UPDATE engage.tenant_settings SET quiet_hours_start = NULL, quiet_hours_end = NULL WHERE organization_id = $1', [t.organization.id]);
      return t;
    } finally {
      client.release();
    }
  }

  const A = await provisionTenant('Alpha');
  const B = await provisionTenant('Bravo');

  return {
    admin, suffix, A, B, platformOrgId, platformUser, engage, provision, auth, keys, provisionTenant,
    /**
     * Closes the pools and removes the test organizations. `keepOrganizations` leaves them (and their data) in place: a
     * tenant with 100,000 customers can take longer to delete than a test run allows on a busy CI runner, and the
     * names are unique per run, so leftover rows in a throwaway test database do no harm.
     */
    teardown: async (opts: { keepOrganizations?: boolean } = {}) => {
      await engage.closeEngagePool();
      await legacy.pool.end();
      await admin.query('DELETE FROM employee_auth WHERE auth_user_id = ANY($1)', [authUserIds]);
      if (!opts.keepOrganizations) await deleteOrganizations(admin, created);
      await admin.end();
    },
  };
}

/**
 * For a transaction that deletes organizations: run this first. The delete cascades from organizations into the tables that
 * are kept in months, while creating a month (another test file, at the same moment) locks such a table and then
 * organizations (its foreign key): opposite orders, so each could wait for the other. Locking these tables first gives the
 * delete the creator's order; among themselves they are in the order of ensureUpcomingEventPartitions, which creates months
 * of both in one transaction. (Not the partition advisory locks: those made every teardown wait for the slowest one.)
 * A new table kept in months belongs here too; engagePartitions.integration.test.ts fails without it.
 */
export async function lockMonthlyTables(c: pg.PoolClient): Promise<void> {
  await c.query('LOCK TABLE engage.events, engage.website_events IN ROW EXCLUSIVE MODE');
}

/** Deletes test organizations. Every test that deletes one uses this, or lockMonthlyTables in its own transaction. */
export async function deleteOrganizations(admin: pg.Pool, ids: string[]): Promise<void> {
  const c = await admin.connect();
  try {
    await c.query('BEGIN');
    await lockMonthlyTables(c);
    await c.query('DELETE FROM organizations WHERE id = ANY($1)', [ids]);
    await c.query('COMMIT');
  } catch (err) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    c.release();
  }
}
