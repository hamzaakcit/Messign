/**
 * Tenant-admin visitor list, detail, and revoke. Issuance is on only so a
 * fixture visitor can be created. The public route is not changed.
 * ENGAGE_TEST_ADMIN_URL=postgresql://postgres@127.0.0.1:5432/engage_visitor_c npx vitest run src/__tests__/engage/engageVisitorAdmin.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { withEngageTenant } from '../../engage/db.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { cleanVisitorOrganization, runVisitorRetention, visitorRetentionDeps } from '../../engage/website/visitorRetention.js';
import { visitorIssuanceEnabled } from '../../engage/website/visitors.js';
import { visitorKeysetSql, visitorOrderSql, type VisitorCursor } from '../../engage/website/visitorAdmin.js';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

const SECRET_KEYS = [
  'visitorToken', 'visitor_hash', 'visitorHash', 'tokenPrefix', 'token_prefix',
  'creationId', 'creation_id', 'recovery_ciphertext', 'recoveryCiphertext',
  'recovery_key_id', 'recoveryKeyId', 'ciphertext', 'keyId',
];

describe.skipIf(!adminUrl)('visitor administration (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;

  interface Tn { org: string; userId: string; admin: string; member: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Adm ${u()}`);
    const org = t.organization.id;
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status)
       VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`],
    );
    return { org, userId: t.admin.userId, admin: token(t.admin.authUserId, org), member: token(member, org) };
  }

  async function secondAdmin(t: Tn): Promise<{ token: string; userId: string }> {
    const authUserId = `admin2-${u()}`;
    const inserted = await f.admin.query<{ id: string }>(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status)
       VALUES ($1, $1, $2, $3, 'Second', 'admin', 'active') RETURNING id`,
      [t.org, authUserId, `${authUserId}@example.com`],
    );
    return { token: token(authUserId, t.org), userId: inserted.rows[0]!.id };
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

  async function postVisitor(origin: string, siteKey: string, body: unknown) {
    const r = await fetch(`${app.baseUrl}/website/v1/visitors`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, 'x-site-key': siteKey },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json, text };
  }

  async function createVisitor(t: Tn, shop: { origin: string; siteKey: string }) {
    const creationId = randomUUID();
    const created = await postVisitor(shop.origin, shop.siteKey, { creationId });
    expect(created.status).toBe(201);
    const row = (await f.admin.query<{ id: string; expires_at: Date }>(
      `SELECT id, expires_at FROM engage.website_visitors WHERE organization_id = $1 AND creation_id = $2`,
      [t.org, creationId],
    )).rows[0]!;
    return { id: row.id, creationId, token: String(created.json.visitorToken), expiresAt: row.expires_at };
  }

  function assertNoSecrets(body: unknown): void {
    const names: string[] = [];
    const walk = (value: unknown): void => {
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
        names.push(key);
        walk(child);
      }
    };
    walk(body);
    for (const key of SECRET_KEYS) expect(names).not.toContain(key);
    expect(JSON.stringify(body)).not.toMatch(/mvi_[A-Za-z0-9_-]{20,}/);
    expect(JSON.stringify(body)).not.toMatch(/[0-9a-f]{64}/);
  }

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
    app = await startEngageApp();
  }, 120_000);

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

  it('hides the list, the detail, and revoke from a member', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitor = await createVisitor(t, shop);
    for (const path of [`/website/visitors`, `/website/visitors/${visitor.id}`, `/website/visitors/${visitor.id}/revoke`]) {
      const method = path.endsWith('/revoke') ? 'POST' : 'GET';
      const res = await app.http(path, { token: t.member, method, body: method === 'POST' ? {} : undefined });
      expect(res.status).toBe(403);
      expect(res.json).toEqual({ error: 'Admin role required' });
    }
  });

  it('returns 404 for another tenant and an empty page for a foreign installation', async () => {
    const a = await tenant();
    const b = await tenant();
    const shopA = await install(a);
    const shopB = await install(b);
    const visitor = await createVisitor(a, shopA);
    const detail = await app.http(`/website/visitors/${visitor.id}`, { token: b.admin, method: 'GET' });
    const revoked = await app.http(`/website/visitors/${visitor.id}/revoke`, { token: b.admin, body: {} });
    expect(detail.status).toBe(404);
    expect(revoked.status).toBe(404);
    expect(detail.json).toEqual({ error: 'Visitor not found', code: 'not_found' });
    expect(revoked.json).toEqual(detail.json);
    const foreign = await app.http(`/website/visitors?installationId=${shopB.id}`, { token: a.admin, method: 'GET' });
    const unknown = await app.http(`/website/visitors?installationId=${randomUUID()}`, { token: a.admin, method: 'GET' });
    expect(foreign.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(foreign.json).toEqual({ visitors: [], nextCursor: null });
    expect(unknown.json).toEqual(foreign.json);
    expect(JSON.stringify(foreign.json)).not.toContain(shopB.id);
    const own = await app.http(`/website/visitors?installationId=${shopA.id}&organizationId=${b.org}`, { token: a.admin, method: 'GET' });
    expect(own.status).toBe(200);
    expect((own.json.visitors as { id: string }[]).map((row) => row.id)).toEqual([visitor.id]);
  });

  it('rejects a token-shaped search and does not look a creation id up as a visitor', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitor = await createVisitor(t, shop);
    const tokenSearch = await app.http(`/website/visitors?q=${encodeURIComponent(visitor.token)}`, { token: t.admin, method: 'GET' });
    expect(tokenSearch.status).toBe(400);
    expect(tokenSearch.json.code).toBe('invalid');
    const junk = await app.http('/website/visitors?q=not-a-uuid', { token: t.admin, method: 'GET' });
    expect(junk.status).toBe(400);
    const byCreation = await app.http(`/website/visitors?q=${visitor.creationId}`, { token: t.admin, method: 'GET' });
    expect(byCreation.status).toBe(200);
    expect(byCreation.json.visitors).toEqual([]);
    const byId = await app.http(`/website/visitors?q=${visitor.id}`, { token: t.admin, method: 'GET' });
    expect((byId.json.visitors as { id: string }[])[0]?.id).toBe(visitor.id);
    assertNoSecrets(byId.json);
  });

  it('returns lifecycle fields and no credentials', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitor = await createVisitor(t, shop);
    const detail = await app.http(`/website/visitors/${visitor.id}`, { token: t.admin, method: 'GET' });
    expect(detail.status).toBe(200);
    expect(detail.json).toMatchObject({
      id: visitor.id,
      installationId: shop.id,
      origin: shop.origin,
      label: 'Shop',
      environment: 'production',
      status: 'active',
      recoveryState: 'open',
      revokedAt: null,
      revokedBy: null,
    });
    expect(detail.json).not.toHaveProperty('creationId');
    expect(detail.json).not.toHaveProperty('tokenPrefix');
    assertNoSecrets(detail.json);
    const stale = await app.http('/website/visitors?environment=staging', { token: t.admin, method: 'GET' });
    expect(stale.json.visitors).toEqual([]);
    const active = await app.http('/website/visitors?status=active', { token: t.admin, method: 'GET' });
    expect((active.json.visitors as { id: string }[]).some((row) => row.id === visitor.id)).toBe(true);
  });

  it('revokes once, keeps the first actor, and makes the token unknown', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitor = await createVisitor(t, shop);
    const before = (await f.admin.query<{ expires_at: Date }>(
      `SELECT expires_at FROM engage.website_visitors WHERE id = $1`, [visitor.id])).rows[0]!.expires_at;
    const first = await app.http(`/website/visitors/${visitor.id}/revoke`, { token: t.admin, body: {} });
    expect(first.status).toBe(200);
    expect(first.json).toMatchObject({ id: visitor.id, status: 'revoked', alreadyRevoked: false, revokedBy: t.userId });
    assertNoSecrets(first.json);
    const again = await app.http(`/website/visitors/${visitor.id}/revoke`, { token: t.admin, body: {} });
    expect(again.json).toMatchObject({
      alreadyRevoked: true,
      revokedAt: first.json.revokedAt,
      revokedBy: t.userId,
    });
    const row = (await f.admin.query<{ revoked_at: Date; revoked_by: string; expires_at: Date; n: number }>(
      `SELECT revoked_at, revoked_by, expires_at, (SELECT count(*)::int FROM engage.website_visitors WHERE id = $1) AS n
         FROM engage.website_visitors WHERE id = $1`, [visitor.id])).rows[0]!;
    expect(row.n).toBe(1);
    expect(row.revoked_by).toBe(t.userId);
    expect(row.revoked_at.toISOString()).toBe(first.json.revokedAt);
    expect(row.expires_at.toISOString()).toBe(before.toISOString());
    const validated = await postVisitor(shop.origin, shop.siteKey, { visitorToken: visitor.token });
    expect(validated.status).toBe(403);
    expect(validated.json.code).toBe('visitor_unknown');
    const listed = await app.http('/website/visitors?status=revoked', { token: t.admin, method: 'GET' });
    expect((listed.json.visitors as { id: string; status: string }[]).find((item) => item.id === visitor.id)?.status).toBe('revoked');
  });

  it('keeps the first writer when two revokes run together', async () => {
    const t = await tenant();
    const other = await secondAdmin(t);
    const shop = await install(t);
    const visitor = await createVisitor(t, shop);
    const [left, right] = await Promise.all([
      app.http(`/website/visitors/${visitor.id}/revoke`, { token: t.admin, body: {} }),
      app.http(`/website/visitors/${visitor.id}/revoke`, { token: other.token, body: {} }),
    ]);
    expect(left.status).toBe(200);
    expect(right.status).toBe(200);
    expect(left.json.revokedAt).toBe(right.json.revokedAt);
    expect(left.json.revokedBy).toBe(right.json.revokedBy);
    const flags = [left.json.alreadyRevoked, right.json.alreadyRevoked].sort();
    expect(flags).toEqual([false, true]);
    const winner = left.json.alreadyRevoked ? other.userId : t.userId;
    expect(left.json.revokedBy).toBe(winner);
    const row = (await f.admin.query<{ revoked_by: string; revoked_at: Date }>(
      `SELECT revoked_by, revoked_at FROM engage.website_visitors WHERE id = $1`, [visitor.id])).rows[0]!;
    expect(row.revoked_by).toBe(winner);
    expect(row.revoked_at.toISOString()).toBe(left.json.revokedAt);
  });

  it('still invalidates a token when validation holds the row until revoke can commit', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitor = await createVisitor(t, shop);
    let locked!: () => void;
    const lockedP = new Promise<void>((resolve) => { locked = resolve; });
    let release!: () => void;
    const releaseP = new Promise<void>((resolve) => { release = resolve; });
    const holding = withEngageTenant(t.org, async (c) => {
      await c.query(
        `SELECT id FROM engage.website_visitors
          WHERE organization_id = $1 AND id = $2::uuid AND revoked_at IS NULL
          FOR UPDATE`,
        [t.org, visitor.id],
      );
      await c.query(
        `UPDATE engage.website_visitors
            SET last_seen_at = now()
          WHERE organization_id = $1 AND id = $2::uuid AND revoked_at IS NULL`,
        [t.org, visitor.id],
      );
      locked();
      await releaseP;
    });
    await lockedP;
    const revokeP = app.http(`/website/visitors/${visitor.id}/revoke`, { token: t.admin, body: {} });
    await new Promise((resolve) => { setTimeout(resolve, 150); });
    release();
    const [revoked] = await Promise.all([revokeP, holding]);
    expect(revoked.status).toBe(200);
    expect(revoked.json.alreadyRevoked).toBe(false);
    const validated = await postVisitor(shop.origin, shop.siteKey, { visitorToken: visitor.token });
    expect(validated.status).toBe(403);
    expect(validated.json.code).toBe('visitor_unknown');
  });

  it('pages created_at without duplicates, including equal timestamps', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitors = [];
    for (let n = 0; n < 3; n += 1) visitors.push(await createVisitor(t, shop));
    const same = '2026-06-01T00:00:00.000Z';
    // Still valid, whatever today is: the clean-up that other files run deletes what ended more than 30 days ago.
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET created_at = $2, first_seen_at = $2, expires_at = now() + interval '30 days'
        WHERE id = $1`, [visitors[0]!.id, same]);
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET created_at = $2, first_seen_at = $2, expires_at = now() + interval '30 days'
        WHERE id = $1`, [visitors[1]!.id, same]);
    await f.admin.query(
      `UPDATE engage.website_visitors
          SET created_at = '2026-05-01T00:00:00.000Z', first_seen_at = '2026-05-01T00:00:00.000Z',
              expires_at = now() + interval '30 days'
        WHERE id = $1`, [visitors[2]!.id]);
    const expected = (await f.admin.query<{ id: string }>(
      `SELECT id::text AS id FROM engage.website_visitors
        WHERE organization_id = $1
        ORDER BY created_at DESC NULLS LAST, id DESC`,
      [t.org],
    )).rows.map((row) => row.id);
    const seen: string[] = [];
    let cursor = '';
    for (let page = 0; page < 5; page += 1) {
      const path = `/website/visitors?limit=1&sort=created_at${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const res = await app.http(path, { token: t.admin, method: 'GET' });
      expect(res.status).toBe(200);
      const rows = res.json.visitors as { id: string }[];
      seen.push(...rows.map((row) => row.id));
      cursor = typeof res.json.nextCursor === 'string' ? res.json.nextCursor : '';
      if (!cursor) break;
    }
    expect(seen).toEqual(expected);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('pages null last_seen values after every timestamp, with no missing row', async () => {
    const rows = [
      { id: '00000000-0000-4000-8000-000000000003', seen: '2026-03-01T00:00:00.000Z' },
      { id: '00000000-0000-4000-8000-000000000004', seen: '2026-03-01T00:00:00.000Z' },
      { id: '00000000-0000-4000-8000-000000000002', seen: '2026-01-01T00:00:00.000Z' },
      { id: '00000000-0000-4000-8000-000000000006', seen: null },
      { id: '00000000-0000-4000-8000-000000000005', seen: null },
    ];
    const params: unknown[] = [];
    const values = rows.map((row) => {
      params.push(row.id, row.seen);
      return `($${params.length - 1}::uuid, $${params.length}::timestamptz)`;
    }).join(', ');
    const full = await f.admin.query<{ id: string; last_seen_at: Date | null }>(
      `SELECT v.id::text AS id, v.last_seen_at
         FROM (VALUES ${values}) AS v(id, last_seen_at)
        ORDER BY ${visitorOrderSql('last_seen')}`,
      params,
    );
    const expected = full.rows.map((row) => row.id);
    const seen: string[] = [];
    let cursor: VisitorCursor | null = null;
    for (let page = 0; page < 8; page += 1) {
      const pageParams = [...params];
      let where = 'TRUE';
      if (cursor) {
        pageParams.push(cursor.value, cursor.id);
        where = visitorKeysetSql('last_seen', `$${pageParams.length - 1}`, `$${pageParams.length}`);
      }
      const result = await f.admin.query<{ id: string; last_seen_at: Date | null }>(
        `SELECT v.id::text AS id, v.last_seen_at
           FROM (VALUES ${values}) AS v(id, last_seen_at)
          WHERE ${where}
          ORDER BY ${visitorOrderSql('last_seen')}
          LIMIT 1`,
        pageParams,
      );
      const row = result.rows[0];
      if (!row) break;
      seen.push(row.id);
      cursor = { sort: 'last_seen', value: row.last_seen_at ? row.last_seen_at.toISOString() : null, id: row.id };
    }
    expect(seen).toEqual(expected);
    expect(new Set(seen).size).toBe(rows.length);
    const lastReal = full.rows.filter((row) => row.last_seen_at).at(-1)!;
    const boundary = [...params, lastReal.last_seen_at, lastReal.id];
    const afterReal = await f.admin.query<{ id: string; last_seen_at: Date | null }>(
      `SELECT v.id::text AS id, v.last_seen_at
         FROM (VALUES ${values}) AS v(id, last_seen_at)
        WHERE ${visitorKeysetSql('last_seen', `$${boundary.length - 1}`, `$${boundary.length}`)}
        ORDER BY ${visitorOrderSql('last_seen')}
        LIMIT 1`,
      boundary,
    );
    expect(afterReal.rows[0]!.last_seen_at).toBeNull();
    const bad = await app.http('/website/visitors?cursor=not-a-cursor', { token: (await tenant()).admin, method: 'GET' });
    expect(bad.status).toBe(400);
    expect(bad.json.code).toBe('invalid');
  });

  it('deletes a revoked visitor only after the retention window', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitor = await createVisitor(t, shop);
    expect((await app.http(`/website/visitors/${visitor.id}/revoke`, { token: t.admin, body: {} })).status).toBe(200);
    const still = await f.admin.query(`SELECT 1 FROM engage.website_visitors WHERE id = $1`, [visitor.id]);
    expect(still.rowCount).toBe(1);
    await f.admin.query(`UPDATE engage.website_visitors SET revoked_at = now() - interval '31 days' WHERE id = $1`, [visitor.id]);
    await runVisitorRetention();
    const gone = await f.admin.query(`SELECT 1 FROM engage.website_visitors WHERE id = $1`, [visitor.id]);
    expect(gone.rowCount).toBe(0);
  });

  it('leaves visitor issuance off when the flag is unset', async () => {
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    expect(visitorIssuanceEnabled()).toBe(false);
    const t = await tenant();
    const shop = await install(t);
    const before = Number((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1`, [t.org])).rows[0].n);
    const res = await postVisitor(shop.origin, shop.siteKey, { creationId: randomUUID() });
    expect(res.status).toBe(403);
    expect(res.json.code).toBe('issuance_disabled');
    const after = Number((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1`, [t.org])).rows[0].n);
    expect(after).toBe(before);
  });
});
