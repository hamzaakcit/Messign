/**
 * Website push delivery (Phase 7c) on real Postgres: claim-lease dispatch, consent/subscription
 * revalidation at send time, error classification and retry, and the push_delivered analytics event.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushDispatch.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import * as webpush from 'web-push';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';

describe.skipIf(!adminUrl)('website push dispatch (real Postgres, HTTP)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const real = pushDispatchDeps.sendWebPush;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;
  const TEXT = 'Subscribe to notifications from this shop.';
  const GOOD_ENDPOINT = () => `https://fcm.googleapis.com/fcm/send/${u()}${u()}`;

  interface Tn { org: string; admin: string }
  interface Inst { origin: string; id: string; siteKey: string; version: number }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Dispatch ${u()}`);
    await f.admin.query('UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1', [t.organization.id]);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn): Promise<Inst> {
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
    const draft = await app.http(`/website/installations/${id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'website_marketing'] },
    });
    expect(draft.status).toBe(200);
    const published = await app.http(`/website/installations/${id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);
    return { origin, id, siteKey: String(key.json.siteKey), version: Number((published.json as { published?: { version: number } }).published?.version) };
  }

  async function call(method: string, path: string, origin: string, siteKey: string, body?: unknown) {
    const headers: Record<string, string> = { origin, 'x-site-key': siteKey };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  /** A subscription created through the real subscribe endpoint, so the stored ciphertext is the same real
   * encryption dispatch will have to decrypt — not a shortcut seeded row. */
  async function subscribe(inst: Inst): Promise<{ subscriptionId: string; clientConsentId: string; endpoint: string }> {
    const config = await call('GET', '/push/config', inst.origin, inst.siteKey);
    expect(config.status).toBe(200); // mirrors the real SDK flow: generates/loads the installation's VAPID pair
    const clientConsentId = randomUUID();
    const consented = await call('POST', '/consent', inst.origin, inst.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: inst.version,
      choices: [{ category: 'essential', decision: 'granted' }, { category: 'website_marketing', decision: 'granted' }],
    });
    expect(consented.status).toBe(200);
    const visitor = await call('POST', '/visitors', inst.origin, inst.siteKey, { creationId: randomUUID(), receiptId: consented.json.receiptId });
    expect(visitor.status).toBe(201);
    const endpoint = GOOD_ENDPOINT();
    const subscribed = await call('POST', '/push/subscribe', inst.origin, inst.siteKey, {
      clientConsentId, policyVersion: inst.version, visitorToken: visitor.json.visitorToken,
      subscription: { endpoint, keys: { p256dh: 'p256dh-value', auth: 'auth-value' } },
    });
    expect(subscribed.status).toBe(200);
    return { subscriptionId: String(subscribed.json.subscriptionId), clientConsentId, endpoint };
  }

  /** Campaign creation has no API yet (7d) — inserted directly, as every phase in this track does before
   * the layer that will eventually create these rows exists. */
  async function campaign(t: Tn, instId: string, over: Record<string, unknown> = {}): Promise<string> {
    const r = await f.engage.withEngageTenant(t.org, (c) => c.query<{ id: string }>(
      `INSERT INTO engage.website_push_campaigns (organization_id, installation_id, name, title, body, destination_url)
       VALUES ($1, $2, 'Test campaign', $3, $4, $5) RETURNING id`,
      [t.org, instId, over.title ?? 'New arrivals', over.body ?? 'Check them out', over.destinationUrl ?? null],
    ));
    return r.rows[0]!.id;
  }

  async function queueSend(t: Tn, campaignId: string, subscriptionId: string, over: Record<string, unknown> = {}): Promise<string> {
    const r = await f.engage.withEngageTenant(t.org, (c) => c.query<{ id: string }>(
      `INSERT INTO engage.website_push_sends (organization_id, campaign_id, subscription_id, attempt_count, next_attempt_at)
       VALUES ($1, $2, $3, $4, now()) RETURNING id`,
      [t.org, campaignId, subscriptionId, over.attemptCount ?? 0],
    ));
    return r.rows[0]!.id;
  }

  async function sendRow(t: Tn, sendId: string) {
    const r = await f.engage.withEngageTenant(t.org, (c) => c.query(
      `SELECT status, attempt_count, provider_status_code, error_code, next_attempt_at FROM engage.website_push_sends WHERE id = $1`, [sendId],
    ));
    return r.rows[0] as { status: string; attempt_count: number; provider_status_code: number | null; error_code: string | null; next_attempt_at: Date };
  }

  async function subscriptionStatus(t: Tn, subscriptionId: string): Promise<string> {
    const r = await f.engage.withEngageTenant(t.org, (c) => c.query<{ status: string }>(
      `SELECT status FROM engage.website_push_subscriptions WHERE id = $1`, [subscriptionId],
    ));
    return r.rows[0]!.status;
  }

  function webPushError(statusCode: number, headers: Record<string, string> = {}): webpush.WebPushError {
    return new webpush.WebPushError('push service rejected the request', statusCode, headers, '', 'https://fcm.googleapis.com/fcm/send/x');
  }

  beforeAll(async () => {
    process.env.SEND_MODE = 'live';
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    process.env.ENGAGE_VAPID_SUBJECT = 'mailto:test@example.com';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    delete process.env.SEND_MODE;
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    delete process.env.ENGAGE_VAPID_SUBJECT;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });
  afterEach(() => { pushDispatchDeps.sendWebPush = real; });

  it('sends successfully, marks the send accepted, and records a push_delivered event', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const camp = await campaign(t, inst.id, { title: 'Sale starts now', body: 'Up to 50% off' });
    const sendId = await queueSend(t, camp, sub.subscriptionId);

    let seen: { subscription: webpush.PushSubscription; payload: string; options: webpush.RequestOptions } | null = null;
    pushDispatchDeps.sendWebPush = async (subscription, payload, options) => {
      seen = { subscription, payload: String(payload), options };
      return { statusCode: 201, body: '', headers: {} };
    };

    // Not asserting on the aggregate stats here: when this file runs alongside others sharing the same
    // database in one process, runPushDispatch() legitimately sweeps every organization's due work in one
    // tick, so another file's own leftover queued send could inflate the totals. This send's own row, and
    // the exact call the mock received, are what this test is actually about.
    await runPushDispatch();

    const row = await sendRow(t, sendId);
    expect(row.status).toBe('accepted');
    expect(row.provider_status_code).toBe(201);

    expect(seen).not.toBeNull();
    expect(seen!.subscription.endpoint).toBe(sub.endpoint);
    expect(seen!.subscription.keys).toEqual({ p256dh: 'p256dh-value', auth: 'auth-value' });
    expect(JSON.parse(seen!.payload)).toEqual({ title: 'Sale starts now', body: 'Up to 50% off' });
    expect(seen!.options.vapidDetails?.subject).toBe('mailto:test@example.com');
    expect(typeof seen!.options.vapidDetails?.publicKey).toBe('string');

    const events = await f.engage.withEngageTenant(t.org, (c) => c.query(
      `SELECT name, category, client_consent_id FROM engage.website_events WHERE installation_id = $1 AND name = 'push_delivered'`,
      [inst.id],
    ));
    expect(events.rows).toEqual([{ name: 'push_delivered', category: 'website_marketing', client_consent_id: sub.clientConsentId }]);
  });

  it('never calls the push service, and fails the send, once consent has been withdrawn', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const camp = await campaign(t, inst.id);
    const sendId = await queueSend(t, camp, sub.subscriptionId);

    const withdrawn = await call('POST', '/consent', inst.origin, inst.siteKey, {
      requestId: randomUUID(), clientConsentId: sub.clientConsentId, policyVersion: inst.version,
      choices: [{ category: 'website_marketing', decision: 'withdrawn' }],
    });
    expect(withdrawn.status).toBe(200);

    let called = false;
    pushDispatchDeps.sendWebPush = async () => { called = true; return { statusCode: 201, body: '', headers: {} }; };
    await runPushDispatch();

    expect(called).toBe(false);
    const row = await sendRow(t, sendId);
    expect(row.status).toBe('failed');
    expect(row.error_code).toBe('consent_required');
  });

  it('never calls the push service, and fails the send, once the subscription is no longer active', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const camp = await campaign(t, inst.id);
    const sendId = await queueSend(t, camp, sub.subscriptionId);

    await f.engage.withEngageTenant(t.org, (c) => c.query(`UPDATE engage.website_push_subscriptions SET status = 'revoked', revoked_at = now() WHERE id = $1`, [sub.subscriptionId]));

    let called = false;
    pushDispatchDeps.sendWebPush = async () => { called = true; return { statusCode: 201, body: '', headers: {} }; };
    await runPushDispatch();

    expect(called).toBe(false);
    const row = await sendRow(t, sendId);
    expect(row.status).toBe('failed');
    expect(row.error_code).toBe('subscription_not_active');
  });

  it('a 410 Gone invalidates the subscription and fails the send, with no retry', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const camp = await campaign(t, inst.id);
    const sendId = await queueSend(t, camp, sub.subscriptionId);

    pushDispatchDeps.sendWebPush = async () => { throw webPushError(410); };
    await runPushDispatch();

    const row = await sendRow(t, sendId);
    expect(row.status).toBe('failed');
    expect(row.error_code).toBe('gone');
    expect(await subscriptionStatus(t, sub.subscriptionId)).toBe('invalid');
  });

  it('a 429 is retried later, honoring the Retry-After header', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const camp = await campaign(t, inst.id);
    const sendId = await queueSend(t, camp, sub.subscriptionId);
    const before = Date.now();

    pushDispatchDeps.sendWebPush = async () => { throw webPushError(429, { 'retry-after': '120' }); };
    await runPushDispatch();

    const row = await sendRow(t, sendId);
    expect(row.status).toBe('queued');
    expect(row.attempt_count).toBe(1);
    expect(row.next_attempt_at.getTime() - before).toBeGreaterThanOrEqual(115_000);
    expect(await subscriptionStatus(t, sub.subscriptionId)).toBe('active'); // a rate limit says nothing about this subscription
  });

  it('a 500 is retried with backoff, and stops retrying once attempts are exhausted', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const camp = await campaign(t, inst.id);
    const sendId = await queueSend(t, camp, sub.subscriptionId, { attemptCount: 4 }); // one short of MAX_ATTEMPTS (5)

    pushDispatchDeps.sendWebPush = async () => { throw webPushError(503); };
    await runPushDispatch();

    const row = await sendRow(t, sendId);
    expect(row.status).toBe('failed');
    expect(row.error_code).toBe('server_503_exhausted');
  });

  it('an unexpected (non-WebPushError) failure sending to one subscription is treated as a retryable network error, and never blocks a sibling send in the same organization', async () => {
    const t = await tenant();
    const inst = await install(t);
    const bad = await subscribe(inst);
    const good = await subscribe(inst);
    const camp = await campaign(t, inst.id);
    const badSendId = await queueSend(t, camp, bad.subscriptionId);
    const goodSendId = await queueSend(t, camp, good.subscriptionId);

    pushDispatchDeps.sendWebPush = async (subscription) => {
      if (subscription.endpoint === bad.endpoint) throw new Error('boom: not a WebPushError, an unexpected bug');
      return { statusCode: 201, body: '', headers: {} };
    };
    await runPushDispatch();

    const goodRow = await sendRow(t, goodSendId);
    expect(goodRow.status).toBe('accepted');
    const badRow = await sendRow(t, badSendId);
    expect(badRow.status).toBe('queued'); // normalized to a network-class retry, never an uncaught exception
    expect(badRow.error_code).toBe('network');
  });

  it('is idempotent: a second run right after the first sends nothing more for an already-accepted send', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const camp = await campaign(t, inst.id);
    const sendId = await queueSend(t, camp, sub.subscriptionId);

    let calls = 0;
    pushDispatchDeps.sendWebPush = async () => { calls += 1; return { statusCode: 201, body: '', headers: {} }; };
    await runPushDispatch();
    await runPushDispatch();

    // The mock call count, not the second run's aggregate stats (which, sharing one database with other
    // test files in the same process, can include unrelated due work), is what proves this send specifically
    // was claimed only once.
    expect(calls).toBe(1);
    expect((await sendRow(t, sendId)).status).toBe('accepted');
  });

  it('keeps one tenant\'s dispatch from touching another tenant\'s sends', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const subA = await subscribe(instA);
    const subB = await subscribe(instB);
    const campA = await campaign(a, instA.id);
    const campB = await campaign(b, instB.id);
    const sendA = await queueSend(a, campA, subA.subscriptionId);
    const sendB = await queueSend(b, campB, subB.subscriptionId);

    pushDispatchDeps.sendWebPush = async () => ({ statusCode: 201, body: '', headers: {} });
    await runPushDispatch();

    expect((await sendRow(a, sendA)).status).toBe('accepted');
    expect((await sendRow(b, sendB)).status).toBe('accepted');
  });
});
