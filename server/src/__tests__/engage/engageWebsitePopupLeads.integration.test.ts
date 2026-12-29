/**
 * POST /website/v1/popup-campaigns/:campaignId/leads and the admin leads listing (Phase 8H) on real
 * Postgres + HTTP: field validation against the published version's own form, idempotent dedup
 * per visitor or per submission, customer-profile matching vs. creation (without overwriting an existing
 * profile), cross-tenant isolation, and that a website-category consent_checkbox answer never reaches
 * engage.consents.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupLeads.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { generateVisitorToken } from '../../engage/website/tokens.js';
import { cleanVisitorOrganization } from '../../engage/website/visitorRetention.js';

describe.skipIf(!adminUrl)('website pop-up lead capture (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;

  interface Tn { org: string; admin: string }
  interface Inst { origin: string; id: string; siteKey: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`PopupLeads ${u()}`);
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

  async function insertVisitor(t: Tn, inst: Inst): Promise<string> {
    const { plaintext, prefix, hash } = generateVisitorToken();
    const now = new Date();
    await f.admin.query(
      `INSERT INTO engage.website_visitors
         (id, organization_id, installation_id, token_prefix, visitor_hash, environment, created_at, expires_at, creation_id)
       VALUES ($1, $2, $3, $4, $5, 'production', $6, $7, $8)`,
      [randomUUID(), t.org, inst.id, prefix, hash, now, new Date(now.getTime() + 30 * 86_400_000), randomUUID()],
    );
    return plaintext;
  }

  function formDoc(fields: Array<Record<string, unknown>>) {
    return {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: fields }],
      },
    };
  }

  function leadFormWithEmailAndConsent() {
    return formDoc([
      { id: 'f1', type: 'email_field', props: { name: 'email', label: 'Email', required: true } },
      { id: 'f2', type: 'input_field', props: { name: 'first_name', label: 'First name' } },
      { id: 'c1', type: 'consent_checkbox', props: { category: 'website_marketing', label: 'Marketing OK' } },
    ]);
  }

  async function createPublishActivate(t: Tn, inst: Inst, designDocument: unknown, body: Record<string, unknown> = {}): Promise<string> {
    const created = await app.http(`/website/installations/${inst.id}/popup-campaigns`, {
      token: t.admin, body: { name: 'Lead capture test', format: 'centered_modal', ...body },
    });
    expect(created.status).toBe(201);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    return campaignId;
  }

  /** The id of the campaign's (single, Control-variant) current published version — what the SDK would
   * have received from the eligibility fetch and echoes back on a real lead submission. */
  async function currentVersionId(t: Tn, inst: Inst, campaignId: string): Promise<string> {
    const r = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
    expect(r.status).toBe(200);
    return (r.json.current as { id: string }).id;
  }

  async function submitLead(
    inst: Inst, campaignId: string, body: Record<string, unknown>, opts: { siteKey?: string; origin?: string } = {},
  ): Promise<{ status: number; json: Record<string, unknown> }> {
    const r = await fetch(`${app.baseUrl}/website/v1/popup-campaigns/${campaignId}/leads`, {
      method: 'POST',
      headers: { origin: opts.origin ?? inst.origin, 'x-site-key': opts.siteKey ?? inst.siteKey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  async function listLeads(t: Tn, inst: Inst, campaignId: string): Promise<Array<Record<string, unknown>>> {
    const r = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/leads`, { token: t.admin, method: 'GET' });
    expect(r.status).toBe(200);
    return r.json.leads as Array<Record<string, unknown>>;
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

  it('accepts a valid submission, creates a new profile matched by email, and lists it via the admin endpoint', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const visitorToken = await insertVisitor(t, inst);
    const versionId = await currentVersionId(t, inst, campaignId);

    const r = await submitLead(inst, campaignId, {
      visitorToken, versionId, fields: { email: 'shopper@example.com', first_name: 'Ada', consent_website_marketing: true },
    });
    expect(r.status).toBe(200);
    expect(r.json.created).toBe(true);
    expect(typeof r.json.leadId).toBe('string');

    const leads = await listLeads(t, inst, campaignId);
    expect(leads).toHaveLength(1);
    expect(leads[0]!.fields).toEqual({ email: 'shopper@example.com', first_name: 'Ada', consent_website_marketing: true });
    expect(typeof leads[0]!.profileId).toBe('string');

    const profile = await f.admin.query<{ external_id: string }>(
      `SELECT external_id FROM engage.profiles WHERE organization_id = $1 AND id = $2`, [t.org, leads[0]!.profileId],
    );
    expect(profile.rows[0]!.external_id).toMatch(/^popup_lead_/);
  });

  it('is idempotent: a second submission from the same visitor for the same campaign resolves to the same lead, not a duplicate', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const visitorToken = await insertVisitor(t, inst);
    const versionId = await currentVersionId(t, inst, campaignId);

    const first = await submitLead(inst, campaignId, { visitorToken, versionId, fields: { email: 'shopper@example.com' } });
    expect(first.json.created).toBe(true);
    const second = await submitLead(inst, campaignId, { visitorToken, versionId, fields: { email: 'shopper@example.com' } });
    expect(second.status).toBe(200);
    expect(second.json.created).toBe(false);
    expect(second.json.leadId).toBe(first.json.leadId);

    const leads = await listLeads(t, inst, campaignId);
    expect(leads).toHaveLength(1);
  });

  it('also saves other answers from the same visitor, once each, also when both arrive at the same time', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const versionId = await currentVersionId(t, inst, campaignId);
    const visitorToken = await insertVisitor(t, inst);
    const answer = (email: string, submissionId = randomUUID()) => ({ visitorToken, submissionId, versionId, fields: { email } });
    const [a, b] = [answer('mother@example.com'), answer('daughter@example.com')];
    const both = await Promise.all([submitLead(inst, campaignId, a), submitLead(inst, campaignId, b)]);
    expect(both.map((r) => [r.status, r.json.created])).toEqual([[200, true], [200, true]]);
    const again = [await submitLead(inst, campaignId, a), await submitLead(inst, campaignId, b)];
    expect(again.map((r) => [r.json.created, r.json.leadId])).toEqual(both.map((r) => [false, r.json.leadId]));
    const leads = await listLeads(t, inst, campaignId);
    expect(leads.map((l) => (l.fields as { email: string }).email).sort()).toEqual(['daughter@example.com', 'mother@example.com']);
    expect(new Set(leads.map((l) => l.profileId)).size).toBe(2);
    const rows = await f.admin.query<{ n: number }>(`SELECT count(visitor_id)::int AS n FROM engage.website_popup_leads WHERE campaign_id = $1`, [campaignId]);
    expect(rows.rows[0]!.n).toBe(1);
  });

  it('matches an existing profile by email rather than creating a second one, and never overwrites its existing data', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const versionId = await currentVersionId(t, inst, campaignId);

    // First lead creates the profile.
    const visitorA = await insertVisitor(t, inst);
    const leadA = await submitLead(inst, campaignId, { visitorToken: visitorA, versionId, fields: { email: 'repeat@example.com', first_name: 'Ada' } });
    expect(leadA.json.created).toBe(true);
    const leadsAfterFirst = await listLeads(t, inst, campaignId);
    const profileId = leadsAfterFirst[0]!.profileId as string;

    // A real source of truth (not this endpoint) sets an attribute on that profile.
    await f.admin.query(`UPDATE engage.profiles SET attributes = '{"vip": true}'::jsonb WHERE organization_id = $1 AND id = $2`, [t.org, profileId]);

    // A second visitor submits the same email - must attach to the SAME profile, not create a new one,
    // and must not touch (or wipe) the attribute the real source of truth just set.
    const visitorB = await insertVisitor(t, inst);
    const leadB = await submitLead(inst, campaignId, { visitorToken: visitorB, versionId, fields: { email: 'Repeat@Example.com', first_name: 'Bea' } });
    expect(leadB.json.created).toBe(true);
    const leads = await listLeads(t, inst, campaignId);
    expect(leads).toHaveLength(2);
    expect(new Set(leads.map((l) => l.profileId))).toEqual(new Set([profileId]));

    const profiles = await f.admin.query<{ attributes: Record<string, unknown> }>(
      `SELECT attributes FROM engage.profiles WHERE organization_id = $1 AND id = $2`, [t.org, profileId],
    );
    expect(profiles.rows[0]!.attributes).toEqual({ vip: true });
  });

  it('rejects a field name that is not part of the published form', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const visitorToken = await insertVisitor(t, inst);
    const versionId = await currentVersionId(t, inst, campaignId);
    const r = await submitLead(inst, campaignId, { visitorToken, versionId, fields: { email: 'a@example.com', not_a_field: 'x' } });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('invalid');
  });

  it('rejects a submission missing a required field', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const visitorToken = await insertVisitor(t, inst);
    const versionId = await currentVersionId(t, inst, campaignId);
    const r = await submitLead(inst, campaignId, { visitorToken, versionId, fields: {} });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('invalid');
  });

  it('saves the answers of a page without a visitor token once per submission id, also when they arrive twice at the same time', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const versionId = await currentVersionId(t, inst, campaignId);
    const submissionId = randomUUID();
    const body = { submissionId, versionId, fields: { email: 'a@example.com' } };
    const [one, two] = await Promise.all([submitLead(inst, campaignId, body), submitLead(inst, campaignId, body)]);
    const retry = await submitLead(inst, campaignId, body);
    expect([one.status, two.status, retry.status]).toEqual([200, 200, 200]);
    expect([one.json.created, two.json.created, retry.json.created].filter(Boolean)).toHaveLength(1);
    expect(new Set([one.json.leadId, two.json.leadId, retry.json.leadId]).size).toBe(1);

    const other = await submitLead(inst, campaignId, { ...body, submissionId: randomUUID(), fields: { email: 'b@example.com' } });
    expect(other.json.created).toBe(true);
    expect((await listLeads(t, inst, campaignId)).map((l) => (l.fields as { email: string }).email).sort()).toEqual(['a@example.com', 'b@example.com']);
    const stats = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats`, { token: t.admin, method: 'GET' });
    expect(stats.status).toBe(200);
    expect(stats.json.leads).toBe(2);
  });

  it('gives the same submission id its own lead in every campaign and tenant', async () => {
    const submissionId = randomUUID();
    const ids: unknown[] = [];
    for (let i = 0; i < 2; i += 1) {
      const t = await tenant();
      const inst = await install(t);
      const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
      const r = await submitLead(inst, campaignId, { submissionId, versionId: await currentVersionId(t, inst, campaignId), fields: { email: 'a@example.com' } });
      expect(r.json.created).toBe(true);
      expect(await listLeads(t, inst, campaignId)).toHaveLength(1);
      ids.push(r.json.leadId);
    }
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('saves the answers when the visitor token is not one the server knows', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const versionId = await currentVersionId(t, inst, campaignId);
    const r = await submitLead(inst, campaignId, { visitorToken: generateVisitorToken().plaintext, submissionId: randomUUID(), versionId, fields: { email: 'a@example.com' } });
    expect(r.status).toBe(200);
    expect(r.json.created).toBe(true);
  });

  it('rejects a submission with neither a visitor token nor a usable submission id', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const versionId = await currentVersionId(t, inst, campaignId);
    for (const extra of [{}, { submissionId: 'not-an-id' }]) {
      const r = await submitLead(inst, campaignId, { ...extra, versionId, fields: { email: 'a@example.com' } });
      expect(r.status).toBe(400);
      expect(r.json.code).toBe('submission_required');
    }
  });

  it('rejects a submission with no versionId at all', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const visitorToken = await insertVisitor(t, inst);
    const r = await submitLead(inst, campaignId, { visitorToken, fields: { email: 'a@example.com' } });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('invalid');
  });

  it('rejects a submission for a campaign that is still a draft', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await app.http(`/website/installations/${inst.id}/popup-campaigns`, { token: t.admin, body: { name: 'Draft', format: 'centered_modal' } });
    const campaignId = created.json.id as string;
    const visitorToken = await insertVisitor(t, inst);
    const r = await submitLead(inst, campaignId, { visitorToken, versionId: randomUUID(), fields: {} });
    expect(r.status).toBe(404);
    expect(r.json.code).toBe('not_live');
  });

  it('rejects a submission for a campaign that has since been paused', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const versionId = await currentVersionId(t, inst, campaignId);
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/pause`, { token: t.admin, body: {} });
    const visitorToken = await insertVisitor(t, inst);
    const r = await submitLead(inst, campaignId, { visitorToken, versionId, fields: { email: 'a@example.com' } });
    expect(r.status).toBe(404);
    expect(r.json.code).toBe('not_live');
  });

  it('never writes a channel consent record (engage.consents) for a consent_checkbox answer', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const visitorToken = await insertVisitor(t, inst);
    const versionId = await currentVersionId(t, inst, campaignId);
    const r = await submitLead(inst, campaignId, { visitorToken, versionId, fields: { email: 'a@example.com', consent_website_marketing: true } });
    expect(r.status).toBe(200);
    const consents = await f.admin.query(`SELECT 1 FROM engage.consents WHERE organization_id = $1`, [t.org]);
    expect(consents.rowCount).toBe(0);
  });

  it('isolates leads per tenant: tenant B cannot see tenant A\'s leads through its own admin listing', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const campaignA = await createPublishActivate(a, instA, leadFormWithEmailAndConsent());
    const versionIdA = await currentVersionId(a, instA, campaignA);
    const visitorA = await insertVisitor(a, instA);
    await submitLead(instA, campaignA, { visitorToken: visitorA, versionId: versionIdA, fields: { email: 'a@example.com' } });

    const campaignB = await createPublishActivate(b, instB, leadFormWithEmailAndConsent());
    expect(await listLeads(b, instB, campaignB)).toEqual([]);
    expect(await listLeads(a, instA, campaignA)).toHaveLength(1);
  });

  it('an old visitor who sent a form can still be deleted: the answers stay, without the link to the visitor', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const visitorToken = await insertVisitor(t, inst);
    await insertVisitor(t, inst); // sent nothing, and must go in the same run
    const versionId = await currentVersionId(t, inst, campaignId);
    expect((await submitLead(inst, campaignId, { visitorToken, versionId, fields: { email: 'a@example.com' } })).status).toBe(200);
    await f.admin.query(`UPDATE engage.website_visitors SET storage_withdrawn_at = now() - interval '31 days' WHERE organization_id = $1`, [t.org]);
    expect((await cleanVisitorOrganization(t.org)).deletedWithdrawn).toBe(2);
    const left = await f.admin.query(`SELECT visitor_id FROM engage.website_popup_leads WHERE organization_id = $1`, [t.org]);
    expect(left.rows).toEqual([{ visitor_id: null }]);
  });

  it('rate-limits submissions per installation', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_POPUP_LEAD_PER_INSTALL_MIN', '2');
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createPublishActivate(t, inst, leadFormWithEmailAndConsent());
    const versionId = await currentVersionId(t, inst, campaignId);
    const results: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      const visitorToken = await insertVisitor(t, inst);
      results.push((await submitLead(inst, campaignId, { visitorToken, versionId, fields: { email: `shopper${i}@example.com` } })).status);
    }
    expect(results.filter((s) => s === 200).length).toBe(2);
    expect(results.filter((s) => s === 429).length).toBe(2);
  });
});
