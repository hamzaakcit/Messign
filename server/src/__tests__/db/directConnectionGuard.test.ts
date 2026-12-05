import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';

/**
 * Incident remediation (2026-12-02), final review. The credential guard (prodCredentialGuard.ts) only
 * protects a process that actually calls it. This review found three scripts (force-db-fix.ts,
 * applyRlsMigrations.ts, verifyRls.ts) that construct their own `pg.Pool`/`pg.Client` directly from an
 * environment variable, with no safeguard at all — the exact same risk class as the original incident,
 * just not yet discovered. This test exists so the next one is caught by CI instead of by another
 * incident: any file outside this folder that constructs a pool or client directly must either import
 * prodCredentialGuard itself, or be named in EXEMPT below with a reason.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONSTRUCTS_POOL_OR_CLIENT = /\bnew\s+(?:pg\.)?(?:Pool|Client)\s*\(/;
const IMPORTS_GUARD = /from\s+['"].*prodCredentialGuard(?:\.js)?['"]/;

/** Files that intentionally do not use the shared guard, each with its own equivalent safeguard. */
const EXEMPT: Record<string, string> = {
  'migrations/runner.ts': 'the migration mechanism itself; db:migrate:local/production each verify their own target explicitly (and it imports the guard anyway)',
  'scripts/engageE2eSeed.ts': 'refuses any non-loopback ENGAGE_E2E_ADMIN_URL host itself before connecting, never imports the guard',
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === '__tests__' || name === 'node_modules' ? [] : sourceFiles(p);
    return p.endsWith('.ts') ? [p] : [];
  });
}

describe('every direct pg.Pool/pg.Client construction site is guarded or explicitly exempt', () => {
  const offenders: string[] = [];
  for (const f of sourceFiles(SRC)) {
    const rel = relative(SRC, f).replace(/\\/g, '/');
    if (rel in EXEMPT) continue;
    const text = readFileSync(f, 'utf-8');
    if (CONSTRUCTS_POOL_OR_CLIENT.test(text) && !IMPORTS_GUARD.test(text)) offenders.push(rel);
  }

  it('has no unguarded, unexempt direct connection site', () => {
    expect(
      offenders,
      'Each of these constructs a pg.Pool/pg.Client directly without importing prodCredentialGuard. ' +
        'Either call stripAmbientProductionCredentials() before connecting, or add the file to EXEMPT in this test with a reason.',
    ).toEqual([]);
  });

  it('the exemptions this test allows are all still real files', () => {
    for (const rel of Object.keys(EXEMPT)) {
      expect(() => statSync(join(SRC, rel)), `${rel} no longer exists — remove it from EXEMPT`).not.toThrow();
    }
  });
});
