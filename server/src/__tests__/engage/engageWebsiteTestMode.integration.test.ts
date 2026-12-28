/**
 * Test mode on real Postgres + HTTP: a website in test mode serves pop-ups, takes form answers and accepts push
 * subscriptions only from an enrolled test browser; the signed preview link works either way; the preflight lets a
 * shop's page make those calls; and migration 168 keeps today's working websites live. Push campaigns waiting for a
 * website are in engageWebsitePushCampaigns.integration.test.ts.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteTestMode.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mountHttpCors } from '../../config/httpCors.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { generateBrowserId } from '../../engage/website/tokens.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';

const BACKFILL = readFileSync(new URL('../../migrations/168_engage_website_live_backfill.sql', import.meta.url), 'utf8');

describe.skipIf(!adminUrl)('website test mode (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);

  interface Site { org: string; admin: string; id: string; origin: string; siteKey: string }

  async function add(over: { org?: string; admin?: string } = {}): Promise<{ org: string; admin: string; id: string; origin: string }> {
    let { org, admin } = over;
    if (!org || !admin) {
      const t = await f.provisionTenant(`TestMode ${u()}`);
      org = t.organization.id;
      admin = token(t.admin.authUserId, org);
    }
    const origin = `https://shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    return { org, admin, id: String(created.json.id), origin };
  }
  const prove = (id: string, days = 30) => f.admin.query(
    `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + make_interval(days => $2) WHERE id = $1`, [id, days]);
  const activate = (s: { admin: string; id: string }) => app.http(`/website/installations/${s.id}/activate`, { token: s.admin, body: {} });
  const setMode = async (s: Site, mode: 'test' | 'live') =>
    expect((await app.http(`/website/installations/${s.id}/mode`, { token: s.admin, method: 'PUT', body: { mode } })).status).toBe(200);

  /** A website as "Turn on" leaves it: active, proven, in test mode. */
  async function site(): Promise<Site> {
    const s = await add();
    await prove(s.id);
    expect((await activate(s)).json).toMatchObject({ status: 'active', mode: 'test' });
    const key = await app.http(`/website/installations/${s.id}/keys`, { token: s.admin, body: {} });
    return { ...s, siteKey: String(key.json.siteKey) };
  }
  async function enroll(s: Site): Promise<{ id: string; browserId: string }> {
    const r = await app.http(`/website/installations/${s.id}/enrollments`, { token: s.admin, body: { label: 'QA' } });
    expect(r.status).toBe(201);
    return { id: String(r.json.id), browserId: String(r.json.browserId) };
  }
  async function open(s: Site, method: string, path: string, opts: { browserId?: string; body?: unknown } = {}): Promise<{ status: number; json: Record<string, unknown> }> {
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
      method,
      headers: { origin: s.origin, 'x-site-key': s.siteKey, 'content-type': 'application/json', ...(opts.browserId ? { 'x-test-browser': opts.browserId } : {}) },
      ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }),
    });
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  }
  const shown = async (s: Site, browserId?: string): Promise<unknown[]> => {
    const r = await open(s, 'GET', '/popup-campaigns', { browserId });
    expect(r.status).toBe(200);
    return (r.json.campaigns as Array<{ campaignId: string }>).map((c) => c.campaignId);
  };

  async function popup(s: Site): Promise<{ id: string; versionId: string; base: string }> {
    const root = `/website/installations/${s.id}/popup-campaigns`;
    const id = String((await app.http(root, { token: s.admin, body: { name: 'Welcome', format: 'centered_modal' } })).json.id);
    const base = `${root}/${id}`;
    const designDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [
        { id: 'f1', type: 'email_field', props: { name: 'email', label: 'Email', required: true } },
      ] }] },
    };
    expect((await app.http(`${base}/draft`, { token: s.admin, method: 'PUT', body: { designDocument } })).status).toBe(200);
    expect((await app.http(`${base}/publish`, { token: s.admin, body: {} })).status).toBe(200);
    expect((await app.http(`${base}/activate`, { token: s.admin, body: {} })).status).toBe(200);
    const view = await app.http(base, { token: s.admin });
    return { id, versionId: (view.json.current as { id: string }).id, base };
  }

  /** Consent, then a visitor, through the public endpoints. Both work in test mode for everyone, as before. */
  async function visitor(s: Site): Promise<{ clientConsentId: string; policyVersion: number; visitorToken: string }> {
    const base = `/website/installations/${s.id}/consent-policy`;
    if (!(await app.http(base, { token: s.admin })).json.published) {
      await app.http(base, { token: s.admin, method: 'PUT', body: { policyText: 'We store your choice on this device.', categories: ['essential', 'website_marketing'] } });
      expect((await app.http(`${base}/publish`, { token: s.admin, body: {} })).status).toBe(200);
    }
    const policyVersion = Number((await open(s, 'GET', '/consent/policy')).json.version);
    const clientConsentId = randomUUID();
    const consented = await open(s, 'POST', '/consent', { body: {
      requestId: randomUUID(), clientConsentId, policyVersion,
      choices: [{ category: 'essential', decision: 'granted' }, { category: 'website_marketing', decision: 'granted' }],
    } });
    expect(consented.status).toBe(200);
    const made = await open(s, 'POST', '/visitors', { body: { creationId: randomUUID(), receiptId: consented.json.receiptId } });
    expect(made.status).toBe(201);
    return { clientConsentId, policyVersion, visitorToken: String(made.json.visitorToken) };
  }

  const ENV = {
    ENGAGE_WEBSITE_ENVIRONMENT: 'production', WEBSITE_VISITOR_ISSUANCE: 'on', ENGAGE_VAPID_SUBJECT: 'mailto:test@example.com',
    ENGAGE_MASTER_KEY: randomBytes(32).toString('hex'), ENGAGE_MASTER_KEY_ID: 'k1',
  };
  beforeAll(async () => {
    Object.assign(process.env, ENV);
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    for (const name of Object.keys(ENV)) delete process.env[name];
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });

  it('shows an active pop-up only to an enrolled test browser, until the website goes live', async () => {
    const s = await site();
    const p = await popup(s);
    const mine = await enroll(s);
    const other = await enroll(await site());

    expect(await shown(s)).toEqual([]);
    expect(await shown(s, generateBrowserId().plaintext)).toEqual([]); // well formed, never enrolled
    expect(await shown(s, 'mbt_short')).toEqual([]);
    expect(await shown(s, other.browserId)).toEqual([]); // enrolled on another tenant's website
    expect(await shown(s, mine.browserId)).toEqual([p.id]);

    await setMode(s, 'live');
    expect(await shown(s)).toEqual([p.id]);
    expect(await shown(s, mine.browserId)).toEqual([p.id]);

    await setMode(s, 'test');
    expect(await shown(s)).toEqual([]);
    await app.http(`/website/installations/${s.id}/enrollments/${mine.id}/revoke`, { token: s.admin, body: {} });
    expect(await shown(s, mine.browserId)).toEqual([]);
  });

  it('turning a live website off and on again returns it to test mode', async () => {
    const s = await site();
    const p = await popup(s);
    await setMode(s, 'live');
    expect(await shown(s)).toEqual([p.id]);
    await app.http(`/website/installations/${s.id}/disable`, { token: s.admin, body: {} });
    expect((await activate(s)).json.mode).toBe('test');
    expect(await shown(s)).toEqual([]);
  });

  it('serves the signed preview link in test mode without an enrollment', async () => {
    const s = await site();
    const p = await popup(s);
    const link = await app.http(`${p.base}/preview-link`, { token: s.admin, body: {} });
    expect(link.status).toBe(200);
    const query = new URL(String(link.json.url)).searchParams;
    const r = await open(s, 'GET', `/popup-campaigns/${p.id}/preview?token=${encodeURIComponent(query.get('messign_popup_preview_token')!)}`);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ campaignId: p.id });
  });

  it('takes form answers in test mode only from a test browser, and saves them', async () => {
    const s = await site();
    const p = await popup(s);
    const { browserId } = await enroll(s);
    const answer = async (email: string, opts: { browserId?: string } = {}) =>
      open(s, 'POST', `/popup-campaigns/${p.id}/leads`, { ...opts, body: { visitorToken: (await visitor(s)).visitorToken, versionId: p.versionId, fields: { email } } });
    const leads = async () => ((await app.http(`${p.base}/leads`, { token: s.admin })).json.leads as unknown[]).length;

    const refused = await answer('stranger@example.com');
    expect([refused.status, refused.json.code]).toEqual([403, 'test_mode']);
    expect(await leads()).toBe(0);
    expect((await answer('tester@example.com', { browserId })).json).toMatchObject({ created: true });
    expect(await leads()).toBe(1);
    await setMode(s, 'live');
    expect((await answer('customer@example.com')).json).toMatchObject({ created: true });
  });

  it('accepts a push subscription in test mode only from a test browser; unsubscribe stays open', async () => {
    const s = await site();
    const { browserId } = await enroll(s);
    const v = await visitor(s);
    const endpoint = `https://fcm.googleapis.com/fcm/send/${u()}${u()}`;
    const subscribe = (opts: { browserId?: string } = {}) =>
      open(s, 'POST', '/push/subscribe', { ...opts, body: { ...v, subscription: { endpoint, keys: { p256dh: 'p', auth: 'a' } } } });

    for (const r of [await open(s, 'GET', '/push/config'), await subscribe()]) expect([r.status, r.json.code]).toEqual([403, 'test_mode']);
    expect((await open(s, 'GET', '/push/config', { browserId })).status).toBe(200);
    expect((await subscribe({ browserId })).status).toBe(200);
    expect((await open(s, 'POST', '/push/unsubscribe', { body: { visitorToken: v.visitorToken, endpoint } })).status).toBe(200);
    await setMode(s, 'live');
    expect((await subscribe()).status).toBe(200);
  });

  it('a live website whose proof lapses shows as expired, serves nothing, and is live again once proven', async () => {
    const s = await site();
    const p = await popup(s);
    await setMode(s, 'live');
    await prove(s.id, -1);
    const lapsed = await open(s, 'GET', '/popup-campaigns');
    expect([lapsed.status, lapsed.json.code]).toEqual([403, 'verification_expired']);
    expect((await app.http(`/website/installations/${s.id}`, { token: s.admin })).json).toMatchObject({ mode: 'live', verificationStatus: 'expired' });
    await prove(s.id);
    expect(await shown(s)).toEqual([p.id]);
  });

  it('answers the preflight of every call a shop page makes, test-browser header included', async () => {
    const s = await site();
    const corsApp = express();
    mountHttpCors(corsApp, (_req, res) => { res.status(204).end(); }); // the global allowlist does not know a shop
    const server = createServer(corsApp);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const preflight = (path: string, origin = s.origin) =>
      fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/engage/website/v1${path}`, { method: 'OPTIONS', headers: { origin } });
    try {
      for (const [path, method] of [
        ['/popup-campaigns', 'GET, POST'], [`/popup-campaigns/${randomUUID()}/preview?token=x`, 'GET'], [`/popup-campaigns/${randomUUID()}/leads`, 'POST'],
        ['/push/config', 'GET'], ['/push/subscribe', 'POST'], ['/push/renew', 'POST'],
      ] as const) {
        const r = await preflight(path);
        expect(r.headers.get('access-control-allow-origin'), path).toBe(s.origin);
        expect(r.headers.get('access-control-allow-methods'), path).toBe(method);
        expect(r.headers.get('access-control-allow-headers'), path).toContain('X-Test-Browser');
      }
      const elsewhere = await preflight(`/popup-campaigns/${randomUUID()}/leads`, 'https://unknown.example.com');
      expect(elsewhere.headers.get('access-control-allow-origin')).toBeNull();
      const unlisted = await preflight(`/popup-campaigns/${randomUUID()}/stats`);
      expect(unlisted.headers.get('access-control-allow-origin')).toBeNull();
    } finally { await new Promise((resolve) => server.close(resolve)); }
  });

  it('migration 168 sets live only the websites that work today', async () => {
    const working = await site();
    const lapsed = await site();
    await prove(lapsed.id, -1);
    const off = await site();
    await app.http(`/website/installations/${off.id}/disable`, { token: off.admin, body: {} });
    const pending = await add();
    await prove(pending.id);

    const c = await f.admin.connect();
    try {
      await c.query('BEGIN'); // rolled back: other files share this database and expect their own modes
      await c.query(BACKFILL);
      const modes = await c.query<{ id: string; mode: string }>(
        'SELECT id, mode FROM engage.website_installations WHERE id = ANY($1::uuid[])', [[working.id, lapsed.id, off.id, pending.id]]);
      expect(Object.fromEntries(modes.rows.map((r) => [r.id, r.mode]))).toEqual({ [working.id]: 'live', [lapsed.id]: 'test', [off.id]: 'test', [pending.id]: 'test' });
    } finally { await c.query('ROLLBACK'); c.release(); }
  });
});
