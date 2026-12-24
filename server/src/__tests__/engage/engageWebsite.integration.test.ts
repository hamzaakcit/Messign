/**
 * Website installation foundation on real Postgres and the real engage router.
 * ENGAGE_TEST_ADMIN_URL=postgresql://postgres@localhost:5433/engage_scratch npx vitest run src/__tests__/engage/engageWebsite.integration.test.ts
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cors from 'cors';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { appJsonParser } from '../../engage/jsonBodyParser.js';
import { mountHttpCors } from '../../config/httpCors.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { consumeResolveQuota, utcDay } from '../../engage/website/quota.js';
import { websiteResolveDeps } from '../../engage/website/resolve.js';
import { websiteVerifyDeps } from '../../engage/website/verification.js';
import { markVerificationExpired } from '../../engage/website/installations.js';

describe.skipIf(!adminUrl)('website installations (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let info: ReturnType<typeof vi.spyOn>;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;

  interface Tn { org: string; userId: string; admin: string; member: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Web ${u()}`);
    const org = t.organization.id;
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`]);
    return { org, userId: t.admin.userId, admin: token(t.admin.authUserId, org), member: token(member, org) };
  }

  async function create(t: Tn, origin = originFor(), environment = 'production') {
    return app.http('/website/installations', { token: t.admin, body: { origin, environment, label: 'Shop' } });
  }

  async function openWindow(org: string, id: string): Promise<void> {
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [org, id]);
  }

  async function publicCall(method: string, origin: string | undefined, key: string | undefined, body?: unknown) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (origin) headers.origin = origin;
    if (key) headers['x-site-key'] = key;
    const r = await fetch(`${app.baseUrl}/website/v1/resolve`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) : {}; } catch { /* not JSON */ }
    return { status: r.status, json, text, headers: r.headers };
  }

  let systemTxt: typeof websiteVerifyDeps.txt;
  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    f = await setupTenancyFixture();
    systemTxt = websiteVerifyDeps.txt;
    info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    for (const m of ['log', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
    app = await startEngageApp();
  }, 90_000);

  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    websiteVerifyDeps.fetchFile = undefined;
    websiteResolveDeps.markExpired = markVerificationExpired;
    vi.restoreAllMocks();
    await app?.close();
    await f?.teardown();
  });

  beforeEach(() => {
    clearWebsiteLimits();
    websiteVerifyDeps.fetchFile = undefined;
    websiteVerifyDeps.txt = systemTxt;
    websiteResolveDeps.markExpired = markVerificationExpired;
  });

  it('creates a pending test installation and refuses a second one, a member, another tenant and the platform org', async () => {
    const t = await tenant();
    const origin = originFor();
    const created = await create(t, origin);
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject({ origin, environment: 'production', mode: 'test', status: 'pending', verificationStatus: 'unverified' });
    expect(created.json).not.toHaveProperty('organizationId');
    expect((await create(t, origin)).status).toBe(409);
    expect((await app.http('/website/installations', { token: t.member, body: { origin: originFor(), environment: 'production' } })).status).toBe(403);
    const other = await tenant();
    expect((await app.http(`/website/installations/${created.json.id}`, { method: 'GET', token: other.admin })).status).toBe(404);
    const listed = await app.http('/website/installations', { method: 'GET', token: other.admin });
    expect(JSON.stringify(listed.json)).not.toContain(origin);
    const platform = token(f.platformUser, f.platformOrgId);
    expect((await app.http(`/admin/organizations/${f.platformOrgId}/website-installations`, { token: platform, body: { origin: originFor(), environment: 'production' } })).status).toBe(404);
    const boot = await app.http(`/admin/organizations/${t.org}/website-installations`, { token: platform, body: { origin: originFor(), environment: 'production' } });
    expect(boot.status).toBe(201);
    expect(boot.json).not.toHaveProperty('organizationId');
  });

  it('rejects a development installation and localhost while this process is production', async () => {
    const t = await tenant();
    expect((await create(t, originFor(), 'development')).json.code).toBe('environment_mismatch');
    expect((await create(t, 'http://localhost:5173', 'development')).status).toBe(403);
    expect((await create(t, 'http://127.0.0.1:3000', 'production')).status).toBe(400);
    expect((await create(t, 'https://User:pw@shop.example.com/path?q=1#x', 'production')).status).toBe(400);
  });

  it('lets a development process create localhost and refuses a production installation', async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'development';
    try {
      const t = await tenant();
      const local = await create(t, 'http://localhost:4173', 'development');
      expect(local.status).toBe(201);
      expect((await create(t, originFor(), 'production')).json.code).toBe('environment_mismatch');
      process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
      const key = await app.http(`/website/installations/${local.json.id}/keys`, { token: t.admin, body: {} });
      const resolved = await publicCall('POST', 'http://localhost:4173', String(key.json.siteKey), {});
      expect(resolved.status).toBe(403);
      expect(resolved.json.code).toBe('environment_mismatch');
      expect(resolved.headers.get('access-control-allow-origin')).toBe('http://localhost:4173');
    } finally {
      process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    }
  });

  it('fails closed when the process environment is unset', async () => {
    const t = await tenant();
    const origin = originFor();
    const created = await create(t, origin);
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    try {
      expect((await create(t, originFor())).json.code).toBe('environment_unset');
      const key = await app.http(`/website/installations/${created.json.id}/keys`, { token: t.admin, body: {} });
      expect(key.status).toBe(201);
      const resolved = await publicCall('POST', origin, String(key.json.siteKey), {});
      expect(resolved.status).toBe(503);
      expect(resolved.json.code).toBe('environment_unset');
    } finally {
      process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    }
  });

  it('issues, rotates and revokes site keys without logging the plaintext', async () => {
    const t = await tenant();
    const origin = originFor();
    const created = await create(t, origin);
    const id = String(created.json.id);
    const first = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    const second = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    expect(first.status).toBe(201);
    const keyA = String(first.json.siteKey);
    const keyB = String(second.json.siteKey);
    expect(keyA).toMatch(/^msk_/);
    expect(keyB).not.toBe(keyA);
    const view = await app.http(`/website/installations/${id}`, { method: 'GET', token: t.admin });
    expect(view.text).not.toContain(keyA);
    info.mockClear();
    const pending = await publicCall('POST', origin, keyA, {});
    expect(pending.status).toBe(403);
    expect(pending.json.code).toBe('not_active');
    expect(JSON.stringify(info.mock.calls)).not.toContain(keyA);
    expect(pending.text).not.toContain(t.org);
    const rotated = await app.http(`/website/installations/${id}/keys/rotate`, { token: t.admin, body: {} });
    const keyC = String(rotated.json.siteKey);
    expect(rotated.status).toBe(201);
    expect((await publicCall('POST', origin, keyA, {})).json).toEqual({ error: 'Invalid site key' });
    expect((await publicCall('POST', origin, keyB, {})).json).toEqual({ error: 'Invalid site key' });
    expect((await publicCall('POST', origin, keyC, {})).status).toBe(403);
    const keyId = String((view.json.keys as Array<{ id: string }>)[0]!.id);
    expect((await app.http(`/website/installations/${id}/keys/${keyId}/revoke`, { token: t.admin, body: {} })).status).toBe(404);
    const current = await app.http(`/website/installations/${id}`, { method: 'GET', token: t.admin });
    const live = (current.json.keys as Array<{ id: string; revokedAt: string | null }>).find((k) => k.revokedAt === null)!;
    expect((await app.http(`/website/installations/${id}/keys/${live.id}/revoke`, { token: t.admin, body: {} })).status).toBe(200);
    expect((await publicCall('POST', origin, keyC, {})).status).toBe(401);
    expect((await app.http(`/website/installations/${id}/keys/${live.id}/revoke`, { token: t.admin, body: {} })).status).toBe(404);
  });

  it('shares one 401 body for an unknown key, a revoked key and an origin mismatch, and sets no CORS header', async () => {
    const t = await tenant();
    const origin = originFor();
    const created = await create(t, origin);
    const key = String((await app.http(`/website/installations/${created.json.id}/keys`, { token: t.admin, body: {} })).json.siteKey);
    const mismatch = await publicCall('POST', 'https://other.example.com', key, {});
    const unknown = await publicCall('POST', origin, 'msk_abcd1234_' + 'a'.repeat(40), {});
    const secret = await publicCall('POST', origin, 'mke_abcd1234_' + 'b'.repeat(40), {});
    for (const r of [mismatch, unknown, secret]) {
      expect(r.status).toBe(401);
      expect(r.json).toEqual({ error: 'Invalid site key' });
      expect(r.headers.get('access-control-allow-origin')).toBeNull();
    }
    const ingest = await app.http('/key/me', { method: 'GET', key });
    expect(ingest.status).toBe(401);
    expect(ingest.json.error).toBe('API key required');
  });

  it('replaces a challenge, expires it, and records dns and file evidence without activating', async () => {
    const t = await tenant();
    const origin = originFor();
    const created = await create(t, origin);
    const id = String(created.json.id);
    expect((await app.http(`/website/installations/${id}/verification/check`, { token: t.admin, body: { method: 'dns' } })).json.code).toBe('challenge_missing');
    const first = await app.http(`/website/installations/${id}/verification`, { token: t.admin, body: {} });
    expect(first.status).toBe(201);
    expect(String(first.json.challengeToken)).toMatch(/^msv_/);
    // The screen shows these as they are, so they have to be what the check looks for.
    expect(first.json).toMatchObject({
      dnsName: `_messign-site.${new URL(origin).hostname}`,
      dnsValue: `messign-site-verify=${String(first.json.challengeToken)}`,
      fileUrl: `${origin}/.well-known/messign-site.txt`,
    });
    expect((await app.http(`/website/installations/${id}/verification`, { token: t.admin, body: {} })).status).toBe(429);
    await f.admin.query(`UPDATE engage.website_installations SET verification_challenge_set_at = now() - interval '1 minute' WHERE id = $1`, [id]);
    const second = await app.http(`/website/installations/${id}/verification`, { token: t.admin, body: {} });
    const tokenB = String(second.json.challengeToken);
    await f.admin.query(`UPDATE engage.website_verification_checks SET checked_at = now() - interval '1 minute' WHERE installation_id = $1`, [id]);
    websiteVerifyDeps.fetchFile = async () => ({ body: Buffer.from(String(first.json.challengeToken)) });
    const stale = await app.http(`/website/installations/${id}/verification/check`, { token: t.admin, body: { method: 'file' } });
    expect(stale.json).toMatchObject({ passed: false, code: 'mismatch' });
    await f.admin.query(`UPDATE engage.website_verification_checks SET checked_at = now() - interval '1 minute' WHERE installation_id = $1`, [id]);
    websiteVerifyDeps.txt = { resolveTxt: async (name) => {
      expect(name).toBe(`_messign-site.${new URL(origin).hostname}`);
      return [['messign-site-ver', `ify=${tokenB}`]];
    } };
    const dns = await app.http(`/website/installations/${id}/verification/check`, { token: t.admin, body: { method: 'dns' } });
    expect(dns.json).toMatchObject({ passed: true, code: 'match' });
    const after = await app.http(`/website/installations/${id}`, { method: 'GET', token: t.admin });
    expect(after.json).toMatchObject({ status: 'pending', mode: 'test', verificationStatus: 'verified' });
    await f.admin.query(`UPDATE engage.website_verification_checks SET checked_at = now() - interval '1 minute' WHERE installation_id = $1`, [id]);
    websiteVerifyDeps.fetchFile = async () => ({ body: Buffer.from('nope') });
    const failed = await app.http(`/website/installations/${id}/verification/check`, { token: t.admin, body: { method: 'file' } });
    expect(failed.json.passed).toBe(false);
    const still = await app.http(`/website/installations/${id}`, { method: 'GET', token: t.admin });
    expect(still.json.verificationStatus).toBe('verified');
    await f.admin.query(`UPDATE engage.website_installations SET verification_challenge_expires_at = now() - interval '1 minute', verification_challenge_set_at = now() - interval '1 minute' WHERE id = $1`, [id]);
    await f.admin.query(`UPDATE engage.website_verification_checks SET checked_at = now() - interval '1 minute' WHERE installation_id = $1`, [id]);
    const expired = await app.http(`/website/installations/${id}/verification/check`, { token: t.admin, body: { method: 'dns' } });
    expect(expired.status).toBe(409);
    expect(expired.json.code).toBe('challenge_expired');
    expect((await app.http(`/website/installations/${id}`, { method: 'GET', token: t.admin })).json.verificationStatus).toBe('verified');
  });

  it('accepts a verification file that a text editor ended with a newline', async () => {
    const t = await tenant();
    const id = String((await create(t)).json.id);
    const issued = await app.http(`/website/installations/${id}/verification`, { token: t.admin, body: {} });
    websiteVerifyDeps.fetchFile = async () => ({ body: Buffer.from(`${String(issued.json.challengeToken)}\r\n`) });
    const check = await app.http(`/website/installations/${id}/verification/check`, { token: t.admin, body: { method: 'file' } });
    expect(check.json).toMatchObject({ passed: true, code: 'match' });
  });

  it('tells the admin screen which environment this server adds websites for, or that it adds none', async () => {
    const t = await tenant();
    expect((await app.http('/website/installations', { method: 'GET', token: t.admin })).json).toEqual({ installations: [], environment: 'production' });
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    try {
      expect((await app.http('/website/installations', { method: 'GET', token: t.admin })).json).toEqual({ installations: [], environment: null });
    } finally {
      process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    }
  });

  it('does not open a verification window when the challenge is replaced during the check', async () => {
    const t = await tenant();
    const created = await create(t);
    const id = String(created.json.id);
    const first = await app.http(`/website/installations/${id}/verification`, { token: t.admin, body: {} });
    const tokenA = String(first.json.challengeToken);
    await f.admin.query(`UPDATE engage.website_installations SET verification_challenge_set_at = now() - interval '1 minute' WHERE id = $1`, [id]);
    let release: (() => void) | undefined;
    websiteVerifyDeps.fetchFile = () => new Promise((resolve) => {
      release = () => resolve({ body: Buffer.from(tokenA) });
    });
    const pending = app.http(`/website/installations/${id}/verification/check`, { token: t.admin, body: { method: 'file' } });
    await new Promise<void>((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (release) { clearInterval(timer); resolve(); }
        else if (Date.now() - started > 5_000) { clearInterval(timer); reject(new Error('file check did not start')); }
      }, 5);
    });
    const second = await app.http(`/website/installations/${id}/verification`, { token: t.admin, body: {} });
    expect(second.status).toBe(201);
    release!();
    const checked = await pending;
    expect(checked.json).toMatchObject({ passed: false, code: 'challenge_replaced' });
    const view = await app.http(`/website/installations/${id}`, { method: 'GET', token: t.admin });
    expect(view.json.verificationStatus).toBe('unverified');
  });

  it('activates without changing mode, and disable forces test', async () => {
    const t = await tenant();
    const origin = originFor();
    const id = String((await create(t, origin)).json.id);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).json.code).toBe('verification_required');
    await openWindow(t.org, id);
    const active = await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} });
    expect(active.json).toMatchObject({ status: 'active', mode: 'test' });
    const again = await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} });
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ status: 'active', mode: 'test' });
    expect((await app.http(`/website/installations/${id}/mode`, { method: 'PUT', token: t.admin, body: { mode: 'live' } })).json.mode).toBe('live');
    const disabled = await app.http(`/website/installations/${id}/disable`, { token: t.admin, body: {} });
    expect(disabled.json).toMatchObject({ status: 'disabled', mode: 'test' });
    const relive = await app.http(`/website/installations/${id}/mode`, { method: 'PUT', token: t.admin, body: { mode: 'live' } });
    expect(relive.status).toBe(409);
    const back = await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} });
    expect(back.json).toMatchObject({ status: 'active', mode: 'test' });
  });

  it('keeps one active origin across tenants and serializes concurrent activation and mode changes', async () => {
    const a = await tenant();
    const b = await tenant();
    const origin = originFor();
    const idA = String((await create(a, origin)).json.id);
    const idB = String((await create(b, origin)).json.id);
    await openWindow(a.org, idA);
    await openWindow(b.org, idB);
    const [one, two] = await Promise.all([
      app.http(`/website/installations/${idA}/activate`, { token: a.admin, body: {} }),
      app.http(`/website/installations/${idA}/activate`, { token: a.admin, body: {} }),
    ]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(one.json.mode).toBe('test');
    expect(two.json.mode).toBe('test');
    expect((await app.http(`/website/installations/${idB}/activate`, { token: b.admin, body: {} })).json.code).toBe('origin_active_elsewhere');
    await app.http(`/website/installations/${idA}/mode`, { method: 'PUT', token: a.admin, body: { mode: 'live' } });
    await Promise.all([
      app.http(`/website/installations/${idA}/disable`, { token: a.admin, body: {} }),
      app.http(`/website/installations/${idA}/mode`, { method: 'PUT', token: a.admin, body: { mode: 'live' } }),
    ]);
    const row = await f.admin.query<{ status: string; mode: string }>(`SELECT status, mode FROM engage.website_installations WHERE id = $1`, [idA]);
    expect(row.rows[0]).toEqual({ status: 'disabled', mode: 'test' });
  });

  it('grants a test audience only to an unrevoked enrolled browser', async () => {
    const t = await tenant();
    const origin = originFor();
    const id = String((await create(t, origin)).json.id);
    await openWindow(t.org, id);
    await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} });
    const key = String((await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} })).json.siteKey);
    const enrolled = await app.http(`/website/installations/${id}/enrollments`, { token: t.admin, body: { label: 'QA browser' } });
    const browserId = String(enrolled.json.browserId);
    expect(browserId).toMatch(/^mbt_/);
    const listed = await app.http(`/website/installations/${id}/enrollments`, { method: 'GET', token: t.admin });
    expect(listed.text).not.toContain(browserId);
    expect((await publicCall('POST', origin, key, {})).json.audience).toBe('none');
    expect((await publicCall('POST', origin, key, { browserId })).json).toMatchObject({ audience: 'test', mode: 'test', installationId: id });
    expect((await publicCall('POST', origin, key, { browserId, extra: true })).status).toBe(400);
    await app.http(`/website/installations/${id}/mode`, { method: 'PUT', token: t.admin, body: { mode: 'live' } });
    expect((await publicCall('POST', origin, key, {})).json.audience).toBe('live');
    await app.http(`/website/installations/${id}/enrollments/${enrolled.json.id}/revoke`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${id}/mode`, { method: 'PUT', token: t.admin, body: { mode: 'test' } });
    expect((await publicCall('POST', origin, key, { browserId })).json.audience).toBe('none');
  });

  it('denies a closed verification window even when the cache update throws', async () => {
    const t = await tenant();
    const origin = originFor();
    const id = String((await create(t, origin)).json.id);
    await openWindow(t.org, id);
    await f.admin.query(`UPDATE engage.website_installations SET status = 'active', verification_expires_at = now() - interval '1 minute' WHERE id = $1`, [id]);
    const key = String((await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} })).json.siteKey);
    websiteResolveDeps.markExpired = async () => { throw new Error('cache down'); };
    const denied = await publicCall('POST', origin, key, {});
    expect(denied.status).toBe(403);
    expect(denied.json.code).toBe('verification_expired');
    expect(denied.text).not.toContain(t.org);
    const row = await f.admin.query<{ verification_status: string }>(`SELECT verification_status FROM engage.website_installations WHERE id = $1`, [id]);
    expect(row.rows[0]!.verification_status).toBe('verified');
  });

  it('caps concurrent resolve quota and does not count a failed key against the installation', async () => {
    const t = await tenant();
    const id = String((await create(t)).json.id);
    const day = utcDay();
    const results = await Promise.all(Array.from({ length: 25 }, () => consumeResolveQuota(t.org, id, day, 5)));
    expect(results.filter(Boolean)).toHaveLength(5);
    const count = await f.admin.query<{ resolve_count: number }>(`SELECT resolve_count FROM engage.website_quota_buckets WHERE installation_id = $1 AND day = $2`, [id, day]);
    expect(count.rows[0]!.resolve_count).toBe(5);
    const before = count.rows[0]!.resolve_count;
    await publicCall('POST', 'https://nope.example.com', 'msk_abcd1234_' + 'c'.repeat(40), {});
    const after = await f.admin.query<{ resolve_count: number }>(`SELECT resolve_count FROM engage.website_quota_buckets WHERE installation_id = $1`, [id]);
    expect(after.rows[0]!.resolve_count).toBe(before);
  });

  it('rejects an oversized resolve body', async () => {
    const r = await publicCall('POST', 'https://shop.example.com', 'msk_abcd1234_' + 'd'.repeat(40), { pad: 'x'.repeat(6000) });
    expect(r.status).toBe(413);
    expect(r.json.error).toBe('Payload too large');
  });

  it('answers OPTIONS from the installation origin and leaves other routes on the global allowlist', async () => {
    const corsApp = express();
    corsApp.use(appJsonParser());
    const global = cors({ origin: (origin, cb) => cb(null, origin === 'https://allowed.example.com'), credentials: true });
    mountHttpCors(corsApp, global);
    corsApp.get('/api/health', (_req, res) => { res.json({ ok: true }); });
    const { optionalJwt } = await import('../../middleware/authMiddleware.js');
    const { engageRouter } = await import('../../engage/routes.js');
    corsApp.use('/api', optionalJwt);
    corsApp.use('/api/engage', engageRouter);
    const server = createServer(corsApp);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const call = async (path: string, origin: string, method = 'OPTIONS') => {
      const r = await fetch(base + path, { method, headers: { origin, 'access-control-request-method': 'POST' } });
      await r.text();
      return r;
    };
    try {
      const t = await tenant();
      const origin = originFor();
      const id = String((await create(t, origin)).json.id);
      const pending = await call('/api/engage/website/v1/resolve', origin);
      expect(pending.status).toBe(204);
      expect(pending.headers.get('access-control-allow-origin')).toBe(origin);
      expect(pending.headers.get('access-control-allow-credentials')).toBeNull();
      expect(pending.headers.get('access-control-allow-methods')).toBe('POST');
      expect(pending.headers.get('access-control-allow-headers')).toContain('X-Site-Key');
      await openWindow(t.org, id);
      await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} });
      expect((await call('/api/engage/website/v1/resolve', origin)).headers.get('access-control-allow-origin')).toBe(origin);
      await app.http(`/website/installations/${id}/disable`, { token: t.admin, body: {} });
      const disabled = await call('/api/engage/website/v1/resolve', origin);
      expect(disabled.status).toBe(204);
      expect(disabled.headers.get('access-control-allow-origin')).toBeNull();
      const evil = await call('/api/engage/website/v1/resolve', 'https://evil.example.com');
      expect(evil.headers.get('access-control-allow-origin')).toBeNull();
      const healthEvil = await call('/api/health', 'https://evil.example.com', 'GET');
      expect(healthEvil.headers.get('access-control-allow-origin')).toBeNull();
      const healthAllowed = await call('/api/health', 'https://allowed.example.com', 'GET');
      expect(healthAllowed.headers.get('access-control-allow-origin')).toBe('https://allowed.example.com');
      const healthCustomer = await call('/api/health', origin, 'GET');
      expect(healthCustomer.headers.get('access-control-allow-origin')).toBeNull();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
