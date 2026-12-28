/**
 * Quiet hours, the weekly limit and the visitor's own time (PX-07, ADR-046) on real Postgres.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushLimits.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';

describe.skipIf(!adminUrl)('limits of push campaigns (real Postgres, HTTP)', () => {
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
    const t = await f.provisionTenant(`Limits ${u()}`);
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
  const zoneOf = async (sub: Sub) => (await f.admin.query(`SELECT time_zone FROM engage.website_push_subscriptions WHERE id = $1`, [sub.id])).rows[0].time_zone as string | null;
  async function campaign(s: Site, over: Record<string, unknown> = {}): Promise<string> {
    const r = await api(s, '/push-campaigns', 'POST', { name: 'C', title: 'T', ...over });
    expect(r.status).toBe(201);
    return (r.json as { campaign: { id: string } }).campaign.id;
  }
  const view = async (s: Site, id: string) => (await api(s, `/push-campaigns/${id}`)).json;
  const sends = async (id: string) => (await f.admin.query(
    `SELECT subscription_id, status, error_code, next_attempt_at, accepted_at, attempt_count FROM engage.website_push_sends WHERE campaign_id = $1`, [id])).rows as Array<{
      subscription_id: string; status: string; error_code: string | null; next_attempt_at: Date; accepted_at: Date | null; attempt_count: number }>;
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

  describe('the settings', () => {
    it('start at 22:00 to 09:00 and three a week, and can each be switched off', async () => {
      const s = await site();
      expect((await api(s, '/push-limits')).json).toEqual({ quietHours: { start: '22:00', end: '09:00' }, weeklyMax: 3, timeZone: 'UTC' });
      expect((await limits(s, null, null)).json).toEqual({ quietHours: null, weeklyMax: null, timeZone: 'UTC' });
      expect((await limits(s, { start: '23:30', end: '08:00' }, 5)).json).toMatchObject({ quietHours: { start: '23:30', end: '08:00' }, weeklyMax: 5 });
    });
    it('refuse what makes no sense, and leave the old ones', async () => {
      const s = await site();
      for (const [quiet, max] of [[undefined, 3], [{ start: '22:00' }, 3], [{ start: '22:00', end: '22:00' }, 3], [{ start: '24:00', end: '09:00' }, 3], [null, undefined], [null, 0], [null, 51], [null, 2.5], [null, '3']]) {
        expect((await limits(s, quiet, max)).status).toBe(400);
      }
      expect((await api(s, '/push-limits')).json).toMatchObject({ quietHours: { start: '22:00' }, weeklyMax: 3 });
    });
    it('belong to one website: another shop cannot read or change them', async () => {
      const [a, b] = [await site(), await site()];
      const other = { ...a, admin: b.admin };
      expect((await api(other, '/push-limits')).status).toBe(404);
      expect((await limits(other, null, null)).status).toBe(404);
      expect((await api(a, '/push-limits')).json).toMatchObject({ weeklyMax: 3 });
    });
  });

  describe('the time zone of a visitor', () => {
    it('is kept when it is one, and never stops anybody from subscribing', async () => {
      const s = await site();
      expect(await zoneOf(await subscribe(s, 'Asia/Tokyo'))).toBe('Asia/Tokyo');
      expect(await zoneOf(await subscribe(s))).toBeNull();
      for (const odd of ['Mars/Olympus', '', "UTC'; --", 7, null, 'x'.repeat(200)]) expect(await zoneOf(await subscribe(s, odd))).toBeNull();
    });
  });

  describe('quiet hours', () => {
    it('make a notification wait until they end, on the clock of each visitor', async () => {
      const s = await site();
      const away = new Date().getUTCHours() < 12 ? 'Etc/GMT-10' : 'Etc/GMT+10'; // ten hours from the shop: day there while it is night here
      const [here, there] = [await subscribe(s), await subscribe(s, away)];
      await limits(s, nightNow(), null);
      const id = await campaign(s);
      expect(await dispatch(here, there)).toEqual([0, 1]);
      const waiting = (await sends(id)).find((x) => x.subscription_id === here.id)!;
      expect(waiting).toMatchObject({ status: 'queued', error_code: 'quiet_hours', attempt_count: 0 });
      const minutes = (waiting.next_attempt_at.getTime() - Date.now()) / 60_000;
      expect(minutes).toBeGreaterThan(57);
      expect(minutes).toBeLessThanOrEqual(60);
      expect(await view(s, id)).toMatchObject({ status: 'scheduled', quietSends: 1, limitedSends: 0, sendCounts: { queued: 1, accepted: 1 } });

      expect(await dispatch(here, there)).toEqual([0, 0]);
      await f.admin.query(`UPDATE engage.website_push_sends SET next_attempt_at = now() WHERE campaign_id = $1 AND status = 'queued'`, [id]);
      await limits(s, null, null); // morning
      expect(await dispatch(here, there)).toEqual([1, 0]);
      expect(await view(s, id)).toMatchObject({ status: 'completed', quietSends: 0, sendCounts: { accepted: 2 } });
    });
    it('do not keep alive what is more than a day late', async () => {
      const s = await site();
      const sub = await subscribe(s);
      await limits(s, nightNow(), null);
      const id = await campaign(s);
      await f.admin.query(`UPDATE engage.website_push_sends SET next_attempt_at = now() - interval '25 hours' WHERE campaign_id = $1`, [id]);
      expect(await dispatch(sub)).toEqual([0]);
      expect(await sends(id)).toMatchObject([{ status: 'failed', error_code: 'expired' }]);
    });
    it('hold for a send that a stopped server left behind', async () => {
      const s = await site();
      const sub = await subscribe(s);
      await limits(s, nightNow(), null);
      const id = await campaign(s);
      await f.admin.query(`UPDATE engage.website_push_sends SET status = 'sending', claimed_at = now() - interval '10 minutes' WHERE campaign_id = $1`, [id]);
      expect(await dispatch(sub)).toEqual([0]);
      expect(await sends(id)).toMatchObject([{ status: 'queued', error_code: 'quiet_hours' }]);
    });
  });

  describe('the weekly limit', () => {
    it('leaves out who already got enough, and counts them on the campaign', async () => {
      const s = await site();
      const [old, fresh] = [await subscribe(s), await subscribe(s)];
      await limits(s, null, 2);
      await f.admin.query(`UPDATE engage.website_push_subscriptions SET status = 'expired' WHERE id = $1`, [fresh.id]);
      const first = await campaign(s);
      expect(await dispatch(old)).toEqual([1]);
      await f.admin.query(`UPDATE engage.website_push_sends SET status = 'clicked', clicked_at = now() WHERE campaign_id = $1`, [first]);
      await campaign(s);
      expect(await dispatch(old)).toEqual([1]);
      await f.admin.query(`UPDATE engage.website_push_subscriptions SET status = 'active' WHERE id = $1`, [fresh.id]);

      expect((await api(s, '/push-audience-estimate', 'POST', {})).json).toEqual({ estimate: 2, atLimit: 1, quiet: 0 });
      const third = await campaign(s);
      expect(await dispatch(old, fresh)).toEqual([0, 1]);
      expect((await sends(third)).find((x) => x.subscription_id === old.id)).toMatchObject({ status: 'failed', error_code: 'weekly_limit' });
      expect(await view(s, third)).toMatchObject({ status: 'completed', limitedSends: 1, sendCounts: { accepted: 1, failed: 1 } });

      // Eight days later there is room again. A click since then does not make the push younger.
      await f.admin.query(
        `UPDATE engage.website_push_sends SET accepted_at = accepted_at - interval '8 days', updated_at = now() WHERE subscription_id = $1 AND campaign_id = $2`, [old.id, first]);
      await campaign(s);
      expect(await dispatch(old)).toEqual([1]);
    });
    it('holds inside one run, when several campaigns are due at the same moment', async () => {
      const s = await site();
      const sub = await subscribe(s);
      await limits(s, null, 3);
      for (let i = 0; i < 6; i++) await campaign(s);
      expect(await dispatch(sub)).toEqual([3]);
      expect(await dispatch(sub)).toEqual([0]);
    });
    it('holds when two servers send at the same moment', async () => {
      const s = await site();
      const subs = await Promise.all([subscribe(s), subscribe(s), subscribe(s)]);
      await limits(s, null, 1);
      for (let i = 0; i < 30; i++) await campaign(s); // 90 sends: more than one batch, so both servers get some
      pushDispatchDeps.sendWebPush = (async (sub: { endpoint: string }) => {
        got.push(sub.endpoint);
        await new Promise((r) => setTimeout(r, 30));
        return { statusCode: 201, body: '', headers: {} };
      }) as unknown as typeof real;
      got = [];
      await Promise.all([runPushDispatch(), runPushDispatch()]);
      for (let i = 0; i < 3; i++) await runPushDispatch();
      expect(subs.map((x) => got.filter((e) => e === x.endpoint).length)).toEqual([1, 1, 1]);
    });
    it('counts a campaign once for a visitor who has two subscriptions, and leaves other visitors alone', async () => {
      const s = await site();
      const one = await subscribe(s);
      const two = await subscribe(s, undefined, one);
      await limits(s, null, 2);
      await campaign(s); await campaign(s); await campaign(s);
      expect(await dispatch(one, two)).toEqual([2, 2]);
      const other = await subscribe(s);
      expect((await api(s, '/push-audience-estimate', 'POST', {})).json).toEqual({ estimate: 3, atLimit: 2, quiet: 0 });
      await campaign(s);
      expect(await dispatch(one, two, other)).toEqual([0, 0, 1]);
    });
  });

  describe('at the same hour for each visitor', () => {
    it('sends at that hour on their own clock, and at once where it has passed', async () => {
      const s = await site();
      const [near, west, east] = [await subscribe(s, 'UTC'), await subscribe(s, 'Etc/GMT+5'), await subscribe(s, 'Etc/GMT-5')];
      await limits(s, null, null);
      const at = new Date(Date.now() + 2 * 3600_000);
      const draft = await api(s, '/push-campaigns', 'POST', { name: 'C', title: 'T', draft: true, scheduledAt: at.toISOString(), timezone: 'UTC', visitorTime: true });
      const { id } = (draft.json as { campaign: { id: string; visitorTime: boolean } }).campaign;
      expect(draft.json).toMatchObject({ campaign: { visitorTime: true, timezone: 'UTC' } });
      expect((await api(s, `/push-campaigns/${id}/send`, 'POST', {})).status).toBe(200);
      const rows = await sends(id);
      const hours = (sub: Sub) => Math.round((rows.find((x) => x.subscription_id === sub.id)!.next_attempt_at.getTime() - Date.now()) / 360_000) / 10 + 0;
      expect([hours(near), hours(west), hours(east)]).toEqual([2, 7, 0]);
    });
    it('needs a zone the database knows, and nothing else does', async () => {
      const s = await site();
      const body = { name: 'C', title: 'T', draft: true, visitorTime: true };
      expect((await api(s, '/push-campaigns', 'POST', { ...body, timezone: 'Nowhere/Land' })).status).toBe(400);
      expect((await api(s, '/push-campaigns', 'POST', { ...body, visitorTime: 'yes' })).status).toBe(400);
      const made = await api(s, '/push-campaigns', 'POST', { ...body, visitorTime: false, timezone: 'UTC' });
      expect(made.status).toBe(201);
      const { id } = (made.json as { campaign: { id: string } }).campaign;
      expect((await api(s, `/push-campaigns/${id}`, 'PUT', { ...body, timezone: 'Nowhere/Land' })).status).toBe(400);
      expect((await api(s, `/push-campaigns/${id}`, 'PUT', { ...body, timezone: 'Europe/Istanbul' })).json).toMatchObject({ visitorTime: true, timezone: 'Europe/Istanbul' });
      expect((await api(s, '/push-audience-estimate', 'POST', { visitorTime: true, timezone: 'Nowhere/Land' })).status).toBe(400);
    });
    it('the count beforehand knows whose night it will be', async () => {
      const s = await site();
      await subscribe(s, 'UTC'); await subscribe(s, 'Asia/Tokyo');
      await limits(s, { start: '22:00', end: '09:00' }, 3);
      const day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      const ask = (visitorTime: boolean) => api(s, '/push-audience-estimate', 'POST', { scheduledAt: `${day}T14:00:00.000Z`, timezone: 'UTC', visitorTime });
      expect((await ask(false)).json).toEqual({ estimate: 2, atLimit: 0, quiet: 1 }); // 14:00 is 23:00 in Tokyo
      expect((await ask(true)).json).toEqual({ estimate: 2, atLimit: 0, quiet: 0 });
    });
  });
});
