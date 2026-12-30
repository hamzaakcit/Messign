/**
 * A journey that starts when a subscribed browser leaves a cart, and the cart reminder made of it (PX-10, ADR-059), on real Postgres.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteCartReminder.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { runEnrollment, runJourneyTick } from '../../engage/journeys/engine.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';

describe.skipIf(!adminUrl)('a cart left on the website (real Postgres, HTTP)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const real = pushDispatchDeps.sendWebPush;
  const u = () => Math.random().toString(36).slice(2, 10);
  let got: string[] = [];

  interface Site { org: string; admin: string; id: string; origin: string; siteKey: string; version: number }
  interface Visitor { clientConsentId: string; visitorToken: unknown }
  interface Sub { endpoint: string; visitor: Visitor }
  interface Reminder {
    on: boolean; journeyId: string | null; simple: boolean; afterMinutes: number | null; closedFirst: number; heldReason: string | null;
    content: { title: string } | null; reports: { cart: string | null; order: string | null };
    results: { waiting: number; sent: number; received: number; clicked: number; notSent: number };
  }

  const api = (s: Site, path: string, method = 'GET', body?: unknown) =>
    app.http(`/website/installations/${s.id}${path}`, { token: s.admin, method, ...(body === undefined ? {} : { body: body as object }) });
  async function pub(s: Site, method: string, path: string, body?: unknown) {
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
      method, headers: { origin: s.origin, 'x-site-key': s.siteKey, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  }
  async function site(): Promise<Site> {
    const t = await f.provisionTenant(`Cart ${u()}`);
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
    s.siteKey = String((await api(s, '/keys', 'POST', {})).json.siteKey);
    await api(s, '/consent-policy', 'PUT', { policyText: 'Text.', categories: ['essential', 'analytics', 'website_marketing'] });
    s.version = Number(((await api(s, '/consent-policy/publish', 'POST', {})).json as { published: { version: number } }).published.version);
    await limits(s, null, null);
    return s;
  }
  const limits = (s: Site, quietHours: unknown, weeklyMax: unknown) => api(s, '/push-limits', 'PUT', { quietHours, weeklyMax });
  async function visit(s: Site): Promise<Visitor> {
    const clientConsentId = randomUUID();
    const consent = await pub(s, 'POST', '/consent', {
      requestId: randomUUID(), clientConsentId, policyVersion: s.version,
      choices: ['essential', 'analytics', 'website_marketing'].map((category) => ({ category, decision: 'granted' })) });
    expect(consent).toMatchObject({ status: 200 });
    const visitor = await pub(s, 'POST', '/visitors', { creationId: randomUUID(), receiptId: consent.json.receiptId });
    expect(visitor).toMatchObject({ status: 201 });
    return { clientConsentId, visitorToken: visitor.json.visitorToken };
  }
  async function subscribe(s: Site, visitor?: Visitor, timeZone?: string): Promise<Sub> {
    expect((await pub(s, 'GET', '/push/config')).status).toBe(200); // as the script does; it makes the website's key
    const who = visitor ?? await visit(s);
    const endpoint = `https://fcm.googleapis.com/fcm/send/${u()}${u()}`;
    expect(await pub(s, 'POST', '/push/subscribe', {
      ...who, policyVersion: s.version, subscription: { endpoint, keys: { p256dh: 'p', auth: 'a' } }, ...(timeZone ? { timeZone } : {}) })).toMatchObject({ status: 200 });
    return { endpoint, visitor: who };
  }
  /** What the page reports, all in one request and in this order. */
  async function report(s: Site, who: Visitor, ...names: string[]) {
    const r = await pub(s, 'POST', '/events', {
      ...who, policyVersion: s.version, events: names.map((name) => ({ clientEventId: randomUUID(), name, category: 'analytics', occurredAt: new Date().toISOString() })) });
    expect(r).toMatchObject({ status: 200 });
    expect((r.json as { results: Array<{ accepted: boolean }> }).results.every((x) => x.accepted)).toBe(true);
  }
  /** A website that reports its carts and orders, with the reminder on. */
  async function shop(over: Record<string, unknown> = {}): Promise<Site> {
    const s = await site();
    await report(s, await visit(s), 'cart_add', 'order_completed');
    expect(await turnOn(s, over)).toMatchObject({ status: 200, json: { on: true } });
    return s;
  }
  const turnOn = (s: Site, over: Record<string, unknown> = {}) => api(s, '/push-cart', 'PUT', { title: 'Sepetiniz sizi bekliyor', destinationUrl: `${s.origin}/sepet`, afterMinutes: 60, ...over });
  const reminder = async (s: Site) => (await api(s, '/push-cart')).json as unknown as Reminder;
  const inMinutes = (n: number) => new Date(Date.now() + n * 60_000);
  /** What the minute job does this many minutes from now. Returns how many pushes each browser got. */
  async function after(s: Site, minutes: number, ...subs: Sub[]): Promise<number[]> {
    expect((await runJourneyTick({ onlyOrganizations: [s.org], now: () => inMinutes(minutes) })).errors).toBe(0);
    got = [];
    await runPushDispatch();
    return subs.map((x) => got.filter((e) => e === x.endpoint).length);
  }
  const enrollments = async (s: Site) => (await f.admin.query(
    `SELECT id, status, end_reason, next_run_at, profile_id, trigger_kind FROM engage.enrollments WHERE organization_id = $1 ORDER BY created_at`, [s.org])).rows as Array<{
      id: string; status: string; end_reason: string | null; next_run_at: Date; profile_id: string | null; trigger_kind: string }>;
  const sendsOf = async (s: Site) => (await f.admin.query(
    `SELECT s.status, s.error_code FROM engage.website_push_sends s WHERE s.organization_id = $1 ORDER BY s.created_at`, [s.org])).rows as Array<{ status: string; error_code: string | null }>;
  async function journey(s: Site, definition: Record<string, unknown>) {
    const made = await app.http('/journeys', { token: s.admin, body: { key: `j-${u()}`, name: 'J', definition } });
    expect(made).toMatchObject({ status: 201 });
    const id = (made.json as { journey: { id: string } }).journey.id;
    expect((await app.http(`/journeys/${id}/versions/1/approve`, { token: s.admin, body: {} })).status).toBe(200);
    return app.http(`/journeys/${id}/versions/1/activate`, { token: s.admin, body: {} });
  }
  /** Quiet hours that are on right now, in UTC. */
  const morning = async (s: Site) => {
    await limits(s, null, null);
    await f.admin.query(`UPDATE engage.website_push_sends SET next_attempt_at = now() WHERE organization_id = $1 AND status = 'queued'`, [s.org]);
  };
  const nightNow = () => {
    const clock = (m: number) => new Date(Date.now() + m * 60_000).toISOString().slice(11, 16);
    return { start: clock(-60), end: clock(60) };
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

  describe('who gets it', () => {
    it('a subscriber who left a cart gets one push after the wait, and no customer is made', async () => {
      const s = await shop();
      const a = await subscribe(s);
      await report(s, a.visitor, 'page_view', 'cart_add');
      expect(await after(s, 0, a)).toEqual([0]);
      expect(await after(s, 58, a)).toEqual([0]);
      expect(await after(s, 61, a)).toEqual([1]);
      expect(await after(s, 200, a)).toEqual([0]);
      expect(await enrollments(s)).toMatchObject([{ status: 'completed', profile_id: null, trigger_kind: 'cart_left' }]);
      expect(await reminder(s)).toMatchObject({ on: true, afterMinutes: 60, closedFirst: 0, results: { sent: 1, waiting: 0, notSent: 0 } });
    });

    it('nobody without a cart, without a subscription, or after unsubscribing', async () => {
      const s = await shop();
      const looked = await subscribe(s);
      await report(s, looked.visitor, 'page_view', 'product_viewed');
      await report(s, await visit(s), 'cart_add');
      expect(await enrollments(s)).toHaveLength(0);
      const left = await subscribe(s);
      await report(s, left.visitor, 'cart_add');
      expect((await pub(s, 'POST', '/push/unsubscribe', { visitorToken: left.visitor.visitorToken, endpoint: left.endpoint })).status).toBe(200);
      expect(await after(s, 61, looked, left)).toEqual([0, 0]);
      expect(await sendsOf(s)).toHaveLength(0);
    });

    it('somebody who subscribes with a cart already filled, but not when it is ordered already', async () => {
      const s = await shop();
      const [open, ordered] = [await visit(s), await visit(s)];
      await report(s, open, 'cart_add');
      await report(s, ordered, 'cart_add');
      await report(s, ordered, 'order_completed');
      const [a, b] = [await subscribe(s, open), await subscribe(s, ordered)];
      expect(await enrollments(s)).toHaveLength(1);
      expect(await after(s, 61, a, b)).toEqual([1, 0]);
    });

    it('only the subscribers of that website and shop', async () => {
      const [s, other] = [await shop(), await site()];
      const stranger = await subscribe(other);
      await report(other, stranger.visitor, 'cart_add');
      expect(await after(other, 61, stranger)).toEqual([0]);
      const spy = { ...s, admin: other.admin };
      expect((await api(spy, '/push-cart')).status).toBe(404);
      expect((await turnOn(spy)).status).toBe(404);
      expect((await api(spy, '/push-cart/stop', 'POST', {})).status).toBe(404);
      expect(await reminder(s)).toMatchObject({ on: true });
    });
  });

  describe('an order cancels it', () => {
    it.each(['order_completed', 'cart_cleared'])('%s before the reminder', async (closed) => {
      const s = await shop();
      const a = await subscribe(s);
      await report(s, a.visitor, 'cart_add');
      await report(s, a.visitor, closed);
      expect(await enrollments(s)).toMatchObject([{ status: 'exited', end_reason: 'exit_event' }]);
      expect(await after(s, 61, a)).toEqual([0]);
      expect(await reminder(s)).toMatchObject({ closedFirst: 1, results: { sent: 0, waiting: 0, notSent: 0 } });
    });

    it('also when the reminder already waits for the morning', async () => {
      const s = await shop();
      await limits(s, nightNow(), null);
      const [buys, waits] = [await subscribe(s, undefined, 'UTC'), await subscribe(s, undefined, 'UTC')];
      await report(s, buys.visitor, 'cart_add');
      await report(s, waits.visitor, 'cart_add');
      expect(await after(s, 61, buys, waits)).toEqual([0, 0]);
      expect(await reminder(s)).toMatchObject({ results: { waiting: 2 } });
      await report(s, buys.visitor, 'order_completed');
      expect((await sendsOf(s)).map((x) => x.error_code).sort()).toEqual(['cart_closed', 'quiet_hours']);
      await morning(s);
      expect(await after(s, 62, buys, waits)).toEqual([0, 1]);
      expect(await reminder(s)).toMatchObject({ closedFirst: 1, results: { sent: 1, waiting: 0, notSent: 0 } });
    });

    it('in one request with the cart, in the order it happened', async () => {
      const s = await shop();
      const [bought, again] = [await subscribe(s), await subscribe(s)];
      await report(s, bought.visitor, 'cart_add', 'checkout_started', 'order_completed', 'page_view');
      await report(s, again.visitor, 'cart_add', 'order_completed', 'cart_add');
      expect(await after(s, 61, bought, again)).toEqual([0, 1]);
    });

    it('when the reminder is being queued at that very moment', async () => {
      const s = await shop();
      await limits(s, nightNow(), null);
      const a = await subscribe(s, undefined, 'UTC');
      await report(s, a.visitor, 'cart_add');
      const { id } = (await enrollments(s))[0]!;
      await Promise.all([runEnrollment(s.org, id, inMinutes(61)), report(s, a.visitor, 'order_completed')]);
      expect((await enrollments(s))[0]!.status).not.toBe('active');
      expect((await sendsOf(s)).filter((x) => x.status === 'queued')).toHaveLength(0);
      await morning(s);
      expect(await after(s, 62, a)).toEqual([0]);
    });

    it('and the next cart is a new one', async () => {
      const s = await shop();
      const a = await subscribe(s);
      await report(s, a.visitor, 'cart_add');
      await report(s, a.visitor, 'order_completed');
      await report(s, a.visitor, 'cart_add');
      expect((await enrollments(s)).map((e) => e.status).sort()).toEqual(['active', 'exited']);
      expect(await after(s, 61, a)).toEqual([1]);
      await report(s, a.visitor, 'cart_add');
      expect(await after(s, 61, a)).toEqual([1]);
    });
  });

  describe('the clock', () => {
    const due = async (s: Site) => ((await enrollments(s))[0]!.next_run_at.getTime() - Date.now()) / 60_000;
    /** As if the visitor's last sign of life was this long ago. */
    const ago = (s: Site, minutes: number) => f.admin.query(`UPDATE engage.enrollments SET next_run_at = next_run_at - make_interval(mins => $2) WHERE organization_id = $1`, [s.org, minutes]);

    it.each(['page_view', 'cart_add', 'checkout_started'])('starts again with every %s', async (name) => {
      const s = await shop();
      const a = await subscribe(s);
      await report(s, a.visitor, 'cart_add');
      await ago(s, 50);
      expect(await due(s)).toBeLessThan(11);
      await report(s, a.visitor, name);
      expect(await due(s)).toBeGreaterThan(59);
      expect(await enrollments(s)).toHaveLength(1);
    });

    it('not with what says nothing about being there', async () => {
      const s = await shop();
      const a = await subscribe(s);
      await report(s, a.visitor, 'cart_add');
      await ago(s, 50);
      await report(s, a.visitor, 'newsletter_seen');
      expect(await due(s)).toBeLessThan(11);
    });

    it('a wait as the first step comes on top, once', async () => {
      const s = await site();
      await report(s, await visit(s), 'cart_add', 'order_completed');
      expect((await journey(s, {
        trigger: { type: 'cart_left', website: s.id, after_minutes: 60 },
        steps: [{ id: 'wait', type: 'delay', minutes: 30 }, { id: 'one', type: 'push', title: 'Bir' }] })).status).toBe(200);
      const a = await subscribe(s);
      await report(s, a.visitor, 'cart_add');
      expect(await after(s, 61, a)).toEqual([0]);
      expect(await after(s, 85, a)).toEqual([0]);
      expect(await after(s, 92, a)).toEqual([1]);
    });

    it('not once the first step has begun: a second reminder keeps its time', async () => {
      const s = await site();
      await report(s, await visit(s), 'cart_add', 'order_completed');
      expect((await journey(s, {
        trigger: { type: 'cart_left', website: s.id, after_minutes: 60 }, re_entry: 'after_exit',
        steps: [{ id: 'one', type: 'push', title: 'Bir' }, { id: 'wait', type: 'delay', minutes: 1440 }, { id: 'two', type: 'push', title: 'Iki' }] })).status).toBe(200);
      const a = await subscribe(s);
      await report(s, a.visitor, 'cart_add');
      expect(await after(s, 61, a)).toEqual([1]);
      expect(await due(s)).toBeGreaterThan(1440);
      await report(s, a.visitor, 'page_view');
      expect(await due(s)).toBeGreaterThan(1440);
      expect(await after(s, 61 + 1441, a)).toEqual([1]);
    });
  });

  describe('the switch', () => {
    it('needs a website that reports both carts and orders', async () => {
      const s = await site();
      expect(await reminder(s)).toMatchObject({ on: false, journeyId: null, afterMinutes: null, reports: { cart: null, order: null } });
      expect(await turnOn(s)).toMatchObject({ status: 409, json: { code: 'not_reported' } });
      await report(s, await visit(s), 'cart_add');
      expect(await turnOn(s)).toMatchObject({ status: 409, json: { code: 'not_reported' } });
      const byHand = { trigger: { type: 'cart_left', website: s.id, after_minutes: 60 }, steps: [{ id: 'p', type: 'push', title: 'T' }] };
      expect((await journey(s, byHand)).status).toBe(400);
      await report(s, await visit(s), 'order_completed');
      expect((await reminder(s)).reports.order).not.toBeNull();
      expect((await turnOn(s)).status).toBe(200);
      expect((await journey(s, byHand)).status).toBe(200);
    });

    it('changes the text and the wait, and stops what still waits', async () => {
      const s = await shop();
      const a = await subscribe(s);
      await report(s, a.visitor, 'cart_add');
      expect((await turnOn(s, { title: 'Yeni', afterMinutes: 180 })).json).toMatchObject({ on: true, afterMinutes: 180, content: { title: 'Yeni' } });
      expect((await api(s, '/push-cart/stop', 'POST', {})).json).toMatchObject({ on: false, content: { title: 'Yeni' } });
      expect(await after(s, 200, a)).toEqual([0]);
      const b = await subscribe(s);
      await report(s, b.visitor, 'cart_add');
      expect(await after(s, 200, b)).toEqual([0]);
    });

    it('refuses what cannot go out, and keeps the one that is on', async () => {
      const s = await shop();
      for (const bad of [{ title: ' ' }, { destinationUrl: 'https://other.example.com/x' }, { afterMinutes: 5 }, { afterMinutes: '60' }, { afterMinutes: undefined }]) {
        expect((await turnOn(s, bad)).status).toBe(400);
      }
      expect(await reminder(s)).toMatchObject({ on: true, content: { title: 'Sepetiniz sizi bekliyor' } });
    });
  });

  // Changing engage.enrollments waits until no other test file writes to it, and one that removes thousands of customers holds it for
  // 20 seconds or more. Hence the time limit.
  it('a fault in the journeys never costs the events', async () => {
    const s = await shop();
    const a = await subscribe(s);
    const name = `cart_fault_${u()}`;
    await f.admin.query(`CREATE FUNCTION engage.${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.organization_id = '${s.org}' THEN RAISE EXCEPTION 'broken on purpose'; END IF; RETURN NEW; END $$`);
    await f.admin.query(`CREATE TRIGGER ${name} BEFORE INSERT ON engage.enrollments FOR EACH ROW EXECUTE FUNCTION engage.${name}()`);
    try {
      await report(s, a.visitor, 'cart_add');
    } finally {
      await f.admin.query(`DROP FUNCTION engage.${name}() CASCADE`);
    }
    expect(await enrollments(s)).toHaveLength(0);
    expect((await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_events WHERE organization_id = $1 AND visitor_id IS NOT NULL AND name = 'cart_add'`, [s.org])).rows[0].n).toBe(2);
  }, 120_000);
});
