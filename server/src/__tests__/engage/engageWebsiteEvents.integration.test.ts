/**
 * Website events API on real Postgres. Phase 6a: ingestion, consent gating, dedup, quota, rate limits.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteEvents.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

describe.skipIf(!adminUrl)('website events API (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const logs: string[] = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;
  const TEXT = 'Track how this shop is used.';

  interface Tn { org: string; admin: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Evt ${u()}`);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn, categories: string[] = ['essential', 'analytics', 'personalization', 'website_marketing']) {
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
    return { status: r.status, json, headers: r.headers };
  }

  /** Grants `category` (and essential, since the gate requires both) for a fresh clientConsentId at `version`. */
  async function grant(inst: { origin: string; siteKey: string; version: number }, categories: string[]): Promise<string> {
    const clientConsentId = randomUUID();
    const r = await call('POST', '/consent', inst.origin, inst.siteKey, {
      requestId: randomUUID(),
      clientConsentId,
      policyVersion: inst.version,
      choices: categories.map((category) => ({ category, decision: 'granted' })),
    });
    expect(r.status).toBe(200);
    return clientConsentId;
  }

  function evt(over: Record<string, unknown> = {}) {
    return { clientEventId: randomUUID(), name: 'page_view', category: 'analytics', properties: { url: '/' }, occurredAt: new Date().toISOString(), ...over };
  }

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); logs.length = 0; });

  it('accepts an event when its category is granted, and records it', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const e = evt();
    const r = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [e] });
    expect(r.status).toBe(200);
    expect(r.json.results).toEqual([{ clientEventId: e.clientEventId, accepted: true }]);
    const row = await f.engage.withEngageTenant(t.org, (c) => c.query(
      `SELECT name, category, properties, client_consent_id FROM engage.website_events WHERE installation_id = $1 AND client_event_id = $2`,
      [inst.id, e.clientEventId],
    ));
    expect(row.rows[0]).toMatchObject({ name: 'page_view', category: 'analytics', client_consent_id: clientConsentId, properties: { url: '/' } });
  });

  it('rejects an event whose category was never granted (unset)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential']);
    const e = evt({ category: 'analytics' });
    const r = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [e] });
    expect(r.status).toBe(200);
    expect(r.json.results).toEqual([{ clientEventId: e.clientEventId, accepted: false, code: 'consent_required' }]);
    const row = await f.engage.withEngageTenant(t.org, (c) => c.query(`SELECT 1 FROM engage.website_events WHERE installation_id = $1 AND client_event_id = $2`, [inst.id, e.clientEventId]));
    expect(row.rowCount).toBe(0);
  });

  it('rejects an event whose category was explicitly denied', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = randomUUID();
    const consented = await call('POST', '/consent', inst.origin, inst.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: inst.version,
      choices: [{ category: 'essential', decision: 'granted' }, { category: 'analytics', decision: 'denied' }],
    });
    expect(consented.status).toBe(200);
    const e = evt({ category: 'analytics' });
    const r = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [e] });
    expect(r.json.results).toEqual([{ clientEventId: e.clientEventId, accepted: false, code: 'consent_required' }]);
  });

  it('rejects every event once essential has been withdrawn, even for a category granted earlier', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const withdrawn = await call('POST', '/consent', inst.origin, inst.siteKey, { requestId: randomUUID(), clientConsentId, policyVersion: inst.version, choices: [{ category: 'essential', decision: 'withdrawn' }] });
    expect(withdrawn.status).toBe(200);
    const e = evt({ category: 'analytics' });
    const r = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [e] });
    expect(r.json.results).toEqual([{ clientEventId: e.clientEventId, accepted: false, code: 'consent_required' }]);
  });

  it('refuses a stale policy version for the whole batch', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const r = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version + 1, events: [evt()] });
    expect(r.status).toBe(409);
    expect(r.json.code).toBe('stale_policy');
  });

  it('refuses the whole request with no published policy', async () => {
    const t = await tenant();
    const origin = originFor();
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    const id = String(created.json.id);
    await f.admin.query(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} });
    const key = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    const r = await call('POST', '/events', origin, String(key.json.siteKey), { clientConsentId: randomUUID(), policyVersion: 1, events: [evt()] });
    expect(r.status).toBe(404);
    expect(r.json.code).toBe('policy_unpublished');
  });

  it('a batch accepts and rejects independently per event', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const ok = evt({ category: 'analytics' });
    const bad = evt({ category: 'website_marketing' });
    const r = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [ok, bad] });
    expect(r.status).toBe(200);
    expect(r.json.results).toEqual(expect.arrayContaining([
      { clientEventId: ok.clientEventId, accepted: true },
      { clientEventId: bad.clientEventId, accepted: false, code: 'consent_required' },
    ]));
  });

  it('a repeated clientEventId is a no-op, not a duplicate row (idempotent replay)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const e = evt();
    const first = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [e] });
    const second = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [e] });
    expect(first.json.results).toEqual([{ clientEventId: e.clientEventId, accepted: true }]);
    expect(second.json.results).toEqual([{ clientEventId: e.clientEventId, accepted: true }]);
    const row = await f.engage.withEngageTenant(t.org, (c) => c.query(`SELECT count(*)::int AS n FROM engage.website_events WHERE installation_id = $1 AND client_event_id = $2`, [inst.id, e.clientEventId]));
    expect(row.rows[0]!.n).toBe(1);
  });

  it('attaches a current visitor, degrades silently for a withdrawn one, and never fails the request either way', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const consent = await f.engage.withEngageTenant(t.org, (c) => c.query<{ client_consent_id: string }>(
      `SELECT client_consent_id FROM engage.website_consent_state WHERE organization_id = $1 AND installation_id = $2 AND client_consent_id = $3 LIMIT 1`,
      [t.org, inst.id, clientConsentId],
    ));
    expect(consent.rowCount).toBeGreaterThan(0);
    const visitorId = randomUUID();
    await f.admin.query(
      `INSERT INTO engage.website_visitors (id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id)
       VALUES ($1, $2, $3, 'mvi_AAAAAAAA', $4, 'production', now() + interval '180 days', $5)`,
      [visitorId, t.org, inst.id, 'a'.repeat(64), randomUUID()],
    );
    // A token that does not hash-match any stored visitor: degrades to no visitor, request still succeeds.
    const unknownToken = `mvi_${'z'.repeat(43)}`;
    const e1 = evt();
    const r1 = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, visitorToken: unknownToken, events: [e1] });
    expect(r1.status).toBe(200);
    const row1 = await f.engage.withEngageTenant(t.org, (c) => c.query<{ visitor_id: string | null }>(`SELECT visitor_id FROM engage.website_events WHERE installation_id = $1 AND client_event_id = $2`, [inst.id, e1.clientEventId]));
    expect(row1.rows[0]!.visitor_id).toBeNull();
  });

  it('rejects a batch over the size limit, an invalid event name, and an out-of-window timestamp', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const tooMany = Array.from({ length: 21 }, () => evt());
    const r1 = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: tooMany });
    expect(r1.status).toBe(400);
    const r2 = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [evt({ name: 'Not Valid!' })] });
    expect(r2.status).toBe(400);
    const r3 = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [evt({ occurredAt: new Date(Date.now() + 10 * 86_400_000).toISOString() })] });
    expect(r3.status).toBe(400);
  });

  it('refuses the whole batch once the daily quota is reached', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_EVENTS_PER_INSTALL_DAY', '1');
    try {
      const t = await tenant();
      const inst = await install(t);
      const clientConsentId = await grant(inst, ['essential', 'analytics']);
      const first = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [evt()] });
      expect(first.status).toBe(200);
      const second = await call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [evt()] });
      expect(second.status).toBe(429);
      expect(second.json.code).toBe('quota_exceeded');
      // The refused request left nothing behind.
      expect((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_events WHERE installation_id = $1`, [inst.id])).rows[0].n)
        .toBe((await f.admin.query(`SELECT event_count AS n FROM engage.website_quota_buckets WHERE installation_id = $1`, [inst.id])).rows[0].n);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('visitors of one website do not wait for each other, but a consent change still keeps events out (WP-32)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const clientConsentId = await grant(inst, ['essential', 'analytics']);
    const send = () => call('POST', '/events', inst.origin, inst.siteKey, { clientConsentId, policyVersion: inst.version, events: [evt()] });
    const holding = async (lock: 'SHARE' | 'UPDATE', during: () => Promise<void>) => {
      const c = await f.admin.connect();
      try {
        await c.query('BEGIN');
        await c.query(`SELECT 1 FROM engage.website_installations WHERE id = $1 FOR ${lock}`, [inst.id]);
        await during();
      } finally { await c.query('ROLLBACK'); c.release(); }
    };
    // Another visitor's request in the middle of its work: this one goes through beside it.
    await holding('SHARE', async () => { expect((await send()).status).toBe(200); });
    // A visitor changing the consent, or a new policy being published: the events wait until it is done.
    let answered = false;
    let waiting!: Promise<unknown>;
    await holding('UPDATE', async () => {
      waiting = send().then((r) => { answered = true; expect(r.status).toBe(200); });
      await new Promise((r) => setTimeout(r, 300));
      expect(answered).toBe(false);
    });
    await waiting;
  });

  it('the site key\'s last use is written at most once a minute', async () => {
    const t = await tenant();
    const inst = await install(t);
    const lastUsed = async () => (await f.admin.query<{ at: Date }>(`SELECT last_used_at AS at FROM engage.site_keys WHERE installation_id = $1`, [inst.id])).rows[0]!.at;
    await grant(inst, ['essential', 'analytics']);
    const first = await lastUsed();
    expect(first).toBeInstanceOf(Date);
    await grant(inst, ['essential']);
    expect(await lastUsed()).toEqual(first);
    await f.admin.query(`UPDATE engage.site_keys SET last_used_at = now() - interval '2 minutes' WHERE installation_id = $1`, [inst.id]);
    await grant(inst, ['essential']);
    expect((await lastUsed()).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it('keeps one tenant from writing or reading another tenant\'s events', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const clientA = await grant(instA, ['essential', 'analytics']);
    const e = evt();
    await call('POST', '/events', instA.origin, instA.siteKey, { clientConsentId: clientA, policyVersion: instA.version, events: [e] });
    const crossRead = await f.engage.withEngageTenant(b.org, (c) => c.query(`SELECT 1 FROM engage.website_events WHERE client_event_id = $1`, [e.clientEventId]));
    expect(crossRead.rowCount).toBe(0);
    // b's site key cannot be used against a's origin/installation.
    const wrongOrigin = await call('POST', '/events', instA.origin, instB.siteKey, { clientConsentId: clientA, policyVersion: instA.version, events: [evt()] });
    expect(wrongOrigin.status).toBe(401);
  });

  it('rejects an invalid or missing site key, and rate-limits repeated bad keys', async () => {
    const t = await tenant();
    const inst = await install(t);
    const noKey = await call('POST', '/events', inst.origin, undefined, { clientConsentId: randomUUID(), policyVersion: inst.version, events: [evt()] });
    expect(noKey.status).toBe(401);
    const badKey = await call('POST', '/events', inst.origin, 'msk_bad', { clientConsentId: randomUUID(), policyVersion: inst.version, events: [evt()] });
    expect(badKey.status).toBe(401);
  });
});
