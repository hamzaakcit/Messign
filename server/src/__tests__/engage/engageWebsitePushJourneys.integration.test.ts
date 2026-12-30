/**
 * A journey that starts when a browser subscribes to push, and the welcome push made of it (PX-09, ADR-049), on real Postgres.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushJourneys.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { runJourneyTick } from '../../engage/journeys/engine.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';

describe.skipIf(!adminUrl)('push inside journeys (real Postgres, HTTP)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const real = pushDispatchDeps.sendWebPush;
  const u = () => Math.random().toString(36).slice(2, 10);
  let got: string[] = [];

  interface Site { org: string; admin: string; id: string; origin: string; siteKey: string; version: number }
  interface Sub { id: string; endpoint: string; visitor: { clientConsentId: string; visitorToken: unknown } }

  async function site(): Promise<Site> {
    const t = await f.provisionTenant(`Welcome ${u()}`);
    const org = t.organization.id;
    await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = true, timezone = 'UTC' WHERE organization_id = $1`, [org]);
    const admin = token(t.admin.authUserId, org);
    const origin = `https://shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } });
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
    const s: Site = { org, admin, id, origin, siteKey: '', version: 0 };
    expect((await api(s, '/activate', 'POST', {})).status).toBe(200);
    expect((await api(s, '/mode', 'PUT', { mode: 'live' })).status).toBe(200);
    s.siteKey = String((await api(s, '/keys', 'POST', {})).json.siteKey);
    await api(s, '/consent-policy', 'PUT', { policyText: 'Notifications.', categories: ['essential', 'website_marketing'] });
    s.version = Number(((await api(s, '/consent-policy/publish', 'POST', {})).json as { published: { version: number } }).published.version);
    return s;
  }
  const api = (s: Site, path: string, method = 'GET', body?: unknown) =>
    app.http(`/website/installations/${s.id}${path}`, { token: s.admin, method, ...(body === undefined ? {} : { body: body as object }) });
  const limits = (s: Site, quietHours: unknown, weeklyMax: unknown) => api(s, '/push-limits', 'PUT', { quietHours, weeklyMax });

  async function pub(s: Site, method: string, path: string, body?: unknown) {
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
      method, headers: { origin: s.origin, 'x-site-key': s.siteKey, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  }
  async function newVisitor(s: Site): Promise<Sub['visitor']> {
    const clientConsentId = randomUUID();
    const consent = await pub(s, 'POST', '/consent', {
      requestId: randomUUID(), clientConsentId, policyVersion: s.version,
      choices: [{ category: 'essential', decision: 'granted' }, { category: 'website_marketing', decision: 'granted' }] });
    expect(consent).toMatchObject({ status: 200 });
    const visitor = await pub(s, 'POST', '/visitors', { creationId: randomUUID(), receiptId: consent.json.receiptId });
    expect(visitor).toMatchObject({ status: 201 });
    return { clientConsentId, visitorToken: visitor.json.visitorToken };
  }
  async function subscribe(s: Site, timeZone?: unknown, known?: Sub): Promise<Sub> {
    expect((await pub(s, 'GET', '/push/config')).json.timeZone).toBe(true);
    const visitor = known?.visitor ?? await newVisitor(s);
    const endpoint = `https://fcm.googleapis.com/fcm/send/${u()}${u()}`;
    const r = await pub(s, 'POST', '/push/subscribe', {
      ...visitor, policyVersion: s.version, subscription: { endpoint, keys: { p256dh: 'p', auth: 'a' } }, ...(timeZone === undefined ? {} : { timeZone }) });
    expect(r).toMatchObject({ status: 200 });
    return { id: String(r.json.subscriptionId), endpoint, visitor };
  }
  interface Welcome {
    on: boolean; journeyId: string | null; simple: boolean; heldReason: string | null; content: { title: string; body: string | null } | null;
    results: { waiting: number; sent: number; received: number; clicked: number; notSent: number };
  }
  const welcome = async (s: Site) => (await api(s, '/push-welcome')).json as unknown as Welcome;
  const turnOn = async (s: Site, over: Record<string, unknown> = {}) => api(s, '/push-welcome', 'PUT', { title: 'Hos geldiniz', body: 'Iyi ki geldiniz.', destinationUrl: `${s.origin}/yeni`, ...over });
  const stop = (s: Site) => api(s, '/push-welcome/stop', 'POST', {});
  /** What the minute job does: run the journeys, then send. Returns how many pushes each browser got. */
  const minute = async (s: Site, subs: Sub[], now?: Date) => {
    const tick = await runJourneyTick({ onlyOrganizations: [s.org], ...(now ? { now: () => now } : {}) });
    expect(tick.errors).toBe(0);
    return dispatch(...subs);
  };
  const enrollments = async (s: Site) => (await f.admin.query(
    `SELECT e.id, e.status, e.end_reason, e.profile_id, e.visitor_id, e.trigger_kind, e.cohort,
            (SELECT array_agg(st.outcome ORDER BY st.id) FROM engage.enrollment_steps st WHERE st.enrollment_id = e.id) AS outcomes
       FROM engage.enrollments e WHERE e.organization_id = $1 ORDER BY e.entered_at`, [s.org])).rows as Array<{
         id: string; status: string; end_reason: string | null; profile_id: string | null; visitor_id: string | null; trigger_kind: string; cohort: string; outcomes: string[] | null }>;
  const sendsOf = async (s: Site) => (await f.admin.query(
    `SELECT s.status, s.error_code, k.journey_round, k.journey_step FROM engage.website_push_sends s JOIN engage.website_push_campaigns k ON k.id = s.campaign_id
      WHERE s.organization_id = $1 AND k.journey_version_id IS NOT NULL ORDER BY k.journey_round, s.created_at`, [s.org])).rows as Array<{ status: string; error_code: string | null; journey_round: number; journey_step: string }>;
  /** A journey written in Journeys, approved and running. */
  async function journey(s: Site, definition: Record<string, unknown>): Promise<string> {
    const made = await app.http('/journeys', { token: s.admin, body: { key: `j-${u()}`, name: 'J', definition: { trigger: { type: 'push_subscribed', website: s.id }, ...definition } } });
    expect(made).toMatchObject({ status: 201 });
    const id = (made.json as { journey: { id: string } }).journey.id;
    for (const step of ['approve', 'activate']) expect((await app.http(`/journeys/${id}/versions/1/${step}`, { token: s.admin, body: {} })).status).toBe(200);
    return id;
  }
  /** "HH:MM" in UTC, this many minutes from now. */
  const clock = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString().slice(11, 16);
  const nightNow = () => ({ start: clock(-60), end: clock(60) });
  const dispatch = async (...subs: Sub[]) => {
    got = [];
    await runPushDispatch();
    return subs.map((x) => got.filter((e) => e === x.endpoint).length);
  };

  const ENV = {
    SEND_MODE: 'live', ENGAGE_WEBSITE_ENVIRONMENT: 'production', WEBSITE_VISITOR_ISSUANCE: 'on',
    ENGAGE_MASTER_KEY: master, ENGAGE_MASTER_KEY_ID: 'k1', ENGAGE_VAPID_SUBJECT: 'mailto:test@example.com',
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
    pushDispatchDeps.sendWebPush = (async (sub: { endpoint: string }) => { got.push(sub.endpoint); return { statusCode: 201, body: '', headers: {} }; }) as unknown as typeof real;
  });
  afterEach(() => { pushDispatchDeps.sendWebPush = real; });

  describe('the welcome push', () => {
    it('is off until someone switches it on, and then every new subscriber gets it once', async () => {
      const s = await site();
      await limits(s, null, 3);
      expect(await welcome(s)).toMatchObject({ on: false, journeyId: null, content: null, simple: true, heldReason: null });
      const early = await subscribe(s);
      expect(await minute(s, [early])).toEqual([0]);

      expect(await turnOn(s)).toMatchObject({ status: 200, json: { on: true, simple: true, content: { title: 'Hos geldiniz', body: 'Iyi ki geldiniz.' } } });
      const a = await subscribe(s);
      const b = await subscribe(s);
      expect(await minute(s, [early, a, b])).toEqual([0, 1, 1]);
      expect(await minute(s, [early, a, b])).toEqual([0, 0, 0]);
      expect((await welcome(s)).results).toEqual({ waiting: 0, sent: 2, received: 0, clicked: 0, notSent: 0 });
      const rows = await enrollments(s);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({ status: 'completed', profile_id: null, trigger_kind: 'push_subscribed', cohort: 'treatment', outcomes: ['queued'] });
      expect(rows[0]!.visitor_id).not.toBeNull();
    });

    it('does not come again for a browser that subscribes again, or whose page sends the subscription twice', async () => {
      const s = await site();
      await limits(s, null, null);
      await turnOn(s);
      const a = await subscribe(s);
      const same = () => pub(s, 'POST', '/push/subscribe', { ...a.visitor, policyVersion: s.version, subscription: { endpoint: a.endpoint, keys: { p256dh: 'p', auth: 'a' } } });
      expect((await same()).status).toBe(200);
      expect(await minute(s, [a])).toEqual([1]);
      expect((await pub(s, 'POST', '/push/unsubscribe', { visitorToken: a.visitor.visitorToken, endpoint: a.endpoint })).status).toBe(200);
      expect((await same()).status).toBe(200);
      const moved = await subscribe(s, undefined, a);
      expect(await minute(s, [a, moved])).toEqual([0, 0]);
      expect(await enrollments(s)).toHaveLength(1);
    });

    it('can be changed while it is on, and stopped: what still waits is not sent', async () => {
      const s = await site();
      await limits(s, nightNow(), 3);
      await turnOn(s);
      const night = await subscribe(s, 'UTC');
      expect(await minute(s, [night])).toEqual([0]);
      expect((await welcome(s)).results.waiting).toBe(1);

      expect((await turnOn(s, { title: 'Merhaba' })).json).toMatchObject({ on: true, content: { title: 'Merhaba' }, results: { waiting: 1 } });
      expect((await stop(s)).json).toMatchObject({ on: false, content: { title: 'Merhaba' }, results: { waiting: 0, notSent: 1 } });
      expect(await sendsOf(s)).toMatchObject([{ status: 'failed', error_code: 'journey_stopped' }]);
      await limits(s, null, 3);
      const late = await subscribe(s);
      expect(await minute(s, [night, late])).toEqual([0, 0]);

      expect((await turnOn(s)).json).toMatchObject({ on: true });
      const next = await subscribe(s);
      expect(await minute(s, [night, late, next])).toEqual([0, 0, 1]);
    });

    it('waits for the end of the visitor\'s quiet hours', async () => {
      const s = await site();
      await limits(s, nightNow(), 3);
      await turnOn(s);
      const a = await subscribe(s, 'UTC');
      expect(await minute(s, [a])).toEqual([0]);
      expect(await sendsOf(s)).toMatchObject([{ status: 'queued', error_code: 'quiet_hours' }]);
    });

    it('does not go to someone who left before it was sent', async () => {
      const s = await site();
      await limits(s, null, 3);
      await turnOn(s);
      const a = await subscribe(s);
      await pub(s, 'POST', '/push/unsubscribe', { visitorToken: a.visitor.visitorToken, endpoint: a.endpoint });
      expect(await minute(s, [a])).toEqual([0]);
      expect(await enrollments(s)).toMatchObject([{ status: 'completed', outcomes: ['no_subscription'] }]);
      const id = (await welcome(s)).journeyId!;
      expect((await app.http(`/journeys/${id}/analytics?windowHours=24`, { token: s.admin })).json).toMatchObject({
        browsers: { entered: 1, gone: 1 }, pushes: [], enrollments: { treatment: { entered: 0 }, holdout: { entered: 0 } } });
    });

    it('says why it is held back', async () => {
      const s = await site();
      await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1`, [s.org]);
      expect((await turnOn(s)).json).toMatchObject({ on: true, heldReason: 'tenant_send_disabled' });
      const a = await subscribe(s);
      expect(await minute(s, [a])).toEqual([0]);
      expect(await sendsOf(s)).toMatchObject([{ status: 'queued' }]);
    });

    it('refuses what cannot go out, and keeps the one that is on', async () => {
      const s = await site();
      await turnOn(s);
      for (const bad of [{ title: ' ' }, { destinationUrl: 'https://other.example.com/x' }, { iconUrl: 'http://shop.example.com/i.png' }, { actions: [{ action: 'a', title: 'A' }] }]) {
        expect((await turnOn(s, bad)).status).toBe(400);
      }
      expect(await welcome(s)).toMatchObject({ on: true, content: { title: 'Hos geldiniz' } });
    });

    it('belongs to one shop', async () => {
      const [a, b] = [await site(), await site()];
      await turnOn(a);
      const other = { ...a, admin: b.admin };
      expect((await api(other, '/push-welcome')).status).toBe(404);
      expect((await turnOn(other)).status).toBe(404);
      expect((await stop(other)).status).toBe(404);
      expect(await welcome(a)).toMatchObject({ on: true });
      const stranger = await subscribe(b);
      expect(await minute(b, [stranger])).toEqual([0]);
      expect(await enrollments(b)).toHaveLength(0);
    });

    it('leaves a journey that was changed in Journeys to Journeys', async () => {
      const s = await site();
      await turnOn(s);
      const { journeyId } = await welcome(s);
      const definition = { trigger: { type: 'push_subscribed', website: s.id }, steps: [{ id: 'welcome', type: 'push', title: 'Bir' }, { id: 'wait', type: 'delay', minutes: 60 }, { id: 'second', type: 'push', title: 'Iki' }] };
      expect((await app.http(`/journeys/${journeyId}/versions`, { token: s.admin, body: { definition } })).status).toBe(201);
      expect(await welcome(s)).toMatchObject({ simple: true, content: { title: 'Hos geldiniz' } }); // a draft is not what runs
      for (const step of ['approve', 'activate']) await app.http(`/journeys/${journeyId}/versions/2/${step}`, { token: s.admin, body: {} });
      expect(await welcome(s)).toMatchObject({ on: true, simple: false, content: { title: 'Bir' } });
      expect(await turnOn(s)).toMatchObject({ status: 409, json: { code: 'changed_in_journeys' } });
      expect((await stop(s)).json).toMatchObject({ on: false });
    });
  });

  describe('a journey of several pushes', () => {
    const steps = [{ id: 'one', type: 'push', title: 'Bir' }, { id: 'wait', type: 'delay', minutes: 120 }, { id: 'two', type: 'push', title: 'Iki' }];
    const later = (hours: number) => new Date(Date.now() + hours * 3_600_000);

    it('waits between them, and counts each for the weekly limit', async () => {
      const s = await site();
      await limits(s, null, 1);
      await journey(s, { steps });
      const a = await subscribe(s);
      expect(await minute(s, [a])).toEqual([1]);
      expect(await minute(s, [a], later(1))).toEqual([0]);
      expect(await minute(s, [a], later(3))).toEqual([0]);
      expect(await sendsOf(s)).toMatchObject([{ journey_step: 'one', status: 'accepted' }, { journey_step: 'two', status: 'failed', error_code: 'weekly_limit' }]);
      expect(await enrollments(s)).toMatchObject([{ status: 'completed', outcomes: ['queued', 'elapsed', 'queued'] }]);
    });

    it('sends again when the browser may enter again', async () => {
      const s = await site();
      await limits(s, null, null);
      await journey(s, { re_entry: 'after_exit', steps: [steps[0]] });
      const a = await subscribe(s);
      expect(await minute(s, [a])).toEqual([1]);
      await pub(s, 'POST', '/push/unsubscribe', { visitorToken: a.visitor.visitorToken, endpoint: a.endpoint });
      const again = await pub(s, 'POST', '/push/subscribe', { ...a.visitor, policyVersion: s.version, subscription: { endpoint: a.endpoint, keys: { p256dh: 'p', auth: 'a' } } });
      expect(again.status).toBe(200);
      expect(await minute(s, [a])).toEqual([1]);
      expect((await sendsOf(s)).map((x) => x.journey_round)).toEqual([1, 2]);
    });

    it('goes away with the browser when that is deleted', async () => {
      const s = await site();
      await journey(s, { steps });
      await subscribe(s);
      await runJourneyTick({ onlyOrganizations: [s.org] });
      const [e] = await enrollments(s);
      expect(e).toMatchObject({ status: 'active' });
      await f.engage.withEngageTenant(s.org, (c) => c.query(`DELETE FROM engage.website_visitors WHERE organization_id = $1 AND id = $2`, [s.org, e!.visitor_id]));
      expect(await enrollments(s)).toHaveLength(0);
      expect(await sendsOf(s)).toHaveLength(0);
    });

    it('is not in the list of campaigns, and cannot be paused or sent as one', async () => {
      const s = await site();
      await limits(s, null, null);
      await journey(s, { steps });
      const a = await subscribe(s);
      expect(await minute(s, [a])).toEqual([1]);
      expect(((await api(s, '/push-campaigns')).json as { campaigns: unknown[] }).campaigns).toEqual([]);
      const { id } = (await f.admin.query(`SELECT id FROM engage.website_push_campaigns WHERE organization_id = $1`, [s.org])).rows[0];
      expect((await api(s, `/push-campaigns/${id}`)).status).toBe(404);
      for (const action of ['pause', 'resume', 'cancel', 'send']) expect((await api(s, `/push-campaigns/${id}/${action}`, 'POST', {})).status).toBe(404);
      expect((await api(s, `/push-campaigns/${id}`, 'DELETE')).status).toBe(404);
    });

    it('must open pages of its own website, and the website must be the shop\'s', async () => {
      const [s, other] = [await site(), await site()];
      const check = (website: string, step: Record<string, unknown>) => app.http('/journeys', {
        token: s.admin, body: { key: `j-${u()}`, name: 'J', definition: { trigger: { type: 'push_subscribed', website }, steps: [{ id: 'p', type: 'push', title: 'T', ...step }] } } });
      expect((await check(s.id, { url: `${s.origin}/x`, icon: 'https://cdn.example.com/i.png' })).status).toBe(201);
      expect((await check(s.id, { url: `${other.origin}/x` })).status).toBe(400);
      expect((await check(s.id, { image: 'http://cdn.example.com/i.png' })).status).toBe(400);
      expect((await check(other.id, {})).status).toBe(400);
    });
  });

  // Changing engage.enrollments waits until no other test file writes to it, and one that removes thousands of customers holds it for
  // 20 seconds or more. Hence the time limit.
  it('a subscription is kept when its journey cannot start', async () => {
    const s = await site();
    await turnOn(s);
    await f.admin.query(`ALTER TABLE engage.enrollments ADD CONSTRAINT px09_refuse CHECK (organization_id <> '${s.org}') NOT VALID`);
    try {
      const a = await subscribe(s);
      expect((await f.admin.query(`SELECT status FROM engage.website_push_subscriptions WHERE id = $1`, [a.id])).rows).toEqual([{ status: 'active' }]);
      expect(await enrollments(s)).toHaveLength(0);
    } finally {
      await f.admin.query('ALTER TABLE engage.enrollments DROP CONSTRAINT px09_refuse');
    }
  }, 120_000);
});
