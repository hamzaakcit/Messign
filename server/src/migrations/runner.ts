/**
 * The only migration runner. Applies SQL files in this folder in name order and records each in schema_migrations.
 *
 * Incident remediation (2026-12-02): a bare `npm run db:migrate` used to be able to select a remote database by
 * falling through DATABASE_MIGRATE_URL -> DATABASE_ADMIN_URL -> DATABASE_PUBLIC_URL -> DATABASE_URL. That ambiguity
 * is what let an operator's inline DATABASE_URL override meant for a local scratch database get silently outranked
 * by DATABASE_ADMIN_URL sitting in server/.env, which pointed at Railway. There is no generic, implicit-fallback
 * migration path any more. Exactly one of three modes must be selected explicitly, each its own npm script:
 *
 *   npm run db:migrate:local         MESSIGN_MIGRATE_LOCAL=1       loopback only, never falls back, see below
 *   npm run db:migrate:check         MESSIGN_MIGRATE_CHECK=1       resolves and prints a target, runs no SQL at all
 *   npm run db:migrate:production    MESSIGN_MIGRATE_PRODUCTION=1  operator only, interactive, see below
 *
 * `npm run db:migrate` (no mode variable set) refuses immediately and prints this list. `npm run db:migrate:staging`
 * is reserved and also refuses: there is no staging environment configured yet (do not build one just to fill the
 * name in).
 *
 * Local mode reads DATABASE_MIGRATE_URL only, checks the host resolves to loopback, checks the database name, and
 * refuses every other URL — it does not read DATABASE_ADMIN_URL / DATABASE_PUBLIC_URL / DATABASE_URL at all, so
 * nothing sitting in server/.env for other purposes can ever reach it.
 *
 * Production mode reads DATABASE_MIGRATE_PRODUCTION_URL only — a dedicated variable that must never be placed in a
 * .env file, only exported in the operator's own shell for the one command that needs it — requires a typed
 * `--confirm-database <name>` argument that must match both the URL's own database name and the database's own
 * current_database() after connecting (identity, not just a string), requires a real interactive terminal, and
 * requires typing back a confirmation phrase generated from the database name at a prompt. It must never be run by
 * a coding agent (see CLAUDE.md) — none of these checks can fully enforce that from code alone, which is exactly why
 * the interactive-terminal and typed-phrase requirements exist as real (not merely procedural) obstacles, on top of
 * the organizational rule.
 *
 * PgBouncer is deliberately not used for migrations: DDL needs a direct connection.
 */
import { createHash } from 'crypto';
import { lookup } from 'dns/promises';
import dotenv from 'dotenv';
import { readdirSync, readFileSync } from 'fs';
import { isIP } from 'net';
import { createInterface } from 'readline/promises';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { REMOTE_HOST, stripAmbientProductionCredentials } from '../db/prodCredentialGuard.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const BASELINE = '000_baseline.sql';
const LOCK_KEY = 7040301;

export interface RunOptions {
  connectionString: string;
  migrationsDir?: string;
  ssl?: boolean;
  log?: (message: string) => void;
}

export interface RunResult {
  applied: string[];
  adoptedBaseline: boolean;
}

export function listMigrationFiles(dir: string = __dirname): string[] {
  return readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
}

