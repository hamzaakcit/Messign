/**
 * `npm run engage:api-key` (WP-41): the real script in its own process, on real Postgres, against the real HTTP stack.
 * Acceptance: create prints a working key once and stores only its hash; list shows no key; a revoked key is refused; another
 * tenant's key is neither listed nor revocable; the audit log names the script.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5499/scratch npx vitest run src/__tests__/engage/engageApiKeyScript.integration.test.ts
 */
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, type TestApp } from './helpers/httpApp.js';

const SERVER_DIR = fileURLToPath(new URL('../../../', import.meta.url));
const KEY_RE = /mke_[A-Za-z0-9_-]{8}_[A-Za-z0-9_-]{32,}/g;
const NOBODY = '00000000-0000-4000-8000-000000000000';

describe.skipIf(!adminUrl)('engage:api-key (real Postgres, real process)', () => {
  let f: TenancyFixture;
  let app: TestApp;

  const script = (...args: string[]) => new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    execFile(process.execPath, ['--import', 'tsx', 'src/scripts/engageApiKey.ts', ...args],
      { cwd: SERVER_DIR, env: { ...process.env, ENGAGE_DATABASE_URL: process.env.ENGAGE_DATABASE_URL } },
      (err, stdout, stderr) => resolve({ code: err ? Number(err.code ?? -1) : 0, stdout, stderr }));
  });
  async function create(org: string, ...more: string[]): Promise<{ id: string; key: string; stdout: string }> {
    const r = await script('create', '--org', org, '--name', 'Shop backend', ...more);
    expect(r.code, r.stderr).toBe(0);
    const keys = r.stdout.match(KEY_RE) ?? [];
    expect(keys).toHaveLength(1);
    expect(r.stderr).not.toMatch(KEY_RE);
    return { id: /id:\s+([0-9a-f-]{36})/.exec(r.stdout)![1]!, key: keys[0]!, stdout: r.stdout };
  }
  const audit = async (org: string, id: string) =>
    (await f.admin.query<{ actor: string; action: string; details: unknown }>(
      'SELECT actor, action, details FROM engage.audit_log WHERE organization_id = $1 AND subject_id = $2 ORDER BY seq', [org, id])).rows;

  beforeAll(async () => {
    f = await setupTenancyFixture();
    app = await startEngageApp();
  });
  afterAll(async () => {
    await app?.close();
    await f?.teardown();
  });

  it('create: the printed key works, and only its hash is stored', async () => {
    const org = f.A.organization.id;
    const { id, key } = await create(org);
    const me = await app.http('/key/me', { key });
    expect(me.status).toBe(200);
    expect(me.json).toEqual({ organizationId: org, keyId: id, scopes: ['ingest'] });
    const row = (await f.admin.query('SELECT * FROM engage.api_keys WHERE id = $1', [id])).rows[0];
    expect(row).toMatchObject({ organization_id: org, name: 'Shop backend', key_hash: f.keys.hashApiKey(key), created_by: null, revoked_at: null });
    expect(JSON.stringify(row)).not.toContain(key);
    const entries = await audit(org, id);
    expect(entries).toEqual([{ actor: 'operator:engage-api-key', action: 'api_key.created', details: { name: 'Shop backend', scopes: ['ingest'], key_prefix: row.key_prefix } }]);
  }, 60_000);

  it('list: name, prefix, scopes and dates, never the key or its hash', async () => {
    const org = f.A.organization.id;
    const { id, key } = await create(org, '--scope', 'ingest', '--scope', 'journeys:trigger');
    const r = await script('list', '--org', org);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain(id);
    expect(r.stdout).toContain(key.slice(0, 'mke_'.length + 8));
    expect(r.stdout).toMatch(/Shop backend {2}\(ingest, journeys:trigger\)/);
    expect(r.stdout).toMatch(/created \d{4}-\d\d-\d\d \d\d:\d\d UTC, last used never/);
    expect(r.stdout + r.stderr).not.toMatch(KEY_RE);
    expect(r.stdout + r.stderr).not.toContain(f.keys.hashApiKey(key));
  }, 60_000);

  it('revoke: the key is refused from the next request on, and a second revoke changes nothing', async () => {
    const org = f.A.organization.id;
    const { id, key } = await create(org);
    expect((await app.http('/key/me', { key })).status).toBe(200);
    const r = await script('revoke', '--org', org, '--id', id);
    expect([r.code, r.stdout]).toEqual([0, expect.stringContaining('revoked')]);
    expect((await app.http('/key/me', { key })).status).toBe(401);
    expect((await script('list', '--org', org)).stdout).toMatch(new RegExp(`${id}.*REVOKED`));
    const again = await script('revoke', '--org', org, '--id', id);
    expect([again.code, again.stdout]).toEqual([0, expect.stringContaining('already revoked')]);
    expect((await audit(org, id)).map((e) => [e.actor, e.action])).toEqual([
      ['operator:engage-api-key', 'api_key.created'], ['operator:engage-api-key', 'api_key.revoked']]);
  }, 90_000);

  it("another tenant's key is not listed and cannot be revoked", async () => {
    const { id, key } = await create(f.A.organization.id);
    const listed = await script('list', '--org', f.B.organization.id);
    expect([listed.code, listed.stdout.trim()]).toEqual([0, '[engage] 0 API keys']);
    const r = await script('revoke', '--org', f.B.organization.id, '--id', id);
    expect([r.code, r.stderr]).toEqual([1, expect.stringContaining('no API key with that id for this organization')]);
    expect((await app.http('/key/me', { key })).status).toBe(200);
  }, 60_000);

  it('an organization that is not an engage tenant is refused, for every action', async () => {
    for (const org of [NOBODY, f.platformOrgId]) {
      for (const args of [['create', '--name', 'x'], ['list'], ['revoke', '--id', NOBODY]]) {
        const r = await script(args[0]!, '--org', org, ...args.slice(1));
        expect([r.code, r.stdout, r.stderr]).toEqual([1, '', expect.stringContaining('no engage organization with that id')]);
      }
    }
    expect((await f.admin.query('SELECT 1 FROM engage.api_keys WHERE organization_id = ANY($1)', [[NOBODY, f.platformOrgId]])).rowCount).toBe(0);
  }, 90_000);

  it('bad arguments stop before the database, with exit code 2', async () => {
    const r = await script('revoke', '--org', f.A.organization.id);
    expect([r.code, r.stdout]).toEqual([2, '']);
    expect(r.stderr).toMatch(/--id/);
  }, 30_000);
});
