/**
 * Credential isolation (incident remediation, 2026-12-02). An unauthorized migration reached the Railway
 * database because production superuser credentials (DATABASE_ADMIN_URL / DATABASE_PUBLIC_URL) sit in
 * server/.env and are loaded into every process automatically, including a developer's or a coding agent's
 * ordinary local session. That is the actual mechanism that made the incident possible: it was not one bad
 * command, it is that production credentials are *ambient* in every process on this machine by default.
 *
 * This guard blanks any database URL that resolves to a known-remote host as the very first thing a process
 * does, unless the process is a real Railway deploy or the operator has explicitly opted in for this one
 * invocation (`MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1`). It is called from every entry point that reads a
 * database URL from the environment: `server/src/env.ts` (the app and anything that imports it),
 * `server/src/db/index.ts` (the shared legacy pool — db:seed, db:finance-seed, db:seed-marketing, db:reset
 * all go through it), `server/src/engage/db.ts` (every engage:* script), and the migration runner.
 *
 * "Real Railway deploy" requires BOTH `NODE_ENV=production` AND `RAILWAY_ENVIRONMENT` (a variable Railway's
 * platform injects into every deployed service automatically — never something this repo or Hamza sets).
 * `NODE_ENV=production` alone is not enough: it is trivial to set in an ordinary local shell for an unrelated
 * reason (testing a production build, reproducing a prod-only bug) and must not silently reopen ambient
 * credential access when that happens. This review found that a plain `NODE_ENV=production` check would have
 * been exactly such a bypass, so it is deliberately not used alone. This repo's "Production build" CI job
 * sets NODE_ENV=production but never runs code that reads these variables (install + build only), so it is
 * unaffected either way.
 *
 * Blanked variables are set to `''`, not deleted. Two reasons: (1) an empty string is falsy, so existing
 * `X || Y || fallback` resolution chains (db/index.ts, the migration runner) still fall through to their safe
 * local default exactly as if the variable were unset; (2) deleting the key would let a *later* `dotenv.config()`
 * call on the same file reintroduce it — dotenv's default (non-override) behavior only skips a key that is
 * already present on the target object, via `hasOwnProperty`, not a truthiness check, so a present-but-empty
 * value blocks that reintroduction while `undefined`/deleted does not. This review found a real instance of this
 * exact pattern (`server/src/services/ai/invoiceExtractor.ts` calls `dotenv.config()` again, independently, well
 * after this guard would already have run) — see the reintroduction test in prodCredentialGuard.test.ts.
 *
 * The opt-in variable is not meant to live in .env — it is meant to be set once, in the operator's own
 * shell, for the one command that deliberately needs it (db:migrate:production, or an explicit
 * engage:provision / engage:platform run against the real tenant). Setting it has no effect in a coding
 * agent's session unless the agent's own operator put it there, which CLAUDE.md now forbids agents from
 * doing (see the "Non-negotiables" section). This guard is a process-level convention, not a network or
 * database control: it does nothing against a direct `psql`/other client connection made with a credential
 * read from a file by other means, which is exactly why real credential isolation (removing production
 * credentials from this workspace entirely) is a separate, necessary measure — see
 * docs/runbooks/credential-isolation-transition.md and docs/runbooks/db-guard-bypass-review.md.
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
  'RLS_VERIFY_DATABASE_URL',
] as const;

export interface StripResult {
  removed: string[];
}

/** True only for a real Railway deploy — see the file header for why NODE_ENV=production alone is not enough. */
export function isRealProductionDeploy(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === 'production' && Boolean(env.RAILWAY_ENVIRONMENT);
}

/**
 * Blanks (to `''`, never deletes — see the file header) every guarded database variable that names a remote
 * host, unless this is a real Railway deploy or the operator explicitly opted in for this invocation. Never
 * throws — a missing or local URL is left exactly as it was, so this is safe to call unconditionally at the
 * top of any entry point. Never logs a credential value, only the variable name.
 */
export function stripAmbientProductionCredentials(
  env: NodeJS.ProcessEnv = process.env,
  log: (message: string) => void = (m) => console.warn(m),
): StripResult {
  const removed: string[] = [];
  if (isRealProductionDeploy(env)) return { removed };
  if (env.MESSIGN_ALLOW_PRODUCTION_CREDENTIALS === '1') return { removed };

  for (const key of GUARDED_DATABASE_VARS) {
    const value = env[key];
    if (value && REMOTE_HOST.test(value)) {
      env[key] = '';
      removed.push(key);
    }
  }
  if (removed.length > 0) {
    log(
      `[db-safety] Blanked in this process (names a remote host, this is not a real Railway deploy): ${removed.join(', ')}. ` +
        'If you deliberately mean to reach that database from this shell, set MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1 ' +
        'for this one command only — never in a .env file. See docs/runbooks/release-and-rollback.md.',
    );
  }
  return { removed };
}
