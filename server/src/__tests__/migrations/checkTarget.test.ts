import { describe, expect, it } from 'vitest';
import { resolveCheckTarget } from '../../migrations/runner.js';

describe('db:migrate:check', () => {
  it('requires --target local or --target production', async () => {
    await expect(resolveCheckTarget({}, undefined)).rejects.toThrow(/--target local or --target production/);
  });

  it('never connects — local target: reports what db:migrate:local would do, loopback only', async () => {
    const env = { MESSIGN_MIGRATE_LOCAL_DATABASE: 'engage_scratch', DATABASE_MIGRATE_URL: 'postgresql://hamzaakcit@127.0.0.1:5432/engage_scratch' };
    const result = await resolveCheckTarget(env, 'local', async () => ['127.0.0.1']);
    expect(result.ok).toBe(true);
    expect(result.summary).toContain('host=127.0.0.1');
    expect(result.summary).toContain('database=engage_scratch');
  });

  it('local target: reports why db:migrate:local would abort, without throwing itself', async () => {
    const result = await resolveCheckTarget({}, 'local', async () => ['127.0.0.1']);
    expect(result.ok).toBe(false);
    expect(result.summary).toContain('would abort');
  });

  it('local target: reports a remote host as an abort, never as a valid target', async () => {
    const env = { MESSIGN_MIGRATE_LOCAL_DATABASE: 'railway', DATABASE_MIGRATE_URL: 'postgresql://postgres@caboose.proxy.rlwy.net:40126/railway' };
    const result = await resolveCheckTarget(env, 'local', async () => ['8.8.8.8']);
    expect(result.ok).toBe(false);
    expect(result.summary).toMatch(/would abort/);
  });

  it('production target: parses and displays without connecting, and never echoes the password', async () => {
    const env = { DATABASE_MIGRATE_PRODUCTION_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway' };
    const result = await resolveCheckTarget(env, 'production');
    expect(result.ok).toBe(true);
    expect(result.summary).toContain('host=caboose.proxy.rlwy.net');
    expect(result.summary).toContain('database=railway');
    expect(result.summary).not.toContain('secret');
  });

  it('production target: reports missing configuration as an abort', async () => {
    const result = await resolveCheckTarget({}, 'production');
    expect(result.ok).toBe(false);
    expect(result.summary).toContain('DATABASE_MIGRATE_PRODUCTION_URL is not set');
  });
});
