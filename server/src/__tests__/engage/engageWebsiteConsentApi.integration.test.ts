/**
 * Website consent API on real Postgres. Visitor issuance stays off.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteConsentApi.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

describe.skipIf(!adminUrl)('website consent API (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const logs: string[] = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;
  const TEXT = 'Store a visitor identifier on this browser for this shop.';

  interface Tn { org: string; admin: string; member: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Con ${u()}`);
    const org = t.organization.id;
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status)
       VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`],
    );
    return { org, admin: token(t.admin.authUserId, org), member: token(member, org) };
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

  async function call(method: string, path: string, origin: string, siteKey: string | undefined, body?: unknown) {
    const headers: Record<string, string> = {};
    if (origin) headers.origin = origin;
    if (siteKey) headers['x-site-key'] = siteKey;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json, headers: r.headers };
  }

  const choices = (...items: Array<[string, string]>) => items.map(([category, decision]) => ({ category, decision }));
  function submission(over: Record<string, unknown> = {}) {
    return {
      requestId: randomUUID(),
      clientConsentId: randomUUID(),
      policyVersion: 1,
      choices: choices(['essential', 'granted']),
      ...over,
    };
  }

  async function counts(org: string) {
    const q = async (sql: string) => Number((await f.admin.query(sql, [org])).rows[0].n);
    return {
      requests: await q(`SELECT count(*)::int AS n FROM engage.website_consent_requests WHERE organization_id = $1`),
      webEvents: await q(`SELECT count(*)::int AS n FROM engage.website_consent_events WHERE organization_id = $1`),
      webState: await q(`SELECT count(*)::int AS n FROM engage.website_consent_state WHERE organization_id = $1`),
      consents: await q(`SELECT count(*)::int AS n FROM engage.consents WHERE organization_id = $1`),
      consentState: await q(`SELECT count(*)::int AS n FROM engage.consent_state WHERE organization_id = $1`),
      suppressions: await q(`SELECT count(*)::int AS n FROM engage.suppressions WHERE organization_id = $1`),
      events: await q(`SELECT count(*)::int AS n FROM engage.events WHERE organization_id = $1`),
    };
  }

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
        if (m === 'info') logs.push(args.map((item) => typeof item === 'string' ? item : JSON.stringify(item)).join(' '));
      });
    }
    app = await startEngageApp();
  }, 90_000);

  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    vi.restoreAllMocks();
    await app?.close();
    await f?.teardown();
  });

  beforeEach(() => {
    clearWebsiteLimits();
    logs.length = 0;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
  });

  it('returns only the published policy and writes nothing', async () => {
    const t = await tenant();
    const shop = await install(t);
    const before = await counts(t.org);
    const missing = await call('GET', '/consent/policy', shop.origin, shop.siteKey);
    expect(missing.status).toBe(404);
    expect(missing.json.code).toBe('policy_unpublished');
    expect(missing.headers.get('cache-control')).toBe('no-store');
    expect(missing.headers.get('access-control-allow-credentials')).toBeNull();
    expect(await counts(t.org)).toEqual(before);

    const mismatch = await call('GET', '/consent/policy', 'https://other.example.com', shop.siteKey);
    expect(mismatch.status).toBe(401);
    expect(mismatch.json.code).toBe('invalid_site_key');

    const saved = await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'analytics'] },
    });
    expect(saved.status).toBe(200);
    const published = await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);
    const got = await call('GET', '/consent/policy', shop.origin, shop.siteKey);
    expect(got.status).toBe(200);
    expect(got.json).toEqual({
      version: 1,
      categories: ['essential', 'analytics'],
      textHash: (published.json.published as { textHash: string }).textHash,
      policyText: TEXT,
    });
    expect(got.json).not.toHaveProperty('organizationId');
    expect(got.json).not.toHaveProperty('installationId');
    expect(logs.join('\n')).not.toContain(TEXT);
  });

  it('records one receipt for changed categories and keeps marketing consent untouched', async () => {
    const t = await tenant();
    const shop = await install(t);
    await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'analytics', 'personalization'] },
    });
    expect((await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} })).status).toBe(200);
    const profile = await f.engage.withEngageTenant(t.org, (c) => c.query(
      `INSERT INTO engage.profiles (organization_id, external_id) VALUES ($1, $2) RETURNING id`,
      [t.org, `c-${u()}`],
    ));
    await f.engage.withEngageTenant(t.org, (c) => c.query(
      `INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence)
       VALUES ($1, $2, 'email', 'granted', 'web', '{"text_version":"v1"}')`,
      [t.org, profile.rows[0].id],
    ));
    const before = await counts(t.org);
    const clientConsentId = randomUUID();
    const body = submission({
      clientConsentId,
      choices: choices(['essential', 'granted'], ['analytics', 'denied'], ['personalization', 'granted']),
    });
    const res = await call('POST', '/consent', shop.origin, shop.siteKey, body);
    expect(res.status).toBe(200);
    expect(res.json.receiptId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.json).not.toHaveProperty('organizationId');
    const rows = (await f.admin.query(
      `SELECT category, decision, receipt_id, recorded_at FROM engage.website_consent_events
        WHERE organization_id = $1 AND client_consent_id = $2 ORDER BY category`,
      [t.org, clientConsentId],
    )).rows;
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((row) => row.receipt_id))).toEqual(new Set([res.json.receiptId]));
    expect(new Set(rows.map((row) => new Date(row.recorded_at).toISOString()))).toEqual(new Set([res.json.recordedAt]));
    const after = await counts(t.org);
    expect(after.webEvents).toBe(before.webEvents + 3);
    expect(after.requests).toBe(before.requests + 1);
    expect(after.consents).toBe(before.consents);
    expect(after.consentState).toBe(before.consentState);
    expect(after.suppressions).toBe(before.suppressions);
    expect(after.events).toBe(before.events);
    expect(logs.join('\n')).not.toContain(String(res.json.receiptId));
    expect(logs.join('\n')).not.toContain(clientConsentId);
    expect(logs.join('\n')).not.toContain(TEXT);
  });

  it('rejects a bad body, a disabled category, and a stale version', async () => {
    const t = await tenant();
    const shop = await install(t);
    await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential'] },
    });
    await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    const bad = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      choices: choices(['essential', 'granted'], ['essential', 'denied']),
    }));
    expect(bad.status).toBe(400);
    expect(bad.json.code).toBe('invalid');
    const unknown = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      choices: [{ category: 'essential', decision: 'yes' }],
    }));
    expect(unknown.status).toBe(400);
    const named = await call('POST', '/consent', shop.origin, shop.siteKey, { ...submission(), organizationId: t.org, visitorId: randomUUID() });
    expect(named.status).toBe(400);
    const disabled = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      choices: choices(['analytics', 'granted']),
    }));
    expect(disabled.status).toBe(400);
    expect(disabled.json.code).toBe('category_not_enabled');
    await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: 'Second text', categories: ['essential'] },
    });
    expect((await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} })).status).toBe(200);
    const stale = await call('POST', '/consent', shop.origin, shop.siteKey, submission({ policyVersion: 1 }));
    expect(stale.status).toBe(409);
    expect(stale.json.code).toBe('stale_policy');
    expect(stale.json).not.toHaveProperty('receiptId');
  });

  it('replays the same payload, rejects a changed one, and skips an identical decision', async () => {
    const t = await tenant();
    const shop = await install(t);
    await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'analytics'] },
    });
    await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    const body = submission({ choices: choices(['essential', 'granted'], ['analytics', 'denied']) });
    const first = await call('POST', '/consent', shop.origin, shop.siteKey, body);
    const again = await call('POST', '/consent', shop.origin, shop.siteKey, {
      policyVersion: body.policyVersion,
      clientConsentId: body.clientConsentId,
      requestId: body.requestId,
      choices: [...(body.choices as unknown[])].reverse(),
    });
    expect(again.status).toBe(200);
    expect(again.json).toEqual(first.json);
    const changed = await call('POST', '/consent', shop.origin, shop.siteKey, {
      ...body,
      choices: choices(['essential', 'granted'], ['analytics', 'granted']),
    });
    expect(changed.status).toBe(409);
    expect(changed.json.code).toBe('request_mismatch');
    expect(changed.json).not.toHaveProperty('receiptId');
    const repeat = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      clientConsentId: body.clientConsentId,
      choices: choices(['essential', 'granted']),
    }));
    expect(repeat.status).toBe(200);
    expect(repeat.json.receiptId).not.toBe(first.json.receiptId);
    const events = await f.admin.query(
      `SELECT count(*)::int AS n FROM engage.website_consent_events
        WHERE organization_id = $1 AND client_consent_id = $2 AND category = 'essential'`,
      [t.org, body.clientConsentId],
    );
    expect(events.rows[0].n).toBe(1);
  });

  it('follows the transition rules and rolls back a mixed request', async () => {
    const t = await tenant();
    const shop = await install(t);
    await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'analytics'] },
    });
    await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    const clientConsentId = randomUUID();
    const denyFirst = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      clientConsentId, choices: choices(['analytics', 'denied']),
    }));
    expect(denyFirst.status).toBe(200);
    const deniedAgain = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      clientConsentId, choices: choices(['analytics', 'withdrawn']),
    }));
    expect(deniedAgain.status).toBe(409);
    expect(deniedAgain.json.code).toBe('invalid_transition');
    const grantAfter = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      clientConsentId, choices: choices(['analytics', 'granted']),
    }));
    expect(grantAfter.status).toBe(200);
    const withdraw = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      clientConsentId, choices: choices(['analytics', 'withdrawn']),
    }));
    expect(withdraw.status).toBe(200);
    const grantAgain = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      clientConsentId, choices: choices(['analytics', 'granted']),
    }));
    expect(grantAgain.status).toBe(200);
    const before = await counts(t.org);
    const mixed = await call('POST', '/consent', shop.origin, shop.siteKey, submission({
      clientConsentId,
      choices: choices(['essential', 'granted'], ['analytics', 'denied']),
    }));
    expect(mixed.status).toBe(409);
    expect(mixed.json.code).toBe('invalid_transition');
    expect(await counts(t.org)).toEqual(before);
    const essential = await f.admin.query(
      `SELECT count(*)::int AS n FROM engage.website_consent_events
        WHERE organization_id = $1 AND client_consent_id = $2 AND category = 'essential'`,
      [t.org, clientConsentId],
    );
    expect(essential.rows[0].n).toBe(0);
  });

  it('serializes the same request and conflicting decisions', async () => {
    const t = await tenant();
    const shop = await install(t);
    await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential'] },
    });
    await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    const body = submission();
    const [one, two] = await Promise.all([
      call('POST', '/consent', shop.origin, shop.siteKey, body),
      call('POST', '/consent', shop.origin, shop.siteKey, body),
    ]);
    expect(one.status).toBe(200);
    expect(two.status).toBe(200);
    expect(one.json.receiptId).toBe(two.json.receiptId);
    const dupes = await f.admin.query(
      `SELECT count(*)::int AS n FROM engage.website_consent_events WHERE organization_id = $1 AND request_id = $2`,
      [t.org, body.requestId],
    );
    expect(dupes.rows[0].n).toBe(1);

    const clientConsentId = randomUUID();
    const [granted, denied] = await Promise.all([
      call('POST', '/consent', shop.origin, shop.siteKey, submission({ clientConsentId, choices: choices(['essential', 'granted']) })),
      call('POST', '/consent', shop.origin, shop.siteKey, submission({ clientConsentId, choices: choices(['essential', 'denied']) })),
    ]);
    const events = (await f.admin.query(
      `SELECT decision FROM engage.website_consent_events
        WHERE organization_id = $1 AND client_consent_id = $2 AND category = 'essential' ORDER BY seq`,
      [t.org, clientConsentId],
    )).rows.map((row) => row.decision);
    const state = (await f.admin.query(
      `SELECT decision FROM engage.website_consent_state
        WHERE organization_id = $1 AND client_consent_id = $2 AND category = 'essential'`,
      [t.org, clientConsentId],
    )).rows[0].decision;
    expect(state).toBe('granted');
    if (events.join(',') === 'granted') {
      expect([granted.status, denied.status].sort()).toEqual([200, 409]);
    } else {
      expect(events).toEqual(['denied', 'granted']);
      expect(granted.status).toBe(200);
      expect(denied.status).toBe(200);
    }
  });

  /**
   * The installation-row lock in recordSubmission() serializes every consent write for one
   * installation against every other write for that *same* installation (see ADR-031) - it does
   * not, and must not, serialize unrelated subjects or unrelated installations against each
   * other. Two different visitors hitting the same shop concurrently must both succeed with their
   * own independent state; two different shops (same org) must not block each other at all.
   */
  it('does not serialize or cross-contaminate unrelated subjects or unrelated installations', async () => {
    const t = await tenant();
    const shopA = await install(t);
    const shopB = await install(t);
    for (const shop of [shopA, shopB]) {
      await app.http(`/website/installations/${shop.id}/consent-policy`, {
        token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential'] },
      });
      expect((await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} })).status).toBe(200);
    }
    const subject1 = randomUUID();
    const subject2 = randomUUID();
    const [a1, a2, b1] = await Promise.all([
      call('POST', '/consent', shopA.origin, shopA.siteKey, submission({ clientConsentId: subject1, choices: choices(['essential', 'granted']) })),
      call('POST', '/consent', shopA.origin, shopA.siteKey, submission({ clientConsentId: subject2, choices: choices(['essential', 'denied']) })),
      call('POST', '/consent', shopB.origin, shopB.siteKey, submission({ clientConsentId: subject1, choices: choices(['essential', 'denied']) })),
    ]);
    expect(a1.status).toBe(200);
    expect(a2.status).toBe(200);
    expect(b1.status).toBe(200);
    const stateOf = async (installationId: string, clientConsentId: string) => (await f.admin.query<{ decision: string }>(
      `SELECT decision FROM engage.website_consent_state
        WHERE organization_id = $1 AND installation_id = $2 AND client_consent_id = $3 AND category = 'essential'`,
      [t.org, installationId, clientConsentId],
    )).rows[0]?.decision;
    // Each subject's decision on shop A is exactly what that subject itself submitted there -
    // neither was overwritten or skipped because the other ran "at the same time".
    expect(await stateOf(shopA.id, subject1)).toBe('granted');
    expect(await stateOf(shopA.id, subject2)).toBe('denied');
    // subject1's decision is tracked per installation, not globally: granted on shop A, denied on
    // shop B, both for the exact same clientConsentId, with no interference either direction.
    expect(await stateOf(shopB.id, subject1)).toBe('denied');
  });

  it('waits out a publish and then rejects the old version', async () => {
    const t = await tenant();
    const shop = await install(t);
    await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential'] },
    });
    await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    const next = await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: 'Replacement text', categories: ['essential'] },
    });
    expect(next.status).toBe(200);
    const draftId = String((next.json.draft as { id: string }).id);
    const body = submission();
    const { getEngagePool } = await import('../../engage/db.js');
    const client = await getEngagePool().connect();
    let pending: ReturnType<typeof call> | null = null;
    let committed = false;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_tenant', $1, true)`, [t.org]);
      await client.query(`SELECT engage.publish_website_consent_policy($1::uuid)`, [draftId]);
      pending = call('POST', '/consent', shop.origin, shop.siteKey, body);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await client.query('COMMIT');
      committed = true;
    } finally {
      if (!committed) await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
    const result = await pending!;
    expect(result.status).toBe(409);
    expect(result.json.code).toBe('stale_policy');
    const written = await f.admin.query(
      `SELECT count(*)::int AS n FROM engage.website_consent_events WHERE organization_id = $1 AND request_id = $2`,
      [t.org, body.requestId],
    );
    expect(written.rows[0].n).toBe(0);
    const current = await call('GET', '/consent/policy', shop.origin, shop.siteKey);
    expect(current.json.version).toBe(2);
  }, 20_000);

  it('lets only an admin of that installation edit and publish a draft', async () => {
    const t = await tenant();
    const other = await tenant();
    const shop = await install(t);
    expect((await app.http(`/website/installations/${shop.id}/consent-policy`, { token: t.member })).status).toBe(403);
    expect((await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.member, method: 'PUT', body: { policyText: TEXT, categories: ['essential'] },
    })).status).toBe(403);
    expect((await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.member, body: {} })).status).toBe(403);
    expect((await app.http(`/website/installations/${shop.id}/consent-policy`, { token: other.admin })).status).toBe(404);

    const empty = await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: '   ', categories: [] },
    });
    expect(empty.status).toBe(200);
    const refused = await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect(refused.status).toBe(409);
    expect(refused.json.code).toBe('incomplete');

    const saved = await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'essential'] },
    });
    expect(saved.status).toBe(400);
    const draft = await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'analytics'] },
    });
    expect(draft.status).toBe(200);
    expect((draft.json.draft as { status: string }).status).toBe('draft');
    expect(draft.json.published).toBeNull();
    const published = await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);
    expect((published.json.published as { version: number; policyText: string }).version).toBe(1);
    expect((published.json.published as { policyText: string }).policyText).toBe(TEXT);
    const edited = await app.http(`/website/installations/${shop.id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: 'A later draft', categories: ['essential'] },
    });
    expect((edited.json.draft as { policyText: string }).policyText).toBe('A later draft');
    expect((edited.json.published as { policyText: string; status: string }).policyText).toBe(TEXT);
    expect((edited.json.published as { status: string }).status).toBe('published');
    const second = await app.http(`/website/installations/${shop.id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect((second.json.published as { version: number }).version).toBe(2);
    const versions = second.json.versions as Array<{ status: string; version: number }>;
    expect(versions.map((row) => row.status).sort()).toEqual(['published', 'retired']);
    expect(JSON.stringify(second.json)).not.toContain('clientConsentId');
    expect(second.json).not.toHaveProperty('organizationId');
  });
});
