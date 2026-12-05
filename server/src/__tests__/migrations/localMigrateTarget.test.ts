import { describe, expect, it } from 'vitest';
import { formatLocalMigrateTarget, verifyLocalMigrateTarget } from '../../migrations/runner.js';

const loopback = async () => ['127.0.0.1'];
const localEnv = {
  MESSIGN_MIGRATE_LOCAL: '1',
  MESSIGN_MIGRATE_LOCAL_DATABASE: 'engage_scratch',
  DATABASE_MIGRATE_URL: 'postgresql://hamzaakcit@127.0.0.1:5432/engage_scratch',
  DATABASE_ADMIN_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
  DATABASE_PUBLIC_URL: 'postgresql://postgres:secret@caboose.proxy.rlwy.net:40126/railway',
  DATABASE_URL: 'postgresql://postgres:secret@postgres.railway.internal:5432/railway',
};

describe('local migration target', () => {
  it('accepts a loopback database and does not echo the other URLs', async () => {
    const target = await verifyLocalMigrateTarget(localEnv, loopback);
    expect(target).toMatchObject({ host: '127.0.0.1', port: 5432, database: 'engage_scratch', user: 'hamzaakcit' });
    expect(formatLocalMigrateTarget(target)).toBe(
      'host=127.0.0.1 resolved=127.0.0.1 port=5432 database=engage_scratch user=hamzaakcit source=DATABASE_MIGRATE_URL',
    );
    expect(formatLocalMigrateTarget(target)).not.toContain('secret');
    expect(formatLocalMigrateTarget(target)).not.toContain('rlwy');
  });

  it('refuses to run unless local mode is explicit, even when a local URL is present', async () => {
    await expect(verifyLocalMigrateTarget({ ...localEnv, MESSIGN_MIGRATE_LOCAL: undefined }, loopback)).rejects.toThrow(/does not fall back/);
  });

  it('does not fall back when the local URL is missing', async () => {
    const env = { ...localEnv, DATABASE_MIGRATE_URL: undefined };
    await expect(verifyLocalMigrateTarget(env, loopback)).rejects.toThrow(/DATABASE_ADMIN_URL, DATABASE_PUBLIC_URL, and DATABASE_URL are not used/);
  });

  it('refuses a production host, a name mismatch, and a hostname that is not loopback', async () => {
    await expect(verifyLocalMigrateTarget({
      ...localEnv,
      DATABASE_MIGRATE_URL: 'postgresql://postgres@caboose.proxy.rlwy.net:40126/engage_scratch',
    }, loopback)).rejects.toThrow(/remote host/);
    await expect(verifyLocalMigrateTarget({
      ...localEnv,
      DATABASE_MIGRATE_URL: 'postgresql://hamzaakcit@127.0.0.1:5432/messign',
    }, loopback)).rejects.toThrow(/expected "engage_scratch"/);
    await expect(verifyLocalMigrateTarget(localEnv, async () => ['8.8.8.8'])).rejects.toThrow(/loopback/);
    await expect(verifyLocalMigrateTarget({
      ...localEnv,
      DATABASE_MIGRATE_URL: 'postgresql://hamzaakcit@localhost:5432/engage_scratch',
    }, async () => { throw new Error('dns'); })).rejects.toThrow(/Could not resolve/);
  });

  it('refuses when production or check mode is also selected (conflicting configuration)', async () => {
    await expect(verifyLocalMigrateTarget({ ...localEnv, MESSIGN_MIGRATE_PRODUCTION: '1' }, loopback)).rejects.toThrow(/Conflicting migration mode/);
    await expect(verifyLocalMigrateTarget({ ...localEnv, MESSIGN_MIGRATE_CHECK: '1' }, loopback)).rejects.toThrow(/Conflicting migration mode/);
  });
});