/** Tables created in public by the baseline, read from the file itself so it can never drift from it. */
export function baselineTables(sql: string): string[] {
  return [...sql.matchAll(/^CREATE TABLE public\.([a-z0-9_]+) \(/gm)].map((m) => m[1]!);
}

/** sha256 of a migration file's exact text. Used to detect a migration file that silently changed after it was
 * recorded as applied (migration integrity, incident remediation Step 5) — never to decide whether to run it. */
export function sha256File(sql: string): string {
  return createHash('sha256').update(sql, 'utf-8').digest('hex');
}

async function hasChecksumColumn(client: pg.PoolClient): Promise<boolean> {
  const r = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'checksum'
     ) AS exists`,
  );
  return r.rows[0]!.exists;
}

/** Railway's TCP proxy uses a self-signed cert: pg treats `sslmode=require/prefer` in the connection string
 * itself as verify-full and rejects it, so TLS must be forced only via the client's own `ssl` option, with
 * `sslmode` stripped from the string first (the same pattern already used by db/index.ts and engage/db.ts).
 * This regressed once already in this file (the pre-remediation CLI resolver stripped it before calling
 * runMigrations; the rewritten db:migrate:production path initially did not) — stripping it inside
 * runMigrations itself, rather than trusting every caller to repeat it, is what prevents a repeat. */
export function connectionStringForSsl(raw: string, ssl: boolean): string {
  return ssl ? raw.replace(/[?&]sslmode=[^&]*/g, '').replace(/\?$/, '') : raw;
}

export async function runMigrations(opts: RunOptions): Promise<RunResult> {
  const log = opts.log ?? ((m: string) => console.log(`[Migration Runner] ${m}`));
  const dir = opts.migrationsDir ?? __dirname;
  const pool = new pg.Pool({
    connectionString: connectionStringForSsl(opts.connectionString, Boolean(opts.ssl)),
    max: 1,
    ...(opts.ssl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  const client = await pool.connect();
  const result: RunResult = { applied: [], adoptedBaseline: false };

  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        filename VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )`);

    let withChecksum = await hasChecksumColumn(client);
    const doneRows = (
      await client.query<{ filename: string; checksum: string | null }>(
        withChecksum
          ? 'SELECT filename, checksum FROM public.schema_migrations'
          : "SELECT filename, NULL::text AS checksum FROM public.schema_migrations",
      )
    ).rows;
    const done = new Map(doneRows.map((r) => [r.filename, r.checksum] as const));
    const files = listMigrationFiles(dir);

    // Integrity check (incident remediation Step 5): a file already recorded as applied, with a checksum on
    // record, must still match what is on disk. A NULL checksum means it was applied before this column
    // existed (migrations 141-154 on the database involved in the 2026-12-02 incident, for example) — there is
    // nothing to compare yet, which is expected, not an error. A non-null mismatch means the file changed after
    // it was applied, which must stop everything before any further SQL runs.
    const mismatches: string[] = [];
    for (const filename of files) {
      const recorded = done.get(filename);
      if (recorded == null) continue;
      const sql = readFileSync(join(dir, filename), 'utf-8');
      if (sha256File(sql) !== recorded) mismatches.push(filename);
    }
    if (mismatches.length > 0) {
      throw new Error(
        `Migration integrity check failed: ${mismatches.join(', ')} ${mismatches.length === 1 ? 'has' : 'have'} a recorded ` +
          'checksum that does not match the file on disk. An already-applied migration file must never be edited. Stopping ' +
          'before running anything else.',
      );
    }

    if (files.includes(BASELINE) && !done.has(BASELINE)) {
      const existing = await client.query<{ present: string | null }>(`SELECT to_regclass('public.organizations')::text AS present`);
      if (existing.rows[0]?.present) {
        const baselineSql = readFileSync(join(dir, BASELINE), 'utf-8');
        const expected = baselineTables(baselineSql);
        const have = new Set((await client.query<{ tablename: string }>(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)).rows.map((r) => r.tablename));
        const missing = expected.filter((t) => !have.has(t));
        if (missing.length > 0) {
          throw new Error(
            `This database has tables but is behind the baseline (${missing.length} of ${expected.length} missing, e.g. ${missing.slice(0, 5).join(', ')}). ` +
              'Recreate it from an empty database; the baseline is not applied over an existing schema.',
          );
        }
        withChecksum = await hasChecksumColumn(client);
        if (withChecksum) {
          await client.query('INSERT INTO public.schema_migrations (filename, checksum) VALUES ($1, $2)', [BASELINE, sha256File(baselineSql)]);
        } else {
          await client.query('INSERT INTO public.schema_migrations (filename) VALUES ($1)', [BASELINE]);
        }
        done.set(BASELINE, null);
        result.adoptedBaseline = true;
        log(`Existing database matches the baseline (${expected.length} tables). Recorded ${BASELINE} as applied without running it.`);
      }
    }

    const pending = files.filter((f) => !done.has(f));
    if (pending.length === 0) {
      log('All migrations already applied.');
      return result;
    }
    log(`${pending.length} migration(s) to apply.`);

    for (const filename of pending) {
      const sql = readFileSync(join(dir, filename), 'utf-8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        withChecksum = await hasChecksumColumn(client);
        if (withChecksum) {
          await client.query('INSERT INTO public.schema_migrations (filename, checksum) VALUES ($1, $2)', [filename, sha256File(sql)]);
        } else {
          await client.query('INSERT INTO public.schema_migrations (filename) VALUES ($1)', [filename]);
        }
        await client.query('COMMIT');
        result.applied.push(filename);
        log(`Applied: ${filename}`);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        log(`Failed: ${filename}`);
        throw err;
      }
    }
    return result;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined);
    client.release();
    await pool.end();
  }
}

