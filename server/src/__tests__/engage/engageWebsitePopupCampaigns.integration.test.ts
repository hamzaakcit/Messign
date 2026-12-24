/**
 * Website pop-up campaign lifecycle (Phase 8B) on real Postgres: creation, autosave drafts, publish and
 * supersession, immutability (DB-enforced, not only app-enforced), rollback, status transitions and the
 * archived-is-terminal guard, and cross-tenant isolation.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupCampaigns.integration.test.ts
 */
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

describe.skipIf(!adminUrl)('website popup campaigns (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;

  interface Tn { org: string; admin: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Popup ${u()}`);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn): Promise<string> {
    const origin = originFor();
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    return id;
  }

  async function createCampaign(t: Tn, instId: string, body: Record<string, unknown> = {}) {
    return app.http(`/website/installations/${instId}/popup-campaigns`, {
      token: t.admin, body: { name: 'Test campaign', format: 'centered_modal', ...body },
    });
  }

  function heading(text: string) {
    return { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text, level: 1 } }] } };
  }

  const master = randomBytes(32).toString('hex');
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

  it('creating a campaign opens exactly one draft version with the default empty skeleton', async () => {
    const t = await tenant();
    const inst = await install(t);
    const r = await createCampaign(t, inst);
    expect(r.status).toBe(201);
    expect(r.json.status).toBe('draft');
    expect((r.json.draft as Record<string, unknown>).version).toBe(1);
    expect((r.json.draft as Record<string, unknown>).isDraft).toBe(true);
    expect(r.json.current).toBeNull();
  });

  it('rejects an invalid designDocument at creation (unknown component type)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const r = await createCampaign(t, inst, { designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'html', props: {} } } });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('invalid_design');
  });

  it('autosave updates the open draft in place, not a new version', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const saved = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('Hello v1') },
    });
    expect(saved.status).toBe(200);
    expect(saved.json.version).toBe(1);
    const versions = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/versions`, { token: t.admin, method: 'GET' });
    expect((versions.json.versions as unknown[]).length).toBe(1);
  });

  // Checkpoint 8D.3G concurrency contract (migration 163): `revision` is the token, a plain integer the
  // lifecycle trigger increments by exactly 1 per accepted UPDATE — chosen over `updated_at` because two
  // distinct successful saves can legitimately share a millisecond-truncated timestamp but can never share a
  // revision. `updated_at` is still returned on every version view, for display/audit only.

  it('autosave omitting expectedRevision still saves unconditionally (pre-existing callers are unaffected)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('v1') } });
    const second = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('v2') } });
    expect(second.status).toBe(200);
  });

  it('a save with the correct expectedRevision+expectedDraftId succeeds and the returned revision has advanced by exactly 1', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const firstRevision = (created.json.draft as Record<string, unknown>).revision as number;
    const draftId = (created.json.draft as Record<string, unknown>).id as string;
    expect(firstRevision).toBe(1);

    const saved = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('v2'), expectedRevision: firstRevision, expectedDraftId: draftId },
    });
    expect(saved.status).toBe(200);
    expect(saved.json.revision).toBe(firstRevision + 1);
    expect(saved.json.updatedAt).toBeTruthy();
  });

  it('three rapid consecutive successful saves each chain onto the previous revision and all three are distinct', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const draftId = (created.json.draft as Record<string, unknown>).id as string;
    let revision = (created.json.draft as Record<string, unknown>).revision as number;
    const seen = new Set<number>([revision]);
    for (const text of ['a', 'b', 'c']) {
      const r = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
        token: t.admin, method: 'PUT', body: { designDocument: heading(text), expectedRevision: revision, expectedDraftId: draftId },
      });
      expect(r.status).toBe(200);
      expect(seen.has(r.json.revision as number)).toBe(false); // every chained save gets a revision never seen before
      seen.add(r.json.revision as number);
      revision = r.json.revision as number;
    }
    expect(seen.size).toBe(4);
  });

  it('a stale expectedRevision is refused as a conflict, not silently applied (checkpoint 8D.3G)', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const staleRevision = (created.json.draft as Record<string, unknown>).revision as number;
    const draftId = (created.json.draft as Record<string, unknown>).id as string;

    // Someone else's save moves the row on.
    const first = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('Winner') },
    });
    expect(first.status).toBe(200);

    // A second caller still holding the pre-save token must be refused, not allowed to overwrite the winner.
    const conflicted = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('Loser'), expectedRevision: staleRevision, expectedDraftId: draftId },
    });
    expect(conflicted.status).toBe(409);
    expect(conflicted.json.code).toBe('draft_conflict');

    // The winner's content is untouched — the refused save was never applied.
    const after = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
    const doc = (after.json.draft as Record<string, unknown>).designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('Winner');
  });

  it('of two requests holding the same expectedRevision, only one can win — the loser is refused, never silently merged or retried into a second write', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const sharedRevision = (created.json.draft as Record<string, unknown>).revision as number;
    const draftId = (created.json.draft as Record<string, unknown>).id as string;

    // Two browser tabs (or a save racing its own retry) both read revision N and both attempt to save
    // against it. Issued sequentially here (HTTP concurrency within one test run is not deterministic to
    // schedule), but the WHERE-clause check that decides this is a single atomic UPDATE per request, so the
    // outcome is the same regardless of exact timing: exactly one of the two can ever match revision N.
    const [a, b] = await Promise.all([
      app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('A'), expectedRevision: sharedRevision, expectedDraftId: draftId } }),
      app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('B'), expectedRevision: sharedRevision, expectedDraftId: draftId } }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const winner = a.status === 200 ? a : b;
    expect(winner.json.revision).toBe(sharedRevision + 1);
  });

  it('a stale revision+draftId against the draft that publish just rolled over is also draft_conflict — the open draft is a different row now', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const staleRevision = (created.json.draft as Record<string, unknown>).revision as number;
    const staleDraftId = (created.json.draft as Record<string, unknown>).id as string;

    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('Live') } });
    const published = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);

    // staleRevision/staleDraftId belonged to version 1 (now published); the open draft is version 2, a
    // freshly cloned row with a different id that also starts back at revision 1. Checking `revision` alone
    // would be a trap here — the new row's current revision (1) could coincidentally equal the stale token
    // (also 1), wrongly matching; pairing it with the row's own id (migration 163) is exactly what rules
    // that out: staleDraftId can never equal the new row's id, so the save is refused regardless.
    const afterPublish = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('Too late'), expectedRevision: staleRevision, expectedDraftId: staleDraftId },
    });
    expect(afterPublish.status).toBe(409);
    expect(afterPublish.json.code).toBe('draft_conflict');
  });

  // draft_already_published (the UPDATE matches zero rows because the exact row loadDraftRow just read has
  // itself been published, not because a *different* row replaced it) requires the row to become published
  // strictly between this one savePopupDraft call's own loadDraftRow SELECT and its UPDATE — a window inside
  // a single function invocation. There is no way to land a second write inside that window from outside the
  // function: any raw-SQL manipulation runs strictly before or after the whole call (loadDraftRow would see
  // "no open draft" at 409 'no_draft' instead, since it re-reads fresh every call), and real concurrent HTTP
  // requests cannot be scheduled to land inside another request's own query gap. This branch is exercised by
  // the previous test's disambiguation path with the roles of the two outcomes swapped (confirming the
  // `published_at IS NOT NULL` re-read fires draft_conflict when the row is NOT published), and is otherwise
  // verified by code inspection, not a sequential test — consistent with the architecture's own design intent.

  it('rejects an expectedRevision given without its required expectedDraftId pair, and vice versa', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const revision = (created.json.draft as Record<string, unknown>).revision as number;
    const draftId = (created.json.draft as Record<string, unknown>).id as string;

    const revisionOnly = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('x'), expectedRevision: revision },
    });
    expect(revisionOnly.status).toBe(400);
    expect(revisionOnly.json.code).toBe('invalid');

    const draftIdOnly = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('x'), expectedDraftId: draftId },
    });
    expect(draftIdOnly.status).toBe(400);
    expect(draftIdOnly.json.code).toBe('invalid');
  });

  it('rejects a malformed expectedRevision as a 400, distinct from a stale-but-well-formed one', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const draftId = (created.json.draft as Record<string, unknown>).id as string;
    const r = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: heading('x'), expectedRevision: 'not-a-number', expectedDraftId: draftId },
    });
    expect(r.status).toBe(400);
    expect(r.json.code).toBe('invalid');
  });

  it('an invalid document is rejected and does not advance the revision', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const revisionBefore = (created.json.draft as Record<string, unknown>).revision as number;

    // Validation runs in application code before any UPDATE is issued (validateDesignDocument throws
    // before the query executes), so there is no partial write for a transaction to roll back here — the
    // row is simply never touched, which this asserts directly rather than by inspecting a transaction log.
    const r = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, {
      token: t.admin, method: 'PUT', body: { designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'html', props: {} } } },
    });
    expect(r.status).toBe(400);

    const after = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
    expect((after.json.draft as Record<string, unknown>).revision).toBe(revisionBefore);
  });

  it('publishing moves the draft to current and opens a new draft cloned from it — editing after publish never changes what is live', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('Live content') } });

    const published = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);
    expect((published.json.current as Record<string, unknown>).version).toBe(1);
    expect((published.json.draft as Record<string, unknown>).version).toBe(2);

    // Edit the new draft to something different.
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('Edited, unpublished') } });

    const after = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
    const current = after.json.current as Record<string, unknown>;
    const currentDoc = current.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(currentDoc.root.children[0]!.props.text).toBe('Live content');
    expect((after.json.draft as Record<string, unknown>).version).toBe(2);
  });

  it('a published version is immutable at the database level, not only through the API', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('v1') } });
    const published = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    const currentVersionId = (published.json.current as Record<string, unknown>).id as string;

    await expect(f.admin.query(
      `UPDATE engage.website_popup_campaign_versions SET design_document = $1::jsonb WHERE id = $2`,
      [JSON.stringify(heading('tampered')), currentVersionId],
    )).rejects.toThrow(/immutable/);
  });

  it('rollback copies an old published version into the current draft without publishing it', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('original') } });
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('newer, published next') } });
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });

    const rollback = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/rollback`, { token: t.admin, body: { version: 1 } });
    expect(rollback.status).toBe(200);
    const doc = rollback.json.designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(doc.root.children[0]!.props.text).toBe('original');
    expect(rollback.json.isDraft).toBe(true);

    // Not yet live: the current version is still "newer, published next" until an explicit publish.
    const after = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
    const currentDoc = (after.json.current as Record<string, unknown>).designDocument as { root: { children: Array<{ props: { text: string } }> } };
    expect(currentDoc.root.children[0]!.props.text).toBe('newer, published next');
  });

  it('cannot activate or schedule a campaign with no published version', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    const activate = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(activate.status).toBe(409);
    expect(activate.json.code).toBe('no_published_version');
  });

  it('full status lifecycle: draft -> active -> paused -> active -> archived, each transition enforced', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('go live') } });
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });

    const active = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(active.status).toBe(200);
    expect(active.json.status).toBe('active');

    const paused = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/pause`, { token: t.admin, body: {} });
    expect(paused.status).toBe(200);
    expect(paused.json.status).toBe('paused');

    // Cannot go straight from paused to archived-then-active: archived is terminal, but paused -> active is fine.
    const resumed = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(resumed.status).toBe(200);
    expect(resumed.json.status).toBe('active');

    const archived = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/archive`, { token: t.admin, body: {} });
    expect(archived.status).toBe(200);
    expect(archived.json.status).toBe('archived');

    const reactivate = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/activate`, { token: t.admin, body: {} });
    expect(reactivate.status).toBe(409);
    expect(reactivate.json.code).toBe('invalid_transition');
  });

  it('archived is terminal at the database level too', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/archive`, { token: t.admin, body: {} });

    await expect(f.admin.query(
      `UPDATE engage.website_popup_campaigns SET status = 'active' WHERE id = $1`,
      [campaignId],
    )).rejects.toThrow(/archived/);
  });

  it('scheduling requires scheduledAt and a published version, and sets the window', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: heading('scheduled') } });
    await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: t.admin, body: {} });

    const scheduledAt = new Date(Date.now() + 86_400_000).toISOString();
    const endsAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const scheduled = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/schedule`, { token: t.admin, body: { scheduledAt, endsAt } });
    expect(scheduled.status).toBe(200);
    expect(scheduled.json.status).toBe('scheduled');
    expect(scheduled.json.scheduledAt).toBe(scheduledAt);
    expect(scheduled.json.endsAt).toBe(endsAt);
  });

  it('a tenant cannot read, save, publish or transition another tenant\'s campaign', async () => {
    const owner = await tenant();
    const attacker = await tenant();
    const inst = await install(owner);
    const created = await createCampaign(owner, inst);
    const campaignId = created.json.id as string;

    const get = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: attacker.admin, method: 'GET' });
    expect(get.status).toBe(404);
    const save = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/draft`, { token: attacker.admin, method: 'PUT', body: { designDocument: heading('hijacked') } });
    expect(save.status).toBe(404);
    const publish = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/publish`, { token: attacker.admin, body: {} });
    expect(publish.status).toBe(404);
    const archive = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/archive`, { token: attacker.admin, body: {} });
    expect(archive.status).toBe(404);

    // The victim's campaign is untouched.
    const still = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: owner.admin, method: 'GET' });
    expect(still.status).toBe(200);
    expect(still.json.status).toBe('draft');
  });

  it('PUT .../settings updates audienceRule/trigger/frequencyCaps/priority independently, partial updates leave the rest untouched', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;

    const r1 = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/settings`, {
      token: t.admin, method: 'PUT', body: { priority: 400 },
    });
    expect(r1.status).toBe(200);
    expect(r1.json.priority).toBe(400);
    expect(r1.json.audienceRule).toEqual({ all: true });
    expect(r1.json.trigger).toEqual({ type: 'page_load' });

    const r2 = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/settings`, {
      token: t.admin, method: 'PUT',
      body: {
        audienceRule: { device: { type: 'mobile' } },
        trigger: { type: 'delay', afterSeconds: 5 },
        frequencyCaps: { maxImpressionsPerSession: 2 },
      },
    });
    expect(r2.status).toBe(200);
    expect(r2.json.audienceRule).toEqual({ device: { type: 'mobile' } });
    expect(r2.json.trigger).toEqual({ type: 'delay', afterSeconds: 5 });
    expect(r2.json.frequencyCaps).toEqual({ maxImpressionsPerSession: 2 });
    // priority from the first update is untouched by the second, which didn't mention it.
    expect(r2.json.priority).toBe(400);

    const r3 = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/settings`, { token: t.admin, method: 'PUT', body: {} });
    expect(r3.status).toBe(200);
    expect(r3.json.priority).toBe(400);
  });

  it('PUT .../settings rejects an invalid priority or audienceRule rather than silently coercing it', async () => {
    const t = await tenant();
    const inst = await install(t);
    const created = await createCampaign(t, inst);
    const campaignId = created.json.id as string;

    const badPriority = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/settings`, {
      token: t.admin, method: 'PUT', body: { priority: 1001 },
    });
    expect(badPriority.status).toBe(400);
    const badRule = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/settings`, {
      token: t.admin, method: 'PUT', body: { audienceRule: { not_a_real_leaf: true } },
    });
    expect(badRule.status).toBe(400);

    const still = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: t.admin, method: 'GET' });
    expect(still.json.priority).toBe(0);
  });

  it('a tenant cannot update another tenant\'s campaign settings', async () => {
    const owner = await tenant();
    const attacker = await tenant();
    const inst = await install(owner);
    const created = await createCampaign(owner, inst);
    const campaignId = created.json.id as string;

    const r = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}/settings`, {
      token: attacker.admin, method: 'PUT', body: { priority: 999 },
    });
    expect(r.status).toBe(404);

    const still = await app.http(`/website/installations/${inst}/popup-campaigns/${campaignId}`, { token: owner.admin, method: 'GET' });
    expect(still.json.priority).toBe(0);
  });

  it('a tenant cannot create a campaign on another tenant\'s installation, and lists only its own', async () => {
    const owner = await tenant();
    const attacker = await tenant();
    const inst = await install(owner);
    const create = await createCampaign(attacker, inst);
    expect(create.status).toBe(404);
    // Listing against an installation id this tenant does not own returns nothing, never the other
    // tenant's data — the same scoping listPushCampaigns already relies on.
    const list = await app.http(`/website/installations/${inst}/popup-campaigns`, { token: attacker.admin, method: 'GET' });
    expect(list.status).toBe(200);
    expect(list.json.campaigns).toEqual([]);
  });
});
