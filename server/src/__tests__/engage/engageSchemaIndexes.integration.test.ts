/**
 * Foreign keys that point at the big parents (customers, messages, enrollments, journey versions) have a full index on
 * the referencing columns. Without one, deleting a parent row scans the whole child table, so removing a tenant with
 * many customers took minutes once other tenants had enrollments (found by the WP-36 test runs).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';

describe.skipIf(!adminUrl)('engage foreign-key indexes (real Postgres)', () => {
  let f: TenancyFixture;
  beforeAll(async () => { f = await setupTenancyFixture(); }, 90_000);
  afterAll(async () => { await f?.teardown(); });

  it('every foreign key to engage.profiles, engage.messages, engage.enrollments and engage.journey_versions is backed by a full index', async () => {
    const r = await f.admin.query<{ child: string; parent: string; def: string }>(
      `SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent, pg_get_constraintdef(c.oid) AS def
         FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
        WHERE c.contype = 'f' AND n.nspname = 'engage'
          AND c.confrelid IN ('engage.profiles'::regclass, 'engage.messages'::regclass, 'engage.enrollments'::regclass, 'engage.journey_versions'::regclass)
          AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indpred IS NULL
                            AND (i.indkey::int2[])[0:cardinality(c.conkey)-1] = c.conkey)`);
    expect(r.rows.map((x) => `${x.child} -> ${x.parent}: ${x.def}`)).toEqual([]);
  });

  it('the customer list and the check for open events have an index that fits them (WP-32, migration 176)', async () => {
    // A shop with history: many handled events, a few open. On a shop with none, every index on the table costs about the
    // same, and which one Postgres picks depends on what other test files left in this shared table.
    await f.admin.query(
      `INSERT INTO engage.trigger_outbox (organization_id, event_id, occurred_at, status)
       SELECT $1, gen_random_uuid(), now(), CASE WHEN n <= 3 THEN 'pending' ELSE 'done' END FROM generate_series(1, 20000) AS n`,
      [f.A.organization.id]);
    await f.admin.query('ANALYZE engage.trigger_outbox');
    const plan = async (text: string) => f.engage.withEngageTenant(f.A.organization.id, async (c) => {
      await c.query('SET LOCAL enable_seqscan = off'); await c.query('SET LOCAL enable_bitmapscan = off'); await c.query('SET LOCAL enable_sort = off');
      return (await c.query<{ 'QUERY PLAN': string }>(`EXPLAIN ${text}`, [f.A.organization.id])).rows.map((r) => r['QUERY PLAN']).join('\n');
    });
    const list = await plan(`SELECT p.id FROM engage.profiles p WHERE p.organization_id = $1 AND (p.created_at, p.id) < (now(), gen_random_uuid()) ORDER BY p.created_at DESC, p.id DESC LIMIT 51`);
    expect(list).toContain('profiles_newest_idx');
    expect(list).not.toContain('Sort');
    expect(await plan(`SELECT count(*) FROM engage.trigger_outbox WHERE organization_id = $1 AND status IN ('pending', 'failed')`)).toContain('trigger_outbox_open_idx');
  });
});
