/**
 * Website push campaigns and the audience compiler (Phase 7d) on real Postgres.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushCampaigns.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { pushDispatchDeps, runPushDispatch, sendOne } from '../../engage/website/pushDispatch.js';

describe.skipIf(!adminUrl)('website push campaigns (real Postgres, HTTP)', () => {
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
    const t = await f.provisionTenant(`Campaign ${u()}`);
    await f.admin.query('UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1', [t.organization.id]);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn, categories: string[] = ['essential', 'website_marketing']): Promise<Inst> {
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
    const draft = await app.http(`/website/installations/${id}/consent-policy`, { token: t.admin, method: 'PUT', body: { policyText: TEXT, categories } });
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

  /** A real subscription, with its visitor's created_at optionally backdated for new/returning-visitor rules. */
  async function subscribe(inst: Inst, over: { createdDaysAgo?: number } = {}): Promise<{ subscriptionId: string; visitorId: string; endpoint: string }> {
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
    const subRow = await lookupSubscription(inst, subscribed.json.subscriptionId as string);
    if (over.createdDaysAgo) {
      await f.admin.query(`UPDATE engage.website_visitors SET created_at = now() - ($1::text || ' days')::interval WHERE id = $2`, [over.createdDaysAgo, subRow.visitorId]);
    }
    return { subscriptionId: String(subscribed.json.subscriptionId), visitorId: subRow.visitorId, endpoint };
  }

  async function lookupSubscription(inst: Inst, subscriptionId: string): Promise<{ visitorId: string }> {
    const r = await f.admin.query<{ visitor_id: string }>(
      `SELECT visitor_id FROM engage.website_push_subscriptions WHERE id = $1 AND installation_id = $2`,
      [subscriptionId, inst.id],
    );
    return { visitorId: r.rows[0]!.visitor_id };
  }

  async function seedEvent(inst: Inst, visitorId: string, name: string, properties: Record<string, unknown> = {}): Promise<void> {
    await f.admin.query('SELECT engage.ensure_website_event_partition(now())');
    await f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, visitor_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at)
       SELECT organization_id, $1, $2, gen_random_uuid(), $3, $4, 'analytics', 1, $5::jsonb, now()
         FROM engage.website_installations WHERE id = $1`,
      [inst.id, visitorId, `seed-${randomUUID()}`, name, JSON.stringify(properties)],
    );
  }

  async function campaign(t: Tn, inst: Inst, body: Record<string, unknown> = {}) {
    return app.http(`/website/installations/${inst.id}/push-campaigns`, { token: t.admin, body: { name: 'Test', title: 'Hello', ...body } });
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

  it('queues one send per eligible subscription with the default {all: true} audience', async () => {
    const t = await tenant();
    const inst = await install(t);
    const a = await subscribe(inst);
    const b = await subscribe(inst);
    const r = await campaign(t, inst);
    expect(r.status).toBe(201);
    expect(r.json.recipientsQueued).toBe(2);
    expect((r.json.campaign as Record<string, unknown>).status).toBe('scheduled');
    const sends = await f.admin.query(`SELECT subscription_id FROM engage.website_push_sends WHERE campaign_id = $1`, [(r.json.campaign as Record<string, unknown>).id]);
    expect(sends.rows.map((row: { subscription_id: string }) => row.subscription_id).sort()).toEqual([a.subscriptionId, b.subscriptionId].sort());
  });

  it('new_visitors only queues visitors created within the window', async () => {
    const t = await tenant();
    const inst = await install(t);
    const fresh = await subscribe(inst);
    const old = await subscribe(inst, { createdDaysAgo: 30 });
    const r = await campaign(t, inst, { audienceRule: { new_visitors: { sinceDays: 7 } } });
    expect(r.status).toBe(201);
    expect(r.json.recipientsQueued).toBe(1);
    const sends = await f.admin.query(`SELECT subscription_id FROM engage.website_push_sends WHERE campaign_id = $1`, [(r.json.campaign as Record<string, unknown>).id]);
    expect(sends.rows[0]!.subscription_id).toBe(fresh.subscriptionId);
  });

  it('returning_visitors only queues visitors older than a day', async () => {
    const t = await tenant();
    const inst = await install(t);
    const fresh = await subscribe(inst);
    const old = await subscribe(inst, { createdDaysAgo: 30 });
    const r = await campaign(t, inst, { audienceRule: { returning_visitors: true } });
    expect(r.json.recipientsQueued).toBe(1);
    const sends = await f.admin.query(`SELECT subscription_id FROM engage.website_push_sends WHERE campaign_id = $1`, [(r.json.campaign as Record<string, unknown>).id]);
    expect(sends.rows[0]!.subscription_id).toBe(old.subscriptionId);
  });

  it('performed_event only queues visitors with that event in the window', async () => {
    const t = await tenant();
    const inst = await install(t);
    const shopper = await subscribe(inst);
    const browser = await subscribe(inst);
    await seedEvent(inst, shopper.visitorId, 'add_to_cart');
    const r = await campaign(t, inst, { audienceRule: { performed_event: { name: 'add_to_cart', withinDays: 7 } } });
    expect(r.json.recipientsQueued).toBe(1);
    const sends = await f.admin.query(`SELECT subscription_id FROM engage.website_push_sends WHERE campaign_id = $1`, [(r.json.campaign as Record<string, unknown>).id]);
    expect(sends.rows[0]!.subscription_id).toBe(shopper.subscriptionId);
  });

  it('did_not_perform_event excludes visitors who already did it', async () => {
    const t = await tenant();
    const inst = await install(t);
    const converted = await subscribe(inst);
    const notYet = await subscribe(inst);
    await seedEvent(inst, converted.visitorId, 'purchase');
    const r = await campaign(t, inst, { audienceRule: { did_not_perform_event: { name: 'purchase', withinDays: 14 } } });
    expect(r.json.recipientsQueued).toBe(1);
    const sends = await f.admin.query(`SELECT subscription_id FROM engage.website_push_sends WHERE campaign_id = $1`, [(r.json.campaign as Record<string, unknown>).id]);
    expect(sends.rows[0]!.subscription_id).toBe(notYet.subscriptionId);
  });

  it('viewed_page matches a glob pattern against the page_view url property', async () => {
    const t = await tenant();
    const inst = await install(t);
    const match = await subscribe(inst);
    const miss = await subscribe(inst);
    await seedEvent(inst, match.visitorId, 'page_view', { url: '/collections/shoes' });
    await seedEvent(inst, miss.visitorId, 'page_view', { url: '/about' });
    const r = await campaign(t, inst, { audienceRule: { viewed_page: { pattern: '/collections/*', withinDays: 7 } } });
    expect(r.json.recipientsQueued).toBe(1);
    const sends = await f.admin.query(`SELECT subscription_id FROM engage.website_push_sends WHERE campaign_id = $1`, [(r.json.campaign as Record<string, unknown>).id]);
    expect(sends.rows[0]!.subscription_id).toBe(match.subscriptionId);
  });

  it('composes and/or rules correctly', async () => {
    const t = await tenant();
    const inst = await install(t);
    const both = await subscribe(inst);
    const onlyCart = await subscribe(inst);
    const neither = await subscribe(inst);
    await seedEvent(inst, both.visitorId, 'add_to_cart');
    await seedEvent(inst, both.visitorId, 'newsletter_signup');
    await seedEvent(inst, onlyCart.visitorId, 'add_to_cart');
    const r = await campaign(t, inst, {
      audienceRule: { and: [{ performed_event: { name: 'add_to_cart', withinDays: 7 } }, { performed_event: { name: 'newsletter_signup', withinDays: 7 } }] },
    });
    expect(r.json.recipientsQueued).toBe(1);
    const sends = await f.admin.query(`SELECT subscription_id FROM engage.website_push_sends WHERE campaign_id = $1`, [(r.json.campaign as Record<string, unknown>).id]);
    expect(sends.rows[0]!.subscription_id).toBe(both.subscriptionId);
  });

  it('refuses a cross-origin destinationUrl', async () => {
    const t = await tenant();
    const inst = await install(t);
    const r = await campaign(t, inst, { destinationUrl: 'https://not-this-shop.example.com/sale' });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('cross_origin_destination');
  });

  it('refuses a campaign when the published policy does not include website_marketing', async () => {
    const t = await tenant();
    const inst = await install(t, ['essential', 'analytics']); // no website_marketing
    const r = await campaign(t, inst);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe('category_not_published');
  });

  it('is idempotent: the same idempotencyKey returns the original campaign instead of creating a second one', async () => {
    const t = await tenant();
    const inst = await install(t);
    await subscribe(inst);
    const key = `camp-${u()}`;
    const first = await campaign(t, inst, { idempotencyKey: key });
    const second = await campaign(t, inst, { idempotencyKey: key, title: 'Different title, ignored' });
    expect(second.status).toBe(201);
    expect((second.json.campaign as Record<string, unknown>).id).toBe((first.json.campaign as Record<string, unknown>).id);
    const count = await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_push_campaigns WHERE installation_id = $1`, [inst.id]);
    expect(count.rows[0]!.n).toBe(1);
  });

  it('lists and fetches a campaign with live send counts, and refuses another tenant', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    await subscribe(instA);
    const created = await campaign(a, instA);
    const campaignId = (created.json.campaign as Record<string, unknown>).id as string;

    const list = await app.http(`/website/installations/${instA.id}/push-campaigns`, { token: a.admin, method: 'GET' });
    expect(list.status).toBe(200);
    expect((list.json.campaigns as unknown[]).length).toBe(1);

    const detail = await app.http(`/website/installations/${instA.id}/push-campaigns/${campaignId}`, { token: a.admin, method: 'GET' });
    expect(detail.status).toBe(200);
    expect((detail.json as Record<string, unknown>).sendCounts).toEqual({ queued: 1, sending: 0, accepted: 0, failed: 0, clicked: 0 });

    const instB = await install(b);
    const cross = await app.http(`/website/installations/${instB.id}/push-campaigns/${campaignId}`, { token: b.admin, method: 'GET' });
    expect(cross.status).toBe(404);
  });

  it('cancel stops the remaining queued sends but leaves an already-accepted one alone', async () => {
    const t = await tenant();
    const inst = await install(t);
    const alreadySent = await subscribe(inst);
    const toCancel = await subscribe(inst);
    const created = await campaign(t, inst);
    const campaignId = (created.json.campaign as Record<string, unknown>).id as string;

    // Simulates one recipient already having been dispatched by an earlier tick, before cancel is requested.
    await f.admin.query(
      `UPDATE engage.website_push_sends SET status = 'accepted' WHERE campaign_id = $1 AND subscription_id = $2`,
      [campaignId, alreadySent.subscriptionId],
    );

    const canceled = await app.http(`/website/installations/${inst.id}/push-campaigns/${campaignId}/cancel`, { token: t.admin, body: {} });
    expect(canceled.status).toBe(200);
    expect((canceled.json as Record<string, unknown>).status).toBe('canceled');

    const rows = await f.admin.query<{ subscription_id: string; status: string }>(`SELECT subscription_id, status FROM engage.website_push_sends WHERE campaign_id = $1`, [campaignId]);
    const byId = new Map(rows.rows.map((row) => [row.subscription_id, row.status]));
    expect(byId.get(alreadySent.subscriptionId)).toBe('accepted');
    expect(byId.get(toCancel.subscriptionId)).toBe('failed');
  });

  describe('drafts and button pages (PX-06)', () => {
    const at = (inst: Inst, id = '', tail = '') => `/website/installations/${inst.id}/push-campaigns${id && `/${id}`}${tail}`;
    async function draftOf(t: Tn, inst: Inst, body: Record<string, unknown> = {}): Promise<string> {
      const r = await campaign(t, inst, { draft: true, ...body });
      expect(r.status).toBe(201);
      expect(r.json).toMatchObject({ recipientsQueued: 0, campaign: { status: 'draft', sendCounts: { queued: 0 } } });
      return String((r.json.campaign as Record<string, unknown>).id);
    }

    it('keeps a draft without sending it, changes it, and sends it once', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const id = await draftOf(t, inst);
      const pushed: Array<Record<string, unknown>> = [];
      // The other tests' campaigns go out in the same run.
      pushDispatchDeps.sendWebPush = (async (to: { endpoint: string }, payload: string) => {
        if (to.endpoint === sub.endpoint) pushed.push(JSON.parse(payload) as Record<string, unknown>);
        return { statusCode: 201 };
      }) as never;
      await runPushDispatch();
      expect(pushed).toEqual([]);

      const actions = [{ action: 'button_1', title: 'Shoes', url: `${inst.origin}/shoes` }, { action: 'button_2', title: 'All' }];
      const changed = await app.http(at(inst, id), { token: t.admin, method: 'PUT', body: { name: 'New name', title: 'New title', body: 'Text', destinationUrl: `${inst.origin}/sale`, actions } });
      expect(changed.status).toBe(200);
      expect(changed.json).toMatchObject({ name: 'New name', title: 'New title', actions, status: 'draft', scheduledAt: null });
      expect((await app.http(at(inst), { token: t.admin, method: 'GET' })).json.campaigns).toHaveLength(1);

      // Both at once, as with an impatient double click.
      const answers = await Promise.all([1, 2].map(() => app.http(at(inst, id, '/send'), { token: t.admin, body: {} })));
      expect(answers.map((a) => a.status).sort()).toEqual([200, 409]);
      expect(answers.find((a) => a.status === 200)!.json).toMatchObject({ recipientsQueued: 1, campaign: { status: 'scheduled' } });
      expect(answers.find((a) => a.status === 409)!.json).toMatchObject({ code: 'not_draft' });
      await runPushDispatch();
      expect(pushed).toHaveLength(1);
      expect(pushed[0]).toMatchObject({ title: 'New title', url: `${inst.origin}/sale`, actions });
      const sends = await f.admin.query(`SELECT subscription_id, status FROM engage.website_push_sends WHERE campaign_id = $1`, [id]);
      expect(sends.rows).toEqual([{ subscription_id: sub.subscriptionId, status: 'accepted' }]);
    });

    it('sends a draft at its own time, to its own audience', async () => {
      const t = await tenant();
      const inst = await install(t);
      await subscribe(inst);
      await subscribe(inst, { createdDaysAgo: 30 });
      const scheduledAt = new Date(Date.now() + 3_600_000).toISOString();
      const id = await draftOf(t, inst, { audienceRule: { new_visitors: { sinceDays: 7 } }, scheduledAt });
      const sent = await app.http(at(inst, id, '/send'), { token: t.admin, body: {} });
      expect(sent.json).toMatchObject({ recipientsQueued: 1, campaign: { scheduledAt, status: 'scheduled' } });
      const due = await f.admin.query<{ next_attempt_at: Date }>(`SELECT next_attempt_at FROM engage.website_push_sends WHERE campaign_id = $1`, [id]);
      expect(due.rows[0]!.next_attempt_at.toISOString()).toBe(scheduledAt);
    });

    it('can be kept while the website is off, but not sent', async () => {
      const t = await tenant();
      const inst = await install(t);
      await subscribe(inst);
      await f.admin.query(`UPDATE engage.website_installations SET verification_expires_at = now() - interval '1 day' WHERE id = $1`, [inst.id]);
      const id = await draftOf(t, inst);
      expect((await app.http(at(inst, id, '/send'), { token: t.admin, body: {} })).json).toMatchObject({ code: 'verification_required' });
      await f.admin.query(`UPDATE engage.website_installations SET verification_expires_at = now() + interval '1 day' WHERE id = $1`, [inst.id]);
      await f.admin.query('UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1', [t.org]);
      expect((await app.http(at(inst, id, '/send'), { token: t.admin, body: {} })).json).toMatchObject({ code: 'tenant_send_disabled' });
      expect((await app.http(at(inst, id), { token: t.admin, method: 'GET' })).json).toMatchObject({ status: 'draft' });
      expect((await f.admin.query(`SELECT 1 FROM engage.website_push_sends WHERE campaign_id = $1`, [id])).rowCount).toBe(0);
    });

    it('deletes a draft only, and never what was sent', async () => {
      const t = await tenant();
      const inst = await install(t);
      const id = await draftOf(t, inst);
      expect((await app.http(at(inst, id), { token: t.admin, method: 'DELETE' })).json).toEqual({ deleted: true });
      expect((await app.http(at(inst, id), { token: t.admin, method: 'GET' })).status).toBe(404);
      const sent = String(((await campaign(t, inst)).json.campaign as Record<string, unknown>).id);
      expect((await app.http(at(inst, sent), { token: t.admin, method: 'DELETE' })).json).toMatchObject({ code: 'not_draft' });
      expect((await app.http(at(inst, sent), { token: t.admin, method: 'PUT', body: { name: 'x', title: 'x' } })).json).toMatchObject({ code: 'not_draft' });
    });

    it('is closed to another tenant', async () => {
      const a = await tenant();
      const b = await tenant();
      const inst = await install(a);
      const id = await draftOf(a, inst);
      expect((await app.http(at(inst, id), { token: b.admin, method: 'PUT', body: { name: 'x', title: 'x' } })).status).toBe(404);
      expect((await app.http(at(inst, id), { token: b.admin, method: 'DELETE' })).status).toBe(404);
      expect((await app.http(at(inst, id, '/send'), { token: b.admin, body: {} })).status).toBe(404);
      expect((await app.http(at(inst), { token: b.admin, body: { name: 'x', title: 'x', draft: true } })).status).toBe(404);
    });

    it("refuses a button page on another website, and two buttons with one id", async () => {
      const t = await tenant();
      const inst = await install(t);
      const elsewhere = await campaign(t, inst, { draft: true, actions: [{ action: 'a', title: 'Go', url: 'https://evil.example.com/' }] });
      expect(elsewhere.json).toMatchObject({ code: 'cross_origin_destination' });
      expect((await campaign(t, inst, { draft: true, actions: [{ action: 'a', title: 'One' }, { action: 'a', title: 'Two' }] })).status).toBe(400);
    });
  });

  it('end to end: a queued campaign is actually delivered by the dispatch job', async () => {
    const t = await tenant();
    const inst = await install(t);
    const sub = await subscribe(inst);
    const created = await campaign(t, inst);
    expect(created.json.recipientsQueued).toBe(1);
    const campaignId = (created.json.campaign as Record<string, unknown>).id as string;

    // Other tests in this file leave their own queued sends behind (they test campaign creation, not
    // dispatch) — runPushDispatch() legitimately sweeps every organization's due work in one tick, so this
    // checks this campaign's own send, not the aggregate stats, which that leftover state would inflate.
    pushDispatchDeps.sendWebPush = async () => ({ statusCode: 201, body: '', headers: {} });
    await runPushDispatch();

    const send = await f.admin.query<{ status: string }>(
      `SELECT status FROM engage.website_push_sends WHERE campaign_id = $1 AND subscription_id = $2`, [campaignId, sub.subscriptionId],
    );
    expect(send.rows[0]!.status).toBe('accepted');

    const events = await f.admin.query(
      `SELECT name FROM engage.website_events WHERE installation_id = $1 AND name = 'push_delivered'`, [inst.id],
    );
    expect(events.rows).toHaveLength(1);
  });

  describe('send switches (SEND_MODE and the tenant\'s send_enabled)', () => {
    afterEach(() => { process.env.SEND_MODE = 'live'; });

    const sendingOn = (t: Tn, on: boolean) =>
      f.admin.query('UPDATE engage.tenant_settings SET send_enabled = $2 WHERE organization_id = $1', [t.org, on]);
    const sendRows = async (campaignId: string) => (await f.admin.query<{ status: string; error_code: string | null; attempt_count: number; claimed_at: Date | null }>(
      'SELECT status, error_code, attempt_count, claimed_at FROM engage.website_push_sends WHERE campaign_id = $1 ORDER BY status', [campaignId])).rows;
    const view = async (t: Tn, inst: Inst, campaignId: string) =>
      (await app.http(`/website/installations/${inst.id}/push-campaigns/${campaignId}`, { token: t.admin, method: 'GET' })).json as Record<string, unknown>;

    /** A push service stub that counts only the calls for these subscriptions, not another file's leftovers. */
    function countCalls(endpoints: string[], onCall: () => Promise<void> | void = () => undefined): { n: number } {
      const calls = { n: 0 };
      pushDispatchDeps.sendWebPush = async (subscription) => {
        if (endpoints.includes(subscription.endpoint)) { calls.n += 1; await onCall(); }
        return { statusCode: 201, body: '', headers: {} };
      };
      return calls;
    }

    async function queued(recipients = 1) {
      const t = await tenant();
      const inst = await install(t);
      const subs: Array<{ subscriptionId: string; endpoint: string }> = [];
      for (let i = 0; i < recipients; i += 1) subs.push(await subscribe(inst));
      const created = await campaign(t, inst);
      expect(created.status).toBe(201);
      const campaignId = (created.json.campaign as Record<string, unknown>).id as string;
      return { t, inst, subs, campaignId, endpoints: subs.map((x) => x.endpoint) };
    }

    const HOLDS: Array<[string, string, (t: Tn) => Promise<unknown>]> = [
      ['SEND_MODE=off', 'send_mode_off', async () => { process.env.SEND_MODE = 'off'; }],
      ['SEND_MODE unset', 'send_mode_off', async () => { delete process.env.SEND_MODE; }],
      ['SEND_MODE=sandbox', 'send_mode_sandbox', async () => { process.env.SEND_MODE = 'sandbox'; }],
      ['send_enabled off', 'tenant_send_disabled', (t) => sendingOn(t, false)],
    ];

    it.each(HOLDS)('%s: a queued campaign is not sent, stays queued and says why; it goes out once sending is back', async (_label, code, hold) => {
      const q = await queued();
      const calls = countCalls(q.endpoints);
      await hold(q.t);
      await runPushDispatch();

      expect(calls.n).toBe(0);
      expect(await sendRows(q.campaignId)).toEqual([{ status: 'queued', error_code: null, attempt_count: 0, claimed_at: null }]);
      expect(await view(q.t, q.inst, q.campaignId)).toMatchObject({ status: 'scheduled', heldReason: code, expiredSends: 0 });

      process.env.SEND_MODE = 'live';
      await sendingOn(q.t, true);
      await runPushDispatch();
      expect(calls.n).toBe(1);
      expect(await view(q.t, q.inst, q.campaignId)).toMatchObject({ status: 'completed', heldReason: null, sendCounts: { queued: 0, accepted: 1 } });
    });

    it.each(HOLDS)('%s: a new campaign is refused and nothing is written', async (_label, code, hold) => {
      const t = await tenant();
      const inst = await install(t);
      await subscribe(inst);
      await hold(t);

      const r = await campaign(t, inst);
      expect(r.status).toBe(409);
      expect(r.json.code).toBe(code);
      const written = await f.admin.query('SELECT 1 FROM engage.website_push_campaigns WHERE organization_id = $1', [t.org]);
      expect(written.rowCount).toBe(0);
    });

    const site = (inst: Inst, set: string) => f.admin.query(`UPDATE engage.website_installations SET ${set} WHERE id = $1`, [inst.id]);
    const OFF = `status = 'disabled', mode = 'test'`;
    const LAPSED = `verification_expires_at = now() - interval '1 minute'`;
    const ON = `status = 'active', mode = 'live', verification_expires_at = now() + interval '30 days'`;

    it.each([
      ['turned off', 'website_off', OFF, 'not_active'],
      ['with a lapsed domain proof', 'website_unverified', LAPSED, 'verification_required'],
      ['in test mode', 'website_test_mode', `mode = 'test'`, 'website_test_mode'],
    ])('a website %s holds what is queued and refuses a new campaign; both work again afterwards', async (_label, code, set, refusal) => {
      const q = await queued();
      const calls = countCalls(q.endpoints);
      await site(q.inst, set);
      await runPushDispatch();

      expect(calls.n).toBe(0);
      expect(await sendRows(q.campaignId)).toEqual([{ status: 'queued', error_code: null, attempt_count: 0, claimed_at: null }]);
      expect(await view(q.t, q.inst, q.campaignId)).toMatchObject({ status: 'scheduled', heldReason: code, expiredSends: 0 });
      const refused = await campaign(q.t, q.inst);
      expect([refused.status, refused.json.code]).toEqual([409, refusal]);

      await site(q.inst, ON);
      await runPushDispatch();
      expect(calls.n).toBe(1);
      expect(await view(q.t, q.inst, q.campaignId)).toMatchObject({ status: 'completed', heldReason: null, sendCounts: { queued: 0, accepted: 1 } });
      expect((await campaign(q.t, q.inst)).status).toBe(201);
    });

    it('a website that is off does not hold another website of the same tenant', async () => {
      const q = await queued();
      const second = await install(q.t);
      const sub = await subscribe(second);
      expect((await campaign(q.t, second)).status).toBe(201);
      await site(q.inst, OFF);
      const held = countCalls(q.endpoints);
      await runPushDispatch();
      expect(held.n).toBe(0);
      const sent = await f.admin.query<{ status: string }>('SELECT status FROM engage.website_push_sends WHERE subscription_id = $1', [sub.subscriptionId]);
      expect(sent.rows).toEqual([{ status: 'accepted' }]);
    });

    it('a website turned off while a batch is running stops it before the next send', async () => {
      const q = await queued(3);
      const calls = countCalls(q.endpoints, async () => { await site(q.inst, OFF); });
      await runPushDispatch();
      expect(calls.n).toBe(1);
      expect((await sendRows(q.campaignId)).map((r) => [r.status, r.claimed_at === null])).toEqual([['accepted', false], ['queued', true], ['queued', true]]);
    });

    it('a test send still works in test mode', async () => {
      const q = await queued();
      const calls = countCalls(q.endpoints);
      await site(q.inst, `mode = 'test'`);
      const r = await app.http(`/website/installations/${q.inst.id}/push-test-send`, { token: q.t.admin, body: { subscriptionId: q.subs[0]!.subscriptionId, title: 'Hi' } });
      expect(r.json).toMatchObject({ status: 'accepted' });
      expect(calls.n).toBe(1);
    });

    it('test send: refused with sending off, allowed in sandbox', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const calls = countCalls([sub.endpoint]);
      const testSend = () => app.http(`/website/installations/${inst.id}/push-test-send`, { token: t.admin, body: { subscriptionId: sub.subscriptionId, title: 'Hi' } });

      process.env.SEND_MODE = 'off';
      const off = await testSend();
      expect([off.status, off.json.code]).toEqual([409, 'send_mode_off']);

      process.env.SEND_MODE = 'live';
      await sendingOn(t, false);
      const disabled = await testSend();
      expect([disabled.status, disabled.json.code]).toEqual([409, 'tenant_send_disabled']);
      expect(calls.n).toBe(0);

      await sendingOn(t, true);
      process.env.SEND_MODE = 'sandbox';
      const sandbox = await testSend();
      expect(sandbox.json).toMatchObject({ status: 'accepted' });
      expect(calls.n).toBe(1);
    });

    it('the network call itself is closed with SEND_MODE off', async () => {
      let called = false;
      pushDispatchDeps.sendWebPush = async () => { called = true; return { statusCode: 201, body: '', headers: {} }; };
      process.env.SEND_MODE = 'off';
      await expect(sendOne({ endpoint: GOOD_ENDPOINT(), p256dh: 'p', auth: 'a' }, '{}', { publicKey: 'p', privateKey: 's' })).rejects.toThrow('send_mode_off');
      expect(called).toBe(false);
    });

    it.each([
      ['SEND_MODE', () => { process.env.SEND_MODE = 'off'; }],
      ['send_enabled', (t: Tn) => sendingOn(t, false)],
    ] as Array<[string, (t: Tn) => unknown]>)('%s switched off while a batch is running stops it before the next send', async (_label, switchOff) => {
      const q = await queued(3);
      const calls = countCalls(q.endpoints, async () => { await switchOff(q.t); });
      await runPushDispatch();

      expect(calls.n).toBe(1);
      const rows = await sendRows(q.campaignId);
      expect(rows.map((r) => r.status)).toEqual(['accepted', 'queued', 'queued']);
      expect(rows.slice(1).map((r) => [r.claimed_at, r.attempt_count])).toEqual([[null, 0], [null, 0]]);
    });

    it('a send more than 24 hours overdue is dropped as expired, not delivered late', async () => {
      const q = await queued();
      const calls = countCalls(q.endpoints);
      await f.admin.query(`UPDATE engage.website_push_sends SET next_attempt_at = now() - interval '25 hours' WHERE campaign_id = $1`, [q.campaignId]);
      await runPushDispatch();

      expect(calls.n).toBe(0);
      expect(await sendRows(q.campaignId)).toMatchObject([{ status: 'failed', error_code: 'expired' }]);
      expect(await view(q.t, q.inst, q.campaignId)).toMatchObject({ expiredSends: 1, heldReason: null });
    });

    it('time spent paused does not expire a send', async () => {
      const q = await queued();
      const calls = countCalls(q.endpoints);
      const base = `/website/installations/${q.inst.id}/push-campaigns/${q.campaignId}`;
      await f.admin.query(`UPDATE engage.website_push_campaigns SET status = 'paused' WHERE id = $1`, [q.campaignId]);
      await f.admin.query(`UPDATE engage.website_push_sends SET next_attempt_at = now() - interval '3 days' WHERE campaign_id = $1`, [q.campaignId]);
      expect((await app.http(`${base}/resume`, { token: q.t.admin, body: {} })).status).toBe(200);
      await runPushDispatch();

      expect(calls.n).toBe(1);
    });

    it('a schedule time in the past means now, not already expired', async () => {
      const t = await tenant();
      const inst = await install(t);
      const sub = await subscribe(inst);
      const calls = countCalls([sub.endpoint]);
      const r = await campaign(t, inst, { scheduledAt: new Date(Date.now() - 7 * 86_400_000).toISOString() });
      expect(r.status).toBe(201);
      await runPushDispatch();

      expect(calls.n).toBe(1);
    });
  });

  describe('audience estimate', () => {
    async function estimate(t: Tn, inst: Inst, audienceRule?: unknown) {
      return app.http(`/website/installations/${inst.id}/push-audience-estimate`, { token: t.admin, body: { audienceRule } });
    }

    it('counts matching active subscriptions without queuing or creating anything', async () => {
      const t = await tenant();
      const inst = await install(t);
      await subscribe(inst);
      await subscribe(inst);
      const r = await estimate(t, inst);
      expect(r.status).toBe(200);
      expect(r.json.estimate).toBe(2);
      const campaigns = await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_push_campaigns WHERE installation_id = $1`, [inst.id]);
      expect(campaigns.rows[0]!.n).toBe(0);
      const sends = await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_push_sends WHERE organization_id = $1`, [t.org]);
      expect(sends.rows[0]!.n).toBe(0);
    });

    it('matches the exact count createPushCampaign would have queued, for the same rule', async () => {
      const t = await tenant();
      const inst = await install(t);
      const shopper = await subscribe(inst);
      const browser = await subscribe(inst);
      await seedEvent(inst, shopper.visitorId, 'add_to_cart');
      const rule = { performed_event: { name: 'add_to_cart', withinDays: 7 } };
      const r = await estimate(t, inst, rule);
      expect(r.json.estimate).toBe(1);
      const created = await campaign(t, inst, { audienceRule: rule });
      expect(created.json.recipientsQueued).toBe(1);
    });

    it('does not require the published policy to include website_marketing, unlike creating a campaign', async () => {
      const t = await tenant();
      const inst = await install(t, ['essential', 'analytics']); // no website_marketing published
      const r = await estimate(t, inst);
      expect(r.status).toBe(200);
      expect(r.json.estimate).toBe(0);
      const asCampaign = await campaign(t, inst);
      expect(asCampaign.status).toBe(409);
      expect(asCampaign.json.code).toBe('category_not_published');
    });

    it('rejects a malformed audienceRule the same way campaign creation does', async () => {
      const t = await tenant();
      const inst = await install(t);
      const r = await estimate(t, inst, { not_a_real_rule: true });
      expect(r.status).toBe(400);
      expect(r.json.code).toBe('invalid');
    });

    it('refuses another tenant\'s installation', async () => {
      const a = await tenant();
      const b = await tenant();
      const instA = await install(a);
      const r = await app.http(`/website/installations/${instA.id}/push-audience-estimate`, { token: b.admin, body: {} });
      expect(r.status).toBe(404);
    });
  });
});
