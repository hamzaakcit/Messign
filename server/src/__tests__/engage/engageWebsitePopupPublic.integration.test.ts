/**
 * GET /website/v1/popup-campaigns (Phase 8C) on real Postgres + HTTP: eligibility (status/schedule),
 * draft/paused/archived exclusion, cross-tenant isolation, site-key/origin authentication, rate limiting,
 * and that the response never carries `audienceRule` or any other admin-only field.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupPublic.integration.test.ts
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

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
    const key = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    expect(key.status).toBe(201);
    return { origin, id, siteKey: String(key.json.siteKey) };
  }

  async function fetchCampaigns(inst: Inst, siteKey = inst.siteKey, origin = inst.origin) {
    const r = await fetch(`${app.baseUrl}/website/v1/popup-campaigns`, { headers: { origin, 'x-site-key': siteKey } });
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
    expect(c.format).toBe('centered_modal');
    expect(c.trigger).toEqual({ type: 'page_load' });
    const doc = c.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('eligible');
    expect(JSON.stringify(r.json)).not.toMatch(/audienceRule|audience_rule/);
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
