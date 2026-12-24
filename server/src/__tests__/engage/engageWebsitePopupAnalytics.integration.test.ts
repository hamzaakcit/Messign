/**
 * GET .../popup-campaigns/:campaignId/stats/timeseries and GET .../popup-campaigns/analytics-summary
 * (Phase 8J, richer breakdowns) on real Postgres + HTTP: a zero-filled daily series per campaign, and an
 * installation-wide rollup grouped by trigger type and by the audience rule's own top-level kind.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupAnalytics.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

describe.skipIf(!adminUrl)('website pop-up campaign analytics: timeseries + analytics-summary (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);

  interface Tn { org: string; admin: string }
  interface Inst { id: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`PopupAnalytics ${u()}`);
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

  async function createCampaign(
    t: Tn, inst: Inst, opts: { trigger?: Record<string, unknown>; audienceRule?: Record<string, unknown> } = {},
  ): Promise<string> {
    const created = await app.http(`/website/installations/${inst.id}/popup-campaigns`, {
      token: t.admin, body: { name: `Campaign ${u()}`, format: 'centered_modal', trigger: opts.trigger, audienceRule: opts.audienceRule },
    });
    expect(created.status).toBe(201);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('eligible') } });
    await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    return campaignId;
  }

  async function insertEventOn(t: Tn, inst: Inst, name: string, campaignId: string, occurredAt: Date, visitorId?: string): Promise<void> {
    await f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at, visitor_id)
       VALUES ($1, $2, $3, $4, $5, 'analytics', 1, $6::jsonb, $7, $8)`,
      [t.org, inst.id, randomUUID(), `seed-${randomUUID()}`, name, JSON.stringify({ campaignId }), occurredAt.toISOString(), visitorId ?? null],
    );
  }

  async function seedLeadOn(t: Tn, inst: Inst, campaignId: string, createdAt: Date): Promise<void> {
    const versionId = (await f.admin.query<{ id: string }>(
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
      `INSERT INTO engage.website_popup_leads (organization_id, installation_id, campaign_id, version_id, visitor_id, profile_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [t.org, inst.id, campaignId, versionId, visitor.rows[0]!.id, profile.rows[0]!.id, createdAt.toISOString()],
    );
  }

  function daysAgo(n: number): Date {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - n);
    return d;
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

  describe('timeseries', () => {
    it('zero-fills every day in the default 30-day window, oldest first, with real data on the right days', async () => {
      const t = await tenant();
      const inst = await install(t);
      const campaignId = await createCampaign(t, inst);
      await insertEventOn(t, inst, 'popup_impression', campaignId, daysAgo(5));
      await insertEventOn(t, inst, 'popup_impression', campaignId, daysAgo(5));
      await insertEventOn(t, inst, 'popup_click', campaignId, daysAgo(5));
      await insertEventOn(t, inst, 'popup_convert', campaignId, daysAgo(5));
      await seedLeadOn(t, inst, campaignId, daysAgo(5));
      await insertEventOn(t, inst, 'popup_impression', campaignId, daysAgo(0));

      const r = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats/timeseries`, { token: t.admin, method: 'GET' });
      expect(r.status).toBe(200);
      const days = r.json.days as Array<{ date: string; impressions: number; clicks: number; leads: number; conversionRate: number }>;
      expect(days).toHaveLength(30);
      expect(days[0]!.date < days[29]!.date).toBe(true); // oldest first

      const fiveDaysAgoKey = daysAgo(5).toISOString().slice(0, 10);
      const todayKey = daysAgo(0).toISOString().slice(0, 10);
      const dayFiveAgo = days.find((d) => d.date === fiveDaysAgoKey)!;
      expect(dayFiveAgo).toMatchObject({ impressions: 2, clicks: 1, leads: 1, conversionRate: 0.5 });
      const dayToday = days.find((d) => d.date === todayKey)!;
      expect(dayToday).toMatchObject({ impressions: 1, clicks: 0, leads: 0, conversionRate: 0 });

      const untouchedDay = days.find((d) => d.date !== fiveDaysAgoKey && d.date !== todayKey)!;
      expect(untouchedDay).toMatchObject({ impressions: 0, uniqueImpressions: 0, clicks: 0, leads: 0, conversionRate: 0 });
    });

    it('excludes events older than the requested window', async () => {
      const t = await tenant();
      const inst = await install(t);
      const campaignId = await createCampaign(t, inst);
      await insertEventOn(t, inst, 'popup_impression', campaignId, daysAgo(10));

      const r = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats/timeseries?days=5`, { token: t.admin, method: 'GET' });
      expect(r.status).toBe(200);
      const days = r.json.days as Array<{ impressions: number }>;
      expect(days).toHaveLength(5);
      expect(days.reduce((sum, d) => sum + d.impressions, 0)).toBe(0);
    });

    it('rejects an out-of-range days value with 400', async () => {
      const t = await tenant();
      const inst = await install(t);
      const campaignId = await createCampaign(t, inst);
      const tooMany = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats/timeseries?days=91`, { token: t.admin, method: 'GET' });
      expect(tooMany.status).toBe(400);
      const zero = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats/timeseries?days=0`, { token: t.admin, method: 'GET' });
      expect(zero.status).toBe(400);
    });

    it('scopes to a single variant when variantId is given', async () => {
      const t = await tenant();
      const inst = await install(t);
      const campaignId = await createCampaign(t, inst);
      const createdVariant = await app.http(`/website/installations/${inst.id}/popup-campaigns/${campaignId}/variants`, { token: t.admin, body: { name: 'Challenger' } });
      const challengerId = (createdVariant.json.variants as Array<{ id: string; name: string }>).find((v) => v.name === 'Challenger')!.id;

      await f.admin.query(
        `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at)
         VALUES ($1, $2, $3, $4, 'popup_impression', 'analytics', 1, $5::jsonb, now())`,
        [t.org, inst.id, randomUUID(), `seed-${randomUUID()}`, JSON.stringify({ campaignId, variantId: challengerId })],
      );
      const controlVariantId = (await f.admin.query<{ id: string }>(
        `SELECT id FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 ORDER BY position ASC LIMIT 1`,
        [t.org, campaignId],
      )).rows[0]!.id;

      const challengerStats = await app.http(
        `/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats/timeseries?variantId=${challengerId}`, { token: t.admin, method: 'GET' },
      );
      expect(challengerStats.json.days as Array<{ impressions: number }>).toSatisfy((d: Array<{ impressions: number }>) => d.reduce((s, x) => s + x.impressions, 0) === 1);

      const controlStats = await app.http(
        `/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats/timeseries?variantId=${controlVariantId}`, { token: t.admin, method: 'GET' },
      );
      expect((controlStats.json.days as Array<{ impressions: number }>).reduce((s, x) => s + x.impressions, 0)).toBe(0);
    });

    it('404s for a variantId that does not belong to the campaign', async () => {
      const t = await tenant();
      const inst = await install(t);
      const campaignId = await createCampaign(t, inst);
      const otherCampaignId = await createCampaign(t, inst);
      const otherControl = (await f.admin.query<{ id: string }>(
        `SELECT id FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 LIMIT 1`,
        [t.org, otherCampaignId],
      )).rows[0]!.id;
      const r = await app.http(
        `/website/installations/${inst.id}/popup-campaigns/${campaignId}/stats/timeseries?variantId=${otherControl}`, { token: t.admin, method: 'GET' },
      );
      expect(r.status).toBe(404);
    });
  });

  describe('analytics-summary', () => {
    it('buckets by trigger type and by audience-rule kind across all campaigns at the installation', async () => {
      const t = await tenant();
      const inst = await install(t);
      const scrollCampaign = await createCampaign(t, inst, { trigger: { type: 'scroll_percentage', percent: 50 }, audienceRule: { all: true } });
      const exitCampaign = await createCampaign(t, inst, { trigger: { type: 'exit_intent' }, audienceRule: { new_visitors: { sinceDays: 7 } } });
      await insertEventOn(t, inst, 'popup_impression', scrollCampaign, daysAgo(0));
      await insertEventOn(t, inst, 'popup_impression', scrollCampaign, daysAgo(0));
      await insertEventOn(t, inst, 'popup_impression', exitCampaign, daysAgo(0));
      await insertEventOn(t, inst, 'popup_convert', exitCampaign, daysAgo(0));
      await seedLeadOn(t, inst, exitCampaign, daysAgo(0));

      const r = await app.http(`/website/installations/${inst.id}/popup-campaigns/analytics-summary`, { token: t.admin, method: 'GET' });
      expect(r.status).toBe(200);
      const byTriggerType = r.json.byTriggerType as Array<{ triggerType: string; campaignCount: number; impressions: number; leads: number; conversionRate: number }>;
      const byAudienceKind = r.json.byAudienceKind as Array<{ audienceKind: string; campaignCount: number; impressions: number; leads: number }>;

      expect(byTriggerType).toEqual(expect.arrayContaining([
        expect.objectContaining({ triggerType: 'scroll_percentage', campaignCount: 1, impressions: 2, leads: 0, conversionRate: 0 }),
        expect.objectContaining({ triggerType: 'exit_intent', campaignCount: 1, impressions: 1, leads: 1, conversionRate: 1 }),
      ]));
      expect(byAudienceKind).toEqual(expect.arrayContaining([
        expect.objectContaining({ audienceKind: 'all', campaignCount: 1, impressions: 2 }),
        expect.objectContaining({ audienceKind: 'new_visitors', campaignCount: 1, impressions: 1, leads: 1 }),
      ]));
    });

    it('returns empty buckets for an installation with no pop-up campaigns yet', async () => {
      const t = await tenant();
      const inst = await install(t);
      const r = await app.http(`/website/installations/${inst.id}/popup-campaigns/analytics-summary`, { token: t.admin, method: 'GET' });
      expect(r.status).toBe(200);
      expect(r.json).toEqual({ byTriggerType: [], byAudienceKind: [] });
    });

    it('is isolated per tenant', async () => {
      const a = await tenant();
      const b = await tenant();
      const instA = await install(a);
      const instB = await install(b);
      await createCampaign(a, instA, { trigger: { type: 'exit_intent' } });

      const summaryB = await app.http(`/website/installations/${instB.id}/popup-campaigns/analytics-summary`, { token: b.admin, method: 'GET' });
      expect(summaryB.status).toBe(200);
      expect(summaryB.json).toEqual({ byTriggerType: [], byAudienceKind: [] });
    });

    it('is not shadowed by the :campaignId route (route-order regression guard)', async () => {
      const t = await tenant();
      const inst = await install(t);
      await createCampaign(t, inst);
      const r = await app.http(`/website/installations/${inst.id}/popup-campaigns/analytics-summary`, { token: t.admin, method: 'GET' });
      expect(r.status).toBe(200);
      expect(r.json).toHaveProperty('byTriggerType');
      expect(r.json).toHaveProperty('byAudienceKind');
    });
  });
});
