/**
 * Visitor issuance gate and essential withdrawal on real Postgres.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteConsentGate.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { consentDeps } from '../../engage/website/consent.js';
import { runVisitorRetention } from '../../engage/website/visitorRetention.js';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

describe.skipIf(!adminUrl)('website consent visitor gate (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;
  const TEXT = 'Store a visitor identifier on this browser for this shop.';

  interface Tn { org: string; userId: string; admin: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Gate ${u()}`);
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

  async function publish(t: Tn, shop: { id: string }, categories = ['essential', 'analytics']) {
    expect((await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories },
    })).status).toBe(200);
    expect((await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} })).status).toBe(200);
  }

  async function call(path: string, origin: string, siteKey: string, body?: unknown) {
    const headers: Record<string, string> = { origin, 'x-site-key': siteKey };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
      method: body === undefined && path.includes('policy') ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  function grant(clientConsentId = randomUUID(), policyVersion = 1) {
    return {
      requestId: randomUUID(),
      clientConsentId,
      policyVersion,
      choices: [{ category: 'essential', decision: 'granted' }],
    };
  }

  async function counts(org: string) {
    const q = async (sql: string) => Number((await f.admin.query(sql, [org])).rows[0].n);
    return {
      visitors: await q(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1`),
      links: await q(`SELECT count(*)::int AS n FROM engage.website_consent_links WHERE organization_id = $1`),
      consents: await q(`SELECT count(*)::int AS n FROM engage.consents WHERE organization_id = $1`),
      consentState: await q(`SELECT count(*)::int AS n FROM engage.consent_state WHERE organization_id = $1`),
      events: await q(`SELECT count(*)::int AS n FROM engage.events WHERE organization_id = $1`),
    };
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
  }, 90_000);

  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    consentDeps.afterWrites = () => Promise.resolve();
    vi.restoreAllMocks();
    await app?.close();
    await f?.teardown();
  });

  beforeEach(() => {
    clearWebsiteLimits();
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    consentDeps.afterWrites = () => Promise.resolve();
  });

  it('keeps visitor creation unchanged when no policy is published', async () => {
    const t = await tenant();
    const shop = await install(t);
    const profile = await f.engage.withEngageTenant(t.org, (c) => c.query(
      `INSERT INTO engage.profiles (organization_id, external_id) VALUES ($1, $2) RETURNING id`,
      [t.org, `g-${u()}`],
    ));
    await f.engage.withEngageTenant(t.org, (c) => c.query(
      `INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence)
       VALUES ($1, $2, 'email', 'granted', 'web', '{"text_version":"v1"}')`,
      [t.org, profile.rows[0].id],
    ));
    const before = await counts(t.org);
    const created = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID() });
    expect(created.status).toBe(201);
    expect(created.json).not.toHaveProperty('receiptId');
    const after = await counts(t.org);
    expect(after.visitors).toBe(before.visitors + 1);
    expect(after.links).toBe(0);
    expect(after.consents).toBe(before.consents);
    expect(after.consentState).toBe(before.consentState);
    expect(after.events).toBe(before.events);
  });

  it('requires a current essential receipt and links it once', async () => {
    const t = await tenant();
    const shop = await install(t);
    const other = await install(t);
    await publish(t, shop);
    await publish(t, other);
    const missing = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID() });
    expect(missing.status).toBe(403);
    expect(missing.json.code).toBe('consent_required');
    expect((await counts(t.org)).visitors).toBe(0);

    const clientConsentId = randomUUID();
    const first = grant(clientConsentId);
    const posted = await call('/consent', shop.origin, shop.siteKey, first);
    expect(posted.status).toBe(200);
    const receiptId = String(posted.json.receiptId);
    const foreign = await call('/visitors', other.origin, other.siteKey, { creationId: randomUUID(), receiptId });
    expect(foreign.status).toBe(403);
    expect(foreign.json.code).toBe('consent_required');

    const creationId = randomUUID();
    const created = await call('/visitors', shop.origin, shop.siteKey, { creationId, receiptId });
    expect(created.status).toBe(201);
    const tokenValue = String(created.json.visitorToken);
    expect((await counts(t.org)).links).toBe(1);
    const recovered = await call('/visitors', shop.origin, shop.siteKey, { creationId });
    expect(recovered.status).toBe(200);
    expect(recovered.json.visitorToken).toBe(tokenValue);
    expect((await counts(t.org)).visitors).toBe(1);

    const replay = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId });
    expect(replay.status).toBe(409);
    expect(replay.json.code).toBe('receipt_already_bound');
    expect((await counts(t.org)).visitors).toBe(1);

    const second = grant(clientConsentId);
    const again = await call('/consent', shop.origin, shop.siteKey, second);
    expect(again.status).toBe(200);
    const sameSubject = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId: again.json.receiptId });
    expect(sameSubject.status).toBe(409);
    expect(sameSubject.json.code).toBe('subject_already_bound');
    expect((await counts(t.org)).visitors).toBe(1);

    await publish(t, shop);
    const stale = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId });
    expect(stale.status).toBe(409);
    expect(stale.json.code).toBe('policy_stale');
    expect((await counts(t.org)).visitors).toBe(1);

    const validated = await call('/visitors', shop.origin, shop.siteKey, { visitorToken: tokenValue });
    expect(validated.status).toBe(200);
    expect(validated.json).not.toHaveProperty('receiptId');
  });

  it('rejects a later analytics receipt and accepts only the essential receipt', async () => {
    const t = await tenant();
    const shop = await install(t);
    const other = await install(t);
    await publish(t, shop);
    await publish(t, other);
    const clientConsentId = randomUUID();
    const receiptA = await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: 1,
      choices: [{ category: 'essential', decision: 'granted' }],
    });
    expect(receiptA.status).toBe(200);
    const receiptB = await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: 1,
      choices: [{ category: 'analytics', decision: 'granted' }],
    });
    expect(receiptB.status).toBe(200);
    expect(receiptB.json.receiptId).not.toBe(receiptA.json.receiptId);
    const quota = async () => Number((await f.admin.query(
      `SELECT COALESCE(sum(visitor_count), 0)::int AS n FROM engage.website_quota_buckets WHERE organization_id = $1`,
      [t.org],
    )).rows[0].n);
    const before = { ...(await counts(t.org)), quota: await quota() };

    const denied = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId: receiptB.json.receiptId });
    expect(denied.status).toBe(403);
    expect(denied.json.code).toBe('consent_required');
    expect(await counts(t.org)).toMatchObject({ visitors: before.visitors, links: before.links });
    expect(await quota()).toBe(before.quota);

    const elsewhere = await call('/visitors', other.origin, other.siteKey, { creationId: randomUUID(), receiptId: receiptA.json.receiptId });
    expect(elsewhere.status).toBe(403);
    expect(elsewhere.json.code).toBe('consent_required');
    expect(await quota()).toBe(before.quota);

    const creationId = randomUUID();
    const created = await call('/visitors', shop.origin, shop.siteKey, { creationId, receiptId: receiptA.json.receiptId });
    expect(created.status).toBe(201);
    expect((await counts(t.org)).visitors).toBe(before.visitors + 1);
    expect((await counts(t.org)).links).toBe(before.links + 1);
    expect(await quota()).toBe(before.quota + 1);
    const recovered = await call('/visitors', shop.origin, shop.siteKey, { creationId });
    expect(recovered.status).toBe(200);
    expect(recovered.json.visitorToken).toBe(created.json.visitorToken);
    expect((await counts(t.org)).visitors).toBe(before.visitors + 1);

    const retiredSubject = randomUUID();
    const retired = await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId: retiredSubject, policyVersion: 1,
      choices: [{ category: 'essential', decision: 'granted' }],
    });
    await publish(t, shop);
    const stale = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId: retired.json.receiptId });
    expect(stale.status).toBe(409);
    expect(stale.json.code).toBe('policy_stale');
    expect((await counts(t.org)).visitors).toBe(before.visitors + 1);
    expect(await quota()).toBe(before.quota + 1);

    const withdrawnSubject = randomUUID();
    const withdrawnGrant = await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId: withdrawnSubject, policyVersion: 2,
      choices: [{ category: 'essential', decision: 'granted' }],
    });
    expect((await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId: withdrawnSubject, policyVersion: 2,
      choices: [{ category: 'essential', decision: 'withdrawn' }],
    })).status).toBe(200);
    const withdrawn = await call('/visitors', shop.origin, shop.siteKey, {
      creationId: randomUUID(), receiptId: withdrawnGrant.json.receiptId,
    });
    expect(withdrawn.status).toBe(403);
    expect(withdrawn.json.code).toBe('consent_required');
    expect((await counts(t.org)).visitors).toBe(before.visitors + 1);
    expect((await counts(t.org)).links).toBe(before.links + 1);
    expect(await quota()).toBe(before.quota + 1);
  });

  it('withdraws essential storage without touching an admin revoke, and a retry is stable', async () => {
    const t = await tenant();
    const shop = await install(t);
    await publish(t, shop);
    const clientConsentId = randomUUID();
    const posted = await call('/consent', shop.origin, shop.siteKey, grant(clientConsentId));
    const receiptId = String(posted.json.receiptId);
    const creationId = randomUUID();
    const created = await call('/visitors', shop.origin, shop.siteKey, { creationId, receiptId });
    expect(created.status).toBe(201);
    const visitorId = (await f.admin.query<{ id: string }>(
      `SELECT id FROM engage.website_visitors WHERE organization_id = $1 AND creation_id = $2`,
      [t.org, creationId],
    )).rows[0]!.id;

    const withdrawal = {
      requestId: randomUUID(),
      clientConsentId,
      policyVersion: 1,
      choices: [{ category: 'essential', decision: 'withdrawn' }],
    };
    const withdrew = await call('/consent', shop.origin, shop.siteKey, withdrawal);
    expect(withdrew.status).toBe(200);
    const row = (await f.admin.query<{ storage_withdrawn_at: Date; revoked_at: Date | null; revoked_by: string | null }>(
      `SELECT storage_withdrawn_at, revoked_at, revoked_by FROM engage.website_visitors WHERE id = $1`,
      [visitorId],
    )).rows[0]!;
    expect(row.storage_withdrawn_at).toBeTruthy();
    expect(row.revoked_at).toBeNull();
    expect(row.revoked_by).toBeNull();
    const detail = await app.http(`/website/visitors/${visitorId}`, { token: t.admin, method: 'GET' });
    expect(detail.json.storageWithdrawnAt).toBe(row.storage_withdrawn_at.toISOString());
    expect(detail.json.revokedAt).toBeNull();
    expect(detail.json.revokedBy).toBeNull();

    const replay = await call('/consent', shop.origin, shop.siteKey, withdrawal);
    expect(replay.json).toEqual(withdrew.json);
    const again = (await f.admin.query<{ storage_withdrawn_at: Date }>(
      `SELECT storage_withdrawn_at FROM engage.website_visitors WHERE id = $1`, [visitorId],
    )).rows[0]!.storage_withdrawn_at;
    expect(again.toISOString()).toBe(row.storage_withdrawn_at.toISOString());
    const events = Number((await f.admin.query(
      `SELECT count(*)::int AS n FROM engage.website_consent_events
        WHERE organization_id = $1 AND client_consent_id = $2 AND decision = 'withdrawn'`,
      [t.org, clientConsentId],
    )).rows[0].n);
    expect(events).toBe(1);

    expect((await call('/visitors', shop.origin, shop.siteKey, { visitorToken: created.json.visitorToken })).json.code).toBe('visitor_unknown');
    expect((await call('/visitors', shop.origin, shop.siteKey, { creationId })).json.code).toBe('visitor_unknown');

    const regrant = await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: 1,
      choices: [{ category: 'essential', decision: 'granted' }],
    });
    expect(regrant.status).toBe(200);
    const restored = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId: regrant.json.receiptId });
    expect(restored.status).toBe(409);
    expect(restored.json.code).toBe('subject_already_bound');
    expect((await counts(t.org)).visitors).toBe(1);
    const unlinkedId = randomUUID();
    const unlinked = await call('/consent', shop.origin, shop.siteKey, grant(unlinkedId));
    const unlinkedWithdrawal = await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId: unlinkedId, policyVersion: 1,
      choices: [{ category: 'essential', decision: 'withdrawn' }],
    });
    expect(unlinkedWithdrawal.status).toBe(200);
    expect((await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId: unlinked.json.receiptId })).json.code).toBe('consent_required');
    const unlinkedGrant = await call('/consent', shop.origin, shop.siteKey, grant(unlinkedId));
    expect((await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId: unlinkedGrant.json.receiptId })).json.code).toBe('consent_required');
    expect((await counts(t.org)).visitors).toBe(1);
    const still = (await f.admin.query<{ storage_withdrawn_at: Date; revoked_by: string | null }>(
      `SELECT storage_withdrawn_at, revoked_by FROM engage.website_visitors WHERE id = $1`, [visitorId],
    )).rows[0]!;
    expect(still.storage_withdrawn_at.toISOString()).toBe(row.storage_withdrawn_at.toISOString());

    const revoked = await app.http(`/website/visitors/${visitorId}/revoke`, { token: t.admin, body: {} });
    expect(revoked.json.revokedBy).toBe(t.userId);
    const finalRow = (await f.admin.query<{ revoked_by: string; storage_withdrawn_at: Date }>(
      `SELECT revoked_by, storage_withdrawn_at FROM engage.website_visitors WHERE id = $1`, [visitorId],
    )).rows[0]!;
    expect(finalRow.revoked_by).toBe(t.userId);
    expect(finalRow.storage_withdrawn_at.toISOString()).toBe(row.storage_withdrawn_at.toISOString());
  });

  it('rolls a failed withdrawal back and deletes a withdrawn visitor after 30 days', async () => {
    const t = await tenant();
    const shop = await install(t);
    await publish(t, shop);
    const clientConsentId = randomUUID();
    const posted = await call('/consent', shop.origin, shop.siteKey, grant(clientConsentId));
    const created = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID(), receiptId: posted.json.receiptId });
    expect(created.status).toBe(201);
    consentDeps.afterWrites = () => Promise.reject(new Error('withdrawal probe'));
    const failed = await call('/consent', shop.origin, shop.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: 1,
      choices: [{ category: 'essential', decision: 'withdrawn' }],
    });
    expect(failed.status).toBe(500);
    const open = (await f.admin.query<{ withdrawn: number; events: number }>(
      `SELECT count(*) FILTER (WHERE storage_withdrawn_at IS NOT NULL)::int AS withdrawn,
              (SELECT count(*)::int FROM engage.website_consent_events
                WHERE organization_id = $1 AND decision = 'withdrawn') AS events
         FROM engage.website_visitors WHERE organization_id = $1`,
      [t.org],
    )).rows[0]!;
    expect(open.withdrawn).toBe(0);
    expect(open.events).toBe(0);
    expect((await call('/visitors', shop.origin, shop.siteKey, { visitorToken: created.json.visitorToken })).status).toBe(200);

    const plain = await install(t);
    const kept = randomUUID();
    const recent = randomUUID();
    expect((await call('/visitors', plain.origin, plain.siteKey, { creationId: kept })).status).toBe(201);
    expect((await call('/visitors', plain.origin, plain.siteKey, { creationId: recent })).status).toBe(201);
    await f.admin.query(
      `UPDATE engage.website_visitors SET storage_withdrawn_at = now() - interval '31 days'
        WHERE organization_id = $1 AND creation_id = $2`, [t.org, kept]);
    await f.admin.query(
      `UPDATE engage.website_visitors SET storage_withdrawn_at = now() - interval '1 day'
        WHERE organization_id = $1 AND creation_id = $2`, [t.org, recent]);
    const stats = await runVisitorRetention();
    expect(stats.deletedWithdrawn).toBeGreaterThan(0);
    expect((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1 AND creation_id = $2`, [t.org, kept])).rows[0].n).toBe(0);
    expect((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_visitors WHERE organization_id = $1 AND creation_id = $2`, [t.org, recent])).rows[0].n).toBe(1);

    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    const closed = await call('/visitors', shop.origin, shop.siteKey, { creationId: randomUUID() });
    expect(closed.json.code).toBe('issuance_disabled');
  });
});
