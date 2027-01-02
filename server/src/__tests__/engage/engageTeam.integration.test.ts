/**
 * Adding people to a shop, their role, and removing them (LW-10, migration 187), on real Postgres, the real sign-in routes and
 * HTTP: a link works once and only in its time, nobody gets into another shop or into Messign's own workspace, a shop always
 * keeps an admin, and a removed person is out with the same commit.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageTeam.integration.test.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { token } from './helpers/httpApp.js';
import type { StaffEmail } from '../../engage/ops/staffMail.js';
import type { PeopleView } from '../../engage/settings/people.js';
import type { RecordsView } from '../../engage/settings/records.js';
import type { InvitationLink } from '../../engage/settings/team.js';

const ensured = vi.hoisted(() => vi.fn());
vi.mock('../../db/ensureReimbursementUser.js', () => ({ ensureReimbursementUserForAuth: async (...a: unknown[]) => { ensured(...a); } }));

const PASSWORD = 'Sakura-2027!';

describe.skipIf(!adminUrl)('the team of a shop (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let server: Server;
  let base: string;
  let T: typeof import('../../engage/settings/team.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const admin = (text: string, params: unknown[] = []) => f.admin.query(text, params);
  const MAIL = `team-${u()}.example`;
  const address = (name = 'p') => `${name}-${u()}@${MAIL}`;

  interface Res { status: number; json: any; cookie: string | null }
  async function call(method: string, path: string, o: { token?: string; body?: unknown; cookie?: string } = {}): Promise<Res> {
    const r = await fetch(`${base}/api${path}`, {
      method, body: o.body === undefined ? undefined : JSON.stringify(o.body),
      headers: { 'content-type': 'application/json', 'user-agent': 'team-test', ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.cookie ? { cookie: `refreshToken=${o.cookie}` } : {}) },
    });
    const m = /refreshToken=([^;]+)/.exec(r.headers.get('set-cookie') ?? '');
    return { status: r.status, json: await r.json().catch(() => ({})), cookie: m ? decodeURIComponent(m[1]!) : null };
  }
  interface Shop { org: string; name: string; userId: string; token: string; email: string }
  const shop = async (): Promise<Shop> => {
    const name = `Team${u()}`;
    const t = await f.provisionTenant(name);
    return { org: t.organization.id, name, userId: t.admin.userId, token: token(t.admin.authUserId, t.organization.id), email: t.admin.email };
  };
  const invite = (s: { token: string }, email: string, role = 'member') => call('POST', '/engage/settings/people/invitations', { token: s.token, body: { email, role } });
  const link = async (s: { token: string }, email = address(), role = 'member'): Promise<InvitationLink> => {
    const r = await invite(s, email, role);
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    return r.json.link;
  };
  const look = (t: string) => call('POST', '/engage/join/look', { body: { token: t } });
  const join = (t: string, name = 'Mehmet Kaya', password = PASSWORD) => call('POST', '/engage/join', { body: { token: t, name, password } });
  const signIn = (email: string, password = PASSWORD) => call('POST', '/auth/login', { body: { email, password } });
  const people = async (s: { token: string }): Promise<PeopleView> => { const r = await call('GET', '/engage/settings/people', { token: s.token }); expect(r.status).toBe(200); return r.json; };
  const log = async (s: { token: string }): Promise<RecordsView['records']> => (await call('GET', '/engage/settings/records?limit=100', { token: s.token })).json.records;
  const role = (s: { token: string }, id: string, r: unknown, alerts?: unknown) => call('PUT', `/engage/settings/people/${id}`, { token: s.token, body: { role: r, ...(alerts === undefined ? {} : { alerts }) } });
  const remove = (s: { token: string }, id: string) => call('DELETE', `/engage/settings/people/${id}`, { token: s.token });

  interface Member { id: string; email: string; token: string; cookie: string }
  /** Invited, joined and signed in, all the way through the front door. */
  const member = async (s: Shop, r = 'member', name = 'Mehmet Kaya'): Promise<Member> => {
    const l = await link(s, address(), r);
    expect((await join(l.token, name)).status).toBe(201);
    const inn = await signIn(l.email);
    expect(inn.status, JSON.stringify(inn.json)).toBe(200);
    return { id: l.id, email: l.email, token: inn.json.data.accessToken, cookie: inn.cookie! };
  };

  beforeAll(async () => {
    process.env.PRODUCT_SURFACE = 'engage';
    process.env.ENGAGE_JOIN_RATE_LIMIT = '5000';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    T = await import('../../engage/settings/team.js');
    const { optionalJwt } = await import('../../middleware/authMiddleware.js');
    const { tenantGuard } = await import('../../middleware/tenantGuard.js');
    const { authRouter } = await import('../../routes/auth.js');
    const { engageRouter } = await import('../../engage/routes.js');
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api', optionalJwt, tenantGuard);
    app.use('/api/auth', authRouter);
    app.use('/api/engage', engageRouter);
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 90_000);
  afterAll(async () => {
    delete process.env.PRODUCT_SURFACE;
    delete process.env.ENGAGE_JOIN_RATE_LIMIT;
    spies.forEach((s) => s.mockRestore());
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    await f?.admin.query('DELETE FROM employee_auth WHERE email LIKE $1', [`%@${MAIL}`]).catch(() => undefined);
    await f?.teardown();
  });

  describe('joining with an invitation', () => {
    it('goes from the invitation to being signed in, with a name and a password of one\'s own', async () => {
      const s = await shop();
      const email = address('Selin');
      const l = await link(s, `  ${email.toUpperCase()} `);
      expect(l).toEqual({ id: expect.any(String), email: email.toLowerCase(), token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), expiresAt: expect.any(String), mailed: false });
      expect(Math.round((Date.parse(l.expiresAt) - Date.now()) / 3_600_000)).toBe(7 * 24);
      expect((await people(s)).invitations).toEqual([{ id: l.id, email: l.email, role: 'member', invitedAt: expect.any(String), expiresAt: l.expiresAt, over: false }]);

      expect((await look(l.token)).json).toEqual({ shop: s.name, email: l.email, role: 'member', invitedBy: `${s.name} Admin` });
      const joined = await join(l.token, '  Selin   Ak ');
      expect([joined.status, joined.json]).toEqual([201, { email: l.email }]);

      const inn = await signIn(l.email);
      expect([inn.status, inn.json.data.mustChangePassword, inn.json.data.user.name]).toEqual([200, false, 'Selin Ak']);
      expect((await call('GET', '/engage/me', { token: inn.json.data.accessToken })).json).toMatchObject({ organizationId: s.org, userId: l.id, role: 'employee' });
      const view = await people(s);
      expect(view.invitations).toEqual([]);
      expect(view.people.map((p) => [p.name, p.role, p.canSignIn, p.alerts, p.you])).toEqual([[`${s.name} Admin`, 'admin', true, true, true], ['Selin Ak', 'member', true, false, false]]);
      // Nothing but the engage API opens with this account (ADR-017).
      expect((await call('GET', '/users', { token: inn.json.data.accessToken })).status).toBe(403);
    });

    it('an admin is invited as an admin and may do what admins do', async () => {
      const s = await shop();
      const second = await member(s, 'admin');
      expect((await people(second)).manage).toBe(true);
      expect((await invite(second, address())).status).toBe(201);
    });

    it('a shop under the name its customers know shows that name', async () => {
      const s = await shop();
      await admin(`UPDATE engage.tenant_settings SET sender_name = 'Auréa Skin' WHERE organization_id = $1`, [s.org]);
      expect((await look((await link(s)).token)).json.shop).toBe('Auréa Skin');
    });

    it('works once, also for two clicks at the same moment', async () => {
      const l = await link(await shop());
      const both = await Promise.all([join(l.token, 'First Click'), join(l.token, 'Second Click')]);
      expect(both.map((r) => r.status).sort()).toEqual([201, 404]);
      expect((await admin('SELECT 1 FROM reimbursement_users WHERE email = $1', [l.email])).rowCount).toBe(1);
      expect((await admin('SELECT 1 FROM employee_auth WHERE email = $1', [l.email])).rowCount).toBe(1);
      expect((await look(l.token)).status).toBe(404);
    });

    it('one answer for a link that is used, too old, replaced, taken back or made up', async () => {
      const s = await shop();
      const [used, old, replaced, back] = [await link(s), await link(s), await link(s), await link(s)];
      await join(used.token);
      await admin(`UPDATE engage.invitations SET expires_at = now() - interval '1 second' WHERE id = $1`, [old.id]);
      const fresh = (await call('POST', `/engage/settings/people/invitations/${replaced.id}/again`, { token: s.token })).json.link as InvitationLink;
      expect(fresh.token).not.toBe(replaced.token);
      expect((await call('DELETE', `/engage/settings/people/invitations/${back.id}`, { token: s.token })).status).toBe(200);
      const answers = [];
      for (const t of [used.token, old.token, replaced.token, back.token, 'A'.repeat(43), 'short', `${fresh.token}x`, 7, null]) {
        for (const r of [await look(t as string), await join(t as string)]) answers.push([r.status, r.json]);
      }
      for (const a of answers) expect(a).toEqual([404, { error: 'This invitation is not valid any more', code: 'link_gone' }]);
      expect((await people(s)).invitations.map((i) => [i.id, i.over])).toEqual([[old.id, true], [replaced.id, false]]);
      // The one that was too old works again with a new link, and the new link of the other one works.
      const again = (await call('POST', `/engage/settings/people/invitations/${old.id}/again`, { token: s.token })).json.link as InvitationLink;
      expect((await join(again.token)).status).toBe(201);
      expect((await join(fresh.token)).status).toBe(201);
    });

    it('takes the shop, the address and the role from the invitation, whatever the caller says', async () => {
      const [s, other] = [await shop(), await shop()];
      const l = await link(s);
      const r = await call('POST', '/engage/join', { body: { token: l.token, name: 'Mehmet Kaya', password: PASSWORD, role: 'admin', email: other.email, organizationId: other.org } });
      expect([r.status, r.json]).toEqual([201, { email: l.email }]);
      expect((await people(s)).people.map((p) => [p.email, p.role])).toEqual([[s.email, 'admin'], [l.email, 'member']]);
      expect((await people(other)).people).toHaveLength(1);
    });

    it('the secret of the link is stored nowhere, and the hash cannot be read by the application', async () => {
      const s = await shop();
      const l = await link(s);
      const hash = createHash('sha256').update(l.token).digest('hex');
      const rows = (await admin(`SELECT to_jsonb(i)::text AS t FROM engage.invitations i WHERE organization_id = $1 UNION ALL SELECT to_jsonb(a)::text FROM engage.audit_log a WHERE organization_id = $1`, [s.org])).rows.map((r) => r.t as string);
      expect(rows.join()).toContain(hash);
      expect(rows.join()).not.toContain(l.token);
      await expect(f.engage.withEngageTenant(s.org, (c) => c.query('SELECT token_hash FROM engage.invitations'))).rejects.toThrow(/permission denied/);
      expect(JSON.stringify(await people(s))).not.toContain(hash);
      const logged = spies.flatMap((x) => (x as unknown as { mock: { calls: unknown[][] } }).mock.calls).map((c) => JSON.stringify(c)).join();
      expect(logged).not.toContain(l.token);
      expect(logged).not.toContain(l.email);
    });

    it('refuses a weak password and a name that carries a link, and the link still works afterwards', async () => {
      const l = await link(await shop());
      for (const p of ['', 'short1!', 'alllowercase1!', 'NoNumber!!', undefined]) {
        const r = await call('POST', '/engage/join', { body: { token: l.token, name: 'Mehmet Kaya', password: p } });
        expect([r.status, r.json.code], String(p)).toEqual([400, 'too_simple']);
      }
      for (const n of ['', 'A', '123', 'see www.example.com', 'https://example.com', 'a@b.example', '<b>Mehmet</b>', 'Meh\u0007met', 'x'.repeat(81), 5]) {
        const r = await call('POST', '/engage/join', { body: { token: l.token, name: n, password: PASSWORD } });
        expect([r.status, r.json.code], String(n)).toEqual([400, 'name_invalid']);
      }
      expect((await join(l.token, 'Ayşe Nur Çağlar-O’Neill', `  ${PASSWORD} `)).status).toBe(201);
      expect((await signIn(l.email)).status).toBe(200);
    });
  });

  describe('who can be invited', () => {
    it('says what is wrong with an address, and stores nothing then', async () => {
      const s = await shop();
      for (const e of ['', 'selin', 'selin@shop', 'a b@shop.example', 'a@b.example, c@d.example', '"x"@shop.example', `${'a'.repeat(250)}@b.example`, 5, undefined]) {
        const r = await call('POST', '/engage/settings/people/invitations', { token: s.token, body: { email: e, role: 'member' } });
        expect([r.status, r.json.code], String(e)).toEqual([400, 'email_invalid']);
      }
      for (const r of ['owner', '', undefined, 'Admin']) expect((await call('POST', '/engage/settings/people/invitations', { token: s.token, body: { email: address(), role: r } })).json.code).toBe('role_invalid');
      expect((await invite(s, 'Ceo@Messign.com')).json.code).toBe('email_of_messign');
      expect((await invite(s, s.email.toUpperCase())).json.code).toBe('here_already');
      const l = await link(s);
      expect([(await invite(s, l.email)).status, (await invite(s, l.email)).json.code]).toEqual([409, 'invited_already']);
      expect((await people(s)).invitations).toHaveLength(1);
    });

    it('one address is one account: not when it signs in somewhere else, also when that happens in the meantime', async () => {
      const [a, b] = [await shop(), await shop()];
      expect((await invite(a, b.email)).json).toEqual({ error: 'This address has a Messign account already', code: 'has_account' });
      const email = address();
      const [la, lb] = [await link(a, email), await link(b, email)];
      const both = await Promise.all([join(la.token), join(lb.token)]);
      expect(both.map((r) => [r.status, r.json.code])).toEqual(expect.arrayContaining([[201, undefined], [409, 'has_account']]));
      expect((await admin('SELECT 1 FROM employee_auth WHERE email = $1', [email])).rowCount).toBe(1);
    });

    it('no more than fifty open ones, and thirty an hour', async () => {
      const s = await shop();
      await admin(`INSERT INTO engage.invitations (organization_id, email, role, token_hash, invited_by, expires_at)
                   SELECT $1::uuid, 'x' || g || '@${MAIL}', 'member', encode(sha256(($1::uuid::text || g)::bytea), 'hex'), $2::uuid, now() + interval '1 day' FROM generate_series(1, 50) g`, [s.org, s.userId]);
      expect((await invite(s, address())).json.code).toBe('too_many');
      const id = (await people(s)).invitations[0]!.id;
      const codes: number[] = [];
      for (let i = 0; i < 31; i++) codes.push((await call('POST', `/engage/settings/people/invitations/${id}/again`, { token: s.token })).status);
      expect([codes.filter((c) => c === 200).length, codes[codes.length - 1]]).toEqual([29, 429]); // one of the thirty was the refused one above
      expect((await call('GET', '/engage/settings/people', { token: s.token })).status).toBe(200);
    });

    it('a member sees who works here, but no invitation, and changes nobody', async () => {
      const s = await shop();
      const m = await member(s);
      const l = await link(s);
      const view = await people(m);
      expect([view.people.length, view.invitations, view.manage]).toEqual([2, [], false]);
      for (const r of [await invite(m, address()), await call('POST', `/engage/settings/people/invitations/${l.id}/again`, { token: m.token }),
        await call('DELETE', `/engage/settings/people/invitations/${l.id}`, { token: m.token }), await role(m, m.id, 'admin'), await remove(m, s.userId)]) expect(r.status).toBe(403);
      expect((await people(s)).invitations).toHaveLength(1);
      expect((await people(s)).people.map((p) => p.role)).toEqual(['admin', 'member']);
    });

    it('nobody gets into Messign\'s own workspace from here, not even by the database', async () => {
      const org = (await admin(`INSERT INTO organizations (name, slug, product) VALUES ('Own workspace', $1, 'all') RETURNING id`, [`own-${u()}`])).rows[0].id as string;
      try {
        await admin('INSERT INTO engage.tenant_settings (organization_id) VALUES ($1)', [org]);
        const add = async (r: string) => {
          const auth = `own-${u()}`;
          const id = (await admin(`INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Own Person', $4, 'active') RETURNING id`, [org, auth, address(), r])).rows[0].id as string;
          return { id, token: token(auth, org) };
        };
        const [boss, other] = [await add('admin'), await add('employee')];
        expect((await people(boss)).manage).toBe(false);
        for (const r of [await invite(boss, address()), await role(boss, other.id, 'admin'), await remove(boss, other.id)]) expect([r.status, r.json.code]).toEqual([409, 'not_managed_here']);
        await f.engage.withEngageTenant(org, async (c) => {
          expect((await c.query('SELECT engage.set_person_role($1, $2, $3) AS r', [boss.id, other.id, 'admin'])).rows[0].r).toBe('not_managed_here');
          expect((await c.query('SELECT engage.remove_person($1, $2) AS r', [boss.id, other.id])).rows[0].r).toBe('not_managed_here');
        });
        // An invitation that got into the table some other way opens nothing either.
        const secret = 'B'.repeat(43);
        await admin(`INSERT INTO engage.invitations (organization_id, email, role, token_hash, invited_by, expires_at) VALUES ($1, $2, 'admin', $3, $4, now() + interval '1 day')`,
          [org, address(), createHash('sha256').update(secret).digest('hex'), boss.id]);
        expect([(await look(secret)).status, (await join(secret)).status]).toEqual([404, 404]);
      } finally { await admin('DELETE FROM organizations WHERE id = $1', [org]); }
    });
  });

  describe('the role', () => {
    it('makes somebody an admin and a member again, at once and with who did it', async () => {
      const s = await shop();
      const m = await member(s);
      const r = await role(s, m.id, 'admin');
      expect([r.status, r.json.people.find((p: { id: string }) => p.id === m.id).role]).toEqual([200, 'admin']);
      expect((await invite(m, address())).status).toBe(201); // with the session from before
      await role(s, m.id, 'admin'); // it is so already: nothing for the log
      expect((await role(s, m.id, 'member')).status).toBe(200);
      expect((await invite(m, address())).status).toBe(403);
      expect((await log(s)).filter((x) => x.action === 'team.role_changed').map((x) => [x.who.kind, x.about, x.details])).toEqual([['you', 'Mehmet Kaya', { role: 'member' }], ['you', 'Mehmet Kaya', { role: 'admin' }]]);
    });

    it('somebody is always an admin, also when two give it up at the same moment', async () => {
      const s = await shop();
      const alone = await role(s, s.userId, 'member');
      expect([alone.status, alone.json.code]).toEqual([409, 'last_admin']);
      const second = await member(s, 'admin');
      const both = await Promise.all([role(s, s.userId, 'member'), role(second, second.id, 'member')]);
      expect(both.map((r) => [r.status, r.json.code])).toEqual(expect.arrayContaining([[200, undefined], [409, 'last_admin']]));
      expect((await admin(`SELECT count(*)::int AS n FROM reimbursement_users WHERE organization_id = $1 AND role = 'admin'`, [s.org])).rows[0].n).toBe(1);
    });

    it('an admin without an account does not count as the one who is left', async () => {
      const s = await shop();
      await admin(`INSERT INTO reimbursement_users (organization_id, tenant_id, email, full_name, role, status) VALUES ($1, $1, $2, 'No Account', 'admin', 'active')`, [s.org, address()]);
      expect((await role(s, s.userId, 'member')).json.code).toBe('last_admin');
    });

    it('whoever gives up their own role gets the answer of a member', async () => {
      const s = await shop();
      await member(s, 'admin');
      await link(s);
      const r = await role(s, s.userId, 'member');
      expect([r.status, r.json.manage, r.json.invitations]).toEqual([200, false, []]);
    });

    it('the role and who hears are saved together or not at all', async () => {
      const s = await shop();
      const m = await member(s);
      // An admin hears when something breaks unless somebody says no, so this no has to be written down.
      const r = await role(s, m.id, 'admin', false);
      expect(r.json.people.find((p: { id: string }) => p.id === m.id)).toMatchObject({ role: 'admin', alerts: false });
      expect((await role(s, m.id, 'member', 'yes')).status).toBe(400);
      expect((await people(s)).people.find((p) => p.id === m.id)!.role).toBe('admin');
    });
  });

  describe('removing somebody', () => {
    it('ends their account and every session with the same commit, and keeps their name for the log', async () => {
      const s = await shop();
      const m = await member(s);
      expect((await call('PUT', `/engage/settings/people/${m.id}/alerts`, { token: m.token, body: { on: true } })).status).toBe(200);
      const r = await remove(s, m.id);
      expect([r.status, r.json.people.map((p: { id: string }) => p.id)]).toEqual([200, [s.userId]]);
      expect((await call('GET', '/engage/settings/people', { token: m.token })).status).toBe(401); // the session from before
      expect((await call('POST', '/auth/refresh', { body: {}, cookie: m.cookie })).status).toBe(401);
      expect((await signIn(m.email)).status).toBe(401);
      for (const [table, column, value] of [['reimbursement_users', 'email', m.email], ['employee_auth', 'email', m.email], ['engage.alert_choices', 'user_id', m.id]] as const) {
        expect((await admin(`SELECT 1 FROM ${table} WHERE ${column} = $1`, [value])).rowCount, table).toBe(0);
      }
      expect((await admin('SELECT full_name FROM engage.former_people WHERE organization_id = $1', [s.org])).rows).toEqual([{ full_name: 'Mehmet Kaya' }]);
      const entries = await log(s);
      expect(entries.slice(0, 4).map((x) => [x.action, x.who.kind, x.who.name, x.about])).toEqual([
        ['team.removed', 'you', null, 'Mehmet Kaya'], ['alerts.turned_on', 'gone', 'Mehmet Kaya', 'Mehmet Kaya'],
        ['team.joined', 'gone', 'Mehmet Kaya', 'Mehmet Kaya'], ['team.invited', 'you', null, 'Mehmet Kaya'],
      ]);
      expect((await admin('SELECT ok FROM engage.verify_audit_chain($1)', [s.org])).rows[0].ok).toBe(true);
    });

    it('the address can be invited again, here and in another shop', async () => {
      const [a, b] = [await shop(), await shop()];
      const m = await member(a);
      await remove(a, m.id);
      expect((await join((await link(b, m.email)).token, 'Mehmet K.')).status).toBe(201);
      expect((await signIn(m.email)).json.data.user.name).toBe('Mehmet K.');
      expect((await invite(a, m.email)).json.code).toBe('has_account');
    });

    it('nobody removes themselves, and two admins who remove each other leave one', async () => {
      const s = await shop();
      const self = await remove(s, s.userId);
      expect([self.status, self.json.code]).toEqual([409, 'yourself']);
      const second = await member(s, 'admin');
      const both = await Promise.all([remove(s, second.id), remove(second, s.userId)]);
      expect(both.filter((r) => r.status === 200)).toHaveLength(1);
      expect((await admin('SELECT role FROM reimbursement_users WHERE organization_id = $1', [s.org])).rows).toEqual([{ role: 'admin' }]);
    });

    it('takes back what they had invited, so nobody keeps a way in', async () => {
      const s = await shop();
      const second = await member(s, 'admin');
      const theirs = await link(second);
      const mine = await link(s);
      await remove(s, second.id);
      expect([(await look(theirs.token)).status, (await look(mine.token)).status]).toEqual([404, 200]);
      expect((await log(s)).slice(0, 2).map((x) => x.action)).toEqual(['team.invitation_taken_back', 'team.removed']);
    });

    it('an invitation made while they are being removed does not stay behind', async () => {
      const s = await shop();
      const second = await member(s, 'admin');
      const removing = await f.engage.getEngagePool().connect();
      try {
        await removing.query('BEGIN');
        await removing.query(`SELECT set_config('app.current_tenant', $1, true)`, [s.org]);
        await removing.query('SELECT engage.remove_person($1, $2)', [s.userId, second.id]);
        // The request is let in, because the removal is not committed yet; then it waits for it.
        const asked = invite(second, address());
        await new Promise((r) => setTimeout(r, 400));
        await removing.query('COMMIT');
        expect((await asked).status).toBe(403);
      } finally { removing.release(); }
      expect((await people(s)).invitations).toEqual([]);
    });

    it('somebody joining at the moment their inviter is removed blocks nobody', async () => {
      const s = await shop();
      const second = await member(s, 'admin');
      const l = await link(second);
      const joining = await f.admin.connect();
      try {
        // What joining does, in its order: it holds the invitation, and writes to the log at the end.
        await joining.query('BEGIN');
        await joining.query('SELECT 1 FROM engage.invitations WHERE id = $1 FOR UPDATE', [l.id]);
        const removing = remove(s, second.id);
        await new Promise((r) => setTimeout(r, 400));
        await joining.query(`SELECT set_config('app.current_tenant', $1, true)`, [s.org]);
        await joining.query(`SELECT engage.audit_append($1, $2, 'team.joined', 'user', $3, '{}'::jsonb)`, [s.org, `user:${l.id}`, l.id]);
        await joining.query('COMMIT');
        expect((await removing).status).toBe(200);
      } finally { joining.release(); }
    });

    it('what they made stays', async () => {
      const s = await shop();
      const second = await member(s, 'admin');
      expect((await call('PUT', '/engage/settings/budget-caps/email', { token: second.token, body: { monthlyCapMinor: 100_000, currency: 'TRY' } })).status).toBe(200);
      await remove(s, second.id);
      expect((await call('GET', '/engage/settings', { token: s.token })).json.budgetCaps).toEqual([expect.objectContaining({ monthlyCapMinor: 100_000 })]);
    });

    it('a sign-in of a shop\'s account writes nobody into the default organization', async () => {
      const s = await shop();
      const m = await member(s);
      expect(ensured.mock.calls.flat()).not.toContain(m.email);
    });
  });

  it('another shop finds nobody here: not to change, not to remove, not to see', async () => {
    const [a, b] = [await shop(), await shop()];
    const m = await member(a);
    const l = await link(a);
    for (const r of [await role(b, m.id, 'admin'), await remove(b, m.id), await role(b, randomUUID(), 'admin'), await remove(b, 'not-an-id'),
      await call('POST', `/engage/settings/people/invitations/${l.id}/again`, { token: b.token }), await call('DELETE', `/engage/settings/people/invitations/${l.id}`, { token: b.token })]) {
      expect([r.status, r.json.code]).toEqual([404, 'nobody']);
    }
    expect((await people(b)).invitations).toEqual([]);
    expect((await look(l.token)).status).toBe(200);
    expect((await people(a)).people.map((p) => p.role)).toEqual(['admin', 'member']);
    expect((await admin('SELECT count(*)::int AS n FROM engage.former_people WHERE organization_id = ANY($1)', [[a.org, b.org]])).rows[0].n).toBe(0);
    // And without a shop in the session there is nobody at all.
    await f.engage.withEngageScheduler(async (c) => {
      expect((await c.query('SELECT engage.remove_person($1, $2) AS r', [a.userId, m.id])).rows[0].r).toBe('not_managed_here');
      expect((await c.query('SELECT id FROM engage.invitations')).rowCount).toBe(0);
    });
    await expect(f.engage.withEngageTenant(a.org, (c) => c.query('SELECT engage.team_refusal($1, $2, false)', [a.userId, m.id]))).rejects.toThrow(/permission denied/);
    await expect(f.engage.withEngageTenant(a.org, (c) => c.query('UPDATE engage.invitations SET role = $1', ['admin']))).rejects.toThrow(/permission denied/);
  });

  it('the database asks for itself whether whoever does it is an admin of this shop', async () => {
    const [a, b] = [await shop(), await shop()];
    const m = await member(a);
    await f.engage.withEngageTenant(a.org, async (c) => {
      for (const by of [m.id, b.userId]) {
        expect((await c.query('SELECT engage.set_person_role($1, $2, $3) AS r', [by, m.id, 'admin'])).rows[0].r).toBe('not_admin');
        expect((await c.query('SELECT engage.remove_person($1, $2) AS r', [by, a.userId])).rows[0].r).toBe('not_admin');
      }
    });
  });

  it('the log says it in order, with the address while somebody has not joined, and no address is in the log itself', async () => {
    const s = await shop();
    const l = await link(s, undefined, 'admin');
    await call('POST', `/engage/settings/people/invitations/${l.id}/again`, { token: s.token });
    expect((await log(s)).slice(0, 2).map((x) => [x.action, x.about, x.details])).toEqual([['team.invited_again', l.email, {}], ['team.invited', l.email, { role: 'admin' }]]);
    await call('DELETE', `/engage/settings/people/invitations/${l.id}`, { token: s.token });
    expect((await log(s)).slice(0, 2).map((x) => [x.action, x.about, x.who.kind])).toEqual([['team.invitation_taken_back', null, 'you'], ['team.invited_again', null, 'you']]);
    expect((await admin('SELECT string_agg(to_jsonb(l)::text, $2) AS t FROM engage.audit_log l WHERE organization_id = $1', [s.org, ' '])).rows[0].t).not.toContain('@');
  });

  describe('the email with the link', () => {
    const as = async (s: Shop) => ({ organizationId: s.org, userId: s.userId, authUserId: 'x', role: 'admin', orgSlug: 'x', product: 'engage' });
    it('goes to the person who is invited, with who asks and the same link', async () => {
      const s = await shop();
      const got: Array<{ to: string; email: StaffEmail; key: string }> = [];
      const deps = { mail: async (to: string, email: StaffEmail, key: string) => { got.push({ to, email, key }); return true; }, origin: 'https://www.messign.com' };
      const l = await T.invite(await as(s), { email: address(), role: 'member' }, deps);
      const again = await T.inviteAgain(await as(s), l.id, deps);
      expect([l.mailed, again.mailed, got.map((g) => g.to)]).toEqual([true, true, [l.email, l.email]]);
      expect(got[0]!.email.subject).toBe(`${s.name} Admin invites you to ${s.name} on Messign`);
      expect(got[0]!.email.text).toContain(`https://www.messign.com/join#${l.token}`);
      expect(got[1]!.email.html).toContain(`https://www.messign.com/join#${again.token}`);
      expect(got[0]!.key).not.toBe(got[1]!.key); // the provider would drop the second one as the same email
      expect(got.map((g) => g.key).join()).not.toContain(l.token);
    });
    it('an email that does not leave is said, and the invitation stays good', async () => {
      const s = await shop();
      const l = await T.invite(await as(s), { email: address(), role: 'member' }, { mail: async () => false, origin: 'https://www.messign.com' });
      expect(l.mailed).toBe(false);
      expect((await look(l.token)).status).toBe(200);
    });
  });

  it('forgets an address a month after its invitation ended, and a name two years after somebody left', async () => {
    const s = await shop();
    const [old, recent] = [await link(s), await link(s)];
    await admin(`UPDATE engage.invitations SET expires_at = now() - CASE WHEN id = $1 THEN interval '31 days' ELSE interval '29 days' END WHERE id = ANY($2)`, [old.id, [old.id, recent.id]]);
    for (const [name, at] of [['Long Gone', '731 days'], ['Just Left', '700 days']]) await admin(`INSERT INTO engage.former_people (organization_id, user_id, full_name, removed_at) VALUES ($1, gen_random_uuid(), $2, now() - $3::interval)`, [s.org, name, at]);
    const { runEngageCleanup } = await import('../../engage/cleanup.js');
    expect((await runEngageCleanup()).team).toBeGreaterThanOrEqual(2);
    expect((await people(s)).invitations.map((i) => i.id)).toEqual([recent.id]);
    expect((await admin('SELECT full_name FROM engage.former_people WHERE organization_id = $1', [s.org])).rows).toEqual([{ full_name: 'Just Left' }]);
  });
});