export interface LocalMigrateTarget {
  connectionString: string;
  host: string;
  port: number;
  database: string;
  user: string;
  addresses: string[];
}

function isLoopback(address: string): boolean {
  const value = address.toLowerCase();
  return value === '::1' || value.startsWith('127.') || value.startsWith('::ffff:127.');
}

/**
 * The only database `npm run db:migrate:local` will use. A missing URL, a remote host, a name
 * that does not match, or a hostname that does not resolve to loopback throws. Other URL
 * variables are not read.
 */
export async function verifyLocalMigrateTarget(
  env: NodeJS.ProcessEnv,
  resolveHost: (hostname: string) => Promise<string[]> = async (hostname) => {
    if (isIP(hostname)) return [hostname];
    const found = await lookup(hostname, { all: true, verbatim: true });
    return found.map((row) => row.address);
  },
): Promise<LocalMigrateTarget> {
  if (env.MESSIGN_MIGRATE_LOCAL !== '1') {
    throw new Error(
      'Local migration mode is off. Set MESSIGN_MIGRATE_LOCAL=1. npm run db:migrate is unchanged and can use a remote database. This mode does not fall back.',
    );
  }
  if (env.MESSIGN_MIGRATE_PRODUCTION === '1' || env.MESSIGN_MIGRATE_CHECK === '1') {
    throw new Error('Conflicting migration mode: more than one of MESSIGN_MIGRATE_LOCAL / MESSIGN_MIGRATE_PRODUCTION / MESSIGN_MIGRATE_CHECK is set. Refusing to run.');
  }
  const raw = env.DATABASE_MIGRATE_URL?.trim();
  if (!raw) {
    throw new Error(
      'DATABASE_MIGRATE_URL is required for local migration mode. DATABASE_ADMIN_URL, DATABASE_PUBLIC_URL, and DATABASE_URL are not used.',
    );
  }
  const expected = env.MESSIGN_MIGRATE_LOCAL_DATABASE?.trim() ?? '';
  if (!/^[A-Za-z0-9_]+$/.test(expected)) {
    throw new Error('MESSIGN_MIGRATE_LOCAL_DATABASE must name the local database (letters, digits, underscore).');
  }
  if (REMOTE_HOST.test(raw)) {
    throw new Error('DATABASE_MIGRATE_URL names a remote host. Local migration mode refuses it.');
  }
  let parsed: URL;
  try {
    parsed = new URL(raw.replace(/^postgresql:/, 'http:'));
  } catch {
    throw new Error('DATABASE_MIGRATE_URL is not a valid URL. Local migration mode does not try another database.');
  }
  const host = parsed.hostname;
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!host || !database) {
    throw new Error('DATABASE_MIGRATE_URL needs a host and a database name.');
  }
  if (database !== expected) {
    throw new Error(`DATABASE_MIGRATE_URL database is "${database}", expected "${expected}".`);
  }
  let addresses: string[];
  try {
    addresses = await resolveHost(host);
  } catch {
    throw new Error(`Could not resolve "${host}". Local migration mode stops.`);
  }
  if (addresses.length === 0 || addresses.some((address) => !isLoopback(address))) {
    throw new Error(`Host "${host}" resolves to ${addresses.join(', ') || 'nothing'}. Local migration mode allows only loopback.`);
  }
  return {
    connectionString: raw,
    host,
    port: parsed.port ? Number(parsed.port) : 5432,
    database,
    user: parsed.username ? decodeURIComponent(parsed.username) : '(default)',
    addresses,
  };
}

