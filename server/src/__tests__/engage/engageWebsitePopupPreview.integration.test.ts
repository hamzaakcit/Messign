/**
 * Pre-publish "preview on site" (Phase 8-journey-§12) on real Postgres + HTTP: admin link minting
 * (POST .../preview-link), the public token-gated fetch (GET .../popup-campaigns/:id/preview), that it
 * always serves the current open draft regardless of campaign status, token scoping (campaign/org/
 * installation), expiry, site-key/origin authentication, rate limiting and cross-tenant isolation.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupPreview.integration.test.ts
 */
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { loadKeyring } from '../../engage/crypto.js';
import { issuePreviewToken } from '../../engage/website/popupPreviewToken.js';

describe.skipIf(!adminUrl)('website pop-up preview on site (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;

  interface Tn { org: string; admin: string }
  interface Inst { origin: string; id: string; siteKey: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`PopupPreview ${u()}`);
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

  function heading(text: string) {
    return { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text, level: 1 } }] } };
  }

  async function createCampaign(t: Tn, inst: Inst, body: Record<string, unknown> = {}): Promise<string> {
    const created = await app.http(`/website/installations/${inst.id}/popup-campaigns`, {
      token: t.admin, body: { name: 'Preview test', format: 'centered_modal', ...body },
    });
    expect(created.status).toBe(201);
    return created.json.id as string;
  }

  async function mintLink(t: Tn, inst: Inst, campaignId: string) {
    return app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/preview-link`, { token: t.admin, body: {} });
  }

  function paramsOf(url: string): URLSearchParams {
    return new URL(url).searchParams;
  }

  async function fetchPreview(inst: Inst, campaignId: string, previewToken: string, siteKey = inst.siteKey, origin = inst.origin) {
    const r = await fetch(
      `${app.baseUrl}/website/v1/popup-campaigns/${campaignId}/preview?token=${encodeURIComponent(previewToken)}`,
      { headers: { origin, 'x-site-key': siteKey } },
    );
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  const master = randomBytes(32).toString('hex');
  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('mints a preview link pointing at the installation\'s own origin, with campaign id and token query params', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const r = await mintLink(t, inst, campaignId);
    expect(r.status).toBe(200);
    const url = String(r.json.url);
    expect(url.startsWith(inst.origin)).toBe(true);
    const params = paramsOf(url);
    expect(params.get('messign_popup_preview')).toBe(campaignId);
    expect(typeof params.get('messign_popup_preview_token')).toBe('string');
    expect(r.json.expiresInSeconds).toBe(15 * 60);
  });

  it('serves the campaign\'s current draft through the public preview endpoint, token-gated', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('draft preview') } });

    const link = await mintLink(t, inst, campaignId);
    const params = paramsOf(String(link.json.url));
    const previewToken = params.get('messign_popup_preview_token')!;

    const r = await fetchPreview(inst, campaignId, previewToken);
    expect(r.status).toBe(200);
    expect(r.json.campaignId).toBe(campaignId);
    expect(r.json.format).toBe('centered_modal');
    const doc = r.json.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('draft preview');
  });

  it('never sends the editor-only layer name to the page', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const designDocument = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', name: 'Internal layer name', props: { text: 'named', level: 1 } }] } };
    const saved = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument } });
    expect(JSON.stringify(saved.json)).toContain('Internal layer name');

    const link = await mintLink(t, inst, campaignId);
    const r = await fetchPreview(inst, campaignId, paramsOf(String(link.json.url)).get('messign_popup_preview_token')!);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).toContain('named');
    expect(JSON.stringify(r.json)).not.toContain('Internal layer name');
  });

  it('serves the draft regardless of campaign status: untouched draft (never activated/scheduled)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('still a draft') } });
    const link = await mintLink(t, inst, campaignId);
    const previewToken = paramsOf(String(link.json.url)).get('messign_popup_preview_token')!;

    const r = await fetchPreview(inst, campaignId, previewToken);
    expect(r.status).toBe(200);
    const doc = r.json.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('still a draft');
  });

  it('serves the draft regardless of campaign status: paused campaign', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('published content') } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/pause`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('new unpublished draft') } });

    const link = await mintLink(t, inst, campaignId);
    const previewToken = paramsOf(String(link.json.url)).get('messign_popup_preview_token')!;
    const r = await fetchPreview(inst, campaignId, previewToken);
    expect(r.status).toBe(200);
    const doc = r.json.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('new unpublished draft');
  });

  it('reflects a draft edit made after the link was minted (the token names the campaign, not a frozen snapshot)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('before edit') } });
    const link = await mintLink(t, inst, campaignId);
    const previewToken = paramsOf(String(link.json.url)).get('messign_popup_preview_token')!;

    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('after edit') } });
    const r = await fetchPreview(inst, campaignId, previewToken);
    const doc = r.json.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('after edit');
  });

  it('rejects a garbage token', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const r = await fetchPreview(inst, campaignId, 'not-a-real-token');
    expect(r.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const keyring = loadKeyring();
    const expired = issuePreviewToken(campaignId, t.org, inst.id, '00000000-0000-4000-8000-000000000000', () => Date.now() - 20 * 60_000, keyring);
    const r = await fetchPreview(inst, campaignId, expired);
    expect(r.status).toBe(401);
  });

  it('rejects a token minted for a different campaign in the same installation', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignA = await createCampaign(t, inst, { name: 'A' });
    const campaignB = await createCampaign(t, inst, { name: 'B' });
    const linkA = await mintLink(t, inst, campaignA);
    const tokenA = paramsOf(String(linkA.json.url)).get('messign_popup_preview_token')!;

    const r = await fetchPreview(inst, campaignB, tokenA);
    expect(r.status).toBe(401);
  });

  it('rejects a token minted for one tenant when presented against another tenant\'s installation', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const campaignA = await createCampaign(a, instA);
    const linkA = await mintLink(a, instA, campaignA);
    const tokenA = paramsOf(String(linkA.json.url)).get('messign_popup_preview_token')!;

    const campaignB = await createCampaign(b, instB);
    const r = await fetchPreview(instB, campaignB, tokenA);
    expect(r.status).toBe(401);
  });

  it('rejects an invalid site key on the public preview endpoint', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const link = await mintLink(t, inst, campaignId);
    const previewToken = paramsOf(String(link.json.url)).get('messign_popup_preview_token')!;
    const r = await fetchPreview(inst, campaignId, previewToken, 'msk_bogus_notreal');
    expect(r.status).toBe(401);
  });

  it('rejects a mismatched origin for an otherwise valid site key', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const link = await mintLink(t, inst, campaignId);
    const previewToken = paramsOf(String(link.json.url)).get('messign_popup_preview_token')!;
    const r = await fetchPreview(inst, campaignId, previewToken, inst.siteKey, 'https://attacker.example.com');
    expect(r.status).toBe(401);
  });

  it('404s minting a preview link for another tenant\'s campaign id', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const campaignA = await createCampaign(a, instA);
    const r = await mintLink(b, instB, campaignA);
    expect(r.status).toBe(404);
  });

  it('never writes an impression, lead, or event row as a side effect of a preview fetch', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const link = await mintLink(t, inst, campaignId);
    const previewToken = paramsOf(String(link.json.url)).get('messign_popup_preview_token')!;
    await fetchPreview(inst, campaignId, previewToken);

    const events = await f.admin.query(`SELECT 1 FROM engage.website_events WHERE organization_id = $1 AND installation_id = $2`, [t.org, inst.id]);
    expect(events.rowCount).toBe(0);
    const leads = await f.admin.query(`SELECT 1 FROM engage.website_popup_leads WHERE organization_id = $1 AND campaign_id = $2`, [t.org, campaignId]);
    expect(leads.rowCount).toBe(0);
  });

  it('rate-limits preview-link minting per installation', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_POPUP_PREVIEW_LINK_PER_INSTALL_MIN', '2');
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const results = [];
    for (let i = 0; i < 4; i += 1) results.push((await mintLink(t, inst, campaignId)).status);
    expect(results.filter((s) => s === 200).length).toBe(2);
    expect(results.filter((s) => s === 429).length).toBe(2);
  });

  it('rate-limits preview fetches per installation', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_POPUP_PREVIEW_FETCH_PER_INSTALL_MIN', '2');
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const link = await mintLink(t, inst, campaignId);
    const previewToken = paramsOf(String(link.json.url)).get('messign_popup_preview_token')!;
    const results = [];
    for (let i = 0; i < 4; i += 1) results.push((await fetchPreview(inst, campaignId, previewToken)).status);
    expect(results.filter((s) => s === 200).length).toBe(2);
    expect(results.filter((s) => s === 429).length).toBe(2);
  });
});
