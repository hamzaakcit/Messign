/**
 * Website push subscription lifecycle on real Postgres. Phase 7a: config, subscribe, unsubscribe, status.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePush.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { decryptPushSubscription } from '../../engage/crypto.js';

describe.skipIf(!adminUrl)('website push subscriptions (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;
  const TEXT = 'Subscribe to notifications from this shop.';
  const GOOD_ENDPOINT = () => `https://fcm.googleapis.com/fcm/send/${u()}${u()}`;

  interface Tn { org: string; admin: string }
  interface Inst { origin: string; id: string; siteKey: string; version: number }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Push ${u()}`);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn, categories: string[] = ['essential', 'analytics', 'personalization', 'website_marketing']): Promise<Inst> {
    const origin = originFor();
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days',
              push_quiet_start = NULL, push_quiet_end = NULL -- or these tests fail at night
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    expect((await app.http(`/website/installations/${id}/mode`, { token: t.admin, method: 'PUT', body: { mode: 'live' } })).status).toBe(200);
    const key = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    expect(key.status).toBe(201);
    const draft = await app.http(`/website/installations/${id}/consent-policy`, { token: t.admin, method: 'PUT', body: { policyText: TEXT, categories } });
    expect(draft.status).toBe(200);
    const published = await app.http(`/website/installations/${id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);
    return { origin, id, siteKey: String(key.json.siteKey), version: Number((published.json as { published?: { version: number } }).published?.version) };
  }

  async function call(method: string, path: string, origin: string, siteKey: string | undefined, body?: unknown) {
    const headers: Record<string, string> = {};
    if (origin) headers.origin = origin;
    if (siteKey) headers['x-site-key'] = siteKey;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  /** Grants `categories` for a fresh clientConsentId, then creates a visitor using that grant's receipt — a
   * published policy requires a current essential receipt to create a visitor at all (Phase 3). */
  async function grantAndVisit(inst: Inst, categories: string[]): Promise<{ clientConsentId: string; visitorToken: string }> {
    const clientConsentId = randomUUID();
    const consented = await call('POST', '/consent', inst.origin, inst.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: inst.version,
      choices: categories.map((category) => ({ category, decision: 'granted' })),
    });
    expect(consented.status).toBe(200);
    const receiptId = String(consented.json.receiptId);
    const visitor = await call('POST', '/visitors', inst.origin, inst.siteKey, { creationId: randomUUID(), receiptId });
    expect(visitor.status).toBe(201);
    return { clientConsentId, visitorToken: String(visitor.json.visitorToken) };
  }

  /** Grants consent only — no visitor. Used for cases that need a consent subject but deliberately no visitor. */
  async function grant(inst: Inst, categories: string[]): Promise<string> {
    const clientConsentId = randomUUID();
    const r = await call('POST', '/consent', inst.origin, inst.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: inst.version,
      choices: categories.map((category) => ({ category, decision: 'granted' })),
    });
    expect(r.status).toBe(200);
    return clientConsentId;
  }

  function subscribeBody(over: Record<string, unknown> = {}) {
    return {
      endpoint: GOOD_ENDPOINT(),
      keys: { p256dh: `p256dh-${u()}`, auth: `auth-${u()}` },
      ...over,
    };
  }

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });

  describe('config', () => {
    it('returns a public key, stable across repeated calls', async () => {
      const t = await tenant();
      const inst = await install(t);
      const first = await call('GET', '/push/config', inst.origin, inst.siteKey);
      expect(first.status).toBe(200);
      expect(typeof first.json.publicKey).toBe('string');
      expect((first.json.publicKey as string).length).toBeGreaterThan(20);
      const second = await call('GET', '/push/config', inst.origin, inst.siteKey);
      expect(second.json.publicKey).toBe(first.json.publicKey);
    });

    it('gives two installations two different keys', async () => {
      const t = await tenant();
      const a = await install(t);
      const b = await install(t);
      const ra = await call('GET', '/push/config', a.origin, a.siteKey);
      const rb = await call('GET', '/push/config', b.origin, b.siteKey);
      expect(ra.json.publicKey).not.toBe(rb.json.publicKey);
    });
  });

  describe('subscribe', () => {
    it('accepts a subscription when marketing consent is granted, and stores it encrypted', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const body = subscribeBody();
      const r = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, visitorToken, subscription: body });
      expect(r.status).toBe(200);
      expect(r.json.status).toBe('active');
      expect(typeof r.json.subscriptionId).toBe('string');

      const row = await f.engage.withEngageTenant(t.org, (c) => c.query<{ secret_ciphertext: Buffer; key_id: string; visitor_id: string; status: string }>(
        `SELECT secret_ciphertext, key_id, visitor_id, status FROM engage.website_push_subscriptions WHERE id = $1`,
        [r.json.subscriptionId],
      ));
      const stored = row.rows[0]!;
      expect(stored.status).toBe('active');
      const decrypted = decryptPushSubscription(stored.secret_ciphertext, stored.key_id, {
        organizationId: t.org, installationId: inst.id, visitorId: stored.visitor_id,
      });
      expect(decrypted).toEqual({ endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth });
      // Never echoed back in the response.
      expect(JSON.stringify(r.json)).not.toContain(body.endpoint);
      expect(JSON.stringify(r.json)).not.toContain(body.keys.p256dh);
    });

    it('refuses a subscription with no marketing consent', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential']);
      const r = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody() });
      expect(r.status).toBe(403);
      expect(r.json.code).toBe('consent_required');
    });

    it('refuses a subscription for a missing or invalid visitor', async () => {
      const t = await tenant();
      const inst = await install(t);
      const clientConsentId = await grant(inst, ['essential', 'website_marketing']);
      const bad = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
        clientConsentId, policyVersion: inst.version, visitorToken: `mvi_${'x'.repeat(43)}`, subscription: subscribeBody(),
      });
      expect(bad.status).toBe(403);
      expect(bad.json.code).toBe('visitor_unknown');
    });

    it('refuses a push endpoint that is not a known push service (SSRF)', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const r = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
        clientConsentId, policyVersion: inst.version, visitorToken,
        subscription: subscribeBody({ endpoint: 'https://169.254.169.254/latest/meta-data' }),
      });
      expect(r.status).toBe(400);
      expect(r.json.code).toBe('invalid');
    });

    it('refuses a stale policy version', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const r = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
        clientConsentId, policyVersion: inst.version + 1, visitorToken, subscription: subscribeBody(),
      });
      expect(r.status).toBe(409);
      expect(r.json.code).toBe('stale_policy');
    });

    it('re-subscribing the same endpoint updates the existing row instead of creating a second one', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const endpoint = GOOD_ENDPOINT();
      const first = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
        clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody({ endpoint }),
      });
      const second = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
        clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody({ endpoint }),
      });
      expect(second.json.subscriptionId).toBe(first.json.subscriptionId);
      const count = await f.engage.withEngageTenant(t.org, (c) => c.query(
        `SELECT count(*)::int AS n FROM engage.website_push_subscriptions WHERE installation_id = $1`, [inst.id],
      ));
      expect(count.rows[0]!.n).toBe(1);
    });

    it('refuses the subscription once the daily per-installation quota is reached', async () => {
      vi.stubEnv('ENGAGE_WEBSITE_PUSH_SUBSCRIBE_PER_INSTALL_DAY', '1');
      try {
        const t = await tenant();
        const inst = await install(t);
        const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
        const first = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
          clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody(),
        });
        expect(first.status).toBe(200);
        const second = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
          clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody(),
        });
        expect(second.status).toBe(429);
        expect(second.json.code).toBe('quota_exceeded');
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe('unsubscribe', () => {
    it('revokes the subscription, and a repeat is an idempotent no-op', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const endpoint = GOOD_ENDPOINT();
      await call('POST', '/push/subscribe', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody({ endpoint }) });
      const first = await call('POST', '/push/unsubscribe', inst.origin, inst.siteKey, { visitorToken, endpoint });
      expect(first.status).toBe(200);
      expect(first.json.status).toBe('revoked');
      const row = await f.engage.withEngageTenant(t.org, (c) => c.query(
        `SELECT status, revoked_at FROM engage.website_push_subscriptions WHERE installation_id = $1`, [inst.id],
      ));
      expect(row.rows[0]!.status).toBe('revoked');
      expect(row.rows[0]!.revoked_at).not.toBeNull();
      const second = await call('POST', '/push/unsubscribe', inst.origin, inst.siteKey, { visitorToken, endpoint });
      expect(second.status).toBe(200);
    });

    it('is a no-op for an unknown visitor or endpoint, never an error', async () => {
      const t = await tenant();
      const inst = await install(t);
      const r = await call('POST', '/push/unsubscribe', inst.origin, inst.siteKey, { visitorToken: `mvi_${'y'.repeat(43)}`, endpoint: GOOD_ENDPOINT() });
      expect(r.status).toBe(200);
    });

    it('does not revoke a subscription belonging to a different visitor', async () => {
      const t = await tenant();
      const inst = await install(t);
      const owner = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const stranger = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const endpoint = GOOD_ENDPOINT();
      await call('POST', '/push/subscribe', inst.origin, inst.siteKey, { clientConsentId: owner.clientConsentId, policyVersion: inst.version, visitorToken: owner.visitorToken, subscription: subscribeBody({ endpoint }) });
      await call('POST', '/push/unsubscribe', inst.origin, inst.siteKey, { visitorToken: stranger.visitorToken, endpoint });
      const row = await f.engage.withEngageTenant(t.org, (c) => c.query(
        `SELECT status FROM engage.website_push_subscriptions WHERE installation_id = $1`, [inst.id],
      ));
      expect(row.rows[0]!.status).toBe('active');
    });

    it('still works while the installation is disabled', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const endpoint = GOOD_ENDPOINT();
      await call('POST', '/push/subscribe', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody({ endpoint }) });
      expect((await app.http(`/website/installations/${inst.id}/disable`, { token: t.admin, body: {} })).status).toBe(200);
      const r = await call('POST', '/push/unsubscribe', inst.origin, inst.siteKey, { visitorToken, endpoint });
      expect(r.status).toBe(200);
      expect(r.json.status).toBe('revoked');
    });
  });

  describe('status', () => {
    it('reports eligible and subscribed independently', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const endpoint = GOOD_ENDPOINT();

      const beforeSub = await call('POST', '/push/status', inst.origin, inst.siteKey, { visitorToken, endpoint, clientConsentId });
      expect(beforeSub.json).toEqual({ eligible: true, subscribed: false });

      await call('POST', '/push/subscribe', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody({ endpoint }) });
      const afterSub = await call('POST', '/push/status', inst.origin, inst.siteKey, { visitorToken, endpoint, clientConsentId });
      expect(afterSub.json).toEqual({ eligible: true, subscribed: true, renewToken: expect.any(String) });
    });

    it('is not eligible once marketing consent is withdrawn, even if still subscribed', async () => {
      const t = await tenant();
      const inst = await install(t);
      const { clientConsentId, visitorToken } = await grantAndVisit(inst, ['essential', 'website_marketing']);
      const endpoint = GOOD_ENDPOINT();
      await call('POST', '/push/subscribe', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, visitorToken, subscription: subscribeBody({ endpoint }) });
      const withdrawn = await call('POST', '/consent', inst.origin, inst.siteKey, { requestId: randomUUID(), clientConsentId, policyVersion: inst.version, choices: [{ category: 'website_marketing', decision: 'withdrawn' }] });
      expect(withdrawn.status).toBe(200);
      const status = await call('POST', '/push/status', inst.origin, inst.siteKey, { visitorToken, endpoint, clientConsentId });
      expect(status.json).toEqual({ eligible: false, subscribed: true, renewToken: expect.any(String) });
    });

    it('reports not eligible and not subscribed for an unknown visitor', async () => {
      const t = await tenant();
      const inst = await install(t);
      const r = await call('POST', '/push/status', inst.origin, inst.siteKey, { visitorToken: `mvi_${'z'.repeat(43)}`, endpoint: GOOD_ENDPOINT(), clientConsentId: randomUUID() });
      expect(r.json).toEqual({ eligible: false, subscribed: false });
    });
  });

  it('keeps one tenant from reading or revoking another tenant\'s subscriptions', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const { clientConsentId, visitorToken } = await grantAndVisit(instA, ['essential', 'website_marketing']);
    const endpoint = GOOD_ENDPOINT();
    await call('POST', '/push/subscribe', instA.origin, instA.siteKey, { clientConsentId, policyVersion: instA.version, visitorToken, subscription: subscribeBody({ endpoint }) });

    const rows = await f.engage.withEngageTenant(b.org, (c) => c.query(`SELECT 1 FROM engage.website_push_subscriptions WHERE installation_id = $1`, [instB.id]));
    expect(rows.rowCount).toBe(0);
    const crossRead = await f.engage.withEngageTenant(b.org, (c) => c.query(`SELECT 1 FROM engage.website_push_subscriptions WHERE installation_id = $1`, [instA.id]));
    expect(crossRead.rowCount).toBe(0); // b's tenant context cannot see a's rows, even by a's own installation id
  });

  it('refuses invalid site keys and bad origins the same way every other public endpoint does', async () => {
    const t = await tenant();
    const inst = await install(t);
    const wrongKey = await call('GET', '/push/config', inst.origin, 'msk_wrongkey_abcdefgh');
    expect(wrongKey.status).toBe(401);
    const wrongOrigin = await call('GET', '/push/config', 'https://not-this-shop.example.com', inst.siteKey);
    expect(wrongOrigin.status).toBe(401);
  });
});