/** One line for the operator. The password and the full URL stay out of the log. */
export function formatLocalMigrateTarget(target: LocalMigrateTarget): string {
  return `host=${target.host} resolved=${target.addresses.join(',')} port=${target.port} database=${target.database} user=${target.user} source=DATABASE_MIGRATE_URL`;
}

export interface ProductionMigrateTarget {
  connectionString: string;
  host: string;
  database: string;
  user: string;
}

export interface VerifyProductionOptions {
  env: NodeJS.ProcessEnv;
  /** The `--confirm-database <name>` CLI argument, parsed by the caller. */
  confirmDatabase: string | undefined;
  /** True only in a real interactive terminal (both stdin and stdout are a TTY). */
  isInteractive: boolean;
  /** Reads back whatever the operator typed at the confirmation prompt; never called when !isInteractive. */
  readConfirmationPhrase: () => Promise<string>;
  /** Connects and returns the server's own current_database(). Never a string match on the URL alone. */
  checkIdentity: (connectionString: string) => Promise<string>;
}

/**
 * The only database `npm run db:migrate:production` will use. Three independent factors must all agree before
 * any migration SQL runs: (1) a dedicated connection string that is never read by any other mode, (2) a typed
 * `--confirm-database` argument that must match both the URL's own database name and the database's own
 * identity once connected, and (3) a confirmation phrase typed back at a real interactive prompt, generated
 * from the database name so it cannot be a fixed, reusable value. This intentionally does not rely on the
 * REMOTE_HOST regex at all — a dedicated variable plus typed, identity-checked confirmation is the actual
 * safeguard; a hostname pattern is not trusted to carry that weight on its own.
 */
export async function verifyProductionMigrateTarget(opts: VerifyProductionOptions): Promise<ProductionMigrateTarget> {
  const { env, confirmDatabase, isInteractive, readConfirmationPhrase, checkIdentity } = opts;
  if (env.MESSIGN_MIGRATE_LOCAL === '1' || env.MESSIGN_MIGRATE_CHECK === '1') {
    throw new Error('Conflicting migration mode: more than one of MESSIGN_MIGRATE_LOCAL / MESSIGN_MIGRATE_PRODUCTION / MESSIGN_MIGRATE_CHECK is set. Refusing to run.');
  }
  const raw = env.DATABASE_MIGRATE_PRODUCTION_URL?.trim();
  if (!raw) {
    throw new Error(
      'DATABASE_MIGRATE_PRODUCTION_URL is required for db:migrate:production. It must be exported in your own shell for ' +
        'this one command, never placed in a .env file. DATABASE_ADMIN_URL, DATABASE_PUBLIC_URL, DATABASE_URL and ' +
        'DATABASE_MIGRATE_URL are not read in this mode.',
    );
  }
  if (!confirmDatabase) {
    throw new Error('Pass --confirm-database <name>, naming the exact database you intend to migrate. This must be typed, not read from an environment variable.');
  }
  let parsed: URL;
  try {
    parsed = new URL(raw.replace(/^postgresql:/, 'http:'));
  } catch {
    throw new Error('DATABASE_MIGRATE_PRODUCTION_URL is not a valid URL.');
  }
  const host = parsed.hostname;
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const user = parsed.username ? decodeURIComponent(parsed.username) : '(default)';
  if (!host || !database) {
    throw new Error('DATABASE_MIGRATE_PRODUCTION_URL needs a host and a database name.');
  }
  if (database !== confirmDatabase) {
    throw new Error(`--confirm-database "${confirmDatabase}" does not match the database named in DATABASE_MIGRATE_PRODUCTION_URL ("${database}"). Refusing to continue.`);
  }
  if (!isInteractive) {
    throw new Error(
      'db:migrate:production requires a real interactive terminal (stdin and stdout must both be a TTY). ' +
        'It must never be run by a coding agent or from a non-interactive script. See CLAUDE.md.',
    );
  }
  const expectedPhrase = `migrate ${confirmDatabase} to production`;
  const typed = (await readConfirmationPhrase()).trim();
  if (typed !== expectedPhrase) {
    throw new Error(`Confirmation phrase did not match. Expected exactly: ${expectedPhrase}`);
  }
  const actual = await checkIdentity(raw);
  if (actual !== confirmDatabase) {
    throw new Error(`Connected, but the server reports current_database() = "${actual}", not "${confirmDatabase}". Refusing to run any migration SQL.`);
  }
  return { connectionString: raw, host, database, user };
}

