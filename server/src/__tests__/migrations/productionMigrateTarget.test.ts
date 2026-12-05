import { describe, expect, it } from 'vitest';
import { formatProductionMigrateTarget, verifyProductionMigrateTarget } from '../../migrations/runner.js';

const baseEnv = {
  DATABASE_MIGRATE_PRODUCTION_URL: 'postgresql://postgres@caboose.proxy.rlwy.net:40126/railway',
};
const okOpts = () => ({
  env: { ...baseEnv },
  confirmDatabase: 'railway',
  isInteractive: true,
  readConfirmationPhrase: async () => 'migrate railway to production',
  checkIdentity: async () => 'railway',
});

describe('production migration target', () => {
  it('accepts a target where the URL, the typed confirmation, the phrase, and the live identity all agree', async () => {
    const target = await verifyProductionMigrateTarget(okOpts());
    expect(target).toMatchObject({ host: 'caboose.proxy.rlwy.net', database: 'railway', user: 'postgres' });
    expect(formatProductionMigrateTarget(target)).toBe('host=caboose.proxy.rlwy.net database=railway user=postgres source=DATABASE_MIGRATE_PRODUCTION_URL');
    expect(formatProductionMigrateTarget(target)).not.toContain('postgres@');
  });

  it('refuses without a dedicated production URL — it does not read any other variable', async () => {
    await expect(verifyProductionMigrateTarget({ ...okOpts(), env: {} })).rejects.toThrow(/DATABASE_MIGRATE_PRODUCTION_URL is required/);
  });

  it('refuses without a typed --confirm-database argument', async () => {
    await expect(verifyProductionMigrateTarget({ ...okOpts(), confirmDatabase: undefined })).rejects.toThrow(/--confirm-database/);
  });

  it('refuses when --confirm-database does not match the URL', async () => {
    await expect(verifyProductionMigrateTarget({ ...okOpts(), confirmDatabase: 'wrong_db' })).rejects.toThrow(/does not match the database named/);
  });

  it('refuses outside a real interactive terminal, even with a correct confirm-database', async () => {
    await expect(verifyProductionMigrateTarget({ ...okOpts(), isInteractive: false })).rejects.toThrow(/real interactive terminal/);
  });

  it('refuses when the typed confirmation phrase does not match exactly', async () => {
    await expect(verifyProductionMigrateTarget({ ...okOpts(), readConfirmationPhrase: async () => 'yes' })).rejects.toThrow(/Confirmation phrase did not match/);
  });

  it('refuses when the server identity does not match after connecting — never trusts the URL string alone', async () => {
    await expect(verifyProductionMigrateTarget({ ...okOpts(), checkIdentity: async () => 'some_other_db' })).rejects.toThrow(/current_database\(\) = "some_other_db"/);
  });

  it('refuses when local mode is also selected (conflicting configuration)', async () => {
    await expect(
      verifyProductionMigrateTarget({ ...okOpts(), env: { ...baseEnv, MESSIGN_MIGRATE_LOCAL: '1' } }),
    ).rejects.toThrow(/Conflicting migration mode/);
  });

  it('refuses when check mode is also selected (conflicting configuration)', async () => {
    await expect(
      verifyProductionMigrateTarget({ ...okOpts(), env: { ...baseEnv, MESSIGN_MIGRATE_CHECK: '1' } }),
    ).rejects.toThrow(/Conflicting migration mode/);
  });

  it('never calls readConfirmationPhrase or checkIdentity before the cheaper checks pass', async () => {
    let phraseCalled = false;
    let identityCalled = false;
    await expect(
      verifyProductionMigrateTarget({
        ...okOpts(),
        confirmDatabase: 'wrong_db',
        readConfirmationPhrase: async () => { phraseCalled = true; return 'migrate wrong_db to production'; },
        checkIdentity: async () => { identityCalled = true; return 'railway'; },
      }),
    ).rejects.toThrow();
    expect(phraseCalled).toBe(false);
    expect(identityCalled).toBe(false);
  });
});
