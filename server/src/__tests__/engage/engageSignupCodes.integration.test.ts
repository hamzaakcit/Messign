/**
 * From a pop-up form to an email with a code of one's own, and a reminder before it ends (PX-11, ADR-050), on real Postgres and
 * HTTP with the mock email channel, through the send gate.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageSignupCodes.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { createAccount } from '../../engage/credentials.js';
import { eraseCustomer, exportCustomer } from '../../engage/customerData.js';
import { runJourneyTick } from '../../engage/journeys/engine.js';
import * as M from '../../engage/messaging/index.js';
import { mockAdapter } from '../../engage/messaging/mockAdapter.js';
import { runImport } from '../../engage/import/run.js';
import { stopEmails } from '../../engage/people.js';
import { recordConsent, upsertProfile } from '../../engage/profiles.js';
import { applyUnsubscribe } from '../../engage/unsubscribe.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WORDS = 'Kampanya e-postaları almak istiyorum';

describe.skipIf(!adminUrl)('from a pop-up answer to a code by email (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);
  interface Shop { org: string; userId: string; admin: string; site: string; origin: string; siteKey: string }
  interface Reply { status: number; json: Record<string, unknown> }

  async function shop(): Promise<Shop> {
    const t = await f.provisionTenant(`Codes ${u()}`);
    const org = t.organization.id;
    await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = true, quiet_hours_start = NULL, quiet_hours_end = NULL, timezone = 'Europe/Istanbul' WHERE organization_id = $1`, [org]);
    await M.addRateCard(org, { channel: 'email', category: 'marketing', unitCostMinor: 1, currency: 'TRY' });
    await M.setBudgetCap(org, 'email', 1_000_000, 'TRY');
    await createAccount(org, t.admin.userId, { channel: 'email', provider: 'mock', mode: 'test', label: 'mock', config: {}, secrets: { webhook_secret: `whsec_${u()}` } });
    const admin = token(t.admin.authUserId, org);
    const origin = `https://shop-${u()}.example.com`;
    const site = String((await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } })).json.id);
    await f.admin.query(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [site]);
    await app.http(`/website/installations/${site}/activate`, { token: admin, body: {} });
    await app.http(`/website/installations/${site}/mode`, { token: admin, method: 'PUT', body: { mode: 'live' } });
    const siteKey = String((await app.http(`/website/installations/${site}/keys`, { token: admin, body: {} })).json.siteKey);
    return { org, userId: t.admin.userId, admin, site, origin, siteKey };
  }
  const api = (s: Shop, path: string, method = 'GET', body?: unknown): Promise<Reply> =>
    app.http(path, { token: s.admin, method, ...(body === undefined ? {} : { body: body as object }) }) as Promise<Reply>;

  async function popup(s: Shop, box = true): Promise<{ id: string; versionId: string }> {
    const base = `/website/installations/${s.site}/popup-campaigns`;
    const id = String((await api(s, base, 'POST', { name: 'Bulten', format: 'centered_modal' })).json.id);
    const fields = [
      { id: 'mail', type: 'email_field', props: { name: 'email', label: 'E-posta', required: true } },
      { id: 'tel', type: 'phone_field', props: { name: 'phone', label: 'Telefon' } },
      ...(box ? [{ id: 'ok', type: 'email_permission', props: { label: WORDS } }] : []),
    ];
    const designDocument = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [
      { id: 'form', type: 'form', props: { submitAction: { type: 'submit_form' }, successMessage: 'Kodunuz e-postanızda.', successWithoutPermission: 'Teşekkürler.' }, children: fields }] } };
    expect(await api(s, `${base}/${id}/draft`, 'PUT', { designDocument })).toMatchObject({ status: 200 });
    expect(await api(s, `${base}/${id}/publish`, 'POST', {})).toMatchObject({ status: 200 });
    expect(await api(s, `${base}/${id}/activate`, 'POST', {})).toMatchObject({ status: 200 });
    const current = (await api(s, `${base}/${id}`)).json.current as { id: string };
    return { id, versionId: current.id };
  }
  async function answer(s: Shop, p: { id: string; versionId: string }, fields: Record<string, unknown>, submissionId = randomUUID()): Promise<Reply> {
    const r = await fetch(`${app.baseUrl}/website/v1/popup-campaigns/${p.id}/leads`, {
      method: 'POST', headers: { origin: s.origin, 'x-site-key': s.siteKey, 'content-type': 'application/json' },
      body: JSON.stringify({ submissionId, versionId: p.versionId, fields }) });
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  }
  const leads = async (s: Shop, p: { id: string }) =>
    (await api(s, `/website/installations/${s.site}/popup-campaigns/${p.id}/leads`)).json.leads as Array<{ profileId: string; emailPermission: string | null; fields: Record<string, unknown> }>;
  const consents = async (s: Shop) => (await f.admin.query(
    `SELECT profile_id, channel, status, source, evidence FROM engage.consents WHERE organization_id = $1 ORDER BY recorded_at`, [s.org])).rows as Array<{ profile_id: string; channel: string; status: string; source: string; evidence: Record<string, unknown> }>;

  interface List { id: string; total: number; given: number; left: number; waiting: number; ended: boolean }
  const codes = (n: number) => Array.from({ length: n }, () => `K-${u()}${u()}`);
  async function list(s: Shop, over: Record<string, unknown> = { validDays: 7 }, n = 5): Promise<List> {
    const r = await api(s, '/code-lists', 'POST', { name: 'Hos geldin', codes: codes(n), ...over });
    expect(r).toMatchObject({ status: 201 });
    return r.json.list as List;
  }
  const lists = async (s: Shop) => (await api(s, '/code-lists')).json.lists as List[];

  const setUp = (s: Shop, p: { id: string }, body: Record<string, unknown>) => api(s, `/website/installations/${s.site}/popup-campaigns/${p.id}/signup-code`, 'POST', body);
  const run = async (s: Shop, journeyId: string) => {
    for (const step of ['approve', 'activate']) expect(await api(s, `/journeys/${journeyId}/versions/1/${step}`, 'POST', {})).toMatchObject({ status: 200 });
  };
  /** The ready-made journey, running. */
  async function ready(s: Shop, p: { id: string }, l: List, reminderDays: number | null = 2): Promise<string> {
    const r = await setUp(s, p, { listId: l.id, reminderDays });
    expect(r).toMatchObject({ status: 201 });
    const id = (r.json.journey as { id: string }).id;
    await run(s, id);
    return id;
  }
  const tick = async (s: Shop, now = new Date()) => {
    const out = await runJourneyTick({ onlyOrganizations: [s.org], now: () => now });
    expect(out.errors).toBe(0);
  };
  const enrollments = async (s: Shop) => (await f.admin.query(
    `SELECT e.id, e.status, e.end_reason, e.cohort, e.payload, e.next_run_at, e.current_step,
            (SELECT array_agg(st.step_id || ':' || COALESCE(st.outcome, '-') ORDER BY st.id) FROM engage.enrollment_steps st WHERE st.enrollment_id = e.id) AS steps
       FROM engage.enrollments e WHERE e.organization_id = $1 ORDER BY e.created_at`, [s.org])).rows as Array<{
         id: string; status: string; end_reason: string | null; cohort: string; payload: unknown; next_run_at: Date; current_step: string; steps: string[] }>;
  const messages = async (s: Shop) => (await f.admin.query(
    `SELECT m.content->>'subject' AS subject, m.content->>'html' AS html, m.status, m.purpose,
            (SELECT code FROM engage.send_decisions d WHERE d.message_id = m.id ORDER BY d.id DESC LIMIT 1) AS decision
       FROM engage.messages m WHERE m.organization_id = $1 ORDER BY m.created_at`, [s.org])).rows as Array<{ subject: string; html: string; status: string; purpose: string; decision: string | null }>;
  const codeOf = async (s: Shop, email: string) => (await f.admin.query(
    `SELECT d.code, d.given_at, d.valid_until FROM engage.discount_codes d JOIN engage.identifiers i ON i.profile_id = d.profile_id WHERE d.organization_id = $1 AND i.value_normalized = $2`, [s.org, email])).rows as Array<{ code: string; given_at: Date; valid_until: Date }>;

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    process.env.ENGAGE_PUBLIC_APP_URL = 'https://app.example.com';
    process.env.ENGAGE_PUBLIC_API_URL = 'https://api.example.com';
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    for (const k of ['ENGAGE_WEBSITE_ENVIRONMENT', 'SEND_MODE', 'ENGAGE_PUBLIC_APP_URL', 'ENGAGE_PUBLIC_API_URL']) delete process.env[k];
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });
  afterEach(() => { delete process.env.SEND_MODE; vi.restoreAllMocks(); });

  it('subscribe on a pop-up, get the code by email, get a reminder before it ends', async () => {
    const s = await shop();
    const p = await popup(s);
    const l = await list(s);
    await ready(s, p, l);
    await M.addAllowlistEntry(s.org, 'email', 'ada@example.com');
    expect(await answer(s, p, { email: 'Ada@Example.com', permission_email: true })).toMatchObject({ status: 200, json: { created: true } });

    const [consent] = await consents(s);
    const [lead] = await leads(s, p);
    expect(lead).toMatchObject({ emailPermission: 'given', fields: { email: 'ada@example.com' } });
    expect(consent).toMatchObject({
      profile_id: lead!.profileId, channel: 'email', status: 'granted', source: 'web',
      evidence: { via: 'popup', text: WORDS, campaign_id: p.id, text_version: p.versionId } });

    process.env.SEND_MODE = 'sandbox';
    const send = vi.spyOn(mockAdapter, 'send');
    await tick(s);
    await M.dispatchDue(s.org);
    const [given] = await codeOf(s, 'ada@example.com');
    const lastDay = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(Date.now() + 7 * DAY));
    const [first] = await messages(s);
    expect(first).toMatchObject({ subject: `İndirim kodunuz: ${given!.code}`, purpose: 'marketing', decision: 'allowed' });
    expect(first!.html).toContain(`Son kullanım günü: ${lastDay}.`);
    expect(send).toHaveBeenCalledTimes(1);

    // The reminder: at 10:00 in Istanbul, two days before the last day.
    const [e] = await enrollments(s);
    expect(e).toMatchObject({ status: 'active', current_step: 'wait-for-end', payload: {}, cohort: 'treatment', steps: ['may-we-email:matched', 'give-code:given', 'send-code:queued', 'wait-for-end:-'] });
    const [d, m, y] = lastDay.split('.').map(Number);
    expect(e!.next_run_at.toISOString()).toBe(new Date(Date.UTC(y!, m! - 1, d! - 2, 7)).toISOString());
    await tick(s, new Date(e!.next_run_at.getTime() - 60_000));
    expect(await messages(s)).toHaveLength(1);
    await tick(s, new Date(e!.next_run_at.getTime() + 60_000));
    const all = await messages(s);
    expect(all).toHaveLength(2);
    expect(all[1]).toMatchObject({ subject: 'İndirim kodunuzun süresi doluyor' });
    expect(all[1]!.html).toContain(given!.code);
    expect((await enrollments(s))[0]).toMatchObject({ status: 'completed' });
    expect(await lists(s)).toMatchObject([{ total: 5, given: 1, left: 4, waiting: 0 }]);
    expect(await api(s, `/website/installations/${s.site}/popup-campaigns/${p.id}/signup-code`)).toMatchObject({
      json: { asks: { email: true, permission: true }, journey: { running: true }, entered: 1, codes: 1 } });
    expect(await exportCustomer(s.org, lead!.profileId)).toMatchObject({ discountCodes: [{ list: 'Hos geldin', code: given!.code }], formAnswers: [{ emailPermission: 'given' }] });
  });

  it('without a tick there is no permission, no code and no email', async () => {
    const s = await shop();
    const p = await popup(s);
    await ready(s, p, await list(s));
    await answer(s, p, { email: 'a@example.com', permission_email: false });
    await answer(s, p, { email: 'b@example.com' });
    await tick(s);
    expect((await leads(s, p)).map((x) => x.emailPermission)).toEqual(['not_ticked', 'not_ticked']);
    expect(await consents(s)).toEqual([]);
    expect(await messages(s)).toEqual([]);
    expect(await lists(s)).toMatchObject([{ given: 0 }]);
    expect((await enrollments(s)).map((e) => e.status)).toEqual(['completed', 'completed']);
  });

  it('a form cannot undo an unsubscribe, and cannot give permission for somebody else\'s address', async () => {
    const s = await shop();
    const p = await popup(s);
    const gone = await upsertProfile(s.org, { externalId: 'gone', email: 'gone@example.com' });
    await recordConsent(s.org, gone.id, { channel: 'email', status: 'granted', source: 'import', evidence: { list: 'x' } });
    await applyUnsubscribe({ organizationId: s.org, profileId: gone.id, channel: 'email' }, 'page');
    const phone = await upsertProfile(s.org, { externalId: 'phone', email: 'own@example.com', phone: '+905321112233' });
    const known = await upsertProfile(s.org, { externalId: 'known', email: 'known@example.com' });
    await recordConsent(s.org, known.id, { channel: 'email', status: 'granted', source: 'import', evidence: { list: 'x' } });
    const before = (await consents(s)).length;

    await answer(s, p, { email: 'gone@example.com', permission_email: true });
    // Found by the phone number, but this is another address than the customer's.
    await answer(s, p, { email: 'other@example.com', phone: '0532 111 22 33', permission_email: true });
    await answer(s, p, { email: 'known@example.com', permission_email: true });
    const by = new Map((await leads(s, p)).map((x) => [x.profileId, x.emailPermission]));
    expect([by.get(gone.id), by.get(phone.id), by.get(known.id)]).toEqual(['unsubscribed', 'no_address', 'already_given']);
    expect(await consents(s)).toHaveLength(before);
  });

  it('somebody the shop only had no yes from can still say yes; somebody an admin stopped cannot', async () => {
    const s = await shop();
    const p = await popup(s);
    for (const [id, email] of [['p-1', 'eda@example.com'], ['p-2', 'suna@example.com']] as const) {
      const c = await upsertProfile(s.org, { externalId: id, email });
      await recordConsent(s.org, c.id, { channel: 'email', status: 'granted', source: 'api', evidence: { ref: 'old list' } });
      // The next file of the shop says that there was never a yes.
      const { counts } = await runImport(s.org, 'profiles', `external_id,email,consent_email\n${id},${email},not_given`);
      expect(counts).toMatchObject({ people: { emailable: 0 } });
      if (id === 'p-2') await stopEmails(s.org, s.userId, c.id);
      await answer(s, p, { email, permission_email: true });
    }
    const state = await f.admin.query(
      `SELECT p.external_id, s.status, (SELECT l.email_permission FROM engage.website_popup_leads l WHERE l.profile_id = p.id) AS answer
         FROM engage.profiles p JOIN engage.consent_state s ON s.profile_id = p.id AND s.channel = 'email' WHERE p.organization_id = $1 ORDER BY 1`, [s.org]);
    expect(state.rows).toEqual([{ external_id: 'p-1', status: 'granted', answer: 'given' }, { external_id: 'p-2', status: 'revoked', answer: 'unsubscribed' }]);
  });

  it('a form without the box records nothing and does not accept an answer to it; sending the form twice counts once', async () => {
    const s = await shop();
    const plain = await popup(s, false);
    expect(await answer(s, plain, { email: 'a@example.com', permission_email: true })).toMatchObject({ status: 400 });
    expect(await answer(s, plain, { email: 'a@example.com' })).toMatchObject({ status: 200 });
    expect((await leads(s, plain))[0]!.emailPermission).toBeNull();
    const p = await popup(s);
    const id = randomUUID();
    const both = await Promise.all([1, 2].map(() => answer(s, p, { email: 'twice@example.com', permission_email: true }, id)));
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(await leads(s, p)).toHaveLength(1);
    expect(await consents(s)).toHaveLength(1);
  });

  it('one person gets one code from a list, also through two pop-ups', async () => {
    const s = await shop();
    const l = await list(s);
    const [one, two] = [await popup(s), await popup(s)];
    await ready(s, one, l);
    await ready(s, two, l);
    for (const p of [one, two]) await answer(s, p, { email: 'a@example.com', permission_email: true });
    await tick(s);
    expect(await lists(s)).toMatchObject([{ given: 1 }]);
    const sent = await messages(s);
    expect(sent).toHaveLength(2);
    expect(new Set(sent.map((x) => x.subject)).size).toBe(1);
  });

  it('with no codes left people wait, and get one as soon as the shop adds some', async () => {
    const s = await shop();
    const p = await popup(s);
    const l = await list(s, { validDays: 7 }, 1);
    await ready(s, p, l);
    for (const x of ['a', 'b', 'c']) await answer(s, p, { email: `${x}@example.com`, permission_email: true });
    await tick(s);
    expect(await messages(s)).toHaveLength(1);
    expect(await lists(s)).toMatchObject([{ left: 0, waiting: 2 }]);
    const fresh = codes(1);
    expect(await api(s, `/code-lists/${l.id}/codes`, 'POST', { codes: [...fresh, fresh[0]] })).toMatchObject({ status: 200, json: { added: 1, alreadyThere: 0 } });
    await tick(s, new Date(Date.now() + 1000));
    expect(await messages(s)).toHaveLength(2);
    expect(await lists(s)).toMatchObject([{ left: 0, waiting: 1 }]);
    // After a week without one it ends, and says why.
    await tick(s, new Date(Date.now() + 8 * DAY));
    expect((await enrollments(s)).filter((e) => e.status === 'failed')).toMatchObject([{ end_reason: 'no_codes_left' }]);
  });

  it('a list with a last day: that day counts, a reminder that would be too late is not sent, and afterwards nothing is given', async () => {
    const s = await shop();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
    expect(await api(s, '/code-lists', 'POST', { name: 'Old', codes: codes(1), endsOn: '2020-01-01' })).toMatchObject({ status: 400 });
    const p = await popup(s);
    const l = await list(s, { endsOn: today }, 3);
    await ready(s, p, l);
    await answer(s, p, { email: 'a@example.com', permission_email: true });
    await tick(s);
    expect(await enrollments(s)).toMatchObject([{ status: 'exited', end_reason: 'too_late_for_reminder' }]);
    expect(await messages(s)).toHaveLength(1);
    await answer(s, p, { email: 'b@example.com', permission_email: true });
    await tick(s, new Date(Date.now() + DAY));
    expect((await enrollments(s))[1]).toMatchObject({ status: 'exited', end_reason: 'code_ended' });
    expect(await messages(s)).toHaveLength(1);
  });

  it('an order ends it before the reminder', async () => {
    const s = await shop();
    const p = await popup(s);
    await ready(s, p, await list(s));
    await answer(s, p, { email: 'a@example.com', permission_email: true });
    await tick(s);
    const { profileId } = (await leads(s, p))[0]!;
    await f.admin.query(`INSERT INTO engage.events (organization_id, profile_id, name, occurred_at, client_event_id) VALUES ($1, $2, 'order_completed', now(), $3)`, [s.org, profileId, u()]);
    await tick(s, new Date(Date.now() + 6 * DAY));
    expect(await enrollments(s)).toMatchObject([{ status: 'exited', end_reason: 'exit_event' }]);
    expect(await messages(s)).toHaveLength(1);
  });

  it('nothing runs before someone activates it, it is set up once, and a reminder needs an end', async () => {
    const s = await shop();
    const p = await popup(s);
    const open = await list(s, {});
    expect(await setUp(s, p, { listId: randomUUID() })).toMatchObject({ status: 400 });
    const made = await setUp(s, p, { listId: open.id, reminderDays: 2 });
    expect(made).toMatchObject({ status: 201, json: { journey: { running: false } } });
    await answer(s, p, { email: 'a@example.com', permission_email: true });
    await tick(s);
    expect(await enrollments(s)).toEqual([]);
    expect(await setUp(s, p, { listId: open.id })).toMatchObject({ status: 409 });
    const id = (made.json.journey as { id: string }).id;
    const { versions } = (await api(s, `/journeys/${id}`)).json as { versions: Array<{ definition: { steps: Array<{ id: string }> } }> };
    expect(versions[0]!.definition.steps.map((x) => x.id)).toEqual(['may-we-email', 'give-code', 'send-code', 'done']);
    const bad = await api(s, '/journeys/validate', 'POST', { definition: {
      trigger: { type: 'popup_answered', website: s.site, popup: randomUUID() }, steps: [{ id: 'c', type: 'code', list: open.id }, { id: 'w', type: 'wait_code_end', days_before: 1, at_local_time: '10:00' }] } });
    expect((bad.json.errors as Array<{ path: string }>).map((x) => x.path)).toEqual(['trigger.popup', 'steps.w']);
  });

  it('deleting a customer deletes their code, and the evidence keeps which text they saw', async () => {
    const s = await shop();
    const p = await popup(s);
    await ready(s, p, await list(s));
    for (const x of ['a', 'b']) await answer(s, p, { email: `${x}@example.com`, permission_email: true });
    await tick(s);
    const [{ id, external_id: external }] = (await f.admin.query(
      `SELECT p.id, p.external_id FROM engage.profiles p JOIN engage.identifiers i ON i.profile_id = p.id WHERE p.organization_id = $1 AND i.value_normalized = 'a@example.com'`, [s.org])).rows as [{ id: string; external_id: string }];
    await eraseCustomer(s.org, id, external);
    expect((await f.admin.query('SELECT 1 FROM engage.discount_codes WHERE profile_id = $1', [id])).rowCount).toBe(0);
    expect(await codeOf(s, 'b@example.com')).toHaveLength(1);
    expect((await consents(s)).find((x) => x.profile_id === id)!.evidence).toMatchObject({ via: 'popup', text_version: p.versionId });
    // Whoever types that address again is not taken back.
    clearWebsiteLimits();
    await answer(s, p, { email: 'a@example.com', permission_email: true });
    expect((await consents(s)).filter((x) => x.status === 'granted')).toHaveLength(2);
  });

  it('codes are counted, never shown; only free ones can be removed; another shop sees nothing', async () => {
    const [s, other] = [await shop(), await shop()];
    const p = await popup(s);
    const mine = codes(3);
    const l = (await api(s, '/code-lists', 'POST', { name: 'A', codes: mine, validDays: 3 })).json.list as List;
    expect(await api(s, '/code-lists', 'POST', { name: 'B', codes: mine })).toMatchObject({ status: 400 });
    expect(await api(s, '/code-lists', 'POST', { name: 'B', codes: ['has space'] })).toMatchObject({ status: 400 });
    expect(JSON.stringify((await api(s, '/code-lists')).json)).not.toContain(mine[0]);
    await ready(s, p, l, null);
    await answer(s, p, { email: 'a@example.com', permission_email: true });
    await tick(s);
    expect(await api(other, `/code-lists/${l.id}/codes`, 'POST', { codes: codes(1) })).toMatchObject({ status: 404 });
    expect(await api(other, `/code-lists/${l.id}/unused`, 'DELETE')).toMatchObject({ status: 404 });
    expect(await lists(other)).toEqual([]);
    expect(await api(s, `/code-lists/${l.id}/unused`, 'DELETE')).toMatchObject({ status: 200, json: { removed: 2 } });
    expect(await lists(s)).toMatchObject([{ total: 1, given: 1, left: 0 }]);
    // The database holds that too, whatever the code above does.
    const sql = (text: string) => f.engage.withEngageTenant(s.org, (c) => c.query(text, [s.org]));
    expect((await sql(`DELETE FROM engage.discount_codes WHERE organization_id = $1`)).rowCount).toBe(0);
    await expect(sql(`UPDATE engage.discount_codes SET profile_id = NULL, given_at = NULL, valid_until = NULL WHERE organization_id = $1`)).rejects.toThrow(/cannot change/);
    expect((await f.admin.query(`SELECT action FROM engage.audit_log WHERE organization_id = $1 AND subject_type = 'code_list' ORDER BY seq`, [s.org])).rows.map((r) => (r as { action: string }).action)).toEqual(['codes.added', 'codes.removed']);
  });
});
