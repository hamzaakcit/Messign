/**
 * Website visitors on real Postgres. Issuance is enabled only inside this file.
 * ENGAGE_TEST_ADMIN_URL=postgresql://postgres@localhost:5433/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteVisitors.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { cleanVisitorOrganization, runVisitorRetention, visitorRetentionDeps } from '../../engage/website/visitorRetention.js';
import { withEngageScheduler, withEngageTenant } from '../../engage/db.js';

describe.skipIf(!adminUrl)('website visitors (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;

  interface Tn { org: string; userId: string; admin: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Vis ${u()}`);
    return { org: t.organization.id, userId: t.admin.userId, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn) {
    const origin = originFor();
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    const key = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    expect(key.status).toBe(201);
    return { origin, id, siteKey: String(key.json.siteKey) };
  }

  async function post(origin: string, siteKey: string | undefined, body: unknown) {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (origin) headers.origin = origin;
    if (siteKey) headers['x-site-key'] = siteKey;
    const r = await fetch(`${app.baseUrl}/website/v1/visitors`, { method: 'POST', headers, body: JSON.stringify(body) });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json, text };
  }

  async function counts(org: string) {
    const q = async (sql: string) => Number((await f.admin.query(sql, [org])).rows[0].n);
    return {
      visitors: await q(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1`),
      profiles: await q(`SELECT count(*)::int AS n FROM engage.profiles WHERE organization_id = $1`),
      consents: await q(`SELECT count(*)::int AS n FROM engage.consents WHERE organization_id = $1`),
      state: await q(`SELECT count(*)::int AS n FROM engage.consent_state WHERE organization_id = $1`),
      events: await q(`SELECT count(*)::int AS n FROM engage.events WHERE organization_id = $1`),
      quota: await q(`SELECT COALESCE(sum(visitor_count), 0)::int AS n FROM engage.website_quota_buckets WHERE organization_id = $1`),
    };
  }

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    f = await setupTenancyFixture();
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    for (const m of ['log', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
    app = await startEngageApp();
  }, 90_000);

  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    vi.restoreAllMocks();
    await app?.close();
    await f?.teardown();
  });

  beforeEach(() => {
    clearWebsiteLimits();
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    visitorRetentionDeps.cleanOrganization = cleanVisitorOrganization;
  });

  it('refuses a create while issuance is off and writes no visitor', async () => {
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    const t = await tenant();
    const shop = await install(t);
    const before = await counts(t.org);
    const res = await post(shop.origin, shop.siteKey, { creationId: randomUUID() });
    expect(res.status).toBe(403);
    expect(res.json.code).toBe('issuance_disabled');
    expect(await counts(t.org)).toEqual(before);
  });

  it('creates one visitor, recovers the same token, and does not touch profiles or consent', async () => {
    const t = await tenant();
    const shop = await install(t);
    const before = await counts(t.org);
    const creationId = randomUUID();
    const created = await post(shop.origin, shop.siteKey, { creationId });
    expect(created.status).toBe(201);
    const visitorToken = String(created.json.visitorToken);
    expect(visitorToken).toMatch(/^mvi_[A-Za-z0-9_-]{43}$/);
    expect(created.json).not.toHaveProperty('organizationId');
    const row = (await f.admin.query(
      `SELECT visitor_hash, token_prefix, recovery_key_id, recovery_ciphertext, expires_at, created_at
         FROM engage.website_visitors WHERE organization_id = $1`, [t.org])).rows[0];
    expect(row.visitor_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.visitor_hash).not.toBe(visitorToken);
    expect(Buffer.from(row.recovery_ciphertext).includes(Buffer.from(visitorToken))).toBe(false);
    expect(row.recovery_key_id).toBe('k1');
    expect(new Date(row.expires_at).getTime() - new Date(row.created_at).getTime()).toBeGreaterThan(179 * 86400_000);
    const again = await post(shop.origin, shop.siteKey, { creationId });
    expect(again.status).toBe(200);
    expect(again.json.visitorToken).toBe(visitorToken);
    const after = await counts(t.org);
    expect(after.visitors).toBe(before.visitors + 1);
    expect(after.quota).toBe(1);
    expect(after.profiles).toBe(before.profiles);
    expect(after.consents).toBe(before.consents);
    expect(after.state).toBe(before.state);
    expect(after.events).toBe(before.events);
    const validated = await post(shop.origin, shop.siteKey, { visitorToken });
    expect(validated.status).toBe(200);
    expect(validated.json).toEqual({ status: 'active', expiresAt: created.json.expiresAt });
    expect(validated.json).not.toHaveProperty('visitorToken');
    const wiped = (await f.admin.query(
      `SELECT recovery_ciphertext IS NULL AS gone FROM engage.website_visitors WHERE organization_id = $1`, [t.org])).rows[0];
    expect(wiped.gone).toBe(true);
    const spent = await post(shop.origin, shop.siteKey, { creationId });
    expect(spent.status).toBe(409);
    expect(spent.json.code).toBe('creation_unrecoverable');
    expect(after.visitors).toBe((await counts(t.org)).visitors);
  });

  it('returns creation_expired after the hour, clears the ciphertext, and does not mint on the same id', async () => {
    const t = await tenant();
    const shop = await install(t);
    const creationId = randomUUID();
    expect((await post(shop.origin, shop.siteKey, { creationId })).status).toBe(201);
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET created_at = now() - interval '2 hours', first_seen_at = now() - interval '2 hours',
              recovery_expires_at = now() - interval '1 minute'
        WHERE organization_id = $1`, [t.org]);
    const expired = await post(shop.origin, shop.siteKey, { creationId });
    expect(expired.status).toBe(409);
    expect(expired.json.code).toBe('creation_expired');
    expect(expired.json).not.toHaveProperty('visitorToken');
    const row = (await f.admin.query(
      `SELECT recovery_ciphertext IS NULL AS gone, count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1 GROUP BY recovery_ciphertext IS NULL`,
      [t.org])).rows[0];
    expect(row.gone).toBe(true);
    expect(row.n).toBe(1);
    const second = await post(shop.origin, shop.siteKey, { creationId });
    expect(second.json.code).toBe('creation_expired');
    expect((await counts(t.org)).visitors).toBe(1);
  });

  it('keeps the ciphertext when the key is missing and refuses a tampered blob without a second visitor', async () => {
    const t = await tenant();
    const shop = await install(t);
    const creationId = randomUUID();
    const created = await post(shop.origin, shop.siteKey, { creationId });
    const token = String(created.json.visitorToken);
    const other = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY = other;
    process.env.ENGAGE_MASTER_KEY_ID = 'k2';
    const missing = await post(shop.origin, shop.siteKey, { creationId });
    expect(missing.status).toBe(503);
    expect(missing.json.code).toBe('recovery_temporarily_unavailable');
    const kept = (await f.admin.query(
      `SELECT recovery_ciphertext IS NOT NULL AS kept FROM engage.website_visitors WHERE organization_id = $1`, [t.org])).rows[0];
    expect(kept.kept).toBe(true);
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    expect((await post(shop.origin, shop.siteKey, { creationId })).json.visitorToken).toBe(token);
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET recovery_ciphertext = set_byte(recovery_ciphertext, octet_length(recovery_ciphertext) - 1, get_byte(recovery_ciphertext, octet_length(recovery_ciphertext) - 1) # 255)
        WHERE organization_id = $1`, [t.org]);
    const bad = await post(shop.origin, shop.siteKey, { creationId });
    expect(bad.status).toBe(409);
    expect(bad.json.code).toBe('creation_unrecoverable');
    expect(JSON.stringify(bad.json)).not.toContain(token);
    expect(JSON.stringify(bad.json)).not.toMatch(/gcm|cipher|key/i);
    const still = (await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1`, [t.org])).rows[0];
    expect(still.n).toBe(1);
    const cipher = (await f.admin.query(
      `SELECT recovery_ciphertext IS NOT NULL AS kept FROM engage.website_visitors WHERE organization_id = $1`, [t.org])).rows[0];
    expect(cipher.kept).toBe(true);
  });

  it('does not open a ciphertext copied onto another visitor row', async () => {
    const t = await tenant();
    const shop = await install(t);
    const a = randomUUID();
    const b = randomUUID();
    expect((await post(shop.origin, shop.siteKey, { creationId: a })).status).toBe(201);
    expect((await post(shop.origin, shop.siteKey, { creationId: b })).status).toBe(201);
    await f.admin.query(
      `UPDATE engage.website_visitors AS v
          SET recovery_ciphertext = o.recovery_ciphertext, recovery_key_id = o.recovery_key_id
         FROM engage.website_visitors AS o
        WHERE v.organization_id = $1 AND o.organization_id = $1 AND v.creation_id = $2 AND o.creation_id = $3`,
      [t.org, a, b]);
    const moved = await post(shop.origin, shop.siteKey, { creationId: a });
    expect(moved.status).toBe(409);
    expect(moved.json.code).toBe('creation_unrecoverable');
    expect(moved.json).not.toHaveProperty('visitorToken');
  });

  it('collapses two concurrent creates with one creation id onto one row', async () => {
    const t = await tenant();
    const shop = await install(t);
    const creationId = randomUUID();
    const [first, second] = await Promise.all([
      post(shop.origin, shop.siteKey, { creationId }),
      post(shop.origin, shop.siteKey, { creationId }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect(first.json.visitorToken).toBe(second.json.visitorToken);
    expect((await counts(t.org)).visitors).toBe(1);
    expect((await counts(t.org)).quota).toBe(1);
  });

  it('hides a visitor from another tenant and another installation', async () => {
    const t = await tenant();
    const other = await tenant();
    const shop = await install(t);
    const elsewhere = await install(t);
    const creationId = randomUUID();
    const created = await post(shop.origin, shop.siteKey, { creationId });
    const visitorToken = String(created.json.visitorToken);
    const seen = await withEngageTenant(other.org, async (c) => {
      const r = await c.query(`SELECT id FROM engage.website_visitors`);
      return r.rowCount ?? 0;
    });
    expect(seen).toBe(0);
    const hidden = await withEngageScheduler(async (c) => (await c.query(`SELECT id FROM engage.website_visitors`)).rowCount ?? 0);
    expect(hidden).toBe(0);
    const wrong = await post(elsewhere.origin, elsewhere.siteKey, { visitorToken });
    expect(wrong.status).toBe(403);
    expect(wrong.json.code).toBe('visitor_unknown');
    expect((await post(shop.origin, 'msk_not_a_real_key', { creationId: randomUUID() })).status).toBe(401);
    expect((await post(shop.origin, shop.siteKey, {})).status).toBe(400);
    expect((await post(shop.origin, shop.siteKey, { creationId, organizationId: t.org })).status).toBe(400);
  });

  it('deletes expired recovery and aged rows, and a failed tenant retries cleanly', async () => {
    const t = await tenant();
    const other = await tenant();
    const shop = await install(t);
    const shopB = await install(other);
    const keepId = randomUUID();
    expect((await post(shop.origin, shop.siteKey, { creationId: randomUUID() })).status).toBe(201);
    expect((await post(shop.origin, shop.siteKey, { creationId: keepId })).status).toBe(201);
    expect((await post(shopB.origin, shopB.siteKey, { creationId: randomUUID() })).status).toBe(201);
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET created_at = now() - interval '2 hours', recovery_expires_at = now() - interval '1 minute'
        WHERE organization_id = $1 AND creation_id <> $2`, [t.org, keepId]);
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET revoked_at = now() - interval '31 days'
        WHERE organization_id = $1 AND creation_id = $2`, [t.org, keepId]);
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET expires_at = now() - interval '31 days', created_at = now() - interval '40 days',
              recovery_ciphertext = NULL, recovery_key_id = NULL, recovery_expires_at = NULL
        WHERE organization_id = $1`, [other.org]);
    const listed = await withEngageScheduler(async (c) => {
      const r = await c.query(`SELECT * FROM engage.visitor_retention_work(100)`);
      return { keys: r.rows.map((row) => Object.keys(row).sort()), orgs: r.rows.map((row) => String(row.organization_id)) };
    });
    for (const keys of listed.keys) expect(keys).toEqual(['organization_id']);
    expect(listed.orgs).toEqual(expect.arrayContaining([t.org, other.org]));

    const real = visitorRetentionDeps.cleanOrganization;
    visitorRetentionDeps.cleanOrganization = async (orgId) => {
      if (orgId === other.org) throw new Error('retention failed');
      return real(orgId);
    };
    await expect(runVisitorRetention()).rejects.toThrow(/1 organization/);
    const keptCipher = (await f.admin.query(
      `SELECT count(*)::int AS n FROM engage.website_visitors
        WHERE organization_id = $1 AND recovery_ciphertext IS NOT NULL`, [t.org])).rows[0].n;
    expect(keptCipher).toBe(0);
    expect((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1`, [other.org])).rows[0].n).toBe(1);

    visitorRetentionDeps.cleanOrganization = real;
    const second = await runVisitorRetention();
    expect(second.failed).toBe(0);
    expect((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1`, [other.org])).rows[0].n).toBe(0);
    expect((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1 AND revoked_at IS NOT NULL`, [t.org])).rows[0].n).toBe(0);
    const third = await runVisitorRetention();
    expect(third.organizations).toBe(0);
    expect(third.wiped + third.deletedExpired + third.deletedRevoked).toBe(0);
  });

  it('still validates an existing token after issuance is turned off', async () => {
    const t = await tenant();
    const shop = await install(t);
    const created = await post(shop.origin, shop.siteKey, { creationId: randomUUID() });
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    const validated = await post(shop.origin, shop.siteKey, { visitorToken: created.json.visitorToken });
    expect(validated.status).toBe(200);
    expect(validated.json.status).toBe('active');
    expect((await post(shop.origin, shop.siteKey, { creationId: randomUUID() })).json.code).toBe('issuance_disabled');
  });
});
