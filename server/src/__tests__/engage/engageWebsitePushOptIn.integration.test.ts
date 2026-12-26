/**
 * Opt-in steps, asking again and renewing a subscription (PX-08, ADR-048) on real Postgres.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushOptIn.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';

describe.skipIf(!adminUrl)('becoming and staying a subscriber (real Postgres, HTTP)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  let app: TestApp;
  const real = pushDispatchDeps.sendWebPush;
  const u = () => Math.random().toString(36).slice(2, 10);
  let got: string[] = [];

  interface Site { org: string; admin: string; id: string; origin: string; siteKey: string; version: number }
  interface Sub { id: string; endpoint: string; renewToken: string; clientConsentId: string; visitorToken: string }

  const api = (s: Site, path: string, method = 'GET', body?: unknown) =>
    app.http(`/website/installations/${s.id}${path}`, { token: s.admin, method, ...(body === undefined ? {} : { body: body as object }) });
  async function pub(s: Site, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
      method, headers: { origin: s.origin, 'x-site-key': s.siteKey, 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  }
  async function site(): Promise<Site> {
    const t = await f.provisionTenant(`Opt-in ${u()}`);
    const org = t.organization.id;
    await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = true, timezone = 'UTC' WHERE organization_id = $1`, [org]);
    const admin = token(t.admin.authUserId, org);
    const origin = `https://shop-${u()}.example.com`;
    const id = String((await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } })).json.id);
    await f.admin.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
    const s: Site = { org, admin, id, origin, siteKey: '', version: 0 };
    expect((await api(s, '/activate', 'POST', {})).status).toBe(200);
    expect((await api(s, '/mode', 'PUT', { mode: 'live' })).status).toBe(200);
    expect((await api(s, '/push-limits', 'PUT', { quietHours: null, weeklyMax: null })).status).toBe(200);
    s.siteKey = String((await api(s, '/keys', 'POST', {})).json.siteKey);
    s.version = await policy(s);
    return s;
  }
  async function policy(s: Site): Promise<number> {
    await api(s, '/consent-policy', 'PUT', { policyText: `Notifications ${u()}.`, categories: ['essential', 'analytics', 'website_marketing'] });
    return Number(((await api(s, '/consent-policy/publish', 'POST', {})).json as { published: { version: number } }).published.version);
  }
  const address = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${u()}${u()}`, keys: { p256dh: 'p', auth: 'a' } });
  const decide = (s: Site, clientConsentId: string, choices: object[], policyVersion = s.version) =>
    pub(s, 'POST', '/consent', { requestId: randomUUID(), clientConsentId, policyVersion, choices });
  async function subscribe(s: Site, known?: Sub): Promise<Sub> {
    const clientConsentId = known?.clientConsentId ?? randomUUID();
    let visitorToken = known?.visitorToken;
    if (!visitorToken) {
      const consent = await decide(s, clientConsentId, [{ category: 'essential', decision: 'granted' }, { category: 'website_marketing', decision: 'granted' }]);
      visitorToken = String((await pub(s, 'POST', '/visitors', { creationId: randomUUID(), receiptId: consent.json.receiptId })).json.visitorToken);
    }
    const subscription = address();
    const r = await pub(s, 'POST', '/push/subscribe', { clientConsentId, visitorToken, policyVersion: s.version, subscription });
    expect(r).toMatchObject({ status: 200, json: { renewToken: expect.any(String) } });
    return { id: String(r.json.subscriptionId), endpoint: subscription.endpoint, renewToken: String(r.json.renewToken), clientConsentId, visitorToken };
  }
  const renew = (s: Site, renewToken: unknown, subscription: unknown = address()) => pub(s, 'POST', '/push/renew', { token: renewToken, subscription });
  const rows = async (s: Site) => (await f.admin.query(
    `SELECT id, status, renewed_at FROM engage.website_push_subscriptions WHERE installation_id = $1 ORDER BY created_at`, [s.id])).rows as Array<{ id: string; status: string; renewed_at: Date | null }>;
  const status = (s: Site, sub: Sub, endpoint = sub.endpoint) =>
    pub(s, 'POST', '/push/status', { visitorToken: sub.visitorToken, clientConsentId: sub.clientConsentId, endpoint });

  const ENV = {
    SEND_MODE: 'live', ENGAGE_WEBSITE_ENVIRONMENT: 'production', WEBSITE_VISITOR_ISSUANCE: 'on',
    ENGAGE_MASTER_KEY: randomBytes(32).toString('hex'), ENGAGE_MASTER_KEY_ID: 'k1', ENGAGE_VAPID_SUBJECT: 'mailto:test@example.com',
  };
  beforeAll(async () => {
    Object.assign(process.env, ENV);
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    for (const name of Object.keys(ENV)) delete process.env[name];
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => {
    clearWebsiteLimits();
    got = [];
    pushDispatchDeps.sendWebPush = (async (sub: { endpoint: string }) => { got.push(sub.endpoint); return { statusCode: 201, body: '', headers: {} }; }) as unknown as typeof real;
  });
  afterEach(() => { pushDispatchDeps.sendWebPush = real; });

  describe('renewing', () => {
    it('gives the same subscription the new address, and what waits goes there', async () => {
      const s = await site();
      const sub = await subscribe(s);
      expect((await api(s, '/push-campaigns', 'POST', { name: 'C', title: 'T' })).status).toBe(201);
      const next = address();
      expect(await renew(s, sub.renewToken, next)).toEqual({ status: 200, json: { status: 'active' } });
      expect(await rows(s)).toMatchObject([{ id: sub.id, status: 'active', renewed_at: expect.any(Date) }]);
      await runPushDispatch();
      expect(got.filter((e) => e === next.endpoint || e === sub.endpoint)).toEqual([next.endpoint]);
      // The same token works the next time too, and for the page's own check.
      expect((await renew(s, sub.renewToken)).status).toBe(200);
    });

    it('brings back a subscription that the push service had ended: the status answer says so', async () => {
      const s = await site();
      const sub = await subscribe(s);
      expect((await status(s, sub)).json).toEqual({ eligible: true, subscribed: true, renewToken: sub.renewToken });
      await f.admin.query(`UPDATE engage.website_push_subscriptions SET status = 'invalid' WHERE id = $1`, [sub.id]);
      const lost = await status(s, sub);
      expect(lost.json).toEqual({ eligible: true, subscribed: false, renewToken: sub.renewToken });
      const next = address();
      expect((await renew(s, lost.json.renewToken, next)).status).toBe(200);
      expect((await status(s, sub, next.endpoint)).json).toMatchObject({ subscribed: true });
    });

    it('never brings back who unsubscribed or withdrew', async () => {
      const s = await site();
      const [left, withdrew, noMarketing] = [await subscribe(s), await subscribe(s), await subscribe(s)];
      await pub(s, 'POST', '/push/unsubscribe', { visitorToken: left.visitorToken, endpoint: left.endpoint });
      expect(await renew(s, left.renewToken)).toMatchObject({ status: 410, json: { code: 'ended' } });
      expect((await status(s, left)).json).toEqual({ eligible: true, subscribed: false }); // no token either

      expect((await decide(s, withdrew.clientConsentId, [{ category: 'essential', decision: 'withdrawn' }])).status).toBe(200);
      expect(await renew(s, withdrew.renewToken)).toMatchObject({ status: 410 });

      expect((await decide(s, noMarketing.clientConsentId, [{ category: 'website_marketing', decision: 'withdrawn' }])).status).toBe(200);
      expect(await renew(s, noMarketing.renewToken)).toMatchObject({ status: 403, json: { code: 'consent_required' } });
      expect((await rows(s)).filter((r) => r.renewed_at)).toEqual([]);
    });

    it('waits for a new answer after the policy changed', async () => {
      const s = await site();
      const sub = await subscribe(s);
      await policy(s);
      expect(await renew(s, sub.renewToken)).toMatchObject({ status: 403, json: { code: 'consent_required' } });
    });

    it('leaves the newer one when the browser subscribed with that address in the meantime', async () => {
      const s = await site();
      const old = await subscribe(s);
      const fresh = await subscribe(s, old);
      expect(await renew(s, old.renewToken, { endpoint: fresh.endpoint, keys: { p256dh: 'p', auth: 'a' } })).toMatchObject({ status: 410, json: { code: 'replaced' } });
      expect(await rows(s)).toMatchObject([{ id: old.id, status: 'invalid' }, { id: fresh.id, status: 'active' }]);
    });

    it('takes only its own token, a real push service, and nothing more', async () => {
      const [a, b] = [await site(), await site()];
      const [sub, other] = [await subscribe(a), await subscribe(b)];
      expect(await renew(b, sub.renewToken)).toMatchObject({ status: 403, json: { code: 'invalid_token' } });
      expect(await renew(a, other.renewToken)).toMatchObject({ status: 403 });
      const parts = sub.renewToken.split('.');
      for (const bad of ['', 7, null, `${other.id}.${parts.slice(1).join('.')}`, `${sub.renewToken}x`]) expect((await renew(a, bad)).status).toBe(403);
      for (const where of ['http://127.0.0.1/x', 'https://evil.example.com/x', '']) expect((await renew(a, sub.renewToken, { endpoint: where, keys: { p256dh: 'p', auth: 'a' } })).status).toBe(400);
      expect((await pub(a, 'POST', '/push/renew', { token: sub.renewToken, subscription: address(), visitorToken: 'x' })).status).toBe(400);
      expect((await pub(a, 'POST', '/push/renew', { token: sub.renewToken, subscription: address() }, { origin: b.origin })).status).toBe(401);
      expect(await rows(a)).toMatchObject([{ status: 'active', renewed_at: null }]);
    });
  });

  describe('asking again', () => {
    it('starts at 14 days, can be changed, and the website code hears it', async () => {
      const s = await site();
      expect((await api(s, '/push-opt-in')).json).toMatchObject({ askAgainDays: 14, days: 30 });
      expect((await pub(s, 'POST', '/popup-campaigns', {})).json).toEqual({ campaigns: [], pushAskAgainDays: 14 });
      expect((await api(s, '/push-opt-in', 'PUT', { askAgainDays: 60 })).json).toEqual({ askAgainDays: 60 });
      expect((await pub(s, 'POST', '/popup-campaigns', {})).json).toMatchObject({ pushAskAgainDays: 60 });
      for (const bad of [0, 366, 2.5, '14', null, undefined]) expect((await api(s, '/push-opt-in', 'PUT', { askAgainDays: bad })).status).toBe(400);
      expect((await api(s, '/push-opt-in')).json).toMatchObject({ askAgainDays: 60 });
    });
  });

  describe('the steps', () => {
    const button = (action: object) => ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'b1', type: 'button', props: { label: 'Go', action } }] } });
    async function popup(s: Site, name: string, action: object): Promise<{ campaignId: string; versionId: string }> {
      const created = await api(s, '/popup-campaigns', 'POST', { name, format: 'centered_modal' });
      const campaignId = String(created.json.id);
      const draft = await api(s, `/popup-campaigns/${campaignId}/draft`, 'PUT', { designDocument: button(action) });
      expect(draft).toMatchObject({ status: 200 });
      expect((await api(s, `/popup-campaigns/${campaignId}/publish`, 'POST', {})).status).toBe(200);
      const versionId = (await f.admin.query(`SELECT id FROM engage.website_popup_campaign_versions WHERE campaign_id = $1`, [campaignId])).rows[0].id as string;
      return { campaignId, versionId };
    }
    const event = (s: Site, browser: string, name: string, properties: object, daysAgo = 0) => f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at)
       VALUES ($1, $2, $3, $4, $5, 'analytics', 1, $6::jsonb, now() - make_interval(days => $7))`,
      [s.org, s.id, browser, `seed-${randomUUID()}`, name, JSON.stringify(properties), daysAgo]);

    it('count each browser once, with the furthest it came, per pop-up and together', async () => {
      const s = await site();
      const [a, b, news] = [await popup(s, 'A', { type: 'enable_push' }), await popup(s, 'B', { type: 'enable_push' }), await popup(s, 'News', { type: 'close' })];
      const saw = (browser: string, p: typeof a) => event(s, browser, 'popup_impression', p);
      const pressed = (browser: string, p: typeof a) => event(s, browser, 'popup_click', { ...p, action: 'enable_push' });
      const ended = (browser: string, step: string, campaignId?: string) => event(s, browser, 'push_opt_in', { step, ...(campaignId ? { campaignId } : {}) });
      const [only, twice, refused, gone, both, phone, own] = Array.from({ length: 7 }, () => randomUUID()) as [string, string, string, string, string, string, string];
      await saw(only, a); await saw(only, a);
      await saw(twice, a); await pressed(twice, a); await ended(twice, 'unanswered', a.campaignId); await pressed(twice, a); await ended(twice, 'subscribed', a.campaignId);
      await saw(refused, a); await pressed(refused, a); await ended(refused, 'refused', a.campaignId);
      await saw(gone, a); await pressed(gone, a);
      await saw(both, a); await saw(both, b); await pressed(both, b); await ended(both, 'subscribed', b.campaignId);
      await pressed(phone, b); await ended(phone, 'home_screen', b.campaignId); // the impression was lost on the way
      await ended(own, 'no_file');
      // None of these counts: another kind of pop-up, a campaign that is not here, a step nobody knows without a campaign of ours.
      await saw(randomUUID(), news); await event(s, randomUUID(), 'popup_click', { ...news, action: 'close' });
      await ended(randomUUID(), 'subscribed', randomUUID());
      await event(s, randomUUID(), 'popup_impression', { campaignId: a.campaignId, versionId: 'x' });

      const ends = (over: object) => ({ subscribed: 0, refused: 0, unanswered: 0, home_screen: 0, no_file: 0, failed: 0, unknown: 0, ...over });
      const { json } = await api(s, '/push-opt-in');
      expect(json.popups).toEqual([
        { campaignId: a.campaignId, name: 'A', shown: 5, pressed: 3, ends: ends({ subscribed: 1, refused: 1, unknown: 1 }) },
        { campaignId: b.campaignId, name: 'B', shown: 2, pressed: 2, ends: ends({ subscribed: 1, home_screen: 1 }) },
      ]);
      expect(json.total).toEqual({ shown: 6, pressed: 5, ends: ends({ subscribed: 2, refused: 1, unknown: 1, home_screen: 1 }) });
      expect(json.ownButton).toEqual({ shown: 1, pressed: 1, ends: ends({ no_file: 1 }) });
    });

    it('keep to the period, and count subscribers from the subscriptions', async () => {
      const s = await site();
      const a = await popup(s, 'A', { type: 'enable_push' });
      await event(s, randomUUID(), 'popup_impression', a, 1);
      await event(s, randomUUID(), 'popup_impression', a, 20);
      const [stays, left, old] = [await subscribe(s), await subscribe(s), await subscribe(s)];
      await pub(s, 'POST', '/push/unsubscribe', { visitorToken: left.visitorToken, endpoint: left.endpoint });
      await renew(s, stays.renewToken);
      await f.admin.query(`UPDATE engage.website_push_subscriptions SET created_at = now() - interval '40 days' WHERE id = $1`, [old.id]);
      expect((await api(s, '/push-opt-in?days=7')).json).toMatchObject({ days: 7, total: { shown: 1 }, subscribers: { now: 2, added: 2, ended: 1, renewed: 1 }, ownButton: null });
      expect((await api(s, '/push-opt-in?days=90')).json).toMatchObject({ total: { shown: 2 }, subscribers: { now: 2, added: 3 } });
      for (const bad of ['1', 'x', '365']) expect((await api(s, `/push-opt-in?days=${bad}`)).status).toBe(400);
    });

    it('belong to one website', async () => {
      const [a, b] = [await site(), await site()];
      await event(a, randomUUID(), 'push_opt_in', { step: 'subscribed' });
      expect((await api(b, '/push-opt-in')).json).toMatchObject({ ownButton: null, popups: [] });
      const other = { ...a, admin: b.admin };
      expect((await api(other, '/push-opt-in')).status).toBe(404);
      expect((await api(other, '/push-opt-in', 'PUT', { askAgainDays: 3 })).status).toBe(404);
    });
  });
});
