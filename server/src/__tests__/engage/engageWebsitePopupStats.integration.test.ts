/**
 * GET /website/v1/installations/:id/popup-campaigns/:campaignId/stats (Phase 8I) on real Postgres + HTTP:
 * impressions/clicks read from the existing generic events pipeline, leads read from the Phase 8H table,
 * conversion rate derived from the two, scoped to one campaign and isolated per tenant.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupStats.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

describe.skipIf(!adminUrl)('website pop-up campaign stats (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);

  interface Tn { org: string; admin: string }
  interface Inst { id: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`PopupStats ${u()}`);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn): Promise<Inst> {
    const origin = `https://shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    return { id };
  }

  function heading(text: string) {
    return { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text, level: 1 } }] } };
  }

  async function createCampaign(t: Tn, inst: Inst): Promise<string> {
    const created = await app.http(`/website/installations/${inst.id}/popup-campaigns`, {
      token: t.admin, body: { name: 'Stats test', format: 'centered_modal' },
    });
    expect(created.status).toBe(201);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('eligible') } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    return campaignId;
  }

  async function insertEvent(t: Tn, inst: Inst, name: string, campaignId: string, variantId?: string, visitorId?: string): Promise<void> {
    await f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at, visitor_id)
       VALUES ($1, $2, $3, $4, $5, 'analytics', 1, $6::jsonb, now(), $7)`,
      [t.org, inst.id, randomUUID(), `seed-${randomUUID()}`, name, JSON.stringify(variantId ? { campaignId, variantId } : { campaignId }), visitorId ?? null],
    );
  }

  /** The id of a campaign's (single, Control-variant) own variant row. */
  async function primaryVariantId(t: Tn, campaignId: string): Promise<string> {
    const r = await f.admin.query<{ id: string }>(
      `SELECT id FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 ORDER BY position ASC LIMIT 1`,
      [t.org, campaignId],
    );
    return r.rows[0]!.id;
  }

  async function seedLead(t: Tn, inst: Inst, campaignId: string, versionId?: string): Promise<void> {
    const resolvedVersionId = versionId ?? (await f.admin.query<{ id: string }>(
      `SELECT v.id FROM engage.website_popup_campaign_versions v
         JOIN engage.website_popup_campaign_variants variants ON variants.organization_id = v.organization_id AND variants.id = v.variant_id
        WHERE v.organization_id = $1 AND v.campaign_id = $2 AND v.published_at IS NOT NULL
        ORDER BY variants.position ASC LIMIT 1`,
      [t.org, campaignId],
    )).rows[0]!.id;
    const visitor = await f.admin.query<{ id: string }>(
      `INSERT INTO engage.website_visitors (id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id)
       VALUES (gen_random_uuid(), $1, $2, 'mvi_seedtok1', $3, 'production', now() + interval '180 days', gen_random_uuid()) RETURNING id`,
      [t.org, inst.id, Math.random().toString(16).slice(2).padEnd(64, 'a').slice(0, 64)],
    );
    const profile = await f.admin.query<{ id: string }>(
      `INSERT INTO engage.profiles (organization_id, external_id) VALUES ($1, $2) RETURNING id`, [t.org, `seed-${randomUUID()}`],
    );
    await f.admin.query(
      `INSERT INTO engage.website_popup_leads (organization_id, installation_id, campaign_id, version_id, visitor_id, profile_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [t.org, inst.id, campaignId, resolvedVersionId, visitor.rows[0]!.id, profile.rows[0]!.id],
    );
  }

  /** Like seedLead, but for a visitor id the caller already used elsewhere (e.g. on a prior impression),
   * so the lead can be joined back to that same visitor for attribution tests. */
  async function seedLeadForVisitor(t: Tn, inst: Inst, campaignId: string, visitorId: string): Promise<void> {
    const versionId = (await f.admin.query<{ id: string }>(
      `SELECT v.id FROM engage.website_popup_campaign_versions v
         JOIN engage.website_popup_campaign_variants variants ON variants.organization_id = v.organization_id AND variants.id = v.variant_id
        WHERE v.organization_id = $1 AND v.campaign_id = $2 AND v.published_at IS NOT NULL
        ORDER BY variants.position ASC LIMIT 1`,
      [t.org, campaignId],
    )).rows[0]!.id;
    await f.admin.query(
      `INSERT INTO engage.website_visitors (id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id)
       VALUES ($3, $1, $2, 'mvi_seedtok1', $4, 'production', now() + interval '180 days', gen_random_uuid())`,
      [t.org, inst.id, visitorId, Math.random().toString(16).slice(2).padEnd(64, 'a').slice(0, 64)],
    );
    const profile = await f.admin.query<{ id: string }>(
      `INSERT INTO engage.profiles (organization_id, external_id) VALUES ($1, $2) RETURNING id`, [t.org, `seed-${randomUUID()}`],
    );
    await f.admin.query(
      `INSERT INTO engage.website_popup_leads (organization_id, installation_id, campaign_id, version_id, visitor_id, profile_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [t.org, inst.id, campaignId, versionId, visitorId, profile.rows[0]!.id],
    );
  }

  /** Creates a second variant of `campaignId`, drafts and publishes it, and returns its ids. */
  async function createChallengerVariant(t: Tn, inst: Inst, campaignId: string): Promise<{ variantId: string; versionId: string }> {
    const created = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/variants`, {
      token: t.admin, body: { name: 'Challenger' },
    });
    expect(created.status).toBe(201);
    const createdVariants = created.json.variants as Array<{ id: string; name: string }>;
    const variantId = createdVariants.find((v) => v.name === 'Challenger')!.id;
    const draftRes = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('challenger'), variantId },
    });
    if (draftRes.status !== 200) throw new Error(`draft save failed: ${draftRes.status} ${JSON.stringify(draftRes.json)}`);
    const published = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/publish`, {
      token: t.admin, body: { variantId },
    });
    if (published.status !== 200) throw new Error(`publish failed: ${published.status} ${JSON.stringify(published.json)}`);
    const variants = published.json.variants as Array<{ id: string; current: { id: string } | null }>;
    const versionId = variants.find((v) => v.id === variantId)!.current!.id;
    return { variantId, versionId };
  }

  async function getStats(t: Tn, inst: Inst, campaignId: string): Promise<{ status: number; json: Record<string, unknown> }> {
    return app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats`, { token: t.admin, method: 'GET' });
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

  it('returns all zeros for a brand-new campaign with no events or leads, with a zeroed Control variant', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    const r = await getStats(t, inst, campaignId);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      campaignId, impressions: 0, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 0, conversions: 0, conversionRate: 0,
      variants: [{ variantId: control, name: 'Control', impressions: 0, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 0, conversions: 0, conversionRate: 0 }],
      clearWinner: null, assistedLeadCount: 0, assistedByOtherCampaigns: [],
    });
  });

  it('counts impressions and clicks from the events pipeline and leads from the leads table, and derives conversionRate', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    for (let i = 0; i < 10; i += 1) await insertEvent(t, inst, 'popup_impression', campaignId, control);
    for (let i = 0; i < 2; i += 1) await insertEvent(t, inst, 'popup_click', campaignId, control);
    for (let i = 0; i < 3; i += 1) await insertEvent(t, inst, 'popup_dismiss', campaignId, control);
    await insertEvent(t, inst, 'popup_convert', campaignId, control);
    await seedLead(t, inst, campaignId);

    const r = await getStats(t, inst, campaignId);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      campaignId, impressions: 10, uniqueImpressions: 0, clicks: 2, dismissals: 3, leads: 1, conversions: 1, conversionRate: 0.1,
      variants: [{ variantId: control, name: 'Control', impressions: 10, uniqueImpressions: 0, clicks: 2, dismissals: 3, leads: 1, conversions: 1, conversionRate: 0.1 }],
      clearWinner: null, assistedLeadCount: 0, assistedByOtherCampaigns: [],
    });
  });

  it('a form saved for a visitor who did not accept analytics is a lead, and leaves the conversion rate alone', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    for (let i = 0; i < 2; i += 1) await insertEvent(t, inst, 'popup_impression', campaignId, control);
    await insertEvent(t, inst, 'popup_convert', campaignId, control);
    for (let i = 0; i < 5; i += 1) await seedLead(t, inst, campaignId); // one of them counted, four not
    const r = await getStats(t, inst, campaignId);
    expect(r.json).toMatchObject({ impressions: 2, leads: 5, conversions: 1, conversionRate: 0.5 });
  });

  it('counts uniqueImpressions as distinct visitors, separate from the raw impressions count', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    const visitorA = randomUUID();
    const visitorB = randomUUID();
    await insertEvent(t, inst, 'popup_impression', campaignId, control, visitorA);
    await insertEvent(t, inst, 'popup_impression', campaignId, control, visitorA); // same visitor, reloaded the page
    await insertEvent(t, inst, 'popup_impression', campaignId, control, visitorB);
    await insertEvent(t, inst, 'popup_impression', campaignId, control); // no visitorId at all

    const r = await getStats(t, inst, campaignId);
    expect(r.json).toMatchObject({
      impressions: 4, uniqueImpressions: 2,
      variants: [{ variantId: control, impressions: 4, uniqueImpressions: 2 }],
    });
  });

  it('folds an event with no variantId (pre-Phase-8J history) into the campaign\'s own Control variant', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    await insertEvent(t, inst, 'popup_impression', campaignId); // no variantId at all
    const r = await getStats(t, inst, campaignId);
    expect(r.json).toMatchObject({ impressions: 1, variants: [{ variantId: control, impressions: 1 }] });
  });

  it('never mixes a different campaign\'s events or leads into this one\'s stats, even in the same installation', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignA = await createCampaign(t, inst);
    const campaignB = await createCampaign(t, inst);
    const controlA = await primaryVariantId(t, campaignA);
    const controlB = await primaryVariantId(t, campaignB);
    await insertEvent(t, inst, 'popup_impression', campaignA, controlA);
    await insertEvent(t, inst, 'popup_impression', campaignB, controlB);
    await insertEvent(t, inst, 'popup_impression', campaignB, controlB);
    await insertEvent(t, inst, 'popup_convert', campaignB, controlB);
    await seedLead(t, inst, campaignB);

    const statsA = await getStats(t, inst, campaignA);
    expect(statsA.json).toEqual({
      campaignId: campaignA, impressions: 1, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 0, conversions: 0, conversionRate: 0,
      variants: [{ variantId: controlA, name: 'Control', impressions: 1, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 0, conversions: 0, conversionRate: 0 }],
      clearWinner: null, assistedLeadCount: 0, assistedByOtherCampaigns: [],
    });
    const statsB = await getStats(t, inst, campaignB);
    expect(statsB.json).toEqual({
      campaignId: campaignB, impressions: 2, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 1, conversions: 1, conversionRate: 0.5,
      variants: [{ variantId: controlB, name: 'Control', impressions: 2, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 1, conversions: 1, conversionRate: 0.5 }],
      clearWinner: null, assistedLeadCount: 0, assistedByOtherCampaigns: [],
    });
  });

  it('credits a lead to an "assist" from another campaign the same visitor saw first', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignA = await createCampaign(t, inst); // seen first, no lead of its own
    const campaignB = await createCampaign(t, inst); // converts
    const visitor = randomUUID();
    await insertEvent(t, inst, 'popup_impression', campaignA, undefined, visitor);
    await seedLeadForVisitor(t, inst, campaignB, visitor);

    const statsB = await getStats(t, inst, campaignB);
    expect(statsB.json).toMatchObject({
      leads: 1, assistedLeadCount: 1,
      assistedByOtherCampaigns: [{ campaignId: campaignA, campaignName: 'Stats test', assistCount: 1 }],
    });

    // The reverse is not true: campaignA has no lead of its own, so it reports no assists either.
    const statsA = await getStats(t, inst, campaignA);
    expect(statsA.json).toMatchObject({ leads: 0, assistedLeadCount: 0, assistedByOtherCampaigns: [] });
  });

  it('never credits an assist from an impression of the SAME campaign a lead converted on', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    const visitor = randomUUID();
    await insertEvent(t, inst, 'popup_impression', campaignId, control, visitor); // same visitor, same campaign, before the lead
    await seedLeadForVisitor(t, inst, campaignId, visitor);

    const r = await getStats(t, inst, campaignId);
    expect(r.json).toMatchObject({ leads: 1, assistedLeadCount: 0, assistedByOtherCampaigns: [] });
  });

  it('names the variant that is clearly better, and none while chance can explain the difference (PX-13)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    const challenger = await createChallengerVariant(t, inst, campaignId);
    const add = (name: string, variantId: string, n: number) => f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at)
       SELECT $1, $2, gen_random_uuid(), 'seed-' || gen_random_uuid(), $3, 'analytics', 1, $4::jsonb, now() FROM generate_series(1, $5)`,
      [t.org, inst.id, name, JSON.stringify({ campaignId, variantId }), n]);
    await add('popup_impression', control, 200);
    await add('popup_convert', control, 10);
    expect((await getStats(t, inst, campaignId)).json.clearWinner).toBeNull(); // the other one was not shown yet
    await add('popup_impression', challenger.variantId, 200);
    await add('popup_convert', challenger.variantId, 22); // about 1 in 24 by chance: enough for one look, not for figures that are watched
    expect((await getStats(t, inst, campaignId)).json.clearWinner).toBeNull();
    await add('popup_convert', challenger.variantId, 10);
    expect((await getStats(t, inst, campaignId)).json.clearWinner).toBe(challenger.variantId);
  });

  it('breaks impressions, clicks, leads and conversionRate down per variant of a real A/B experiment', async () => {
    const t = await tenant();
    const inst = await install(t);
    const campaignId = await createCampaign(t, inst);
    const control = await primaryVariantId(t, campaignId);
    const challenger = await createChallengerVariant(t, inst, campaignId);

    for (let i = 0; i < 4; i += 1) await insertEvent(t, inst, 'popup_impression', campaignId, control);
    await insertEvent(t, inst, 'popup_click', campaignId, control);
    await insertEvent(t, inst, 'popup_convert', campaignId, control);
    await seedLead(t, inst, campaignId); // attaches to the Control version by default

    for (let i = 0; i < 6; i += 1) await insertEvent(t, inst, 'popup_impression', campaignId, challenger.variantId);
    for (let i = 0; i < 3; i += 1) await insertEvent(t, inst, 'popup_click', campaignId, challenger.variantId);
    for (let i = 0; i < 2; i += 1) {
      await insertEvent(t, inst, 'popup_convert', campaignId, challenger.variantId);
      await seedLead(t, inst, campaignId, challenger.versionId);
    }

    const r = await getStats(t, inst, campaignId);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      campaignId, impressions: 10, uniqueImpressions: 0, clicks: 4, dismissals: 0, leads: 3, conversions: 3, conversionRate: 0.3,
      variants: [
        { variantId: control, name: 'Control', impressions: 4, uniqueImpressions: 0, clicks: 1, dismissals: 0, leads: 1, conversions: 1, conversionRate: 0.25 },
        { variantId: challenger.variantId, name: 'Challenger', impressions: 6, uniqueImpressions: 0, clicks: 3, dismissals: 0, leads: 2, conversions: 2, conversionRate: 2 / 6 },
      ],
      clearWinner: null, assistedLeadCount: 0, assistedByOtherCampaigns: [],
    });
  });

  it('isolates stats per tenant: tenant B sees zeros for a campaign id that only exists for tenant A', async () => {
    const a = await tenant();
    const b = await tenant();
    const instA = await install(a);
    const instB = await install(b);
    const campaignA = await createCampaign(a, instA);
    await insertEvent(a, instA, 'popup_impression', campaignA);
    await seedLead(a, instA, campaignA);

    const statsFromB = await getStats(b, instB, campaignA);
    expect(statsFromB.status).toBe(200);
    expect(statsFromB.json).toEqual({
      campaignId: campaignA, impressions: 0, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 0, conversions: 0, conversionRate: 0, variants: [],
      clearWinner: null, assistedLeadCount: 0, assistedByOtherCampaigns: [],
    });
  });
});
