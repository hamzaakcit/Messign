/**
 * The one list of everything a shop makes (LW-11, ADR-070) on real Postgres and the real HTTP stack: where each thing stands,
 * what it looks like, its number, and the two new things that can be done: turning an automatic message on again and deleting
 * a design.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/scratch npx vitest run src/__tests__/engage/engageWork.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { onSince, type Work, type WorkItem } from '../../engage/work/list.js';

describe('on since', () => {
  const v = (from: number | null, to: number | null = null) => ({ activated_at: from === null ? null : new Date(from * 1000), deactivated_at: to === null ? null : new Date(to * 1000) });
  it('is the day somebody turned it on, not the day of the last change', () => {
    expect(onSince([v(null)])).toBeNull();
    expect(onSince([v(100)])?.getTime()).toBe(100_000);
    expect(onSince([v(500), v(300, 500), v(100, 300)])?.getTime()).toBe(100_000); // changed twice while it ran
    expect(onSince([v(null), v(500), v(100, 300)])?.getTime()).toBe(500_000); // it was off in between
    expect(onSince([v(100, 300)])).toBeNull();
  });
});

describe.skipIf(!adminUrl)('the one list (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let N: typeof import('../../engage/campaigns/enrollment.js');
  let E: typeof import('../../engage/journeys/engine.js');
  let D: typeof import('../../engage/messaging/dispatch.js');
  let M: typeof import('../../engage/messaging/index.js');
  let P: typeof import('../../engage/profiles.js');
  let creds: typeof import('../../engage/credentials.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);

  interface Tn { org: string; admin: string; member: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Work ${u()}`);
    const org = t.organization.id;
    await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [org]);
    await M.addRateCard(org, { channel: 'email', category: 'marketing', unitCostMinor: 1, currency: 'TRY' });
    await M.setBudgetCap(org, 'email', 1_000_000_000, 'TRY');
    await creds.createAccount(org, t.admin.userId, { channel: 'email', provider: 'mock', mode: 'test', label: `mock-${u()}`, config: {}, secrets: { webhook_secret: `whsec_${u()}` } });
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`, [org, member, `${member}@example.com`]);
    return { org, admin: token(t.admin.authUserId, org), member: token(member, org) };
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = async (t: Tn, path: string, body?: unknown, method?: string): Promise<any> => {
    const r = await app.http(path, { token: t.admin, body, method });
    expect(r.status, `${path} ${r.text}`).toBeLessThan(300);
    return r.json;
  };
  const work = async (t: Tn): Promise<Work> => await call(t, '/work') as Work;
  const find = async (t: Tn, id: string): Promise<WorkItem | undefined> => (await work(t)).items.find((i) => i.id === id);

  async function website(t: Tn, mode: 'live' | 'test' = 'live'): Promise<string> {
    const { id } = await call(t, '/website/installations', { origin: `https://shop-${u()}.example.com`, environment: 'production', label: 'Shop' });
    await f.admin.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
    await call(t, `/website/installations/${id}/activate`, {});
    if (mode === 'live') await call(t, `/website/installations/${id}/mode`, { mode }, 'PUT');
    return String(id);
  }
  const page = (text: string, more: object[] = []) => ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text, level: 1 } }, ...more] } });
  const html = (text: string) => `<p>Hi {{first_name}}, ${text}</p><a href="{{unsubscribe_url}}">unsubscribe</a>`;
  const template = async (t: Tn, subject = 'Hello {{first_name}}') => (await call(t, '/templates', { key: `t-${u()}`, name: 'Promo', subject, html: html('books') })).template as { id: string; key: string };
  const segment = async (t: Tn) => (await call(t, '/segments', { key: `s-${u()}`, name: 'Group A', definition: { where: { field: 'attributes.group', op: 'eq', value: 'A' } } })).segment as { id: string };
  async function customers(t: Tn, n: number): Promise<void> {
    for (let i = 0; i < n; i++) {
      const email = `c-${i}-${u()}@example.com`;
      const p = await P.upsertProfile(t.org, { externalId: `c-${i}-${u()}`, email, attributes: { group: 'A', first_name: 'Deniz' } });
      await f.admin.query(`INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence) VALUES ($1, $2, 'email', 'granted', 'import', '{"f":"t"}'::jsonb)`, [t.org, p.id]);
      await f.admin.query(`INSERT INTO engage.send_allowlist (organization_id, channel, value_normalized) VALUES ($1, 'email', $2)`, [t.org, email]);
    }
  }
  const send = async (t: Tn, templateId: string, segmentId: string, holdoutPercent = 0) =>
    (await call(t, '/campaigns', { name: 'Autumn books', templateId, segmentId, holdoutPercent, idempotencyKey: `key-${u()}${u()}` })).campaign as { id: string; journeyId: string };
  const journey = (templateKey: string, minutes = 60) => ({
    trigger: { type: 'event', event: 'signup' }, holdout_percent: 10, steps: [{ id: 'wait', type: 'delay', minutes }, { id: 'hello', type: 'message', channel: 'email', template: templateKey, purpose: 'marketing' }],
  });
  const design = async (t: Tn, status: string, over: { minutesAgo?: number; subject?: string; html?: string } = {}) => {
    const id = (await f.admin.query<{ id: string }>(
      `INSERT INTO engage.ai_email_projects (organization_id, created_by, title, latest_status, updated_at) VALUES ($1, $2, 'An email about new books', $3, now() - make_interval(mins => $4)) RETURNING id`,
      [t.org, randomUUID(), status, over.minutesAgo ?? 0])).rows[0]!.id;
    if (over.html) {
      await f.admin.query(
        `INSERT INTO engage.ai_email_generations (project_id, organization_id, version_number, prompt, copy_deck, compiled_html) VALUES ($1, $2, 1, 'Write about the new books', $3::jsonb, $4)`,
        [id, t.org, JSON.stringify({ subjectLine: over.subject ?? '' }), over.html]);
    }
    return id;
  };

  beforeAll(async () => {
    process.env.SEND_MODE = 'sandbox';
    process.env.ENGAGE_PUBLIC_APP_URL = 'https://app.example.com';
    process.env.ENGAGE_PUBLIC_API_URL = 'https://api.example.com';
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    N = await import('../../engage/campaigns/enrollment.js');
    E = await import('../../engage/journeys/engine.js');
    D = await import('../../engage/messaging/dispatch.js');
    M = await import('../../engage/messaging/index.js');
    P = await import('../../engage/profiles.js');
    creds = await import('../../engage/credentials.js');
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    spies.forEach((s) => s.mockRestore());
    for (const k of ['SEND_MODE', 'ENGAGE_PUBLIC_APP_URL', 'ENGAGE_PUBLIC_API_URL']) delete process.env[k];
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    await app?.close();
    await f?.teardown();
  });

  it('is empty for a new shop, is read by everybody in it, and by nobody else', async () => {
    const t = await tenant();
    expect(await work(t)).toEqual({ items: [], pushHold: 'send_mode_sandbox', more: false });
    expect((await app.http('/work', { token: t.member })).status).toBe(200);
    expect((await app.http('/work')).status).toBe(401);

    const other = await tenant();
    const id = await design(t, 'ready', { subject: 'Ours', html: html('ours') });
    expect((await work(other)).items).toEqual([]);
    for (const what of ['picture', 'number']) {
      expect((await app.http(`/work/design/${id}/${what}`, { token: t.member })).status).toBe(200);
      for (const path of [`/work/popup/${randomUUID()}/${what}`, `/work/email/${randomUUID()}/${what}`, `/work/automatic/${randomUUID()}/${what}`, `/work/notification/${randomUUID()}/${what}`, `/work/poster/${id}/${what}`, `/work/constructor/${id}/${what}`, `/work/__proto__/${id}/${what}`, `/work/design/x/${what}`]) {
        expect((await app.http(path, { token: t.admin })).status, path).toBe(404);
      }
    }
    expect((await app.http(`/work/design/${id}/picture`, { token: other.admin })).status).toBe(404);
  });

  it('shows a design until an email or an automatic message uses it, and deletes it', async () => {
    const t = await tenant();
    const making = await design(t, 'generating');
    const given = await design(t, 'generating', { minutesAgo: 45 });
    const ready = await design(t, 'ready', { subject: '{{customer.first_name}} New books are here', html: '<p>Dear {{customer.first_name}}</p><a href="{{campaign.unsubscribe_url}}">stop</a>' });
    const used = await design(t, 'ready', { subject: 'Used', html: html('used') });
    const automatic = await design(t, 'ready', { subject: 'Used by itself', html: html('used') });
    const states = async () => Object.fromEntries((await work(t)).items.filter((i) => i.kind === 'design').map((i) => [i.id, i.state]));
    expect(await states()).toEqual({ [making]: 'making', [given]: 'failed', [ready]: 'draft', [used]: 'draft', [automatic]: 'draft' });
    expect(await find(t, ready)).toMatchObject({ name: 'New books are here', templateId: null, channel: 'email' });

    expect(await call(t, `/work/design/${ready}/picture`)).toEqual({ picture: { type: 'email', subject: 'Ayşe New books are here', html: '<p>Dear Ayşe</p><a href="https://preview.invalid/unsubscribe">stop</a>' } });
    expect(await call(t, `/work/design/${making}/picture`)).toEqual({ picture: null });

    // Published as a template it still waits for somebody to get it; the list knows the template.
    const key = (id: string) => `studio-${id.replace(/-/g, '').slice(0, 20)}`;
    const made = (await call(t, '/templates', { key: key(used), name: 'Used', subject: 'Used', html: html('used') })).template.id as string;
    await call(t, '/templates', { key: key(automatic), name: 'Used', subject: 'Used', html: html('used') });
    expect((await find(t, used))?.templateId).toBe(made);
    await customers(t, 1);
    await send(t, made, (await segment(t)).id);
    await call(t, '/journeys', { key: 'welcome', name: 'Welcome', definition: journey(key(automatic)) });
    expect(await states()).toEqual({ [making]: 'making', [given]: 'failed', [ready]: 'draft' });

    expect((await app.http(`/email-studio/projects/${ready}`, { token: t.member, method: 'DELETE' })).status).toBe(403);
    expect((await app.http(`/email-studio/projects/${ready}`, { token: (await tenant()).admin, method: 'DELETE' })).status).toBe(404);
    expect((await app.http(`/email-studio/projects/${making}`, { token: t.admin, method: 'DELETE' })).status).toBe(409);
    for (const id of [ready, given]) expect(await app.http(`/email-studio/projects/${id}`, { token: t.admin, method: 'DELETE' })).toMatchObject({ status: 200, json: { deleted: true } });
    expect((await app.http(`/email-studio/projects/${ready}`, { token: t.admin, method: 'DELETE' })).status).toBe(404);
    expect(await states()).toEqual({ [making]: 'making' });
  });

  it('follows an email from the press of the button to everybody having it', async () => {
    const t = await tenant();
    await customers(t, 4);
    const [tpl, seg] = [await template(t), await segment(t)];
    const { id, journeyId } = await send(t, tpl.id, seg.id, 0);
    const number = () => call(t, `/work/email/${id}/number`);
    expect(await find(t, id)).toMatchObject({ kind: 'email', name: 'Autumn books', state: 'going', channel: 'email', journeyId, compared: false, templateId: tpl.id, segmentId: seg.id });
    await N.runCampaignEnrollment(t.org, id, {});
    expect((await find(t, id))?.state).toBe('going'); // in it, no email yet
    expect(await number()).toMatchObject({ people: 0, waiting: 4 });
    await E.runTenantTick(t.org, new Date());
    expect((await find(t, id))?.state).toBe('going'); // emails made, not gone
    expect(await number()).toMatchObject({ people: 0, waiting: 4 });
    await D.dispatchDue(t.org, 100);
    expect((await find(t, id))?.state).toBe('sent');
    expect(await number()).toEqual({ people: 4, week: 4, waiting: 0, acted: 0, actedWeek: 0 });
    expect((await call(t, `/work/email/${id}/picture`)).picture).toMatchObject({ type: 'email', subject: 'Hello Ayşe' });
  });

  it('says when an email was stopped, reached nobody, or waits for somebody', async () => {
    const t = await tenant();
    const [tpl, seg] = [await template(t), await segment(t)];
    await customers(t, 3);
    const stopped = await send(t, tpl.id, seg.id, 50);
    await N.runCampaignEnrollment(t.org, stopped.id, {});
    await call(t, `/journeys/${stopped.journeyId}/deactivate`, {});
    expect(await find(t, stopped.id)).toMatchObject({ state: 'stopped', compared: true, audience: 3 }); // at once, not after the next run
    await E.runTenantTick(t.org, new Date());
    await D.dispatchDue(t.org, 100);
    expect((await find(t, stopped.id))?.state).toBe('stopped');
    expect(await call(t, `/work/email/${stopped.id}/number`)).toMatchObject({ people: 0, waiting: 0 });
    expect((await app.http(`/journeys/${stopped.journeyId}/activate-again`, { token: t.admin, body: {} })).status).toBe(409);

    const early = await send(t, tpl.id, seg.id);
    await call(t, `/journeys/${early.journeyId}/deactivate`, {});
    expect((await find(t, early.id))?.state).toBe('stopped');
    await N.runCampaignEnrollment(t.org, early.id, {});
    expect((await find(t, early.id))?.state).toBe('stopped');

    const queued = await send(t, tpl.id, seg.id);
    await N.runCampaignEnrollment(t.org, queued.id, {});
    await E.runTenantTick(t.org, new Date()); // the emails are made, and none has gone out
    await call(t, `/journeys/${queued.journeyId}/deactivate`, {});
    await D.dispatchDue(t.org, 100);
    expect((await find(t, queued.id))?.state).toBe('stopped');
    expect(await call(t, `/work/email/${queued.id}/number`)).toMatchObject({ people: 0, waiting: 0 });

    const nobody = await send(t, tpl.id, seg.id);
    await f.admin.query(`UPDATE engage.profiles SET attributes = '{}'::jsonb WHERE organization_id = $1`, [t.org]);
    await N.runCampaignEnrollment(t.org, nobody.id, {});
    expect((await find(t, nobody.id))?.state).toBe('not_sent');

    await f.admin.query(`UPDATE engage.profiles SET attributes = '{"group":"A"}'::jsonb WHERE organization_id = $1`, [t.org]);
    const old = await send(t, tpl.id, seg.id);
    await f.admin.query(`UPDATE engage.campaigns SET queued_at = NULL WHERE id = $1`, [old.id]);
    expect((await find(t, old.id))?.state).toBe('stuck');
  });

  it('turns an automatic message off and on again as it was', async () => {
    const t = await tenant();
    const { key } = await template(t);
    const id = (await call(t, '/journeys', { key: 'welcome', name: 'Welcome', definition: journey(key) })).journey.id as string;
    const turn = (path: string, as = t.admin) => app.http(`/journeys/${id}/${path}`, { token: as, body: {} });
    expect(await find(t, id)).toMatchObject({ kind: 'automatic', state: 'draft', changed: false, channel: 'email', compared: true, ready: null, site: null });
    expect((await turn('activate-again')).status).toBe(409); // never ran: there is nothing to go back to
    for (const step of ['versions/1/approve', 'versions/1/activate']) expect((await turn(step)).status).toBe(200);
    const since = (await find(t, id))!.at;
    expect(await find(t, id)).toMatchObject({ state: 'on', changed: false });

    // A change that goes live keeps the day it was turned on; one that is only saved says so.
    await call(t, `/journeys/${id}/versions`, { definition: journey(key, 120) });
    expect(await find(t, id)).toMatchObject({ state: 'on', changed: true, at: since });
    for (const step of ['versions/2/approve', 'versions/2/activate']) expect((await turn(step)).status).toBe(200);
    expect(await find(t, id)).toMatchObject({ state: 'on', changed: false, at: since });

    expect((await turn('deactivate')).status).toBe(200);
    expect(await find(t, id)).toMatchObject({ state: 'off', changed: false });
    expect((await turn('activate-again', t.member)).status).toBe(403);
    expect((await turn('activate-again', (await tenant()).admin)).status).toBe(404);
    const [first, second] = await Promise.all([turn('activate-again'), turn('activate-again')]); // pressed twice
    expect([first.status, second.status]).toEqual([200, 200]);
    const { versions } = await call(t, `/journeys/${id}`);
    expect(versions.map((v: { version: number; status: string }) => [v.version, v.status])).toEqual([[3, 'active'], [2, 'retired'], [1, 'retired']]);
    expect(versions[0].definition).toEqual(versions[1].definition);
    expect((await find(t, id))?.state).toBe('on');

    await call(t, `/journeys/${id}/versions`, { definition: journey(key, 5) });
    await turn('deactivate');
    expect(await find(t, id)).toMatchObject({ state: 'off', changed: true });
    expect((await turn('activate-again')).status).toBe(409); // which of the two is a person's choice
    expect((await call(t, `/work/automatic/${id}/picture`)).picture).toMatchObject({ type: 'email', subject: 'Hello Ayşe' });
    expect(await call(t, `/work/automatic/${id}/number`)).toEqual({ people: 0, week: 0, waiting: 0, acted: 0, actedWeek: 0 });
  });

  it('knows where a pop-up stands, and whether what was saved is what people see', async () => {
    const t = await tenant();
    const site = await website(t);
    const at = `/website/installations/${site}/popup-campaigns`;
    const make = async (body: object = {}) => String((await call(t, at, { name: 'Ten percent', format: 'centered_modal', designDocument: page('Ten percent'), ...body })).id);
    const id = await make({ designDocument: page('Ten percent', [{ id: 'f', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [{ id: 'e', type: 'email_field', props: { name: 'email', label: 'Email', required: true } }] }]) });
    expect(await find(t, id)).toMatchObject({ kind: 'popup', state: 'draft', asks: true, changed: false, hidden: null, channel: null, site: { id: site } });
    await call(t, `${at}/${id}/publish`, {});
    await call(t, `${at}/${id}/activate`, {});
    expect(await find(t, id)).toMatchObject({ state: 'on', at: null, changed: false });

    const save = (doc: unknown) => call(t, `${at}/${id}/draft`, { designDocument: doc }, 'PUT');
    const named = page('Ten percent', [{ id: 'f', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [{ id: 'e', type: 'email_field', props: { name: 'email', label: 'Email', required: true } }] }]);
    (named.root.children[0] as { name?: string }).name = 'My heading'; // the editor's own name for a layer
    await save(named);
    expect((await find(t, id))?.changed).toBe(false);
    await save(page('Twenty percent'));
    expect(await find(t, id)).toMatchObject({ changed: true, asks: true }); // what people see still asks
    expect((await call(t, `/work/popup/${id}/picture`)).picture).toMatchObject({ type: 'popup', format: 'centered_modal', design: { root: { children: [{ props: { text: 'Ten percent' } }, {}] } } });

    await call(t, `${at}/${id}/pause`, {});
    expect(await find(t, id)).toMatchObject({ state: 'off', changed: true });
    await call(t, `${at}/${id}/archive`, {});
    expect(await find(t, id)).toMatchObject({ state: 'ended', changed: false });

    const never = await make();
    await call(t, `${at}/${never}/archive`, {});
    expect(await find(t, never)).toBeUndefined(); // nobody ever saw it: this is how a draft is deleted

    const later = await make();
    await call(t, `${at}/${later}/publish`, {});
    const [from, to] = [new Date(Date.now() + 86_400_000).toISOString(), new Date(Date.now() + 2 * 86_400_000).toISOString()];
    await call(t, `${at}/${later}/schedule`, { scheduledAt: from, endsAt: to });
    expect(await find(t, later)).toMatchObject({ state: 'later', at: from, endsAt: to });
    await f.admin.query(`UPDATE engage.website_popup_campaigns SET scheduled_at = now() - interval '1 hour' WHERE id = $1`, [later]);
    expect((await find(t, later))?.state).toBe('on');
    await f.admin.query(`UPDATE engage.website_popup_campaigns SET ends_at = now() - interval '1 minute' WHERE id = $1`, [later]);
    expect((await find(t, later))?.state).toBe('ended');

    await call(t, `/website/installations/${site}/mode`, { mode: 'test' }, 'PUT');
    expect((await find(t, later))?.hidden).toBe('website_test_mode');
  });

  it('counts who saw a pop-up and who answered, before and after the daily count', async () => {
    const t = await tenant();
    const site = await website(t);
    const at = `/website/installations/${site}/popup-campaigns`;
    const created = await call(t, at, { name: 'Count me', format: 'centered_modal', designDocument: page('Count me') });
    const id = String(created.id);
    const see = (visitor: string) => f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at, visitor_id)
       VALUES ($1, $2, gen_random_uuid(), gen_random_uuid()::text, 'popup_impression', 'analytics', 1, jsonb_build_object('campaignId', $3::text), now(), $4)`, [t.org, site, id, visitor]);
    const [a, b] = [randomUUID(), randomUUID()];
    await see(a);
    await see(a);
    await see(b);
    expect(await call(t, `/work/popup/${id}/number`)).toMatchObject({ people: 2, week: 2, acted: 0 });
    const { runPopupCounts } = await import('../../engage/website/popupCounts.js');
    await runPopupCounts({ onlyOrganizations: [t.org], settleMinutes: 0 });
    await see(a); // came back after the count: the same person
    expect(await call(t, `/work/popup/${id}/number`)).toMatchObject({ people: 2, week: 2 });
  });

  it('knows where a notification stands', async () => {
    const t = await tenant();
    const site = await website(t);
    const make = async (status: string, at: string | null = null) => (await f.admin.query<{ id: string }>(
      `INSERT INTO engage.website_push_campaigns (organization_id, installation_id, name, title, body, status, scheduled_at) VALUES ($1, $2, $3, 'New books', 'Come and see', $3, $4::timestamptz) RETURNING id`,
      [t.org, site, status, at])).rows[0]!.id;
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    const ids = { draft: await make('draft'), paused: await make('paused'), canceled: await make('canceled'), scheduled: await make('scheduled', tomorrow), sending: await make('sending') };
    const states = Object.fromEntries((await work(t)).items.map((i) => [i.name, i.state]));
    expect(states).toEqual({ draft: 'draft', paused: 'off', canceled: 'stopped', scheduled: 'later', sending: 'not_sent' });
    expect(await find(t, ids.scheduled)).toMatchObject({ at: tomorrow, channel: 'push', site: { id: site } });
    expect(await call(t, `/work/notification/${ids.draft}/picture`)).toEqual({ picture: { type: 'notification', title: 'New books', body: 'Come and see', icon: null, image: null } });
    expect(await call(t, `/work/notification/${ids.draft}/number`)).toMatchObject({ people: 0, acted: 0 });
  });

  it('marks the two ready notifications, which are changed where they were switched on', async () => {
    const t = await tenant();
    const site = await website(t);
    const definition = { trigger: { type: 'push_subscribed', website: site }, holdout_percent: 0, steps: [{ id: 'hi', type: 'push', title: 'Welcome', body: 'Good to see you' }] };
    const id = (await call(t, '/journeys', { key: `welcome-push-${site.slice(0, 8)}`, name: 'Welcome', definition })).journey.id as string;
    expect(await find(t, id)).toMatchObject({ kind: 'automatic', ready: 'welcome', channel: 'push', site: { id: site }, hidden: null });
    expect((await call(t, `/work/automatic/${id}/picture`)).picture).toMatchObject({ type: 'notification', title: 'Welcome' });
    await call(t, `/website/installations/${site}/mode`, { mode: 'test' }, 'PUT');
    expect((await find(t, id))?.hidden).toBe('website_test_mode');
  });
});
