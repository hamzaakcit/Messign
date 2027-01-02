/**
 * "What changed, and who did it" and the people of a shop (LW-09, migration 186), on real Postgres and HTTP: what goes into the
 * log that did not before, that no customer is in it, the names beside the entries, the sign-ins apart from the changes, and
 * who may see and choose what.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageRecords.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { actorLabel, runAsActor } from '../../engage/actor.js';
import type { RecordsView, ShopRecord } from '../../engage/settings/records.js';
import type { PeopleView } from '../../engage/settings/people.js';

describe.skipIf(!adminUrl)('the records and the people of a shop (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let M: typeof import('../../engage/messaging/index.js');
  let I: typeof import('../../engage/import/run.js');
  let audit: typeof import('../../engage/audit.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const admin = (text: string, params: unknown[] = []) => f.admin.query(text, params);

  interface Tn { org: string; userId: string; admin: string }
  interface Person { id: string; token: string; email: string }
  const tenant = async (): Promise<Tn> => {
    const t = await f.provisionTenant(`Records ${u()}`);
    return { org: t.organization.id, userId: t.admin.userId, admin: token(t.admin.authUserId, t.organization.id) };
  };
  const person = async (t: Tn, name: string | null = 'Mehmet Kaya', role = 'employee'): Promise<Person> => {
    const [auth, email] = [`auth-${u()}`, `p-${u()}@example.com`];
    const id = (await admin(`INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, $4, $5, 'active') RETURNING id`,
      [t.org, auth, email, name ?? '', role])).rows[0].id as string;
    return { id, token: token(auth, t.org), email };
  };
  const put = (tok: string, path: string, body: unknown) => app.http(path, { method: 'PUT', token: tok, body });
  const post = (tok: string, path: string, body: unknown = {}) => app.http(path, { token: tok, body });
  /** An ordinary change: how many emails a week. */
  const change = (tok: string, max: number) => ok(put(tok, '/settings/gate', { timezone: 'Europe/Istanbul', quietHours: null, frequencyCap: { max, windowHours: 168 } }));
  const ok = async (r: Promise<{ status: number; json: Record<string, unknown>; text: string }>) => { const x = await r; expect(x.status, x.text).toBeLessThan(300); return x.json; };
  const records = async (tok: string, query = ''): Promise<RecordsView> => (await ok(app.http(`/settings/records${query}`, { token: tok }))) as unknown as RecordsView;
  const people = async (tok: string): Promise<PeopleView> => (await ok(app.http('/settings/people', { token: tok }))) as unknown as PeopleView;
  /** The newest entries, oldest first, without the creation of the shop. */
  const actions = async (t: Tn, prefix = ''): Promise<string[]> => (await records(t.admin, '?limit=100')).records.map((r) => r.action).filter((a) => a.startsWith(prefix)).reverse();
  const last = async (t: Tn, action: string): Promise<ShopRecord> => (await records(t.admin, '?limit=100')).records.find((r) => r.action === action)!;

  const website = async (t: Tn) => {
    const origin = `https://shop-${u()}.example.com`;
    const id = String((await ok(post(t.admin, '/website/installations', { origin, environment: 'production', label: 'Shop' }))).id);
    await admin(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
    await ok(post(t.admin, `/website/installations/${id}/activate`));
    return { id, origin };
  };
  const design = (text: string) => ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text, level: 1 } }] } });

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    process.env.SEND_MODE = 'sandbox';
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.ENGAGE_VAPID_SUBJECT = 'mailto:test@example.com';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    M = await import('../../engage/messaging/index.js');
    I = await import('../../engage/import/run.js');
    audit = await import('../../engage/audit.js');
    app = await startEngageApp();
  }, 90_000);
  afterAll(async () => {
    spies.forEach((s) => s.mockRestore());
    delete process.env.SEND_MODE;
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    await app?.close();
    await f?.teardown();
  });

  describe('what the log did not have before', () => {
    it('a website: added, on, live, its settings and off, each once, with its address', async () => {
      const t = await tenant();
      const { id, origin } = await website(t);
      await ok(put(t.admin, `/website/installations/${id}/mode`, { mode: 'live' }));
      await ok(put(t.admin, `/website/installations/${id}/mode`, { mode: 'live' })); // nothing changes
      await admin(`UPDATE engage.website_installations SET verification_expires_at = now() + interval '60 days' WHERE id = $1`, [id]); // a proof renewed by itself
      await ok(post(t.admin, `/website/installations/${id}/disable`));
      expect((await actions(t, 'website.')).filter((a) => a !== 'website.confirmed')).toEqual(['website.added', 'website.live', 'website.turned_off']);
      expect(await last(t, 'website.live')).toMatchObject({ details: { origin }, who: { kind: 'you' } });
    });

    it('a pop-up: live, changed while it is live, paused; a draft says nothing', async () => {
      const t = await tenant();
      const { id } = await website(t);
      const path = `/website/installations/${id}/popup-campaigns`;
      const c = String((await ok(post(t.admin, path, { name: 'Welcome', format: 'centered_modal' }))).id);
      await ok(put(t.admin, `${path}/${c}/draft`, { designDocument: design('Hello') }));
      expect(await actions(t, 'popup.')).toEqual([]);
      await ok(post(t.admin, `${path}/${c}/publish`));
      await ok(post(t.admin, `${path}/${c}/activate`));
      expect(await actions(t, 'popup.')).toEqual(['popup.live']);
      await ok(put(t.admin, `${path}/${c}/draft`, { designDocument: design('Hello again') }));
      expect(await actions(t, 'popup.')).toEqual(['popup.live']);
      await ok(post(t.admin, `${path}/${c}/publish`));
      await ok(post(t.admin, `${path}/${c}/pause`));
      await ok(post(t.admin, `${path}/${c}/archive`));
      expect(await actions(t, 'popup.')).toEqual(['popup.live', 'popup.changed', 'popup.paused', 'popup.archived']);
      expect(await last(t, 'popup.changed')).toMatchObject({ about: 'Welcome', who: { kind: 'you' } });
    });

    it('a list with a file: how many rows, and nobody who is in it; a trial run says nothing', async () => {
      const t = await tenant();
      const csv = 'external_id,email\nc1,ayse.secret@example.com\nc2,mehmet.secret@example.com\n';
      for (const dry of [true, false]) await I.runImportJob({ importId: await I.createImport(t.org, t.userId, 'profiles', dry, csv), organizationId: t.org });
      expect(await actions(t, 'customers.')).toEqual(['customers.loaded']);
      expect(await last(t, 'customers.loaded')).toMatchObject({ details: { kind: 'profiles', rows: 2 }, who: { kind: 'you' } });
      expect(JSON.stringify((await admin(`SELECT * FROM engage.audit_log WHERE organization_id = $1`, [t.org])).rows)).not.toContain('secret@');
    });

    it('a notification: planned and called off; a draft says nothing', async () => {
      const t = await tenant();
      const { id } = await website(t);
      await admin(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [t.org]);
      await ok(put(t.admin, `/website/installations/${id}/mode`, { mode: 'live' }));
      await ok(put(t.admin, `/website/installations/${id}/consent-policy`, { policyText: 'Subscribe to notifications from this shop.', categories: ['essential', 'website_marketing'] }));
      await ok(post(t.admin, `/website/installations/${id}/consent-policy/publish`));
      process.env.SEND_MODE = 'live'; // planned for in three days and called off: nothing leaves
      const path = `/website/installations/${id}/push-campaigns`;
      const at = new Date(Date.now() + 3 * 24 * 3600_000).toISOString();
      await ok(post(t.admin, path, { name: 'Draft', title: 'Hello', draft: true }));
      const c = String(((await ok(post(t.admin, path, { name: 'Weekend', title: 'Hello', scheduledAt: at }))).campaign as { id: string }).id);
      await ok(post(t.admin, `${path}/${c}/cancel`));
      expect(await actions(t, 'push.')).toEqual(['push.planned', 'push.canceled']);
      expect(await last(t, 'push.planned')).toMatchObject({ about: 'Weekend', who: { kind: 'you' } });
      process.env.SEND_MODE = 'sandbox';
    });

    it('a monthly limit says what it was before', async () => {
      const t = await tenant();
      await M.setBudgetCap(t.org, 'email', 100_000, 'TRY');
      expect((await last(t, 'budget_cap.set')).details).toEqual({ channel: 'email', monthly_cap_minor: 100_000, currency: 'TRY' });
      await M.setBudgetCap(t.org, 'email', 250_000, 'TRY');
      await M.setBudgetCap(t.org, 'email', 250_000, 'TRY');
      expect(await actions(t, 'budget_cap.')).toHaveLength(2);
      expect((await last(t, 'budget_cap.set')).details).toMatchObject({ monthly_cap_minor: 250_000, was_minor: 100_000, was_currency: 'TRY' });
    });

    it('the chain still verifies after all of them', async () => {
      const t = await tenant();
      await website(t);
      await M.setBudgetCap(t.org, 'email', 1, 'TRY');
      expect((await audit.verifyAuditChain(t.org)).ok).toBe(true);
    });
  });

  describe('the list of the page', () => {
    it('says who: you, a colleague by name, somebody who left, the shop\'s system, and Messign', async () => {
      const t = await tenant();
      const [colleague, leaver] = [await person(t, 'Zeynep Ak', 'admin'), await person(t, 'Gone Person', 'admin')];
      await change(t.admin, 11);
      await change(colleague.token, 12);
      await change(leaver.token, 13);
      await admin(`DELETE FROM reimbursement_users WHERE id = $1`, [leaver.id]);
      const list = (await records(t.admin)).records;
      expect(list.slice(0, 3).map((r) => r.who)).toEqual([{ kind: 'gone', name: null }, { kind: 'person', name: 'Zeynep Ak' }, { kind: 'you', name: null }]);
      expect(list[list.length - 1]).toMatchObject({ action: 'tenant.created', who: { kind: 'messign' } });
      expect((await records(colleague.token)).records[1]!.who).toEqual({ kind: 'you', name: null });
      await runAsActor(actorLabel('api_key', '5f0c7e0a-0000-4000-8000-000000000000'), () => M.setBudgetCap(t.org, 'email', 5, 'TRY'));
      expect((await records(t.admin)).records[0]).toMatchObject({ action: 'budget_cap.set', who: { kind: 'store', name: null } });
    });

    it('keeps signing in apart from the changes', async () => {
      const t = await tenant();
      await f.engage.withEngageTenant(t.org, (c) => c.query(`SELECT engage.audit_append($1, $2, 'auth.signed_in', 'session', NULL, '{}'::jsonb)`, [t.org, `user:${t.userId}`]));
      expect((await records(t.admin)).records.map((r) => r.action)).not.toContain('auth.signed_in');
      const signins = await records(t.admin, '?kind=signins');
      expect(signins.records.map((r) => [r.action, r.who.kind])).toEqual([['auth.signed_in', 'you']]);
    });

    it('goes back page by page without a gap, and tells only once whether the list is whole', async () => {
      const t = await tenant();
      for (let i = 0; i < 7; i++) await change(t.admin, 10 + i);
      const all = (await records(t.admin, '?limit=100')).records.map((r) => r.seq);
      const first = await records(t.admin, '?limit=3');
      expect(first).toMatchObject({ more: true, first: { intact: true, agreement: null } });
      const seen = [...first.records];
      let page = first;
      while (page.more) { page = await records(t.admin, `?limit=3&beforeSeq=${seen[seen.length - 1]!.seq}`); expect(page.first).toBeUndefined(); seen.push(...page.records); }
      expect(seen.map((r) => r.seq)).toEqual(all);
      expect(all).toHaveLength(9); // seven changes, the shop itself, and the quiet hours the fixture takes away
    });

    it('says so when somebody changed the list behind its back, and when the agreement was noted', async () => {
      const t = await tenant();
      await change(t.admin, 11);
      await admin(`INSERT INTO engage.tenant_readiness (organization_id, channel, item, value, recorded_at) VALUES ($1, 'email', 'dpa_signed', 'yes', '2026-11-03T10:00:00Z')`, [t.org]);
      expect((await records(t.admin)).first).toEqual({ intact: true, agreement: '2026-11-03T10:00:00.000Z' });
      const client = await f.admin.connect();
      try {
        await client.query(`ALTER TABLE engage.audit_log DISABLE TRIGGER USER`);
        await client.query(`UPDATE engage.audit_log SET action = 'sending.turned_off' WHERE organization_id = $1 AND action = 'settings.changed'`, [t.org]);
        await client.query(`ALTER TABLE engage.audit_log ENABLE TRIGGER USER`);
      } finally { client.release(); }
      expect((await records(t.admin)).first!.intact).toBe(false);
    });

    it('is for the admins of this shop only, and takes no nonsense', async () => {
      const [t, other] = [await tenant(), await tenant()];
      const member = await person(t);
      await change(t.admin, 11);
      expect((await app.http('/settings/records', {})).status).toBe(401);
      expect((await app.http('/settings/records', { token: member.token })).status).toBe(403);
      expect((await records(other.admin)).records).toHaveLength(2);
      expect((await records(t.admin)).records).toHaveLength(3);
      for (const q of ['?limit=abc', '?beforeSeq=1;drop', '?kind=everything', '?beforeSeq=-4']) expect((await app.http(`/settings/records${q}`, { token: t.admin })).status, q).toBe(400);
    });
  });

  describe('the people', () => {
    it('everybody in the shop sees who works there; an admin gets the emails until somebody says otherwise', async () => {
      const [t, other] = [await tenant(), await tenant()];
      const member = await person(t);
      const nameless = await person(t, null, 'admin');
      const list = (await people(member.token)).people;
      expect(list.map((p) => [p.id, p.role, p.alerts, p.you])).toEqual([[t.userId, 'admin', true, false], [member.id, 'member', false, true], [nameless.id, 'admin', true, false]]);
      expect(list[2]).toMatchObject({ name: null, email: nameless.email });
      expect((await people(other.admin)).people.map((p) => p.id)).toEqual([other.userId]);
      expect((await app.http('/settings/people', {})).status).toBe(401);
    });

    it('an admin chooses for everybody, a member only for themselves', async () => {
      const t = await tenant();
      const [a, b] = [await person(t), await person(t)];
      const set = (tok: string, id: string, on: unknown) => put(tok, `/settings/people/${id}/alerts`, { on });
      expect(((await ok(set(t.admin, a.id, true))) as unknown as PeopleView).people.find((p) => p.id === a.id)!.alerts).toBe(true);
      await ok(set(a.token, a.id, false));
      expect((await set(a.token, b.id, true)).status).toBe(403);
      expect((await set(a.token, t.userId, false)).status).toBe(403);
      expect((await people(t.admin)).people.map((p) => p.alerts)).toEqual([true, false, false]);
      const log = (await records(t.admin)).records.filter((r) => r.action.startsWith('alerts.'));
      expect(log.map((r) => [r.action, r.about, r.who.kind])).toEqual([['alerts.turned_off', 'Mehmet Kaya', 'person'], ['alerts.turned_on', 'Mehmet Kaya', 'you']]);
    });

    it('choosing what is already so writes nothing; nonsense and people of other shops are refused', async () => {
      const [t, other] = [await tenant(), await tenant()];
      await ok(put(t.admin, `/settings/people/${t.userId}/alerts`, { on: true }));
      expect((await records(t.admin)).records.filter((r) => r.action.startsWith('alerts.'))).toEqual([]);
      expect((await put(t.admin, `/settings/people/${t.userId}/alerts`, { on: 'yes' })).status).toBe(400);
      for (const id of [other.userId, '00000000-0000-4000-8000-000000000000', 'x']) expect((await put(t.admin, `/settings/people/${id}/alerts`, { on: false })).status, id).toBe(404);
      expect((await people(other.admin)).people[0]!.alerts).toBe(true);
    });

    it('a choice goes with the person who leaves', async () => {
      const t = await tenant();
      const a = await person(t);
      await ok(put(t.admin, `/settings/people/${a.id}/alerts`, { on: true }));
      await admin(`DELETE FROM reimbursement_users WHERE id = $1`, [a.id]);
      expect((await admin(`SELECT 1 FROM engage.alert_choices WHERE organization_id = $1`, [t.org])).rowCount).toBe(0);
      expect((await records(t.admin)).records.find((r) => r.action === 'alerts.turned_on')).toMatchObject({ about: null });
    });

    it('promises emails only when they can leave', async () => {
      const t = await tenant();
      expect((await people(t.admin)).canWrite).toBe(false);
    });

    it('the names of the people can only be read with a shop, and only its own', async () => {
      const t = await tenant();
      const names = (sql: string) => f.engage.withEngageTenant(t.org, (c) => c.query(sql));
      expect((await names('SELECT user_id FROM engage.team_members()')).rows).toEqual([{ user_id: t.userId }]);
      await expect(names('SELECT 1 FROM public.reimbursement_users')).rejects.toThrow(/permission denied/);
      const none = await f.engage.withEngageScheduler((c) => c.query('SELECT (SELECT count(*)::int FROM engage.team_members()) AS n, engage.organization_name() AS name'));
      expect(none.rows).toEqual([{ n: 0, name: null }]);
    });
  });
});
