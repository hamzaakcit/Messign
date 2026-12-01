/**
 * Lets the platform organization use engage as well as the Company-OS modules (ADR-016), so one Lucy page shows both.
 * Only the organization named by PLATFORM_ORG_SLUG (default `messign`) can be changed; an engage tenant is refused.
 *
 *   npm run engage:platform             product `all`: the platform's users can open the engage sections
 *   npm run engage:platform -- --off    product `workspace` again (engage data stays, but is unreachable)
 *
 * Run `npm run db:migrate` first (migration 126 allows the value). Writes a legacy table, so it needs the privileged
 * database URL: DATABASE_ADMIN_URL (falls back to DATABASE_URL). It changes nothing else and prints what it did.
 *
 * Incident remediation (2026-12-02): if DATABASE_ADMIN_URL names a remote host, server/src/db/index.ts will
 * strip it before connecting unless MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1 is set in this shell for this one
 * run. Coding agents must never set that variable or run this command — see CLAUDE.md.
 */
import 'dotenv/config';
import { REMOTE_HOST } from '../db/prodCredentialGuard.js';

async function main(): Promise<void> {
  const on = !process.argv.includes('--off');
  const admin = process.env.DATABASE_ADMIN_URL?.trim();
  if (admin && REMOTE_HOST.test(admin) && process.env.NODE_ENV !== 'production' && process.env.MESSIGN_ALLOW_PRODUCTION_CREDENTIALS !== '1') {
    console.error(
      '[engage] DATABASE_ADMIN_URL names a remote host. Refusing to change the platform organization there without ' +
        'explicit confirmation. Set MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=1 in this shell for this one command if you mean it. ' +
        'Coding agents must never do this (CLAUDE.md).',
    );
    process.exit(2);
  }
  if (admin) { process.env.DATABASE_PUBLIC_URL = admin; delete process.env.PGBOUNCER_URL; }
  const { setPlatformEngageWithAdminPool, EnablePlatformError } = await import('../engage/bootstrap/enablePlatformOrganization.js');
  try {
    const r = await setPlatformEngageWithAdminPool(on);
    console.log(`[engage] platform organization "${r.slug}" (${r.organizationId}): product is now "${r.product}"${r.changed ? '' : ' (it already was)'}`);
  } catch (err) {
    if (err instanceof EnablePlatformError) { console.error(`[engage] ${err.message}`); process.exitCode = 1; } else throw err;
  } finally {
    const { pool } = await import('../db/index.js');
    await pool.end();
  }
}

main().catch((err) => { console.error('[engage] platform change failed:', err instanceof Error ? err.message : err); process.exit(1); });