/** One line for the operator. The password and the full URL stay out of the log. */
export function formatProductionMigrateTarget(target: ProductionMigrateTarget): string {
  return `host=${target.host} database=${target.database} user=${target.user} source=DATABASE_MIGRATE_PRODUCTION_URL`;
}

export type CheckTargetMode = 'local' | 'production';

export interface CheckTargetResult {
  mode: CheckTargetMode;
  ok: boolean;
  summary: string;
}

/**
 * `npm run db:migrate:check -- --target <local|production>`. Resolves and prints what the real command would
 * connect to, including — for local — the same loopback DNS check `db:migrate:local` performs, but never opens a
 * database connection and never runs any SQL, so it is always safe to run from anywhere, including a coding
 * agent's session.
 */
export async function resolveCheckTarget(
  env: NodeJS.ProcessEnv,
  mode: CheckTargetMode | undefined,
  resolveHost?: (hostname: string) => Promise<string[]>,
): Promise<CheckTargetResult> {
  if (mode !== 'local' && mode !== 'production') {
    throw new Error('db:migrate:check requires --target local or --target production.');
  }
  if (mode === 'local') {
    try {
      // db:migrate:check's own process always has MESSIGN_MIGRATE_CHECK=1 set (that is how its npm script
      // invokes the runner) — found via real end-to-end testing, not just unit tests with a hand-picked env
      // object: simulating "what would db:migrate:local do" must clear check/production's own markers
      // first, or verifyLocalMigrateTarget's conflicting-mode check always (and wrongly) fires.
      const target = await verifyLocalMigrateTarget(
        { ...env, MESSIGN_MIGRATE_LOCAL: '1', MESSIGN_MIGRATE_CHECK: undefined, MESSIGN_MIGRATE_PRODUCTION: undefined },
        resolveHost,
      );
      return { mode, ok: true, summary: `db:migrate:local would connect to: ${formatLocalMigrateTarget(target)}` };
    } catch (err) {
      return { mode, ok: false, summary: `db:migrate:local would abort: ${err instanceof Error ? err.message : String(err)}` };
    }
  }
  const raw = env.DATABASE_MIGRATE_PRODUCTION_URL?.trim();
  if (!raw) {
    return { mode, ok: false, summary: 'db:migrate:production would abort: DATABASE_MIGRATE_PRODUCTION_URL is not set.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(raw.replace(/^postgresql:/, 'http:'));
  } catch {
    return { mode, ok: false, summary: 'db:migrate:production would abort: DATABASE_MIGRATE_PRODUCTION_URL is not a valid URL.' };
  }
  const host = parsed.hostname;
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const user = parsed.username ? decodeURIComponent(parsed.username) : '(default)';
  return {
    mode,
    ok: Boolean(host && database),
    summary: `db:migrate:production would resolve to: host=${host || '(unparsed)'} database=${database || '(missing)'} user=${user} ` +
      '— identity is verified only after connecting, which this check never does.',
  };
}

async function readConfirmationPhraseFromStdin(): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question('Type the confirmation phrase shown above exactly, then press enter: ');
  } finally {
    rl.close();
  }
}

