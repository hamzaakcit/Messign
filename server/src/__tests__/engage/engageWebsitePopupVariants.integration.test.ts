/**
 * Pop-up campaign A/B testing variants (Phase 8J) on real Postgres: creating a challenger variant,
 * renaming/re-weighting it, pausing/resuming it, declaring a manual winner, the "every running variant
 * needs a published version before go-live" guard, and cross-tenant isolation.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupVariants.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

describe.skipIf(!adminUrl)('website popup campaign A/B variants (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);

  interface Tn { org: string; admin: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`PopupVariants ${u()}`);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn): Promise<string> {
    const origin = `https://shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    expect((await app.http(`/website/installations/${id}/mode`, { token: t.admin, method: 'PUT', body: { mode: 'live' } })).status).toBe(200);
    return id;
  }

  function heading(text: string) {
    return { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text, level: 1 } }] } };
  }

  async function createCampaign(t: Tn, instId: string): Promise<{ campaignId: string; controlId: string }> {
    const created = await app.http(`/website/installations/${instId}/popup-campaigns`, {
      token: t.admin, body: { name: 'A/B test', format: 'centered_modal', designDocument: heading('control') },
    });
    expect(created.status).toBe(201);
    const campaignId = created.json.id as string;
    const controlId = (created.json.variants as Array<{ id: string }>)[0]!.id;
    return { campaignId, controlId };
  }

  /** Publishes the primary variant's draft so the campaign has a published version ready to go live. */
  async function publishControl(t: Tn, instId: string, campaignId: string): Promise<void> {
    const r = await app.http(`/website/installations/${instId}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    expect(r.status).toBe(200);
  }

  async function createVariant(t: Tn, instId: string, campaignId: string, name = 'Challenger'): Promise<string> {
    const r = await app.http(`/website/installations/${instId}/popup-campaigns/${campaignId}/variants`, { token: t.admin, body: { name } });
    expect(r.status).toBe(201);
    const variants = r.json.variants as Array<{ id: string; name: string }>;
    return variants.find((v) => v.name === name)!.id;
  }

  const master = 'a'.repeat(64);
  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    await app?.close();
    await f?.teardown();
  });

  it('creating a variant seeds its draft from the primary variant, at the next position, running, weight 100', async () => {
    const t = await tenant();
    const inst = await install(t);
    const { campaignId } = await createCampaign(t, inst);
    const r = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants`, { token: t.admin, body: { name: 'Challenger' } });
    expect(r.status).toBe(201);
    const variants = r.json.variants as Array<Record<string, unknown>>;
    expect(variants).toHaveLength(2);
    const challenger = variants.find((v) => v.name === 'Challenger')!;
    expect(challenger.position).toBe(1);
    expect(challenger.status).toBe('running');
    expect(challenger.trafficWeight).toBe(100);
    expect(challenger.isWinner).toBe(false);
    expect((challenger.draft as Record<string, unknown>).designDocument).toEqual(heading('control'));
    expect(challenger.current).toBeNull();
  });

  it('rejects an empty or missing variant name', async () => {
    const t = await tenant();
    const inst = await install(t);
    const { campaignId } = await createCampaign(t, inst);
    const empty = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants`, { token: t.admin, body: { name: '  ' } });
    expect(empty.status).toBe(400);
    const missing = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants`, { token: t.admin, body: {} });
    expect(missing.status).toBe(400);
  });

  it('renames a variant and changes its traffic weight independently, leaving status/isWinner untouched', async () => {
    const t = await tenant();
    const inst = await install(t);
    const { campaignId } = await createCampaign(t, inst);
    const challengerId = await createVariant(t, inst, campaignId);

    const renamed = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}`, {
      token: t.admin, method: 'PUT', body: { name: 'Challenger B' },
    });
    expect(renamed.status).toBe(200);
    let v = (renamed.json.variants as Array<Record<string, unknown>>).find((x) => x.id === challengerId)!;
    expect(v.name).toBe('Challenger B');
    expect(v.trafficWeight).toBe(100);

    const reweighted = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}`, {
      token: t.admin, method: 'PUT', body: { trafficWeight: 30 },
    });
    expect(reweighted.status).toBe(200);
    v = (reweighted.json.variants as Array<Record<string, unknown>>).find((x) => x.id === challengerId)!;
    expect(v.name).toBe('Challenger B');
    expect(v.trafficWeight).toBe(30);
    expect(v.status).toBe('running');
    expect(v.isWinner).toBe(false);
  });

  it('rejects an invalid trafficWeight (negative, non-integer, or over 100)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const { campaignId } = await createCampaign(t, inst);
    const challengerId = await createVariant(t, inst, campaignId);
    for (const trafficWeight of [-1, 1.5, 101, 'fifty']) {
      const r = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}`, {
        token: t.admin, method: 'PUT', body: { trafficWeight },
      });
      expect(r.status).toBe(400);
    }
  });

  it('pauses and resumes a variant, 404s for an unknown variant, and refuses to pause/resume a completed one', async () => {
    const t = await tenant();
    const inst = await install(t);
    const { campaignId } = await createCampaign(t, inst);
    const challengerId = await createVariant(t, inst, campaignId);

    const paused = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}/pause`, { token: t.admin, body: {} });
    expect(paused.status).toBe(200);
    expect((paused.json.variants as Array<Record<string, unknown>>).find((v) => v.id === challengerId)!.status).toBe('paused');

    const resumed = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}/resume`, { token: t.admin, body: {} });
    expect(resumed.status).toBe(200);
    expect((resumed.json.variants as Array<Record<string, unknown>>).find((v) => v.id === challengerId)!.status).toBe('running');

    const unknownId = '00000000-0000-4000-8000-000000000000';
    const notFound = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${unknownId}/pause`, { token: t.admin, body: {} });
    expect(notFound.status).toBe(404);

    const winner = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}/select-winner`, { token: t.admin, body: {} });
    expect(winner.status).toBe(200);
    const completedId = (winner.json.variants as Array<Record<string, unknown>>).find((v) => v.id !== challengerId)!.id as string;
    const pauseCompleted = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${completedId}/pause`, { token: t.admin, body: {} });
    expect(pauseCompleted.status).toBe(409);
    expect(pauseCompleted.json.code).toBe('invalid_transition');
  });

  it('declaring a winner promotes it to sole, full-traffic survivor and completes every other variant, and is redoable', async () => {
    const t = await tenant();
    const inst = await install(t);
    const { campaignId, controlId } = await createCampaign(t, inst);
    const challengerId = await createVariant(t, inst, campaignId);

    const r = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}/select-winner`, { token: t.admin, body: {} });
    expect(r.status).toBe(200);
    const variants = r.json.variants as Array<Record<string, unknown>>;
    const challenger = variants.find((v) => v.id === challengerId)!;
    const control = variants.find((v) => v.id === controlId)!;
    expect(challenger).toMatchObject({ isWinner: true, status: 'running', trafficWeight: 100 });
    expect(control).toMatchObject({ isWinner: false, status: 'completed', trafficWeight: 0 });

    // Redoing it with the other variant un-wins the challenger and completes it instead.
    const redo = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${controlId}/select-winner`, { token: t.admin, body: {} });
    expect(redo.status).toBe(200);
    const redone = redo.json.variants as Array<Record<string, unknown>>;
    expect(redone.find((v) => v.id === controlId)).toMatchObject({ isWinner: true, status: 'running', trafficWeight: 100 });
    expect(redone.find((v) => v.id === challengerId)).toMatchObject({ isWinner: false, status: 'completed', trafficWeight: 0 });
  });

  it('refuses to activate or schedule while any running variant has no published version, and succeeds once every running variant does', async () => {
    const t = await tenant();
    const inst = await install(t);
    const { campaignId } = await createCampaign(t, inst);
    await publishControl(t, inst, campaignId); // the Control variant now has a published version
    const challengerId = await createVariant(t, inst, campaignId); // running, but no published version yet

    const blocked = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(blocked.status).toBe(409);
    expect(blocked.json.code).toBe('no_published_version');

    // Pausing the unpublished challenger removes it from the check — it's not running, so it's not counted.
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}/pause`, { token: t.admin, body: {} });
    const activatedWithPaused = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(activatedWithPaused.status).toBe(200);
    expect(activatedWithPaused.json.status).toBe('active');

    // Resuming it reintroduces the gap, and a later schedule/activate call is blocked again.
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/variants/${challengerId}/resume`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/pause`, { token: t.admin, body: {} });
    const blockedAgain = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(blockedAgain.status).toBe(409);

    // Publishing the challenger's own draft (seeded from Control, so it validates) clears the guard.
    const draft = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { variantId: challengerId },
    });
    expect(draft.status).toBe(200);
    const published = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: { variantId: challengerId } });
    expect(published.status).toBe(200);
    const finallyActivated = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(finallyActivated.status).toBe(200);
  });

  it('a tenant cannot create, update, pause, resume, or select a winner on another tenant\'s campaign variant', async () => {
    const owner = await tenant();
    const ownerInst = await install(owner);
    const { campaignId } = await createCampaign(owner, ownerInst);
    const variantId = await createVariant(owner, ownerInst, campaignId);

    const intruder = await tenant();
    const intruderInst = await install(intruder);

    const create = await app.http(`/website/installations/${intruderInst}/popup-campaigns/${campaignId}/variants`, { token: intruder.admin, body: { name: 'Sneaky' } });
    expect(create.status).toBe(404);
    const update = await app.http(`/website/installations/${intruderInst}/popup-campaigns/${campaignId}/variants/${variantId}`, {
      token: intruder.admin, method: 'PUT', body: { name: 'Hijacked' },
    });
    expect(update.status).toBe(404);
    const pause = await app.http(`/website/installations/${intruderInst}/popup-campaigns/${campaignId}/variants/${variantId}/pause`, { token: intruder.admin, body: {} });
    expect(pause.status).toBe(404);
    const resume = await app.http(`/website/installations/${intruderInst}/popup-campaigns/${campaignId}/variants/${variantId}/resume`, { token: intruder.admin, body: {} });
    expect(resume.status).toBe(404);
    const winner = await app.http(`/website/installations/${intruderInst}/popup-campaigns/${campaignId}/variants/${variantId}/select-winner`, { token: intruder.admin, body: {} });
    expect(winner.status).toBe(404);

    // Using the owner's own installation but the intruder's token is refused the same way.
    const crossToken = await app.http(`/website/installations/${ownerInst}/popup-campaigns/${campaignId}/variants/${variantId}/pause`, { token: intruder.admin, body: {} });
    expect(crossToken.status).toBe(404);
  });
});
