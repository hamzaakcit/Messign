/**
 * GET /website/v1/popup-campaigns (Phase 8C) on real Postgres + HTTP: eligibility (status/schedule),
 * draft/paused/archived exclusion, cross-tenant isolation, site-key/origin authentication, rate limiting,
 * and that the response never carries `audienceRule` or any other admin-only field.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupPublic.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { generateVisitorToken, sha256Hex } from '../../engage/website/tokens.js';

describe.skipIf(!adminUrl)('website pop-up campaigns, public fetch (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;

  interface Tn { org: string; admin: string }
  interface Inst { origin: string; id: string; siteKey: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`PopupPublic ${u()}`);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn): Promise<Inst> {
    const origin = originFor();
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    expect((await app.http(`/website/installations/${id}/mode`, { token: t.admin, method: 'PUT', body: { mode: 'live' } })).status).toBe(200);
    const key = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    expect(key.status).toBe(201);
    return { origin, id, siteKey: String(key.json.siteKey) };
  }

  /** Inserts a visitor row directly (no issuance flag needed here — this exercises the read path,
   * `popupPublic.ts`'s `resolvePopupVisitor`/`checkPopupEventHistory`, not issuance itself) and returns
   * the plaintext token the request must present. */
  async function insertVisitor(t: Tn, inst: Inst, createdAt: Date): Promise<string> {
    const { plaintext, prefix, hash } = generateVisitorToken();
    const expiresAt = new Date(createdAt.getTime() + 30 * 86_400_000);
    await f.admin.query(
      `INSERT INTO engage.website_visitors
         (id, organization_id, installation_id, token_prefix, visitor_hash, environment, created_at, expires_at, creation_id)
       VALUES ($1, $2, $3, $4, $5, 'production', $6, $7, $8)`,
      [randomUUID(), t.org, inst.id, prefix, hash, createdAt, expiresAt, randomUUID()],
    );
    return plaintext;
  }

  async function insertEvent(t: Tn, inst: Inst, visitorId: string, name: string, properties: Record<string, unknown>, occurredAt: Date): Promise<void> {
    await f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, visitor_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'analytics', 1, $7::jsonb, $8)`,
      [t.org, inst.id, visitorId, randomUUID(), randomUUID(), name, JSON.stringify(properties), occurredAt],
    );
  }

  async function visitorId(t: Tn, visitorToken: string): Promise<string> {
    const r = await f.admin.query<{ id: string }>(
      `SELECT id FROM engage.website_visitors WHERE organization_id = $1 AND visitor_hash = $2`,
      [t.org, sha256Hex(visitorToken)],
    );
    return r.rows[0]!.id;
  }

  async function fetchCampaigns(
    inst: Inst, siteKey = inst.siteKey, origin = inst.origin,
    opts: { query?: Record<string, string>; userAgent?: string } = {},
  ) {
    const qs = opts.query ? `?${new URLSearchParams(opts.query).toString()}` : '';
    const headers: Record<string, string> = { origin, 'x-site-key': siteKey };
    if (opts.userAgent) headers['user-agent'] = opts.userAgent;
    const r = await fetch(`${app.baseUrl}/website/v1/popup-campaigns${qs}`, { headers });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  function heading(text: string) {
    return { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text, level: 1 } }] } };
  }

  async function createAndPublish(t: Tn, inst: Inst, body: Record<string, unknown> = {}): Promise<string> {
    const created = await app.http(`/website/installations/${inst.id}/popup-campaigns`, {
      token: t.admin, body: { name: 'Public fetch test', format: 'centered_modal', ...body },
    });
    expect(created.status).toBe(201);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('eligible') } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    return campaignId;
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

  it('returns an empty list for an installation with no campaigns', async () => {
    const t = await tenant();
    const inst = await install(t);
    const r = await fetchCampaigns(inst);
    expect(r.status).toBe(200);
    expect(r.json.campaigns).toEqual([]);
  });

  it('excludes a draft campaign that has never been published', async () => {
    const t = await tenant();
    const inst = await install(t);
    await app.http(`/website/installations/${inst.id}/popup-campaigns`, { token: t.admin, body: { name: 'Draft only', format: 'centered_modal' } });
    const r = await fetchCampaigns(inst);
    expect(r.status).toBe(200);
    expect(r.json.campaigns).toEqual([]);
  });

  it('includes an active, published campaign, with the current version\'s content and no audienceRule anywhere', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst);
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst);
    expect(r.status).toBe(200);
    const campaigns = r.json.campaigns as Array<Record<string, unknown>>;
    expect(campaigns).toHaveLength(1);
    const c = campaigns[0]!;
    expect(c.campaignId).toBe(campaignId);
    expect(c.trigger).toEqual({ type: 'page_load' });
    expect(c.frequencyCaps).toEqual({});
    expect(c.priority).toBe(0);
    const variants = c.variants as Array<Record<string, unknown>>;
    expect(variants).toHaveLength(1);
    expect(variants[0]!.format).toBe('centered_modal');
    expect(variants[0]!.trafficWeight).toBe(100);
    const doc = variants[0]!.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('eligible');
    expect(JSON.stringify(r.json)).not.toMatch(/audienceRule|audience_rule/);
  });

  it('never sends the editor-only layer name in any variant', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst);
    const designDocument = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', name: 'Internal layer name', props: { text: 'named', level: 1 } }] } };
    const base = `/website/installations/${inst.id}/popup-campaigns/${campaignId}`;
    expect((await app.http(`${base}/draft`, { token: t.admin, method: 'PUT', body: { designDocument } })).status).toBe(200);
    expect((await app.http(`${base}/publish`, { token: t.admin, body: {} })).status).toBe(200);
    expect((await app.http(`${base}/activate`, { token: t.admin, body: {} })).status).toBe(200);

    const r = await fetchCampaigns(inst);
    expect(JSON.stringify(r.json)).toContain('named');
    expect(JSON.stringify(r.json)).not.toContain('Internal layer name');
  });

  it('serves a campaign\'s configured frequencyCaps and priority for client-side enforcement', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, {
      frequencyCaps: { maxImpressionsPerSession: 1, cooldownMinutes: 30 }, priority: 750,
    });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst);
    const campaigns = r.json.campaigns as Array<Record<string, unknown>>;
    expect(campaigns[0]!.frequencyCaps).toEqual({ maxImpressionsPerSession: 1, cooldownMinutes: 30 });
    expect(campaigns[0]!.priority).toBe(750);
  });

  it('reads the page address, referrer and visitor from a POST body, so none of them is in the address', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, { audienceRule: { and: [{ current_page: { pattern: '*/cart*' } }, { referrer: { pattern: '*google*' } }] } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    const post = async (body: unknown) => {
      const r = await fetch(`${app.baseUrl}/website/v1/popup-campaigns`, {
        method: 'POST', headers: { origin: inst.origin, 'x-site-key': inst.siteKey, 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      return { status: r.status, ids: ((await r.json()) as { campaigns?: Array<{ campaignId: string }> }).campaigns?.map((c) => c.campaignId) };
    };
    // Two addresses at the longest length that is still read: more than the 4kb other small calls may send.
    const long = (start: string) => start + 'x'.repeat(2000 - start.length);
    expect(await post({ url: long('https://shop.example.com/cart?'), referrer: long('https://www.google.com/?') })).toEqual({ status: 200, ids: [campaignId] });
    expect(await post({ url: 'https://shop.example.com/', referrer: 'https://www.google.com/' })).toEqual({ status: 200, ids: [] });
    expect(await post({})).toEqual({ status: 200, ids: [] });
    expect((await post({ pad: 'x'.repeat(40_000) })).status).toBe(413);
  });

  it('orders eligible campaigns highest-priority first (Phase 8G arbitration)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const low = await createAndPublish(t, inst, { name: 'Low', priority: 10 });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${low}/activate`, { token: t.admin, body: {} });
    const high = await createAndPublish(t, inst, { name: 'High', priority: 900 });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${high}/activate`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst);
    const ids = (r.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId);
    expect(ids).toEqual([high, low]);
  });

  it('excludes a campaign whose current_page audience rule does not match the reported url', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, { audienceRule: { current_page: { pattern: '*/checkout*' } } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });

    const miss = await fetchCampaigns(inst, inst.siteKey, inst.origin, { query: { url: 'https://shop.example.com/home' } });
    expect(miss.json.campaigns).toEqual([]);

    const hit = await fetchCampaigns(inst, inst.siteKey, inst.origin, { query: { url: 'https://shop.example.com/checkout/step1' } });
    expect((hit.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId)).toEqual([campaignId]);
  });

  it('excludes a campaign whose current_page audience rule has no url to match at all', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, { audienceRule: { current_page: { pattern: '*/checkout*' } } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst);
    expect(r.json.campaigns).toEqual([]);
  });

  it('matches a campaign\'s device audience rule against the User-Agent header', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, { audienceRule: { device: { type: 'mobile' } } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });

    const desktop = await fetchCampaigns(inst, inst.siteKey, inst.origin, {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
    });
    expect(desktop.json.campaigns).toEqual([]);

    const mobile = await fetchCampaigns(inst, inst.siteKey, inst.origin, {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    });
    expect((mobile.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId)).toEqual([campaignId]);
  });

  it('excludes a campaign whose returning_visitors rule needs a visitor the request never supplied', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, { audienceRule: { returning_visitors: true } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst);
    expect(r.json.campaigns).toEqual([]);
  });

  it('resolves a visitor token and matches returning_visitors/new_visitors by its real created_at', async () => {
    const t = await tenant();
    const inst = await install(t);
    const oldToken = await insertVisitor(t, inst, new Date(Date.now() - 10 * 86_400_000));
    const freshToken = await insertVisitor(t, inst, new Date());

    const returning = await createAndPublish(t, inst, { name: 'Returning', audienceRule: { returning_visitors: true } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${returning}/activate`, { token: t.admin, body: {} });

    const withOld = await fetchCampaigns(inst, inst.siteKey, inst.origin, { query: { visitorToken: oldToken } });
    expect((withOld.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId)).toEqual([returning]);

    const withFresh = await fetchCampaigns(inst, inst.siteKey, inst.origin, { query: { visitorToken: freshToken } });
    expect(withFresh.json.campaigns).toEqual([]);
  });

  it('serves a pop-up for "has been here before" only to a visitor of an earlier day, not to one who just got their token', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, { trigger: { type: 'returning_visitor' } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    const served = async (visitorToken?: string): Promise<unknown[]> =>
      ((await fetchCampaigns(inst, inst.siteKey, inst.origin, visitorToken ? { query: { visitorToken } } : {})).json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId);
    expect(await served(await insertVisitor(t, inst, new Date(Date.now() - 2 * 86_400_000)))).toEqual([campaignId]);
    expect(await served(await insertVisitor(t, inst, new Date()))).toEqual([]);
    expect(await served()).toEqual([]);
  });

  it('resolves a visitor\'s real event history for viewed_page and performed_event rules', async () => {
    const t = await tenant();
    const inst = await install(t);
    const visitorToken = await insertVisitor(t, inst, new Date(Date.now() - 2 * 86_400_000));
    const vId = await visitorId(t, visitorToken);
    await insertEvent(t, inst, vId, 'page_view', { url: 'https://shop.example.com/products/widget' }, new Date());
    await insertEvent(t, inst, vId, 'cart_add', {}, new Date());

    const viewedMatch = await createAndPublish(t, inst, {
      name: 'ViewedProducts', audienceRule: { viewed_page: { pattern: '*/products/*', withinDays: 7 } },
    });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${viewedMatch}/activate`, { token: t.admin, body: {} });
    const viewedMiss = await createAndPublish(t, inst, {
      name: 'ViewedCheckout', audienceRule: { viewed_page: { pattern: '*/checkout*', withinDays: 7 } },
    });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${viewedMiss}/activate`, { token: t.admin, body: {} });
    const didNotCart = await createAndPublish(t, inst, {
      name: 'DidNotCart', audienceRule: { did_not_perform_event: { name: 'cart_add', withinDays: 7 } },
    });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${didNotCart}/activate`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst, inst.siteKey, inst.origin, { query: { visitorToken } });
    const ids = (r.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId);
    expect(ids).toEqual([viewedMatch]);
  });

  it('includes a campaign whose new_visitors rule is satisfied by an anonymous (no-visitor-token) request', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createAndPublish(t, inst, { audienceRule: { new_visitors: { sinceDays: 30 } } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst);
    expect((r.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId)).toEqual([campaignId]);
  });

  it('excludes a paused campaign and an archived campaign', async () => {
    const t = await tenant();
    const inst = await install(t);
    const paused = await createAndPublish(t, inst, { name: 'Paused' });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${paused}/activate`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${paused}/pause`, { token: t.admin, body: {} });

    const archived = await createAndPublish(t, inst, { name: 'Archived' });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${archived}/archive`, { token: t.admin, body: {} });

    const r = await fetchCampaigns(inst);
    expect(r.status).toBe(200);
    expect(r.json.campaigns).toEqual([]);
  });

  it('includes a scheduled campaign only while inside its window', async () => {
    const t = await tenant();
    const inst = await install(t);

    const future = await createAndPublish(t, inst, { name: 'Future' });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${future}/schedule`, {
      token: t.admin, body: { scheduledAt: new Date(Date.now() + 86_400_000).toISOString() },
    });

    const ended = await createAndPublish(t, inst, { name: 'Ended' });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${ended}/schedule`, {
      token: t.admin, body: { scheduledAt: new Date(Date.now() - 2 * 86_400_000).toISOString(), endsAt: new Date(Date.now() - 86_400_000).toISOString() },
    });

    const current = await createAndPublish(t, inst, { name: 'Current' });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${current}/schedule`, {
      token: t.admin, body: { scheduledAt: new Date(Date.now() - 3600_000).toISOString(), endsAt: new Date(Date.now() + 3600_000).toISOString() },
    });

    const r = await fetchCampaigns(inst);
    expect(r.status).toBe(200);
    const ids = (r.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId);
    expect(ids).toEqual([current]);
  });

  it('rejects an invalid site key', async () => {
    const t = await tenant();
    const inst = await install(t);
    const r = await fetchCampaigns(inst, 'msk_bogus_notreal');
    expect(r.status).toBe(401);
  });

  it('rejects a mismatched origin for an otherwise valid site key', async () => {
    const t = await tenant();
    const inst = await install(t);
    const r = await fetchCampaigns(inst, inst.siteKey, 'https://attacker.example.com');
    expect(r.status).toBe(401);
  });

  it('never returns another tenant\'s campaigns', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const campaignA = await createAndPublish(a, instA, { name: 'A' });
    await app.http(`/website/installations/${instA.id}/popup-campaigns/${campaignA}/activate`, { token: a.admin, body: {} });
    const campaignB = await createAndPublish(b, instB, { name: 'B' });
    await app.http(`/website/installations/${instB.id}/popup-campaigns/${campaignB}/activate`, { token: b.admin, body: {} });

    const rA = await fetchCampaigns(instA);
    expect((rA.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId)).toEqual([campaignA]);
    const rB = await fetchCampaigns(instB);
    expect((rB.json.campaigns as Array<Record<string, unknown>>).map((c) => c.campaignId)).toEqual([campaignB]);
  });

  it('rate-limits fetches per installation', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_POPUP_FETCH_PER_INSTALL_MIN', '2');
    const t = await tenant();
    const inst = await install(t);
    const results = [];
    for (let i = 0; i < 4; i += 1) results.push((await fetchCampaigns(inst)).status);
    expect(results.filter((s) => s === 200).length).toBe(2);
    expect(results.filter((s) => s === 429).length).toBe(2);
  });
});