async function queryCurrentDatabase(connectionString: string): Promise<string> {
  const remote = /rlwy\.net|railway\.app|railway\.net/.test(connectionString);
  const client = new pg.Client({
    connectionString: connectionStringForSsl(connectionString, remote),
    ...(remote ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  await client.connect();
  try {
    const r = await client.query<{ current_database: string }>('SELECT current_database()');
    return r.rows[0]!.current_database;
  } finally {
    await client.end();
  }
}

function cliArg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  return v && !v.startsWith('--') ? v : undefined;
}

async function runLocalMode(): Promise<void> {
  dotenv.config({ path: join(__dirname, '..', '..', '..', '.env') });
  dotenv.config({ path: join(__dirname, '..', '..', '.env') });
  stripAmbientProductionCredentials();
  const target = await verifyLocalMigrateTarget(process.env);
  console.log('[Migration Runner] Local target verified:', formatLocalMigrateTarget(target));
  await runMigrations({ connectionString: target.connectionString, ssl: false });
}

async function runProductionMode(): Promise<void> {
  // Deliberately not loading server/.env here: DATABASE_MIGRATE_PRODUCTION_URL must come from the operator's
  // own shell, exported for this one command, never sitting in a file this process would otherwise read.
  const isInteractive = Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY);
  const confirmDatabase = cliArg('confirm-database');
  if (confirmDatabase && isInteractive) {
    console.log(`[Migration Runner] Type back this phrase to continue: migrate ${confirmDatabase} to production`);
  }
  const target = await verifyProductionMigrateTarget({
    env: process.env,
    confirmDatabase,
    isInteractive,
    readConfirmationPhrase: readConfirmationPhraseFromStdin,
    checkIdentity: queryCurrentDatabase,
  });
  const files = listMigrationFiles();
  const applied = new Set((await (async () => {
    const client = new pg.Client({
      connectionString: connectionStringForSsl(target.connectionString, true),
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();
    try {
      return (await client.query<{ filename: string }>('SELECT filename FROM public.schema_migrations')).rows;
    } finally {
      await client.end();
    }
  })()).map((r) => r.filename));
  const pending = files.filter((f) => !applied.has(f));
  console.log('[Migration Runner] Production target:', formatProductionMigrateTarget(target));
  console.log(`[Migration Runner] ${pending.length} pending migration(s): ${pending.join(', ') || '(none)'}`);
  if (pending.length === 0) {
    console.log('[Migration Runner] Nothing to apply.');
    return;
  }
  await runMigrations({ connectionString: target.connectionString, ssl: true });
}

async function runCheckMode(): Promise<void> {
  dotenv.config({ path: join(__dirname, '..', '..', '..', '.env') });
  dotenv.config({ path: join(__dirname, '..', '..', '.env') });
  stripAmbientProductionCredentials();
  const target = cliArg('target');
  const result = await resolveCheckTarget(process.env, target === 'local' || target === 'production' ? target : undefined);
  console.log(`[Migration Runner] ${result.summary}`);
  if (!result.ok) process.exitCode = 1;
}

const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('migrations/runner.ts') ?? false;
if (isMain) {
  const selected = (['MESSIGN_MIGRATE_LOCAL', 'MESSIGN_MIGRATE_PRODUCTION', 'MESSIGN_MIGRATE_CHECK'] as const).filter(
    (key) => process.env[key] === '1',
  );
  if (selected.length > 1) {
    console.error(`Conflicting migration mode: ${selected.join(' and ')} are both set. Refusing to run.`);
    process.exit(1);
  } else if (selected.length === 0) {
    console.error(
      [
        'npm run db:migrate no longer runs anything directly. Use exactly one of:',
        '  npm run db:migrate:local                                  loopback only, never falls back to a remote database',
        '  npm run db:migrate:check -- --target <local|production>   prints the resolved target, runs no SQL',
        '  npm run db:migrate:production -- --confirm-database <db>  operator only, interactive, never for coding agents',
        'npm run db:migrate:staging is reserved: no staging environment is configured yet.',
        'See docs/runbooks/release-and-rollback.md.',
      ].join('\n'),
    );
    process.exit(1);
  } else {
    const run = selected[0] === 'MESSIGN_MIGRATE_LOCAL' ? runLocalMode : selected[0] === 'MESSIGN_MIGRATE_PRODUCTION' ? runProductionMode : runCheckMode;
    run()
      .then(() => process.exit(process.exitCode ?? 0))
      .catch((err) => {
        console.error(err instanceof Error ? err.message : err);
        process.exit(1);
      });
  }
}
