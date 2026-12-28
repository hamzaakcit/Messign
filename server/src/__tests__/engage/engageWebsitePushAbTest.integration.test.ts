/**
 * The A/B test of a push campaign (PX-13, ADR-051) on real Postgres: who gets which text, when it is judged, what the rest gets.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushAbTest.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { encryptPushSubscription } from '../../engage/crypto.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';

describe.skipIf(!adminUrl)('A/B test of a push campaign (real Postgres, HTTP)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  let app: TestApp;
  const master = randomBytes(32).toString('hex');
  const real = pushDispatchDeps.sendWebPush;
  const u = () => Math.random().toString(36).slice(2, 10);
  let got: Array<{ endpoint: string; title: string; body?: string }> = [];

  interface Site { org: string; admin: string; id: string; origin: string }
  const api = (s: Site, path: string, method = 'GET', body?: unknown) =>
    app.http(`/website/installations/${s.id}${path}`, { token: s.admin, method, ...(body === undefined ? {} : { body: body as object }) });

  /** A live website with this many subscribers, written straight into the tables: one HTTP visit each would take minutes. */
  async function site(subscribers: number): Promise<Site> {
    const t = await f.provisionTenant(`AB ${u()}`);
    const org = t.organization.id;
    await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = true, timezone = 'UTC' WHERE organization_id = $1`, [org]);
    const s: Site = { org, admin: token(t.admin.authUserId, org), id: '', origin: `https://shop-${u()}.example.com` };
    s.id = String((await app.http('/website/installations', { token: s.admin, body: { origin: s.origin, environment: 'production', label: 'Shop' } })).json.id);
    await f.admin.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days',
              push_quiet_start = NULL, push_quiet_end = NULL, push_weekly_max = NULL WHERE id = $1`, [s.id]);
    expect((await api(s, '/activate', 'POST', {})).status).toBe(200);
    expect((await api(s, '/mode', 'PUT', { mode: 'live' })).status).toBe(200);
    const siteKey = String((await api(s, '/keys', 'POST', {})).json.siteKey);
    await api(s, '/consent-policy', 'PUT', { policyText: 'Notifications.', categories: ['essential', 'website_marketing'] });
    const version = Number(((await api(s, '/consent-policy/publish', 'POST', {})).json as { published: { version: number } }).published.version);
    // One real subscriber, and copies of it with their own ids and addresses.
    const pub = async (path: string, body: unknown) => (await (await fetch(`${app.baseUrl}/website/v1${path}`, {
      method: 'POST', headers: { origin: s.origin, 'x-site-key': siteKey, 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()) as Record<string, unknown>;
    const clientConsentId = randomUUID();
    const consent = await pub('/consent', { requestId: randomUUID(), clientConsentId, policyVersion: version,
      choices: [{ category: 'essential', decision: 'granted' }, { category: 'website_marketing', decision: 'granted' }] });
    const visitor = await pub('/visitors', { creationId: randomUUID(), receiptId: consent.receiptId });
    const sub = await pub('/push/subscribe', { clientConsentId, visitorToken: visitor.visitorToken, policyVersion: version,
      subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/${u()}`, keys: { p256dh: 'p', auth: 'a' } } });
    const first = (await f.admin.query(`SELECT visitor_id FROM engage.website_push_subscriptions WHERE id = $1`, [sub.subscriptionId])).rows[0].visitor_id as string;
    const copies = Array.from({ length: subscribers - 1 }, () => {
      const visitorId = randomUUID();
      const secret = encryptPushSubscription({ endpoint: `https://fcm.googleapis.com/fcm/send/${visitorId}`, p256dh: 'p', auth: 'a' }, { organizationId: org, installationId: s.id, visitorId });
      return { visitorId, secret };
    });
    await copyRows('website_visitors', `t.id = '${first}'`, copies.map((x) => ({ id: x.visitorId, visitor_hash: randomBytes(32).toString('hex'), creation_id: randomUUID() })));
    await copyRows('website_push_subscriptions', `t.id = '${String(sub.subscriptionId)}'`, copies.map((x) => ({
      id: randomUUID(), visitor_id: x.visitorId, endpoint_hash: randomBytes(32).toString('hex'), secret_ciphertext: x.secret.ciphertext, key_id: x.secret.keyId })));
    return s;
  }
  /** Copies one row, with some of its columns changed. Columns that the table does not have are left out. */
  async function copyRows(table: string, where: string, rows: Array<Record<string, unknown>>): Promise<void> {
    if (rows.length === 0) return;
    const columns = (await f.admin.query(
      `SELECT column_name AS name, udt_name AS type FROM information_schema.columns WHERE table_schema = 'engage' AND table_name = $1 AND is_generated = 'NEVER'`, [table])).rows as Array<{ name: string; type: string }>;
    const changed = columns.filter((c) => c.name in rows[0]!);
    await f.admin.query(
      `INSERT INTO engage.${table} (${columns.map((c) => c.name).join(', ')})
       SELECT ${columns.map((c) => (changed.includes(c) ? `x.${c.name}` : `t.${c.name}`)).join(', ')}
         FROM engage.${table} t, unnest(${changed.map((c, i) => `$${i + 1}::${c.type}[]`).join(', ')}) AS x(${changed.map((c) => c.name).join(', ')}) WHERE ${where}`,
      changed.map((c) => rows.map((r) => r[c.name])));
  }

  const TEST = { title: 'Text B', body: 'Second', percent: 50, waitHours: 2 };
  const input = (test: unknown = TEST, over: Record<string, unknown> = {}) => ({ name: 'C', title: 'Text A', body: 'First', ...(test === null ? {} : { test }), ...over });
  async function start(s: Site, test: unknown = TEST, over: Record<string, unknown> = {}): Promise<string> {
    const r = await api(s, '/push-campaigns', 'POST', input(test, over));
    expect(r).toMatchObject({ status: 201 });
    return (r.json as { campaign: { id: string } }).campaign.id;
  }
  interface TestView {
    a: { sent: number; clicked: number }; b: { sent: number; clicked: number }; rest: { waiting: number; a: { sent: number; clicked: number }; b: { sent: number; clicked: number } };
    decidesAt: string | null; decidedAt: string | null; result: { winner: string | null; a: object; b: object } | null; laterWinner: string | null }
  const view = async (s: Site, id: string) => (await api(s, `/push-campaigns/${id}`)).json as unknown as { status: string; expiredSends: number; test: TestView };
  const dispatch = async (s: Site) => { got = []; await runPushDispatch({ onlyOrganizations: [s.org] }); return got; };
  const titles = () => ({ a: got.filter((g) => g.title === 'Text A').length, b: got.filter((g) => g.title === 'Text B').length });
  /** The test went out this many hours earlier. */
  const hoursPass = async (id: string, hours: number) => {
    await f.admin.query(`UPDATE engage.website_push_campaigns SET scheduled_at = scheduled_at - make_interval(hours => $2), updated_at = updated_at - make_interval(hours => $2) WHERE id = $1`, [id, hours]);
    await f.admin.query(`UPDATE engage.website_push_sends SET accepted_at = accepted_at - make_interval(hours => $2) WHERE campaign_id = $1`, [id, hours]);
  };
  const click = (id: string, variant: string, n: number) => f.admin.query(
    `UPDATE engage.website_push_sends SET status = 'clicked', clicked_at = now() WHERE id IN (SELECT id FROM engage.website_push_sends WHERE campaign_id = $1 AND variant = $2 AND status = 'accepted' LIMIT $3)`, [id, variant, n]);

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
    pushDispatchDeps.sendWebPush = (async (sub: { endpoint: string }, payload: string) => {
      got.push({ endpoint: sub.endpoint, ...JSON.parse(payload) as { title: string; body?: string } });
      return { statusCode: 201, body: '', headers: {} };
    }) as unknown as typeof real;
  });
  afterEach(() => { pushDispatchDeps.sendWebPush = real; });

  it('sends each text to half of the part, and the rest waits', async () => {
    const s = await site(20);
    const id = await start(s);
    await dispatch(s);
    expect(titles()).toEqual({ a: 5, b: 5 });
    expect(got.find((g) => g.title === 'Text B')!.body).toBe('Second');
    expect(new Set(got.map((g) => g.endpoint)).size).toBe(10);
    const v = await view(s, id);
    expect(v.test).toMatchObject({ a: { sent: 5, clicked: 0 }, b: { sent: 5, clicked: 0 }, rest: { waiting: 10 }, decidedAt: null, result: null });
    expect(Date.parse(v.test.decidesAt!)).toBeGreaterThan(Date.now() + 119 * 60_000);
    // Too early: nothing happens.
    await hoursPass(id, 1);
    expect(await dispatch(s)).toEqual([]);
    expect((await view(s, id)).test.decidedAt).toBeNull();
  });

  it('gives the rest the text that is clearly better, once', async () => {
    const s = await site(40);
    const id = await start(s);
    await dispatch(s);
    await click(id, 'b', 8);
    await click(id, 'a', 1);
    await hoursPass(id, 3);
    await dispatch(s);
    expect(titles()).toEqual({ a: 0, b: 20 });
    expect(await dispatch(s)).toEqual([]);
    const v = await view(s, id);
    expect(v).toMatchObject({ status: 'completed', test: { rest: { waiting: 0, a: { sent: 0 }, b: { sent: 20 } }, laterWinner: null, decidesAt: null } });
    expect(v.test.result).toEqual({ winner: 'b', a: { sent: 10, clicked: 1 }, b: { sent: 10, clicked: 8 } });
  });

  it('names no winner on a difference that chance can bring: the rest gets both', async () => {
    const s = await site(40);
    const id = await start(s);
    await dispatch(s);
    await click(id, 'a', 3); // 3 of 10 against 0 of 10
    await hoursPass(id, 3);
    await dispatch(s);
    expect(titles()).toEqual({ a: 10, b: 10 });
    expect((await view(s, id)).test).toMatchObject({ result: { winner: null }, laterWinner: null });
    // Together with the rest, there is enough.
    await click(id, 'rest_a', 10);
    expect((await view(s, id)).test).toMatchObject({ result: { winner: null }, laterWinner: 'a' });
  });

  it('with everyone in the test there is no rest, and the result is still judged', async () => {
    const s = await site(9);
    const id = await start(s, { ...TEST, percent: 100 });
    await dispatch(s);
    expect(titles()).toEqual({ a: 5, b: 4 });
    expect((await view(s, id)).status).toBe('completed');
    await hoursPass(id, 3);
    expect(await dispatch(s)).toEqual([]);
    expect((await view(s, id)).test).toMatchObject({ result: { winner: null }, rest: { waiting: 0 } });
  });

  it('is not judged while a test notification is still on its way', async () => {
    const s = await site(20);
    const id = await start(s);
    await dispatch(s);
    await hoursPass(id, 3);
    await f.admin.query(`UPDATE engage.website_push_sends SET status = 'queued', accepted_at = NULL, next_attempt_at = now() + interval '1 hour'
      WHERE id = (SELECT id FROM engage.website_push_sends WHERE campaign_id = $1 AND variant = 'a' LIMIT 1)`, [id]);
    expect(await dispatch(s)).toEqual([]);
    expect((await view(s, id)).test).toMatchObject({ decidesAt: null, decidedAt: null, rest: { waiting: 10 } });
  });

  it('pausing holds the decision, and cancelling keeps the rest from ever going out', async () => {
    const s = await site(20);
    const [paused, canceled] = [await start(s), await start(s)];
    await dispatch(s);
    await api(s, `/push-campaigns/${paused}/pause`, 'POST', {});
    await api(s, `/push-campaigns/${canceled}/cancel`, 'POST', {});
    await hoursPass(paused, 30);
    await hoursPass(canceled, 3);
    expect(await dispatch(s)).toEqual([]);
    expect((await view(s, paused)).test).toMatchObject({ decidedAt: null, rest: { waiting: 10 } });
    expect((await view(s, canceled)).test).toMatchObject({ decidedAt: null, decidesAt: null, rest: { waiting: 0 } });
    await api(s, `/push-campaigns/${paused}/resume`, 'POST', {});
    expect(await dispatch(s)).toHaveLength(10);
  });

  it('does not send the rest when sending was off for more than a day after the decision was due', async () => {
    const s = await site(20);
    const id = await start(s);
    await dispatch(s);
    await hoursPass(id, 27);
    expect(await dispatch(s)).toEqual([]);
    expect(await view(s, id)).toMatchObject({ expiredSends: 10, test: { result: { winner: null }, rest: { waiting: 0 } } });
  });

  it('is kept in a draft, changed and removed there, and sent from it', async () => {
    const s = await site(20);
    const made = await api(s, '/push-campaigns', 'POST', { ...input(), draft: true });
    const id = (made.json as { campaign: { id: string } }).campaign.id;
    expect((made.json as { campaign: { test: object } }).campaign.test).toMatchObject({ ...TEST, a: { sent: 0 }, rest: { waiting: 0 } });
    expect((await api(s, `/push-campaigns/${id}`, 'PUT', input({ ...TEST, percent: 20, body: null }))).json).toMatchObject({ test: { percent: 20, body: null } });
    expect((await api(s, `/push-campaigns/${id}`, 'PUT', input(null))).json).toMatchObject({ test: null });
    await api(s, `/push-campaigns/${id}`, 'PUT', input({ ...TEST, percent: 20 }));
    expect((await api(s, `/push-campaigns/${id}/send`, 'POST', {})).json).toMatchObject({ recipientsQueued: 20 });
    await dispatch(s);
    expect(titles()).toEqual({ a: 2, b: 2 });
  });

  it('refuses a test that makes no sense, and leaves a campaign with one text as it was', async () => {
    const s = await site(3);
    for (const test of [[], 'x', { ...TEST, title: ' ' }, { ...TEST, percent: 5 }, { ...TEST, percent: 101 }, { ...TEST, waitHours: 0 }, { ...TEST, waitHours: 1.5 }, { ...TEST, body: 'x'.repeat(2001) }]) {
      expect(await api(s, '/push-campaigns', 'POST', input(test))).toMatchObject({ status: 400, json: { code: 'invalid' } });
    }
    expect(await api(s, '/push-campaigns', 'POST', input({ ...TEST, title: 'Text A ', body: 'First' }))).toMatchObject({ status: 400, json: { code: 'test_same_text' } });
    expect(await api(s, '/push-campaigns', 'POST', input(TEST, { visitorTime: true, timezone: 'Europe/Istanbul' }))).toMatchObject({ status: 400, json: { code: 'test_visitor_time' } });
    const id = await start(s, null);
    await dispatch(s);
    expect(titles()).toEqual({ a: 3, b: 0 });
    expect(await view(s, id)).toMatchObject({ status: 'completed', test: null });
  });
});
