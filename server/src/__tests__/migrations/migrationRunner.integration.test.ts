/**
 * Migration baseline and runner on real Postgres (WP-03). Each case builds its own throwaway database from
 * ENGAGE_TEST_ADMIN_URL, so the role needs CREATEDB and CREATE EXTENSION. The baseline needs pgvector: use Postgres 17
 * with pgvector (CI: pgvector/pgvector:pg17). Without pgvector the cases skip with a note.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { BASELINE, baselineTables, listMigrationFiles, runMigrations, sha256File } from '../../migrations/runner.js';
import { migrateInTurn, withRoleLock } from '../engage/helpers/roleLock.js';
import { dropAbandonedScratch, scratchName } from './scratchDatabases.js';

const adminUrl = process.env.ENGAGE_TEST_ADMIN_URL;
const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');

/** Structure of the production schema on 2026-11-08 (public schema, excluding schema_migrations). */
export const LIVE_FINGERPRINT = {
  tables: 230, columns: 2761, indexes: 783, primary_keys: 230, foreign_keys: 162, unique: 73, checks: 122,
  policies: 249, rls_enabled: 72, rls_forced: 61, functions: 4, matviews: 8, triggers: 1, enum_types: 10, sequences: 5,
};

export const FINGERPRINT_SQL = `
SELECT json_build_object(
  'tables',        (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'),
  'columns',       (SELECT count(*) FROM information_schema.columns c JOIN pg_tables t ON t.schemaname = c.table_schema AND t.tablename = c.table_name WHERE c.table_schema = 'public' AND c.table_name <> 'schema_migrations'),
  'indexes',       (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND tablename <> 'schema_migrations'),
  'primary_keys',  (SELECT count(*) FROM pg_constraint k JOIN pg_class r ON r.oid = k.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND r.relname <> 'schema_migrations' AND k.contype = 'p'),
  'foreign_keys',  (SELECT count(*) FROM pg_constraint k JOIN pg_class r ON r.oid = k.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND k.contype = 'f'),
  'unique',        (SELECT count(*) FROM pg_constraint k JOIN pg_class r ON r.oid = k.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND r.relname <> 'schema_migrations' AND k.contype = 'u'),
  'checks',        (SELECT count(*) FROM pg_constraint k JOIN pg_class r ON r.oid = k.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND k.contype = 'c'),
  'policies',      (SELECT count(*) FROM pg_policies WHERE schemaname = 'public'),
  'rls_enabled',   (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity),
  'rls_forced',    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relforcerowsecurity),
  'functions',     (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')),
  'matviews',      (SELECT count(*) FROM pg_matviews WHERE schemaname = 'public'),
  'triggers',      (SELECT count(*) FROM pg_trigger t JOIN pg_class r ON r.oid = t.tgrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public' AND NOT t.tgisinternal),
  'enum_types',    (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e'),
  'sequences',     (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'S')
) AS fp`;

describe('migration files', () => {
  it('are the baseline first, then numbered NNN_name.sql files in strictly increasing order', () => {
    const files = listMigrationFiles(MIGRATIONS);
    expect(files[0]).toBe(BASELINE);
    const numbers = files.map((f) => {
      expect(f, 'name must be NNN_snake_case.sql').toMatch(/^\d{3}_[a-z0-9_]+\.sql$/);
      return Number(f.slice(0, 3));
    });
    expect(new Set(numbers).size, 'duplicate migration numbers').toBe(numbers.length);
    expect([...numbers].sort((a, b) => a - b)).toEqual(numbers);
  });

  it('the baseline defines 230 tables, none of them schema_migrations or pgboss', () => {
    const sql = readFileSync(join(MIGRATIONS, BASELINE), 'utf-8');
    expect(baselineTables(sql)).toHaveLength(230);
    expect(sql).not.toMatch(/CREATE TABLE public\.schema_migrations|CREATE SCHEMA pgboss|\bpgboss\./);
    expect(sql).not.toMatch(/^\\/m);
  });
});

