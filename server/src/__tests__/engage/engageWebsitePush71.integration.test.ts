/**
 * Website push, Phase 7.1 (production readiness) on real Postgres: click attribution end to end, test
 * sends, campaign pause/resume, and the click metrics the dashboard reads.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePush71.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';
import { issueClickToken, verifyClickToken } from '../../engage/website/pushClickToken.js';

describe.skipIf(!adminUrl)('website push 7.1 (real Postgres, HTTP)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const real = pushDispatchDeps.sendWebPush;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;
  const TEXT = 'Subscribe to notifications from this shop.';
  const GOOD_ENDPOINT = () => `https://fcm.googleapis.com/fcm/send/${u()}${u()}`;
  let clickOrigin: string;

  interface Tn { org: string; admin: string }
  interface Inst { origin: string; id: string; siteKey: string; version: number }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Px71 ${u()}`);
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

  async function subscribe(inst: Inst): Promise<{ subscriptionId: string; clientConsentId: string; endpoint: string }> {
    const config = await call('GET', '/push/config', inst.origin, inst.siteKey);
    expect(config.status).toBe(200);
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

  async function campaign(t: Tn, inst: Inst, body: Record<string, unknown> = {}) {
    return app.http(`/website/installations/${inst.id}/push-campaigns`, { token: t.admin, body: { name: 'Test', title: 'Hello', ...body } });
  }

  async function pause(t: Tn, inst: Inst, campaignId: string) {
    return app.http(`/website/installations/${inst.id}/push-campaigns/${campaignId}/pause`, { token: t.admin, body: {} });
  }
  async function resume(t: Tn, inst: Inst, campaignId: string) {
    return app.http(`/website/installations/${inst.id}/push-campaigns/${campaignId}/resume`, { token: t.admin, body: {} });
  }

  async function sendRow(sendId: string) {
    const r = await f.admin.query(
      `SELECT status, clicked_action FROM engage.website_push_sends WHERE id = $1`, [sendId],
    );
    return r.rows[0] as { status: string; clicked_action: string | null };
  }

  async function sendIdFor(campaignId: string, subscriptionId: string): Promise<string> {
    const r = await f.admin.query<{ id: string }>(`SELECT id FROM engage.website_push_sends WHERE campaign_id = $1 AND subscription_id = $2`, [campaignId, subscriptionId]);
    return r.rows[0]!.id;
  }

  async function clickCall(payload: Record<string, unknown>) {
    const r = await fetch(`${clickOrigin}/api/engage/website/v1/push/click`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
    const json = await r.json().catch(() => ({})) as Record<string, unknown>;
    return { status: r.status, json };
  }

  async function pushClickedEventCount(org: string, installationId: string): Promise<number> {
    const r = await f.engage.withEngageTenant(org, (c) => c.query(
      `SELECT count(*)::int AS n FROM engage.website_events WHERE installation_id = $1 AND name = 'push_clicked'`, [installationId],
    ));
    return (r.rows[0] as { n: number }).n;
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
    clickOrigin = new URL(app.baseUrl).origin;
    process.env.ENGAGE_WEBSITE_PUBLIC_API_ORIGIN = clickOrigin;
  }, 120_000);
  afterAll(async () => {
    delete process.env.SEND_MODE;
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    delete process.env.ENGAGE_VAPID_SUBJECT;
    delete process.env.ENGAGE_WEBSITE_PUBLIC_API_ORIGIN;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });
  afterEach(() => { pushDispatchDeps.sendWebPush = real; });

  describe('click attribution', () => {
    it('a delivered send carries a verifiable click token, and a click marks it clicked and records push_clicked, idempotently', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      const sendId = await sendIdFor(campaignId, sub.subscriptionId);

      let payload: Record<string, unknown> = {};
      pushDispatchDeps.sendWebPush = async (_sub, body) => { payload = JSON.parse(String(body)); return { statusCode: 201, body: '', headers: {} }; };
      await runPushDispatch();
      expect((await sendRow(sendId)).status).toBe('accepted');

      expect(typeof payload.clickEndpoint).toBe('string');
      expect(typeof payload.clickToken).toBe('string');
      expect(verifyClickToken(payload.clickToken)).toEqual({ sendId, organizationId: t.org });

      const first = await clickCall({ token: payload.clickToken });
      expect(first.status).toBe(200);
      expect(first.json).toEqual({ ok: true });
      expect((await sendRow(sendId)).status).toBe('clicked');
      expect(await pushClickedEventCount(t.org, inst.id)).toBe(1);

      const second = await clickCall({ token: payload.clickToken });
      expect(second.status).toBe(200);
      expect(second.json).toEqual({ ok: true }); // a legitimate duplicate (the browser can fire notificationclick twice)
      expect(await pushClickedEventCount(t.org, inst.id)).toBe(1); // never double-counted
    });

    it('a click after marketing consent was withdrawn is counted, but nothing more is recorded about the visitor', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const sendId = await sendIdFor((created.json.campaign as Record<string, unknown>).id as string, sub.subscriptionId);
      let payload: Record<string, unknown> = {};
      let timeout: number | undefined;
      pushDispatchDeps.sendWebPush = async (_sub, body, options) => { payload = JSON.parse(String(body)); timeout = options.timeout; return { statusCode: 201, body: '', headers: {} }; };
      await runPushDispatch();
      expect(timeout).toBe(10_000); // a push service that never answers must not hold up the rest
      await call('POST', '/consent', inst.origin, inst.siteKey, {
        requestId: randomUUID(), clientConsentId: sub.clientConsentId, policyVersion: inst.version,
        choices: [{ category: 'website_marketing', decision: 'withdrawn' }],
      });
      expect((await clickCall({ token: payload.clickToken })).json).toEqual({ ok: true });
      expect((await sendRow(sendId)).status).toBe('clicked');
      expect(await pushClickedEventCount(t.org, inst.id)).toBe(0);
    });

    it('records which action button was clicked, and drops an action id that is not one of the campaign\'s own', async () => {
      const t = await tenant();
      const inst = await install(t);
      const subA = await subscribe(inst);
      const subB = await subscribe(inst);
      const created = await campaign(t, inst, { actions: [{ action: 'view', title: 'View' }] });
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      const sendA = await sendIdFor(campaignId, subA.subscriptionId);
      const sendB = await sendIdFor(campaignId, subB.subscriptionId);

      const tokens: Record<string, string> = {};
      pushDispatchDeps.sendWebPush = async (s, body) => {
        const p = JSON.parse(String(body)) as { clickToken: string };
        tokens[s.endpoint] = p.clickToken;
        return { statusCode: 201, body: '', headers: {} };
      };
      await runPushDispatch();

      await clickCall({ token: tokens[subA.endpoint], action: 'view' });
      await clickCall({ token: tokens[subB.endpoint], action: 'not-a-real-action' });

      expect((await sendRow(sendA)).clicked_action).toBe('view');
      expect((await sendRow(sendB)).clicked_action).toBeNull();
    });

    it('rejects a forged token (a send id swapped in after signing) without marking anything clicked', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      const sendId = await sendIdFor(campaignId, sub.subscriptionId);

      let token: string = '';
      pushDispatchDeps.sendWebPush = async (_s, body) => { token = (JSON.parse(String(body)) as { clickToken: string }).clickToken; return { statusCode: 201, body: '', headers: {} }; };
      await runPushDispatch();

      const [, organizationId, keyId, sig] = token.split('.');
      const forged = `${randomUUID()}.${organizationId}.${keyId}.${sig}`;
      const r = await clickCall({ token: forged });
      expect(r.status).toBe(400);
      expect(r.json).toEqual({ ok: false });
      expect((await sendRow(sendId)).status).toBe('accepted'); // untouched
    });

    it('a token issued for one organization cannot click a send attributed to another', async () => {
      const a = await tenant();
      const b = await tenant();
      const instA = await install(a);
      const instB = await install(b);
      const subA = await subscribe(instA);
      const subB = await subscribe(instB);
      const createdA = await campaign(a, instA);
      const createdB = await campaign(b, instB);
      const campA = (createdA.json.campaign as Record<string, unknown>).id as string;
      const campB = (createdB.json.campaign as Record<string, unknown>).id as string;
      const sendA = await sendIdFor(campA, subA.subscriptionId);
      const sendB = await sendIdFor(campB, subB.subscriptionId);

      const tokens: Record<string, string> = {};
      pushDispatchDeps.sendWebPush = async (s, body) => {
        tokens[s.endpoint] = (JSON.parse(String(body)) as { clickToken: string }).clickToken;
        return { statusCode: 201, body: '', headers: {} };
      };
      await runPushDispatch();

      // Splice A's send id onto B's (organizationId, keyId, signature) — the signature no longer matches.
      const [sendIdA] = tokens[subA.endpoint]!.split('.');
      const [, orgB, keyIdB, sigB] = tokens[subB.endpoint]!.split('.');
      const crossed = `${sendIdA}.${orgB}.${keyIdB}.${sigB}`;
      const r = await clickCall({ token: crossed });
      expect(r.status).toBe(400);
      expect((await sendRow(sendA)).status).toBe('accepted');
      expect((await sendRow(sendB)).status).toBe('accepted');
    });
  });

  describe('receipts', () => {
    it('takes "received" while the dispatcher still holds the batch, and counts received, closed and clicked apart', async () => {
      const t = await tenant();
      const inst = await install(t);
      const closes = await subscribe(inst);
      const clicks = await subscribe(inst);
      await subscribe(inst); // never reports anything
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;

      const tokens: Record<string, string> = {};
      const early: Array<Record<string, unknown>> = [];
      pushDispatchDeps.sendWebPush = async (s, body) => {
        const p = JSON.parse(String(body)) as { clickToken: string; receipts: boolean };
        tokens[s.endpoint] = p.clickToken;
        if (s.endpoint === closes.endpoint) {
          expect(p.receipts).toBe(true);
          // The transaction that claimed this send is waiting for this very call: a report that needed its row would hang.
          const r = await Promise.race([clickCall({ token: p.clickToken, event: 'received' }), new Promise<null>((done) => { setTimeout(() => done(null), 3000); })]);
          early.push(r?.json ?? { hung: true });
        }
        return { statusCode: 201, body: '', headers: {} };
      };
      await runPushDispatch();
      expect(early).toEqual([{ ok: true }]);

      await clickCall({ token: tokens[closes.endpoint], event: 'closed' });
      await clickCall({ token: tokens[closes.endpoint], event: 'closed' });
      await clickCall({ token: tokens[clicks.endpoint] }); // an older worker file: a click and nothing else
      await clickCall({ token: tokens[clicks.endpoint], event: 'closed' });

      const view = await app.http(`/website/installations/${inst.id}/push-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
      expect(view.json.sendCounts).toEqual({ queued: 0, sending: 0, accepted: 2, failed: 0, clicked: 1 });
      expect(view.json.receipts).toEqual({ received: 2, closed: 1 });
    });

    it('refuses an unknown event and a token of no send, and keeps its limit apart from clicks', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const sendId = await sendIdFor((created.json.campaign as Record<string, unknown>).id as string, sub.subscriptionId);
      let token71 = '';
      pushDispatchDeps.sendWebPush = async (_s, body) => { token71 = (JSON.parse(String(body)) as { clickToken: string }).clickToken; return { statusCode: 201, body: '', headers: {} }; };
      await runPushDispatch();
      expect((await clickCall({ token: token71, event: 'opened' })).status).toBe(400);
      expect((await clickCall({ token: issueClickToken(randomUUID(), t.org), event: 'received' })).status).toBe(400);
      expect((await sendRow(sendId)).status).toBe('accepted'); // neither became a click
      vi.stubEnv('ENGAGE_WEBSITE_PUSH_RECEIPT_PER_IP', '1');
      try {
        clearWebsiteLimits();
        expect((await clickCall({ token: token71, event: 'received' })).status).toBe(200);
        expect((await clickCall({ token: token71, event: 'received' })).status).toBe(429);
        expect((await clickCall({ token: token71 })).status).toBe(200);
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe('campaign click metrics', () => {
    it('reports total clicks, unique clicked sends, CTR over accepted sends, and the per-action breakdown', async () => {
      const t = await tenant();
      const inst = await install(t);
      const clickedWithAction = await subscribe(inst);
      const clickedNoAction = await subscribe(inst);
      const acceptedOnly = await subscribe(inst);
      const created = await campaign(t, inst, { actions: [{ action: 'view', title: 'View' }] });
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;

      const tokens: Record<string, string> = {};
      pushDispatchDeps.sendWebPush = async (s, body) => {
        tokens[s.endpoint] = (JSON.parse(String(body)) as { clickToken: string }).clickToken;
        return { statusCode: 201, body: '', headers: {} };
      };
      await runPushDispatch();

      await clickCall({ token: tokens[clickedWithAction.endpoint], action: 'view' });
      await clickCall({ token: tokens[clickedNoAction.endpoint] });

      const view = await app.http(`/website/installations/${inst.id}/push-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
      expect(view.status).toBe(200);
      const body = view.json as { sendCounts: Record<string, number>; clicks: { totalClicks: number; uniqueClickedSends: number; clickThroughRate: number; byAction: Record<string, number> } };
      expect(body.sendCounts).toEqual({ queued: 0, sending: 0, accepted: 1, failed: 0, clicked: 2 });
      expect(body.clicks.totalClicks).toBe(2);
      expect(body.clicks.uniqueClickedSends).toBe(2);
      expect(body.clicks.clickThroughRate).toBeCloseTo(2 / 3);
      expect(body.clicks.byAction).toEqual({ view: 1 });
      void acceptedOnly;
    });
  });

  describe('test notifications', () => {
    it('sends once, directly, outside the dispatch queue — never counted in a real campaign\'s analytics', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);

      let payload: Record<string, unknown> = {};
      pushDispatchDeps.sendWebPush = async (_s, body) => { payload = JSON.parse(String(body)); return { statusCode: 201, body: '', headers: {} }; };
      const r = await app.http(`/website/installations/${inst.id}/push-test-send`, {
        token: t.admin, body: { subscriptionId: sub.subscriptionId, title: 'Hello there' },
      });
      expect(r.status).toBe(200);
      expect(r.json).toEqual({ status: 'accepted', testId: expect.any(String) });
      expect(payload.title).toBe('[Test] Hello there');

      const sends = await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_push_sends WHERE subscription_id = $1`, [sub.subscriptionId]);
      expect((sends.rows[0] as { n: number }).n).toBe(0);
      const events = await f.engage.withEngageTenant(t.org, (c) => c.query(`SELECT count(*)::int AS n FROM engage.website_events WHERE installation_id = $1 AND name LIKE 'push_%'`, [inst.id]));
      expect((events.rows[0] as { n: number }).n).toBe(0);
    });

    it('follows one test: the browser\'s report can arrive before the send has returned, and no campaign figure moves', async () => {
      const t = await tenant();
      const other = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      let early: { status: number; json: Record<string, unknown> } | null = null;
      let token71 = '';
      pushDispatchDeps.sendWebPush = async (_s, body) => {
        const p = JSON.parse(String(body)) as { clickToken: string; receipts: boolean };
        expect(p.receipts).toBe(true);
        token71 = p.clickToken;
        early = await clickCall({ token: p.clickToken, event: 'received' });
        return { statusCode: 201, body: '', headers: {} };
      };
      const sent = await app.http(`/website/installations/${inst.id}/push-test-send`, { token: t.admin, body: { subscriptionId: sub.subscriptionId, title: 'Hello' } });
      expect(early).toEqual({ status: 200, json: { ok: true } });
      const progress = (who: Tn) => app.http(`/website/installations/${inst.id}/push-tests/${String(sent.json.testId)}`, { token: who.admin, method: 'GET' });
      expect((await progress(t)).json).toEqual({ receivedAt: expect.any(String), clickedAt: null, closedAt: null });
      expect((await progress(other)).status).toBe(404);

      expect((await clickCall({ token: token71 })).json).toEqual({ ok: true });
      expect((await clickCall({ token: token71, event: 'closed' })).json).toEqual({ ok: true });
      expect((await progress(t)).json).toEqual({ receivedAt: expect.any(String), clickedAt: expect.any(String), closedAt: null }); // a close after a click is no dismissal
      expect(await pushClickedEventCount(t.org, inst.id)).toBe(0);

      await f.admin.query(`UPDATE engage.website_push_tests SET created_at = now() - interval '8 days' WHERE id = $1`, [sent.json.testId]);
      pushDispatchDeps.sendWebPush = async () => ({ statusCode: 201, body: '', headers: {} });
      await app.http(`/website/installations/${inst.id}/push-test-send`, { token: t.admin, body: { subscriptionId: sub.subscriptionId, title: 'Again' } });
      expect((await progress(t)).status).toBe(404); // old tests are removed
    });

    it('refuses a test send once marketing consent is withdrawn', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      await call('POST', '/consent', inst.origin, inst.siteKey, {
        requestId: randomUUID(), clientConsentId: sub.clientConsentId, policyVersion: inst.version,
        choices: [{ category: 'website_marketing', decision: 'withdrawn' }],
      });
      const r = await app.http(`/website/installations/${inst.id}/push-test-send`, { token: t.admin, body: { subscriptionId: sub.subscriptionId, title: 'Hello' } });
      expect(r.status).toBe(403);
      expect(r.json.code).toBe('consent_required');
    });

    it('refuses a test send to a subscription from another installation', async () => {
      const t = await tenant();
      const instA = await install(t);
      const instB = await install(t);
      const sub = await subscribe(instA);
      const r = await app.http(`/website/installations/${instB.id}/push-test-send`, { token: t.admin, body: { subscriptionId: sub.subscriptionId, title: 'Hello' } });
      expect(r.status).toBe(404);
    });

    it('rate limits test sends per installation', async () => {
      vi.stubEnv('ENGAGE_WEBSITE_PUSH_TEST_SEND_PER_INSTALL_MIN', '2');
      try {
        const t = await tenant();
        const inst = await install(t);
        const sub = await subscribe(inst);
        pushDispatchDeps.sendWebPush = async () => ({ statusCode: 201, body: '', headers: {} });
        let last: { status: number } = { status: 0 };
        for (let i = 0; i < 3; i++) {
          last = await app.http(`/website/installations/${inst.id}/push-test-send`, { token: t.admin, body: { subscriptionId: sub.subscriptionId, title: `Hello ${i}` } });
        }
        expect(last.status).toBe(429);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('lists active subscriptions for the test-send picker without exposing endpoint or secrets', async () => {
      const t = await tenant();
      const inst = await install(t);
      await subscribe(inst);
      const r = await app.http(`/website/installations/${inst.id}/push-test-candidates`, { token: t.admin, method: 'GET' });
      expect(r.status).toBe(200);
      const candidates = r.json.candidates as Array<Record<string, unknown>>;
      expect(candidates.length).toBeGreaterThan(0);
      for (const c of candidates) expect(Object.keys(c).sort()).toEqual(['browserHint', 'createdAt', 'id', 'lastDeliveredAt']);
    });
  });

  describe('pause and resume', () => {
    it('pause stops a queued send from being claimed; resume lets it through', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      const sendId = await sendIdFor(campaignId, sub.subscriptionId);

      expect((await pause(t, inst, campaignId)).status).toBe(200);
      let calledForThisSend = false;
      pushDispatchDeps.sendWebPush = async (s) => { if (s.endpoint === sub.endpoint) calledForThisSend = true; return { statusCode: 201, body: '', headers: {} }; };
      await runPushDispatch();
      expect(calledForThisSend).toBe(false);
      expect((await sendRow(sendId)).status).toBe('queued');

      const resumed = await resume(t, inst, campaignId);
      expect(resumed.status).toBe(200);
      expect((resumed.json as { status: string }).status).toBe('scheduled');
      await runPushDispatch();
      expect(calledForThisSend).toBe(true);
      expect((await sendRow(sendId)).status).toBe('accepted');
    });

    it('a stale sending-lease is not reclaimed while its campaign is paused, protecting against a worker-restart race', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      const sendId = await sendIdFor(campaignId, sub.subscriptionId);
      // Simulates a worker that claimed this send and then crashed before finishing — same shape
      // claimDueSends already recovers from, except this campaign is now paused.
      await f.admin.query(`UPDATE engage.website_push_sends SET status = 'sending', claimed_at = now() - interval '1 hour' WHERE id = $1`, [sendId]);
      expect((await pause(t, inst, campaignId)).status).toBe(200);

      // Scoped to this send's own endpoint, not a blanket flag — runPushDispatch() sweeps every
      // organization with due work, and other tests in this file leave their own leftover rows behind.
      let calledForThisSend = false;
      pushDispatchDeps.sendWebPush = async (s) => { if (s.endpoint === sub.endpoint) calledForThisSend = true; return { statusCode: 201, body: '', headers: {} }; };
      await runPushDispatch();
      expect(calledForThisSend).toBe(false);
      expect((await sendRow(sendId)).status).toBe('sending'); // left exactly as it was, not touched

      await resume(t, inst, campaignId);
      await runPushDispatch();
      expect(calledForThisSend).toBe(true);
      expect((await sendRow(sendId)).status).toBe('accepted');
    });

    it('refuses to pause what is not pausable, and to resume what is not paused', async () => {
      const t = await tenant();
      const inst = await install(t);
      await subscribe(inst);
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;

      expect((await resume(t, inst, campaignId)).status).toBe(409); // scheduled, not paused
      expect((await pause(t, inst, campaignId)).status).toBe(200);
      expect((await pause(t, inst, campaignId)).status).toBe(409); // already paused
      expect((await resume(t, inst, campaignId)).status).toBe(200);
      expect((await resume(t, inst, campaignId)).status).toBe(409); // not paused any more
    });

    it('can still be canceled while paused, stopping its remaining queued sends', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      const sendId = await sendIdFor(campaignId, sub.subscriptionId);

      expect((await pause(t, inst, campaignId)).status).toBe(200);
      const canceled = await app.http(`/website/installations/${inst.id}/push-campaigns/${campaignId}/cancel`, { token: t.admin, body: {} });
      expect(canceled.status).toBe(200);
      expect((canceled.json as { status: string }).status).toBe('canceled');
      expect((await sendRow(sendId)).status).toBe('failed');
    });

    it('consent withdrawn while paused is still refused after resuming — the push service is never called', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const created = await campaign(t, inst);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      const sendId = await sendIdFor(campaignId, sub.subscriptionId);

      expect((await pause(t, inst, campaignId)).status).toBe(200);
      await call('POST', '/consent', inst.origin, inst.siteKey, {
        requestId: randomUUID(), clientConsentId: sub.clientConsentId, policyVersion: inst.version,
        choices: [{ category: 'website_marketing', decision: 'withdrawn' }],
      });
      let calledForThisSend = false;
      pushDispatchDeps.sendWebPush = async (s) => { if (s.endpoint === sub.endpoint) calledForThisSend = true; return { statusCode: 201, body: '', headers: {} }; };
      await runPushDispatch(); // still paused
      expect(calledForThisSend).toBe(false);

      expect((await resume(t, inst, campaignId)).status).toBe(200);
      await runPushDispatch();
      expect(calledForThisSend).toBe(false); // consent is re-checked at claim time, resumed or not
      expect((await sendRow(sendId)).status).toBe('failed');
    });
  });
});
