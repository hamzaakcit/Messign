import { describe, expect, it, vi } from 'vitest';
import { readFileSync, rmSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GUARDED_DATABASE_VARS, REMOTE_HOST, isRealProductionDeploy, stripAmbientProductionCredentials } from '../../db/prodCredentialGuard.js';

const remoteEnv = (): NodeJS.ProcessEnv => ({
  DATABASE_URL: 'postgresql://postgres:secret@postgres.railway.internal:5432/railway',
  DATABASE_ADMIN_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
  DATABASE_PUBLIC_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway?sslmode=require',
  DATABASE_MIGRATE_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
  ENGAGE_DATABASE_URL: 'postgresql://messign_engage:secret@caboose.proxy.rlwy.net:40126/railway',
  PGBOUNCER_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:6432/railway',
  RESTORE_CHECK_DATABASE_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
  RLS_VERIFY_DATABASE_URL: 'postgresql://messign_app:secret@caboose.proxy.rlwy.net:40126/railway',
});

describe('REMOTE_HOST', () => {
  it('matches the hosts this incident and this codebase actually use', () => {
    expect(REMOTE_HOST.test('postgresql://x@caboose.proxy.rlwy.net:40126/railway')).toBe(true);
    expect(REMOTE_HOST.test('postgresql://x@postgres.railway.internal:5432/railway')).toBe(true);
    expect(REMOTE_HOST.test('postgresql://x@db.neon.tech/db')).toBe(true);
    expect(REMOTE_HOST.test('postgresql://x@db.supabase.co/db')).toBe(true);
  });
  it('does not match loopback or an ordinary local hostname', () => {
    expect(REMOTE_HOST.test('postgresql://x@127.0.0.1:5432/messign')).toBe(false);
    expect(REMOTE_HOST.test('postgresql://x@localhost:5432/messign')).toBe(false);
  });
});

describe('isRealProductionDeploy', () => {
  it('requires both NODE_ENV=production and the Railway-injected RAILWAY_ENVIRONMENT', () => {
    expect(isRealProductionDeploy({ NODE_ENV: 'production', RAILWAY_ENVIRONMENT: 'production' })).toBe(true);
  });
  it('is false for NODE_ENV=production alone — the exact bypass this review found and closed', () => {
    expect(isRealProductionDeploy({ NODE_ENV: 'production' })).toBe(false);
  });
  it('is false for RAILWAY_ENVIRONMENT alone', () => {
    expect(isRealProductionDeploy({ RAILWAY_ENVIRONMENT: 'production' })).toBe(false);
  });
});

describe('stripAmbientProductionCredentials', () => {
  it('blanks every guarded variable that names a remote host, by default', () => {
    const env = remoteEnv();
    const log = vi.fn();
    const result = stripAmbientProductionCredentials(env, log);
    expect(result.removed.sort()).toEqual([...GUARDED_DATABASE_VARS].sort());
    for (const key of GUARDED_DATABASE_VARS) expect(env[key]).toBe('');
  });

  it('blanks to an empty string, not undefined, so `X || Y || fallback` chains still fall through safely', () => {
    const env = remoteEnv();
    stripAmbientProductionCredentials(env, () => undefined);
    // Falsy (so `||` chains fall through)...
    expect(env.DATABASE_URL || 'fallback').toBe('fallback');
    // ...but still present (so a later naive dotenv.config() call does not refill it — see the next test).
    expect(Object.prototype.hasOwnProperty.call(env, 'DATABASE_URL')).toBe(true);
  });

  it('a later dotenv.config() call on the same .env file cannot reintroduce a blanked variable (the real bug this review found in services/ai/invoiceExtractor.ts)', () => {
    const scratchDir = fileURLToPath(new URL('.', import.meta.url));
    const envFile = join(scratchDir, `.fixture-reintroduction-${process.pid}.env`);
    try {
      writeFileSync(envFile, 'DATABASE_URL=postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway\n');
      const env: Record<string, string> = {};
      dotenv.config({ path: envFile, processEnv: env }); // first load, as env.ts would do
      stripAmbientProductionCredentials(env, () => undefined); // the guard runs
      expect(env.DATABASE_URL).toBe('');
      dotenv.config({ path: envFile, processEnv: env }); // a second, later load — e.g. invoiceExtractor.ts
      expect(env.DATABASE_URL).toBe(''); // must still be blanked, not reintroduced from the file
    } finally {
      rmSync(envFile, { force: true });
    }
  });

  it('logs the variable names removed, but never a credential value', () => {
    const env = remoteEnv();
    const log = vi.fn();
    stripAmbientProductionCredentials(env, log);
    expect(log).toHaveBeenCalledTimes(1);
    const message = log.mock.calls[0]![0] as string;
    expect(message).toContain('DATABASE_ADMIN_URL');
    expect(message).not.toContain('secret');
    expect(message).not.toContain('caboose');
  });

  it('never throws, and leaves a local URL untouched', () => {
    const env: NodeJS.ProcessEnv = { DATABASE_URL: 'postgresql://hamzaakcit@127.0.0.1:5432/messign' };
    const result = stripAmbientProductionCredentials(env, () => undefined);
    expect(result.removed).toEqual([]);
    expect(env.DATABASE_URL).toBe('postgresql://hamzaakcit@127.0.0.1:5432/messign');
  });

  it('does nothing on a real Railway production deploy (NODE_ENV=production AND RAILWAY_ENVIRONMENT)', () => {
    const env: NodeJS.ProcessEnv = { ...remoteEnv(), NODE_ENV: 'production', RAILWAY_ENVIRONMENT: 'production' };
    const result = stripAmbientProductionCredentials(env, () => undefined);
    expect(result.removed).toEqual([]);
    expect(env.DATABASE_ADMIN_URL).not.toBe('');
  });

  it('still strips when NODE_ENV=production is set without RAILWAY_ENVIRONMENT — a local shell, not a real deploy', () => {
    const env: NodeJS.ProcessEnv = { ...remoteEnv(), NODE_ENV: 'production' };
    const result = stripAmbientProductionCredentials(env, () => undefined);
    expect(result.removed.length).toBeGreaterThan(0);
    expect(env.DATABASE_ADMIN_URL).toBe('');
  });

  it('does nothing when the operator explicitly opted in for this one invocation', () => {
    const env: NodeJS.ProcessEnv = { ...remoteEnv(), MESSIGN_ALLOW_PRODUCTION_CREDENTIALS: '1' };
    const result = stripAmbientProductionCredentials(env, () => undefined);
    expect(result.removed).toEqual([]);
    expect(env.DATABASE_ADMIN_URL).not.toBe('');
  });
});

describe('server/.env.example never contains a live value for the two most sensitive variables', () => {
  it('DATABASE_MIGRATE_PRODUCTION_URL and MESSIGN_ALLOW_PRODUCTION_CREDENTIALS are discussed, never assigned', () => {
    const exampleEnvPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '.env.example');
    const text = readFileSync(exampleEnvPath, 'utf-8');
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.startsWith('#')) continue; // prose explaining the variable is fine
      expect(trimmed).not.toMatch(/^DATABASE_MIGRATE_PRODUCTION_URL=/);
      expect(trimmed).not.toMatch(/^MESSIGN_ALLOW_PRODUCTION_CREDENTIALS=/);
    }
  });
});
