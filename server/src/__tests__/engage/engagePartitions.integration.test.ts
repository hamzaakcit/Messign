/** The partition job (WP-19 follow-up): the coming days' event partitions exist after it runs, through the engage role. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adminUrl, deleteOrganizations, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';

describe.skipIf(!adminUrl)('event partition job (real Postgres, engage role)', () => {
  let f: TenancyFixture;
  beforeAll(async () => { f = await setupTenancyFixture(); }, 90_000);
  afterAll(async () => { await f?.teardown(); });

  it('creates the partitions of the next two days (a no-op when they exist), running as the non-bypass engage role', async () => {
    const { ensureUpcomingEventPartitions } = await import('../../engage/partitions.js');
    await ensureUpcomingEventPartitions();
    await ensureUpcomingEventPartitions();
    const r = await f.admin.query<{ day: string; part: string | null }>(
      `SELECT d::text AS day, to_regclass(format('engage.events_%s', to_char(d AT TIME ZONE 'UTC', 'YYYYMM')))::text AS part
         FROM (VALUES (now() + interval '1 day'), (now() + interval '2 days' - interval '1 minute')) AS v(d)`);
    for (const row of r.rows) expect(row.part, row.day).toMatch(/^engage\.events_\d{6}$/);
  });

  it('creates the matching website_events partitions in the same run', async () => {
    const { ensureUpcomingEventPartitions } = await import('../../engage/partitions.js');
    await ensureUpcomingEventPartitions();
    const r = await f.admin.query<{ day: string; part: string | null }>(
      `SELECT d::text AS day, to_regclass(format('engage.website_events_%s', to_char(d AT TIME ZONE 'UTC', 'YYYYMM')))::text AS part
         FROM (VALUES (now() + interval '1 day'), (now() + interval '2 days' - interval '1 minute')) AS v(d)`);
    for (const row of r.rows) expect(row.part, row.day).toMatch(/^engage\.website_events_\d{6}$/);
  });

  // Not about the job but about the tests: making a month and a teardown that deletes shops run side by side (lockMonthlyTables).
  it('deleting a test shop locks every table kept in months before its cascade, so it cannot deadlock with a new month', async () => {
    const org = (await f.admin.query<{ id: string }>(`INSERT INTO organizations (name, slug) VALUES ('Gone', $1) RETURNING id`, [`gone-${f.suffix}`])).rows[0]!.id;
    const monthly = (await f.admin.query<{ t: string }>(
      `SELECT oid::regclass::text AS t FROM pg_class WHERE relkind = 'p' AND NOT relispartition AND relnamespace = 'engage'::regnamespace ORDER BY 1`)).rows.map((r) => r.t);
    expect(monthly).toEqual(expect.arrayContaining(['engage.events', 'engage.website_events']));
    // Somebody holds the shop's row: the delete has locked organizations and waits, its cascade has not begun.
    const holder = await f.admin.connect();
    let deleting: Promise<void> | undefined;
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT 1 FROM organizations WHERE id = $1 FOR UPDATE', [org]);
      const pid = (await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
      deleting = deleteOrganizations(f.admin, [org]);
      await vi.waitFor(async () => {
        const held = await f.admin.query<{ t: string }>(
          `SELECT c.oid::regclass::text AS t FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
            WHERE $1 = ANY (pg_blocking_pids(l.pid)) AND l.granted AND l.mode = 'RowExclusiveLock'
              AND (c.oid = 'organizations'::regclass OR (c.relkind = 'p' AND NOT c.relispartition)) ORDER BY 1`, [pid]);
        expect(held.rows.map((r) => r.t)).toEqual([...monthly, 'organizations']);
      }, { timeout: 10_000 });
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
      await deleting;
    }
    expect((await f.admin.query('SELECT 1 FROM organizations WHERE id = $1', [org])).rowCount).toBe(0);
  });
});
