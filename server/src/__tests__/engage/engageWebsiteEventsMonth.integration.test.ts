/**
 * Website events of a month that has no table yet, on real Postgres. The hourly job makes only the coming days, while an event
 * may be a year old. These tests drop the past months first, so this file has a database of its own: in the shared one, other
 * files write to those months, and the fixture makes them again.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteEventsMonth.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { dropAbandonedScratch, scratchName } from '../migrations/scratchDatabases.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

const sharedUrl = process.env.ENGAGE_TEST_ADMIN_URL;
const DAY = 86_400_000;

describe.skipIf(!sharedUrl)('website events of a month without a table (real Postgres, HTTP)', () => {
  const database = scratchName();
  let f: TenancyFixture;
  let app: TestApp;

  interface Shop { org: string; id: string; origin: string; siteKey: string; version: number }

  async function shop(): Promise<Shop> {
    const t = await f.provisionTenant(`Month ${randomUUID().slice(0, 8)}`);
    const org = t.organization.id;
    const admin = token(t.admin.authUserId, org);
    const origin = `https://shop-${randomUUID().slice(0, 8)}.example.com`;
    const id = String((await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } })).json.id);
    await f.admin.query(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: admin, body: {} })).status).toBe(200);
    const siteKey = String((await app.http(`/website/installations/${id}/keys`, { token: admin, body: {} })).json.siteKey);
    await app.http(`/website/installations/${id}/consent-policy`, { token: admin, method: 'PUT', body: { policyText: 'Track how this shop is used.', categories: ['essential', 'analytics', 'website_marketing'] } });
    const published = await app.http(`/website/installations/${id}/consent-policy/publish`, { token: admin, body: {} });
    expect(published.status).toBe(200);
    return { org, id, origin, siteKey, version: (published.json as { published: { version: number } }).published.version };
  }

  async function post(s: Shop, path: string, body: unknown) {
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
      method: 'POST', headers: { origin: s.origin, 'x-site-key': s.siteKey, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: r.status, json: await r.json() as { code?: string; results?: Array<{ accepted: boolean; code?: string }> } };
  }

  /** A browser that accepted `essential` and `analytics`. */
  async function visitor(s: Shop): Promise<string> {
    const clientConsentId = randomUUID();
    const choices = ['essential', 'analytics'].map((category) => ({ category, decision: 'granted' }));
    expect((await post(s, '/consent', { requestId: randomUUID(), clientConsentId, policyVersion: s.version, choices })).status).toBe(200);
    return clientConsentId;
  }

  /** One event for each age in days. They are written in this order, which is the order of their ids. */
  const send = (s: Shop, clientConsentId: string, ages: number[], category = 'analytics') => post(s, '/events', {
    clientConsentId, policyVersion: s.version,
    events: ages.map((age, i) => ({ clientEventId: `${String(i).padStart(2, '0')}-${randomUUID()}`, name: 'page_view', category, occurredAt: new Date(Date.now() - age * DAY).toISOString() })),
  });

  /** The ages in days of what is stored, and what was counted for the day's limit. */
  async function stored(s: Shop): Promise<{ ages: number[]; counted: number }> {
    const rows = await f.admin.query<{ age: number }>(
      `SELECT round(extract(epoch FROM received_at - occurred_at) / 86400)::int AS age FROM engage.website_events WHERE installation_id = $1 ORDER BY 1`, [s.id]);
    const counted = await f.admin.query<{ n: number }>(`SELECT COALESCE(sum(event_count), 0)::int AS n FROM engage.website_quota_buckets WHERE installation_id = $1`, [s.id]);
    return { ages: rows.rows.map((r) => r.age), counted: counted.rows[0]!.n };
  }

  const months = async (): Promise<string[]> => (await f.admin.query<{ m: string }>(
    `SELECT right(c.relname, 6) AS m FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid WHERE i.inhparent = 'engage.website_events'::regclass ORDER BY 1`)).rows.map((r) => r.m);
  const monthOf = (age: number): string => new Date(Date.now() - age * DAY).toISOString().slice(0, 7).replace('-', '');

  /** How many of this database's connections wait for a lock of this kind. */
  const waiting = async (type: 'advisory' | 'transactionid'): Promise<number> => (await f.admin.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND wait_event = $1`, [type])).rows[0]!.n;

  /** Runs `during` while another connection holds what `sql` locks. */
  async function holding(sql: string, params: unknown[], during: () => Promise<void>): Promise<void> {
    const c = await f.admin.connect();
    try {
      await c.query('BEGIN');
      await c.query(sql, params);
      await during();
    } finally { await c.query('ROLLBACK'); c.release(); }
  }

  beforeAll(async () => {
    const shared = new pg.Pool({ connectionString: sharedUrl, max: 1 });
    try {
      await dropAbandonedScratch(shared, sharedUrl!);
      await shared.query(`CREATE DATABASE ${database}`);
    } finally { await shared.end(); }
    const own = new URL(sharedUrl!);
    own.pathname = `/${database}`;
    // The fixture reads the address when it is loaded, so it is loaded after this.
    process.env.ENGAGE_TEST_ADMIN_URL = own.toString();
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    f = await (await import('./helpers/tenancyFixture.js')).setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await f?.teardown();
    process.env.ENGAGE_TEST_ADMIN_URL = sharedUrl;
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    const shared = new pg.Pool({ connectionString: sharedUrl, max: 1 });
    try { await shared.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`); } finally { await shared.end(); }
  }, 60_000);

  beforeEach(async () => {
    clearWebsiteLimits();
    for (const m of await months()) if (m < monthOf(0)) await f.admin.query(`DROP TABLE engage.website_events_${m}`);
  });

  it('stores an old event, and the others that came with it', async () => {
    const s = await shop();
    const browser = await visitor(s);
    expect(await months()).not.toContain(monthOf(40));
    expect(await send(s, browser, [0, 40])).toMatchObject({ status: 200, json: { results: [{ accepted: true }, { accepted: true }] } });
    expect(await stored(s)).toEqual({ ages: [0, 40], counted: 2 });
    // A second one of that month finds its table.
    expect((await send(s, browser, [40])).status).toBe(200);
    expect(await stored(s)).toEqual({ ages: [0, 40, 40], counted: 3 });
  });

  it('stores events of every month that is accepted, in one request, and refuses what is older', async () => {
    const s = await shop();
    const browser = await visitor(s);
    const ages = [...Array.from({ length: 13 }, (_, i) => i * 31), 398];
    expect((await send(s, browser, ages)).status).toBe(200);
    expect(await stored(s)).toEqual({ ages, counted: ages.length });
    expect(await months()).toEqual(expect.arrayContaining(ages.map(monthOf)));
    // Between 399 and 400 days the database might refuse the month a moment later: that is said at once.
    expect(await send(s, browser, [399.5])).toMatchObject({ status: 400, json: { code: 'invalid' } });
  });

  it('an event that is not allowed makes no month', async () => {
    const s = await shop();
    const browser = await visitor(s);
    const before = await months();
    const refused = { status: 200, json: { results: [{ accepted: false, code: 'consent_required' }] } };
    expect(await send(s, browser, [100], 'website_marketing')).toMatchObject(refused);
    expect(await send(s, randomUUID(), [200])).toMatchObject(refused);
    expect((await send({ ...s, version: s.version + 1 }, browser, [300])).status).toBe(409);
    expect(await months()).toEqual(before);
  });

  it('requests that need the same new months at the same moment are all stored', async () => {
    const shops = [await shop(), await shop()];
    const browsers = await Promise.all(shops.map(visitor));
    // They meet at the lock of ensure_website_event_partition (migration 148), with the months in opposite orders.
    let sent: Array<ReturnType<typeof send>> = [];
    await holding('SELECT pg_advisory_xact_lock(7040803)', [], async () => {
      sent = [[0, 40, 100], [100, 40, 0], [40, 0], [100]].flatMap((ages) => shops.map((s, i) => send(s, browsers[i]!, ages)));
      await vi.waitFor(async () => expect(await waiting('advisory')).toBe(sent.length), { timeout: 10_000 });
    });
    expect((await Promise.all(sent)).map((r) => r.status)).toEqual(sent.map(() => 200));
    for (const s of shops) expect(await stored(s)).toEqual({ ages: [0, 0, 0, 40, 40, 40, 100, 100, 100], counted: 9 });
  });

  it('the other websites go on while a request with an old event waits for its own website', async () => {
    const [a, b] = [await shop(), await shop()];
    const [browserA, browserB] = [await visitor(a), await visitor(b)];
    // As a consent change or a new policy of website A does.
    let old!: ReturnType<typeof send>;
    await holding('SELECT 1 FROM engage.website_installations WHERE id = $1 FOR UPDATE', [a.id], async () => {
      old = send(a, browserA, [40]);
      await vi.waitFor(async () => expect(await waiting('transactionid')).toBe(1), { timeout: 10_000 });
      expect((await send(b, browserB, [0])).status).toBe(200);
    });
    expect((await old).status).toBe(200);
    expect(await stored(a)).toEqual({ ages: [40], counted: 1 });
  });

  it('any other refusal by the database is not taken for a missing month', async () => {
    const s = await shop();
    const browser = await visitor(s);
    await f.admin.query(`ALTER TABLE engage.website_events ADD CONSTRAINT no_page_view CHECK (name <> 'page_view') NOT VALID`);
    try {
      expect((await send(s, browser, [0, 40])).status).toBe(500);
      expect(await months()).not.toContain(monthOf(40));
    } finally { await f.admin.query('ALTER TABLE engage.website_events DROP CONSTRAINT no_page_view'); }
  });
});
