/**
 * Credential isolation (incident remediation, 2026-12-02). An unauthorized migration reached the Railway
 * database because production superuser credentials (DATABASE_ADMIN_URL / DATABASE_PUBLIC_URL) sit in
 * server/.env and are loaded into every process automatically, including a developer's or a coding agent's
 * ordinary local session. That is the actual mechanism that made the incident possible: it was not one bad
 * command, it is that production credentials are *ambient* in every process on this machine by default.
 *
 * This guard removes any database URL that resolves to a known-remote host from `process.env` as the very
 * first thing a process does, unless the process is a real production deploy (`NODE_ENV=production`) or the
 * operator has explicitly opted in for this one invocation (`MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1`). It is
 * called from every entry point that reads a database URL from the environment: `server/src/env.ts` (the
 * app and anything that imports it), `server/src/db/index.ts` (the shared legacy pool — db:seed,
 * db:finance-seed, db:seed-marketing, db:reset all go through it), `server/src/engage/db.ts` (every
 * engage:* script), and the migration runner.
 *
 * The opt-in variable is not meant to live in .env — it is meant to be set once, in the operator's own
 * shell, for the one command that deliberately needs it (db:migrate:production, or an explicit
 * engine:provision / engine:platform run against the real tenant). Setting it has no effect in a coding
 * agent's session unless the agent's own operator put it there, which CLAUDE.md now forbids agents from
 * doing (see the "Non-negotiables" section).
 */

/** Any hostname an operator could plausibly reach that is NOT this machine's own loopback interface. */
export const REMOTE_HOST = /railway|rlwy\.net|neon\.tech|supabase\.co|amazonaws\.com|messign\.com/i;

/** Every environment variable this codebase reads as a database connection string. */
export const GUARDED_DATABASE_VARS = [
  'DATABASE_URL',
  'DATABASE_ADMIN_URL',
  'DATABASE_PUBLIC_URL',
  'DATABASE_MIGRATE_URL',
  'ENGAGE_DATABASE_URL',
  'PGBOUNCER_URL',
  'RESTORE_CHECK_DATABASE_URL',
] as const;

export interface StripResult {
  removed: string[];
}

/**
 * Deletes every guarded database variable that names a remote host, unless this is a real production
 * process or the operator explicitly opted in for this invocation. Never throws — a missing or local URL
 * is left exactly as it was, so this is safe to call unconditionally at the top of any entry point. Never
 * logs a credential value, only the variable name.
 */
export function stripAmbientProductionCredentials(
  env: NodeJS.ProcessEnv = process.env,
  log: (message: string) => void = (m) => console.warn(m),
): StripResult {
  const removed: string[] = [];
  if (env.NODE_ENV === 'production') return { removed };
  if (env.MESSIGN_ALLOW_PRODUCTION_CREDENTIALS === '1') return { removed };

  for (const key of GUARDED_DATABASE_VARS) {
    const value = env[key];
    if (value && REMOTE_HOST.test(value)) {
      delete env[key];
      removed.push(key);
    }
  }
  if (removed.length > 0) {
    log(
      `[db-safety] Removed from this process (names a remote host, NODE_ENV is not "production"): ${removed.join(', ')}. ` +
        'If you deliberately mean to reach that database from this shell, set MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1 ' +
        'for this one command only — never in a .env file. See docs/runbooks/release-and-rollback.md.',
    );
  }
  return { removed };
}
