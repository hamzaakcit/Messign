import { describe, expect, it, vi } from 'vitest';
import { GUARDED_DATABASE_VARS, REMOTE_HOST, stripAmbientProductionCredentials } from '../../db/prodCredentialGuard.js';

const remoteEnv = (): NodeJS.ProcessEnv => ({
  DATABASE_URL: 'postgresql://postgres:secret@postgres.railway.internal:5432/railway',
  DATABASE_ADMIN_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
  DATABASE_PUBLIC_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway?sslmode=require',
  DATABASE_MIGRATE_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
  ENGAGE_DATABASE_URL: 'postgresql://messign_engage:secret@caboose.proxy.rlwy.net:40126/railway',
  PGBOUNCER_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:6432/railway',
  RESTORE_CHECK_DATABASE_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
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

describe('stripAmbientProductionCredentials', () => {
  it('removes every guarded variable that names a remote host, by default', () => {
    const env = remoteEnv();
    const log = vi.fn();
    const result = stripAmbientProductionCredentials(env, log);
    expect(result.removed.sort()).toEqual([...GUARDED_DATABASE_VARS].sort());
    for (const key of GUARDED_DATABASE_VARS) expect(env[key]).toBeUndefined();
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

  it('does nothing in a real production process', () => {
    const env: NodeJS.ProcessEnv = { ...remoteEnv(), NODE_ENV: 'production' };
    const result = stripAmbientProductionCredentials(env, () => undefined);
    expect(result.removed).toEqual([]);
    expect(env.DATABASE_ADMIN_URL).toBeDefined();
  });

  it('does nothing when the operator explicitly opted in for this one invocation', () => {
    const env: NodeJS.ProcessEnv = { ...remoteEnv(), MESSIGN_ALLOW_PRODUCTION_CREDENTIALS: '1' };
    const result = stripAmbientProductionCredentials(env, () => undefined);
    expect(result.removed).toEqual([]);
    expect(env.DATABASE_ADMIN_URL).toBeDefined();
  });
});
