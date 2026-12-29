/**
 * Website request limits as a shop's page meets them (WP-47, ADR-058): per website, on real Postgres, over HTTP.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteShopLimits.integration.test.ts
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

describe.skipIf(!adminUrl)('website request limits, shop by shop (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);

  async function shop() {
    const t = await f.provisionTenant(`Limits ${u()}`);
    const admin = token(t.admin.authUserId, t.organization.id);
    const origin = `https://shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [t.organization.id, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: admin, body: {} })).status).toBe(200);
    const key = await app.http(`/website/installations/${id}/keys`, { token: admin, body: {} });
    expect(key.status).toBe(201);
    return { id, origin, siteKey: String(key.json.siteKey) };
  }
  type Shop = Awaited<ReturnType<typeof shop>>;

  /** Every call comes from this machine's one address, as visitors of a shared mobile network do. */
  async function resolve(s: Shop) {
    const r = await fetch(`${app.baseUrl}/website/v1/resolve`, {
      method: 'POST',
      headers: { origin: s.origin, 'x-site-key': s.siteKey, 'content-type': 'application/json' },
      body: '{}',
    });
    return { status: r.status, json: await r.json() as Record<string, unknown>, headers: r.headers };
  }

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('refuses the busy shop with an answer its page can read, and not the shop beside it', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_RESOLVE_PER_INSTALL_MIN', '3');
    const [busy, quiet] = [await shop(), await shop()];
    const answers = [];
    for (let i = 0; i < 5; i += 1) answers.push(await resolve(busy));
    expect(answers.map((a) => a.status)).toEqual([200, 200, 200, 429, 429]);
    const refused = answers[4]!;
    expect(refused.json).toEqual({ error: 'Rate limit exceeded', code: 'rate_limited' });
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(refused.headers.get('access-control-allow-origin')).toBe(busy.origin);
    expect(refused.headers.get('access-control-expose-headers')).toBe('Retry-After');
    // The same address, on the other shop.
    expect((await resolve(quiet)).status).toBe(200);
  });

  it('lets a listed shop through where the standard numbers would refuse it', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_RESOLVE_PER_INSTALL_MIN', '2');
    vi.stubEnv('ENGAGE_WEBSITE_RESOLVE_PER_INSTALL_DAY', '2');
    const large = await shop();
    vi.stubEnv('ENGAGE_WEBSITE_SITE_PAGE_VIEWS', `${large.id}=2400`);
    const small = await shop();
    const statuses = async (s: Shop) => { const out = []; for (let i = 0; i < 9; i += 1) out.push((await resolve(s)).status); return out.filter((c) => c === 200).length; };
    expect(await statuses(large)).toBe(8); // four times as much, in the minute and in the day
    expect(await statuses(small)).toBe(2);
  });

  it('is not held to the general limit of the engage API, which counts all shops at one address together', async () => {
    const s = await shop();
    let refused = 0;
    for (let batch = 0; batch < 7; batch += 1) {
      const answers = await Promise.all(Array.from({ length: 100 }, () => fetch(`${app.baseUrl}/website/v1/popup-impressions`, { method: 'POST', headers: { origin: s.origin } })));
      refused += answers.filter((a) => a.status === 429).length;
    }
    expect(refused).toBe(0);
  });
});