describe.skipIf(!adminUrl)('migration runner (real Postgres)', () => {
  const admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
  const created: string[] = [];
  let vectorOk = false;

  const urlFor = (db: string) => { const u = new URL(adminUrl!); u.pathname = `/${db}`; return u.toString(); };
  async function newDb(): Promise<string> {
    const name = scratchName();
    await admin.query(`CREATE DATABASE ${name}`);
    created.push(name);
    return name;
  }
  async function q<T extends pg.QueryResultRow = pg.QueryResultRow>(db: string, sql: string, params: unknown[] = []): Promise<T[]> {
    const c = new pg.Client({ connectionString: urlFor(db) });
    await c.connect();
    try { return (await c.query<T>(sql, params)).rows; } finally { await c.end(); }
  }
  const fingerprint = async (db: string) => (await q<{ fp: Record<string, number> }>(db, FINGERPRINT_SQL))[0]!.fp;
  function baselineOnlyDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'baseline-only-'));
    cpSync(join(MIGRATIONS, BASELINE), join(dir, BASELINE));
    return dir;
  }
  const quiet = { log: () => undefined };

  beforeAll(async () => {
    await dropAbandonedScratch(admin, adminUrl!);
    const r = await admin.query(`SELECT 1 FROM pg_available_extensions WHERE name = 'vector'`);
    vectorOk = (r.rowCount ?? 0) > 0;
  });
  beforeEach(({ skip }) => { skip(!vectorOk, 'pgvector is not installed in this Postgres (use Postgres 17 + pgvector)'); });
  // After each test, not at the end: a killed run then leaves one database behind instead of all of them.
  afterEach(async () => {
    for (const db of created.splice(0)) {
      await admin.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`)
        .catch((error: Error) => console.warn(`could not drop ${db}: ${error.message}`));
    }
  });
  afterAll(async () => { await admin.end(); });

  it('applies the baseline then later migrations to an empty database, and a second run does nothing', async () => {
    const db = await newDb();
    const first = await migrateInTurn({ connectionString: urlFor(db), ...quiet });
    expect(first.adoptedBaseline).toBe(false);
    expect(first.applied).toEqual(listMigrationFiles(MIGRATIONS));
    const rows = await q<{ filename: string }>(db, 'SELECT filename FROM public.schema_migrations ORDER BY filename');
    expect(rows.map((r) => r.filename)).toEqual(listMigrationFiles(MIGRATIONS));
    const engageTables = (await q<{ tablename: string }>(db, `SELECT tablename FROM pg_tables WHERE schemaname = 'engage'`)).map((r) => r.tablename);
    expect(engageTables).toEqual(expect.arrayContaining(['api_keys', 'tenant_readiness', 'tenant_settings']));
    expect((await q<{ search_path: string }>(db, 'SHOW search_path'))[0]!.search_path).toContain('public');
    const second = await migrateInTurn({ connectionString: urlFor(db), ...quiet });
    expect(second).toEqual({ applied: [], adoptedBaseline: false });
  }, 60_000);

  it('the baseline alone reproduces the production schema (structural fingerprint)', async () => {
    const db = await newDb();
    const dir = baselineOnlyDir();
    try {
      await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet });
      expect(await fingerprint(db)).toEqual(LIVE_FINGERPRINT);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);

  it('adopts the baseline on an existing database without running it, then applies later migrations', async () => {
    const db = await newDb();
    const dir = baselineOnlyDir();
    try {
      await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet });
      await q(db, `DELETE FROM public.schema_migrations; INSERT INTO public.schema_migrations (filename) VALUES ('001_base_schema.sql'), ('109_calibration_snapshots.sql')`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
    const before = await fingerprint(db);
    const res = await migrateInTurn({ connectionString: urlFor(db), ...quiet });
    expect(res.adoptedBaseline).toBe(true);
    expect(res.applied).toEqual(listMigrationFiles(MIGRATIONS).filter((f) => f !== BASELINE));
    const after = await fingerprint(db);
    // Later migrations add only these public tables: migration 128 (WP-23: ai_call_telemetry and ai_tenant_budgets, with
    // their primary keys and four indexes) and migration 139 (marketing_instagram_connections: primary key, RLS on, one
    // tenant policy). Migration 156 adds a restrictive policy to marketing_content so Engage can read only Reel covers.
    // Columns and checks are not compared here.
    expect({ ...after, columns: before.columns, checks: before.checks }).toEqual({
      ...before,
      tables: before.tables + 3,
      primary_keys: before.primary_keys + 3,
      indexes: before.indexes + 5,
      rls_enabled: before.rls_enabled + 1,
      policies: before.policies + 2,
    });
    const names = (await q<{ filename: string }>(db, 'SELECT filename FROM public.schema_migrations ORDER BY filename')).map((r) => r.filename);
    expect(names).toContain(BASELINE);
    expect(names).toContain('001_base_schema.sql');
  }, 60_000);

  it('refuses an existing database that is behind the baseline, and writes nothing', async () => {
    const db = await newDb();
    const dir = baselineOnlyDir();
    try { await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet }); } finally { rmSync(dir, { recursive: true, force: true }); }
    await q(db, 'DELETE FROM public.schema_migrations; DROP TABLE public.game_scores CASCADE; DROP TABLE public.marketing_content_calendar CASCADE');
    await expect(migrateInTurn({ connectionString: urlFor(db), ...quiet })).rejects.toThrow(/behind the baseline \(2 of 230 missing/);
    expect((await q(db, 'SELECT 1 FROM public.schema_migrations')).length).toBe(0);
    expect((await q(db, `SELECT 1 FROM pg_namespace WHERE nspname = 'engage'`)).length).toBe(0);
  }, 60_000);

  it('rolls back a failing migration completely and does not record it', async () => {
    const db = await newDb();
    const dir = baselineOnlyDir();
    writeFileSync(join(dir, '001_bad.sql'), 'CREATE TABLE public.half_done (id int);\nSELECT 1/0;');
    try {
      await expect(migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet })).rejects.toThrow(/division by zero/);
      expect((await q(db, `SELECT 1 FROM pg_tables WHERE tablename = 'half_done'`)).length).toBe(0);
      const names = (await q<{ filename: string }>(db, 'SELECT filename FROM public.schema_migrations')).map((r) => r.filename);
      expect(names).toEqual([BASELINE]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);

  it('a migration and its record commit together: if recording fails, the migration is undone', async () => {
    const db = await newDb();
    const dir = baselineOnlyDir();
    // Succeeds on its own, but renames the bookkeeping table so the runner cannot record it.
    writeFileSync(join(dir, '001_breaks_recording.sql'), 'ALTER TABLE public.schema_migrations RENAME TO schema_migrations_moved;');
    try {
      await expect(migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet })).rejects.toThrow();
      const tables = (await q<{ tablename: string }>(db, `SELECT tablename FROM pg_tables WHERE tablename LIKE 'schema_migrations%'`)).map((r) => r.tablename);
      expect(tables).toEqual(['schema_migrations']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);

  it('two runners started together apply each migration exactly once', async () => {
    const db = await newDb();
    // The two run against each other, and only against each other: no other test file changes the role meanwhile.
    const [a, b] = await withRoleLock(urlFor(db), () => Promise.all([
      runMigrations({ connectionString: urlFor(db), ...quiet }),
      runMigrations({ connectionString: urlFor(db), ...quiet }),
    ]));
    expect([...a.applied, ...b.applied].sort()).toEqual(listMigrationFiles(MIGRATIONS));
  }, 90_000);

  // Migration integrity (incident remediation, 2026-12-02, 155_schema_migrations_checksum.sql,
  // docs/runbooks/incident-2026-12-02-migration-checksums.md).
  describe('checksum integrity', () => {
    function withExtraMigration(filename: string, sql: string): string {
      const dir = baselineOnlyDir();
      writeFileSync(join(dir, filename), sql);
      return dir;
    }

    it('records a checksum for every migration applied once the checksum column exists', async () => {
      const db = await newDb();
      const dir = withExtraMigration('001_add_checksum_column.sql', 'ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS checksum CHAR(64);');
      try {
        await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet });
      } finally { rmSync(dir, { recursive: true, force: true }); }
      const rows = await q<{ filename: string; checksum: string | null }>(db, 'SELECT filename, checksum FROM public.schema_migrations ORDER BY filename');
      // The baseline and the column-adding migration ran before the column existed for their own insert
      // except the column-adder itself, which creates the column within its own transaction before the
      // runner's insert — so it alone is expected to carry a real checksum here.
      const adder = rows.find((r) => r.filename === '001_add_checksum_column.sql');
      expect(adder?.checksum).toMatch(/^[0-9a-f]{64}$/);
      expect(adder?.checksum).toBe(sha256File('ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS checksum CHAR(64);'));
    }, 60_000);

    it('refuses to run anything when an already-applied migration file no longer matches its recorded checksum', async () => {
      const db = await newDb();
      const sql = 'ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS checksum CHAR(64);';
      const dir = withExtraMigration('001_add_checksum_column.sql', sql);
      try {
        await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet });
        // Tamper with the file on disk after it was applied and recorded.
        writeFileSync(join(dir, '001_add_checksum_column.sql'), sql + '\n-- tampered after being applied');
        writeFileSync(join(dir, '002_new_pending.sql'), 'CREATE TABLE public.should_never_exist (id int);');
        await expect(migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet })).rejects.toThrow(
          /Migration integrity check failed: 001_add_checksum_column\.sql/,
        );
        // The pending migration after the tampered one must never have run.
        expect((await q(db, `SELECT 1 FROM pg_tables WHERE tablename = 'should_never_exist'`)).length).toBe(0);
      } finally { rmSync(dir, { recursive: true, force: true }); }
    }, 60_000);

    it('a NULL recorded checksum (applied before the column existed) is not treated as a mismatch', async () => {
      const db = await newDb();
      const dir = baselineOnlyDir();
      try {
        await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet });
      } finally { rmSync(dir, { recursive: true, force: true }); }
      const before = await q<{ filename: string; }>(db, 'SELECT filename FROM public.schema_migrations');
      expect(before.length).toBeGreaterThan(0);
      // Re-running with the same (untampered) baseline-only migration set must not throw, even though the
      // baseline was recorded before any checksum column existed on this fresh database.
      const dir2 = baselineOnlyDir();
      try {
        await expect(migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir2, ...quiet })).resolves.toEqual({ applied: [], adoptedBaseline: false });
      } finally { rmSync(dir2, { recursive: true, force: true }); }
    }, 60_000);
  });

  // Migration 154/155 ordering (incident remediation, final review, 2026-12-02). Migration 154
  // (feat/engage-website-popups-8a, potentially already applied to the incident database) is not on this
  // branch's filesystem; migration 155 (this branch's checksum column) is. These tests never modify
  // 141-154 on disk — 154's content is read, never written, from the feature branch's git history, and
  // only ever placed in an ephemeral temp directory outside the repository.
  describe('migration 154/155 ordering', () => {
    const M154 = '154_engage_website_popup_campaigns.sql';
    const M155 = '155_schema_migrations_checksum.sql';
    // Phase 8D.2 integration (see docs/roadmap/phase8-popups-plan.md): real 154 was merged from
    // feat/engage-website-popups-8a onto this safety branch, exactly the scenario several cases below used
    // to simulate with a synthetic stand-in and `git show` against the (then unmerged) feature branch. It now
    // lives in this checkout's own migrations directory like any other file, with the exact checksum recorded
    // in docs/runbooks/incident-2026-12-02-migration-checksums.md for the copy already applied to the incident
    // database — see "real migration 154 is integrated" below, which replaced the old pre-merge dry run.
    const REAL_154_CHECKSUM = 'ccd8601c7c6cc93a5824107d0b73cb075293f7ef70c0ba8c38043d0a9154e195';

    /** A structurally 154-like stand-in: additive only, same shape of statement as the real migration. Still
     * used by the cases below that are about the runner's ordering/checksum *mechanics* in the abstract
     * (applying out of numeric order, NULL-checksum backfill), independent of 154's own real content. */
    const SYNTHETIC_154 = 'CREATE TABLE IF NOT EXISTS engage.website_popup_campaigns_test_stub (id uuid PRIMARY KEY);';

    function allRealFiles(): string[] {
      return listMigrationFiles(MIGRATIONS); // now includes real 154 — it is merged onto this branch
    }
    function numberOf(filename: string): number {
      return Number(filename.slice(0, filename.indexOf('_')));
    }
    /** Copies this branch's real migration files numbered <= maxNumber into a fresh temp dir (skipping any
     * in `exclude`, to simulate a file not existing yet), then adds any extra {filename: sql} content (e.g.
     * a 154 stand-in) on top. */
    function buildDir(maxNumber: number, extra: Record<string, string> = {}, exclude: ReadonlySet<string> = new Set()): string {
      const dir = mkdtempSync(join(tmpdir(), 'mig-order-'));
      for (const f of allRealFiles()) {
        if (numberOf(f) <= maxNumber && !exclude.has(f)) cpSync(join(MIGRATIONS, f), join(dir, f));
      }
      for (const [filename, sql] of Object.entries(extra)) writeFileSync(join(dir, filename), sql);
      return dir;
    }

    it('clean local database: the full current migration set (154 included, now merged) applies cleanly', async () => {
      const db = await newDb();
      // Unbounded (every real file, not capped at 155): this branch was cut when 155 was the newest
      // migration, but main has since gained more (156, 157, ...) via unrelated, already-merged PRs, and
      // CI checks out this branch merged with current main. Capping at a number hardcoded when this test
      // was written would silently stop testing "the full set" the moment main grows past it — found
      // exactly this way, by CI failing once main added migrations past 155.
      const dir = buildDir(Infinity);
      try {
        const result = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dir, ...quiet });
        expect(result.applied).toEqual(allRealFiles());
        expect((await q(db, `SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'schema_migrations'`)).length).toBe(1);
      } finally { rmSync(dir, { recursive: true, force: true }); }
    }, 60_000);

    it('a database already through migration 140 applies the remaining real migrations (141-153) plus 155 in one run', async () => {
      const db = await newDb();
      const dirTo140 = buildDir(140);
      const dirFull = buildDir(155); // deliberately capped at 155 — this test is specifically about that range
      try {
        const first = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirTo140, ...quiet });
        expect(first.applied).toEqual(allRealFiles().filter((f) => numberOf(f) <= 140));
        const second = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirFull, ...quiet });
        // Bounded to match dirFull's own cap (<=155), not left open-ended — main may have since gained
        // migrations past 155 (unrelated, already-merged PRs) that dirFull never copied in.
        expect(second.applied).toEqual(allRealFiles().filter((f) => numberOf(f) > 140 && numberOf(f) <= 155));
      } finally { rmSync(dirTo140, { recursive: true, force: true }); rmSync(dirFull, { recursive: true, force: true }); }
    }, 60_000);

    it('a database already through migration 153 applies real 154 then 155 next, in that order', async () => {
      const db = await newDb();
      const dirTo153 = buildDir(153);
      const dirFull = buildDir(155);
      try {
        await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirTo153, ...quiet });
        const second = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirFull, ...quiet });
        expect(second.applied).toEqual([M154, M155]);
        // 154 applies in the same run as 155, which is the migration that adds the checksum column —
        // the column does not exist yet at the moment 154 itself runs, so (like the "incident shape" case
        // above) it is recorded with a NULL checksum here, not the incident value. That value is verified
        // directly against the file on disk by "real migration 154 is integrated" below instead.
        const row = (await q<{ checksum: string | null }>(db, 'SELECT checksum FROM public.schema_migrations WHERE filename = $1', [M154]))[0];
        expect(row?.checksum).toBeNull();
      } finally { rmSync(dirTo153, { recursive: true, force: true }); rmSync(dirFull, { recursive: true, force: true }); }
    }, 60_000);

    it('a database already through migration 154 (the incident shape: 141-154 all applied) then adopts 155 cleanly', async () => {
      const db = await newDb();
      const dirTo154 = buildDir(153, { [M154]: SYNTHETIC_154 });
      const dirFull = buildDir(155, { [M154]: SYNTHETIC_154 });
      try {
        const first = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirTo154, ...quiet });
        expect(first.applied).toEqual(expect.arrayContaining([M154]));
        const second = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirFull, ...quiet });
        expect(second.applied).toEqual([M155]);
        const row = (await q<{ checksum: string | null }>(db, 'SELECT checksum FROM public.schema_migrations WHERE filename = $1', [M154]))[0];
        // 154 was applied before the checksum column existed on this database, so it is NULL — expected,
        // not a defect (see the "NULL checksum" and "backfill" cases below for what this means in practice).
        expect(row?.checksum).toBeNull();
      } finally { rmSync(dirTo154, { recursive: true, force: true }); rmSync(dirFull, { recursive: true, force: true }); }
    }, 60_000);

    it('migration 155 applied before 154 becomes available: 154 arriving later still applies correctly, out of numeric order in wall-clock terms', async () => {
      const db = await newDb();
      const dirWithout154 = buildDir(155, {}, new Set([M154])); // simulates 153, 155 — no 154 yet
      const dirWith154 = buildDir(155, { [M154]: SYNTHETIC_154 }); // "the feature branch merges in" later
      try {
        const first = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirWithout154, ...quiet });
        expect(first.applied).not.toContain(M154);
        expect(first.applied).toContain(M155);
        const second = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirWith154, ...quiet });
        expect(second.applied).toEqual([M154]);
        // 154 now applies after the checksum column already exists, so — unlike the previous scenario — it
        // gets a real checksum, recorded from the moment it was actually applied on this database.
        const row = (await q<{ checksum: string | null }>(db, 'SELECT checksum FROM public.schema_migrations WHERE filename = $1', [M154]))[0];
        expect(row?.checksum).toBe(sha256File(SYNTHETIC_154));
      } finally { rmSync(dirWithout154, { recursive: true, force: true }); rmSync(dirWith154, { recursive: true, force: true }); }
    }, 60_000);

    it('historical migrations recorded without a checksum (NULL) are not protected by the integrity check until explicitly backfilled', async () => {
      const db = await newDb();
      const dirFull = buildDir(155, { [M154]: SYNTHETIC_154 });
      try {
        await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirFull, ...quiet });
        // Tamper with a "historical" (pre-checksum) migration file — 141, applied with a NULL checksum.
        const tamperedDir = buildDir(155, { [M154]: SYNTHETIC_154 });
        const file141 = allRealFiles().find((f) => numberOf(f) === 141)!;
        writeFileSync(join(tamperedDir, file141), readFileSync(join(tamperedDir, file141), 'utf-8') + '\n-- tampered, but never backfilled');
        try {
          // Not caught: this is the exact gap the reconciliation backfill procedure exists to close. It is
          // a real, documented limitation (docs/runbooks/incident-2026-12-02-migration-checksums.md), not a
          // false sense of safety — the integrity check only ever compares against a checksum that was
          // actually recorded, and none exists yet for 141 on this database.
          await expect(migrateInTurn({ connectionString: urlFor(db), migrationsDir: tamperedDir, ...quiet })).resolves.toMatchObject({ applied: [] });
        } finally { rmSync(tamperedDir, { recursive: true, force: true }); }

        // Now backfill 141's checksum from the (untampered) file, exactly as the runbook's reconciliation
        // step instructs, then confirm the SAME tamper is caught on the next run.
        const knownGoodSql = readFileSync(join(dirFull, file141), 'utf-8');
        await q(db, 'UPDATE public.schema_migrations SET checksum = $1 WHERE filename = $2', [sha256File(knownGoodSql), file141]);
        const tamperedDir2 = buildDir(155, { [M154]: SYNTHETIC_154 });
        writeFileSync(join(tamperedDir2, file141), knownGoodSql + '\n-- tampered after backfill');
        try {
          await expect(migrateInTurn({ connectionString: urlFor(db), migrationsDir: tamperedDir2, ...quiet })).rejects.toThrow(
            new RegExp(`Migration integrity check failed: ${file141.replace('.', '\\.')}`),
          );
        } finally { rmSync(tamperedDir2, { recursive: true, force: true }); }
      } finally { rmSync(dirFull, { recursive: true, force: true }); }
    }, 60_000);

    it('real migration 154 is integrated: present on disk with the exact incident checksum, applies cleanly between 153 and 155', async () => {
      // Replaces the old pre-merge "future integration dry run" (which used to `git show` the file off the
      // then-unmerged feat/engage-website-popups-8a branch): that merge is now done (Phase 8D.2), so this
      // asserts the real, permanent post-merge state instead of simulating it.
      const diskSql = readFileSync(join(MIGRATIONS, M154), 'utf-8');
      expect(sha256File(diskSql)).toBe(REAL_154_CHECKSUM);

      const db = await newDb();
      const dirTo153 = buildDir(153);
      const dirFull = buildDir(155);
      try {
        await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirTo153, ...quiet });
        const merged = await migrateInTurn({ connectionString: urlFor(db), migrationsDir: dirFull, ...quiet });
        expect(merged.applied).toEqual([M154, M155]);
        const engageTables = (await q<{ tablename: string }>(db, `SELECT tablename FROM pg_tables WHERE schemaname = 'engage'`)).map((r) => r.tablename);
        expect(engageTables).toContain('website_popup_campaigns');
      } finally { rmSync(dirTo153, { recursive: true, force: true }); rmSync(dirFull, { recursive: true, force: true }); }
    }, 60_000);
  });
});
