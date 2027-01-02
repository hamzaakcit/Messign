/**
 * Where answers go and who an email is from (LW-08, ADR-067; migration 185) on real Postgres and HTTP: who may set it, what is
 * refused, that every email carries it from then on, that the log does not keep it, and that a live campaign email waits for it.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageSenderDetails.integration.test.ts
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

const AS = { kind: 'company', name: 'Kitap Evi Yayıncılık A.Ş.', number: '0265017991000011', address: 'Bağdat Cad. No: 1, Kadıköy' };
const REPLY = 'merhaba@kitapevi.example';
const UNSUB = 'https://example.com/u/xyz789';

describe.skipIf(!adminUrl)('where answers go, and who an email is from (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let creds: typeof import('../../engage/credentials.js');
  let M: typeof import('../../engage/messaging/index.js');
  let P: typeof import('../../engage/profiles.js');
  let T: typeof import('../../engage/templates/templates.js');
  let C: typeof import('../../engage/campaigns/campaigns.js');
  let S: typeof import('../../engage/settings/senderDetails.js');
  let resolver: typeof import('../../engage/settings/senderDetails.js')['senderDetailsDeps']['resolver'];
  const logs: string[] = [];
  const spies: Array<{ mockRestore: () => void }> = [];
  const asked: string[] = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const sql = (org: string, text: string, params: unknown[] = []) => f.engage.withEngageTenant(org, (c) => c.query(text, params));
  const none = (code: string) => async (): Promise<never> => { throw Object.assign(new Error(code), { code }); };
  /** What DNS says about every domain. Without `mx` and `a` the domain does not exist. */
  const useDns = (o: { mx?: string[]; a?: string[]; fails?: boolean }): void => {
    const missing = none(o.fails ? 'ETIMEOUT' : 'ENOTFOUND');
    S.senderDetailsDeps.resolver = {
      resolveMx: async (n) => { asked.push(n); return o.mx ? o.mx.map((exchange) => ({ exchange })) : missing(); },
      resolve4: async () => o.a ?? missing(), resolve6: missing,
    };
  };

  interface Tn { org: string; userId: string; admin: string; member: string }
  const tenant = async (): Promise<Tn> => {
    const t = await f.provisionTenant(`Sender ${u()}`);
    const org = t.organization.id;
    const member = `member-${u()}`;
    await f.admin.query(`INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`, [org, member, `${member}@example.com`]);
    return { org, userId: t.admin.userId, admin: token(t.admin.authUserId, org), member: token(member, org) };
  };
  const reply = (t: Tn, replyTo: unknown, tok = t.admin) => app.http('/settings/reply', { method: 'PUT', token: tok, body: { replyTo } });
  const company = (t: Tn, c: unknown, tok = t.admin) => app.http('/settings/company', { method: 'PUT', token: tok, body: { company: c } });
  const issue = (r: { json: Record<string, unknown> }) => (r.json.issues as Array<{ path: string; message: string }>).map((i) => i.path);
  const account = async (t: Tn, mode: 'test' | 'live' = 'test'): Promise<string> => (await creds.createAccount(t.org, t.userId,
    { channel: 'email', provider: 'mock', mode, label: `a-${u()}`, config: {}, secrets: { webhook_secret: `whsec_${u()}` } })).id;
  const customer = async (t: Tn): Promise<string> => {
    const p = await P.upsertProfile(t.org, { externalId: `s-${u()}`, email: `${u()}@example.com`, attributes: { first_name: 'Ada' } });
    await P.recordConsent(t.org, p.id, { channel: 'email', status: 'granted', source: 'api', evidence: { test: 'lw08' } });
    return p.id;
  };
  const contentOf = async (t: Tn, id: string): Promise<Record<string, string>> => (await sql(t.org, 'SELECT content FROM engage.messages WHERE id = $1', [id])).rows[0].content;
  const template = async (t: Tn): Promise<string> => (await T.createTemplate(t.org, t.userId, {
    key: `k-${u()}`, name: 'Hello', subject: 'Merhaba {{first_name}}', html: '<html><head><title>İndirim</title><style>p{color:#333}</style></head><body><p>Merhaba {{first_name}}</p><a href="{{unsubscribe_url}}">x</a></body></html>', text: 'Merhaba {{first_name}}',
  })).template.id;

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    process.env.ENGAGE_PUBLIC_APP_URL = 'https://app.example.com';
    process.env.ENGAGE_PUBLIC_API_URL = 'https://api.example.com';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { logs.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); }));
    creds = await import('../../engage/credentials.js');
    M = await import('../../engage/messaging/index.js');
    P = await import('../../engage/profiles.js');
    T = await import('../../engage/templates/templates.js');
    C = await import('../../engage/campaigns/campaigns.js');
    S = await import('../../engage/settings/senderDetails.js');
    resolver = S.senderDetailsDeps.resolver;
    app = await startEngageApp();
  }, 90_000);
  beforeEach(() => { process.env.SEND_MODE = 'sandbox'; asked.length = 0; useDns({ mx: ['mx.kitapevi.example'] }); });
  afterEach(() => { S.senderDetailsDeps.resolver = resolver; delete process.env.SEND_MODE; });
  afterAll(async () => { spies.forEach((s) => s.mockRestore()); await app?.close(); await f?.teardown(); });

  describe('setting them', () => {
    it('an admin sets, changes and clears both; everybody in the shop sees them, nobody else', async () => {
      const [t, other] = [await tenant(), await tenant()];
      expect((await app.http('/settings/state', { token: t.member })).json.sender).toEqual({ replyTo: null, company: null });
      expect((await reply(t, ` ${REPLY} `)).json).toMatchObject({ replyTo: REPLY, company: null });
      expect((await company(t, { ...AS, name: '  Kitap  Evi Yayıncılık A.Ş. ', number: '0265-0179-9100-0011' })).json).toMatchObject({ replyTo: REPLY, company: AS });
      expect((await app.http('/settings/state', { token: t.member })).json.sender).toEqual({ replyTo: REPLY, company: AS });
      expect((await app.http('/settings/state', { token: other.admin })).json.sender).toEqual({ replyTo: null, company: null });
      expect((await company(t, { kind: 'trader', name: 'Ayşe Yılmaz', number: '123 456 78 90', address: '' })).json.company).toEqual({ kind: 'trader', name: 'Ayşe Yılmaz', number: '1234567890', address: null });
      expect((await company(t, null)).json).toMatchObject({ replyTo: REPLY, company: null });
      expect((await reply(t, '')).json.replyTo).toBeNull();
    });
    it('a member may not, and neither may somebody who is not signed in', async () => {
      const t = await tenant();
      expect((await reply(t, REPLY, t.member)).status).toBe(403);
      expect((await company(t, AS, t.member)).status).toBe(403);
      expect((await reply(t, REPLY, '')).status).toBe(401);
      expect((await app.http('/settings/state', { token: t.admin })).json.sender).toEqual({ replyTo: null, company: null });
    });
    it('refuses what is not an address, and a request that forgot to say one', async () => {
      const t = await tenant();
      await reply(t, REPLY);
      for (const v of ['hello', 'a@b', '@shop.example', 'a b@shop.example', 'a@shop.example, b@shop.example', 'a@shop.example\r\nBcc: x@y.example', '<a@shop.example>', 'a..b@shop.example', 'a@-shop.example', 5, undefined, { a: 1 }]) {
        const r = await reply(t, v);
        expect([r.status, issue(r)], String(v)).toEqual([400, ['replyTo']]);
      }
      expect((await app.http('/settings', { token: t.admin })).json.replyTo).toBe(REPLY);
    });
    it('refuses details that are not complete, and names each field', async () => {
      const t = await tenant();
      for (const [c, fields] of [
        [{ ...AS, number: '026501799100001' }, ['number']], [{ ...AS, number: '1234567890' }, ['number']], [{ ...AS, kind: 'trader' }, ['number']],
        [{ ...AS, name: 'A' }, ['name']], [{ ...AS, name: 'A <b>' }, ['name']], [{ ...AS, name: '{{x}} A.Ş.' }, ['name']], [{ ...AS, address: 'abc' }, ['address']],
        [{ ...AS, kind: 'club' }, ['kind']], [{}, ['kind', 'name', 'number']], [undefined, ['kind', 'name', 'number']], ['x', ['kind', 'name', 'number']],
      ] as Array<[unknown, string[]]>) {
        const r = await company(t, c);
        expect([r.status, issue(r)], JSON.stringify(c)).toEqual([400, fields]);
      }
    });
    it('the database refuses the same, whoever writes', async () => {
      const t = await tenant();
      const write = (set: string) => f.admin.query(`UPDATE engage.tenant_settings SET ${set} WHERE organization_id = $1`, [t.org]);
      for (const set of [`reply_to = 'hello'`, `reply_to = 'a@b.example, c@d.example'`, `company_name = 'Only a name'`, `company_kind = 'company', company_name = 'Ab', company_number = '123'`,
        `company_kind = 'company', company_name = 'Ab'`, `company_kind = 'club', company_name = 'Ab', company_number = '0265017991000011'`, `company_address = 'Somewhere'`,
        `company_kind = 'trader', company_name = 'A <b>', company_number = '1234567890'`]) {
        await expect(write(set), set).rejects.toThrow(/check constraint/);
      }
    });
  });

  describe('an address that cannot get email', () => {
    it('is refused only when DNS clearly says so', async () => {
      const t = await tenant();
      for (const dns of [{}, { mx: [''] }, { mx: ['.'] }]) {
        useDns(dns);
        const r = await reply(t, REPLY);
        expect([r.status, r.json.issues], JSON.stringify(dns)).toEqual([400, [{ path: 'replyTo', message: 'no_mailbox' }]]);
      }
      for (const dns of [{ a: ['192.0.2.1'] }, { fails: true }]) {
        useDns(dns);
        expect((await reply(t, `${u()}@kitapevi.example`)).status, JSON.stringify(dns)).toBe(200);
      }
    });
    it('is not asked about again when nothing changes, and a name with letters of its own is looked up as DNS knows it', async () => {
      const t = await tenant();
      await reply(t, 'merhaba@ÇİÇEK.example');
      expect(asked).toEqual(['xn--iek-0oab.example'].map(() => expect.stringMatching(/^xn--[a-z0-9-]+\.example$/)));
      const saved = (await app.http('/settings', { token: t.admin })).json.replyTo as string;
      useDns({});
      expect((await reply(t, saved)).status).toBe(200);
    });
  });

  it('the log says that they changed and who did it, never to what', async () => {
    const t = await tenant();
    logs.length = 0;
    await reply(t, REPLY);
    await company(t, { kind: 'trader', name: 'Ayşe Yılmaz', number: '10000000146', address: 'Ev adresi 5' });
    await company(t, { kind: 'trader', name: 'Ayşe Yılmaz', number: '10000000146', address: 'Ev adresi 5' }); // the same again is no change
    const rows = (await f.admin.query(`SELECT actor, action, details FROM engage.audit_log WHERE organization_id = $1 AND actor = $2 ORDER BY seq`, [t.org, `user:${t.userId}`])).rows;
    expect(rows).toEqual([
      { actor: `user:${t.userId}`, action: 'settings.changed', details: { reply_to: { changed: true } } },
      { actor: `user:${t.userId}`, action: 'settings.changed', details: { company: { changed: true } } },
    ]);
    expect(logs.join('\n')).toContain('"reply_to"');
    expect(logs.join('\n')).not.toMatch(/kitapevi|Yılmaz|10000000146|Ev adresi/);
    // The values that were kept before still are.
    await app.http('/settings/sender', { method: 'PUT', token: t.admin, body: { senderName: 'Kitap Evi' } });
    const last = (await f.admin.query(`SELECT details FROM engage.audit_log WHERE organization_id = $1 ORDER BY seq DESC LIMIT 1`, [t.org])).rows[0];
    expect(last.details).toEqual({ sender_name: { from: null, to: 'Kitap Evi' } });
  });

  describe('every email', () => {
    it('carries them, from a template or not, and the preview shows the same', async () => {
      const t = await tenant();
      const [a, p, tpl] = [await account(t), await customer(t), await template(t)];
      await reply(t, REPLY);
      await company(t, AS);
      const made = await T.createTemplatedMessage(t.org, { profileId: p, templateId: tpl, purpose: 'marketing', channelAccountId: a, idempotencyKey: `t-${u()}` });
      const c = await contentOf(t, made.message.id);
      expect(c.reply_to).toBe(REPLY);
      for (const part of [c.html!, c.text!]) { expect(part).toContain('Merhaba Ada'); expect(part).toContain('MERSİS No: 0265017991000011'); expect(part).toContain(REPLY); }
      const raw = await M.createMessage(t.org, { profileId: p, channel: 'email', purpose: 'transactional', channelAccountId: a, idempotencyKey: `r-${u()}`, content: { subject: 's', text: 'Your order is on its way' } });
      expect((await contentOf(t, raw.message.id)).text).toContain('MERSİS No: 0265017991000011');
      const shown = await T.previewTemplate(t.org, tpl, { attributes: { first_name: 'Ada' } });
      const bottom = (h: string) => h.slice(h.indexOf('<table role="presentation"'));
      expect(bottom(shown.html!)).toBe(bottom(c.html!));
      expect(shown.text).toBe(c.text);
    });
    it('a retry after the shop changed its details is still the same request', async () => {
      const t = await tenant();
      const [a, p] = [await account(t), await customer(t)];
      const ask = { profileId: p, channel: 'email' as const, purpose: 'transactional' as const, channelAccountId: a, idempotencyKey: `same-${u()}`, content: { subject: 's', text: 'Hi' } };
      const first = await M.createMessage(t.org, ask);
      await company(t, AS);
      const again = await M.createMessage(t.org, ask);
      expect([again.created, again.message.id]).toEqual([false, first.message.id]);
      expect((await contentOf(t, first.message.id)).text).toBe('Hi'); // what was made stays as it was made
    });
  });

  describe('a live campaign email', () => {
    const live = async () => {
      const t = await tenant();
      const a = await account(t, 'live');
      for (const category of ['marketing', 'transactional'] as const) await M.addRateCard(t.org, { channel: 'email', category, unitCostMinor: 1, currency: 'TRY' });
      await M.setBudgetCap(t.org, 'email', 1000, 'TRY');
      for (const item of ['dpa_signed', 'email_domain_authenticated']) await sql(t.org, `INSERT INTO engage.tenant_readiness (organization_id, channel, item, value) VALUES ($1, 'email', $2, 'yes')`, [t.org, item]);
      await sql(t.org, 'UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1', [t.org]);
      const make = async (purpose: 'marketing' | 'transactional') => (await M.createMessage(t.org, {
        profileId: await customer(t), channel: 'email', purpose, channelAccountId: a, idempotencyKey: `l-${u()}`,
        content: { subject: 's', html: `<p>Hi</p><a href="${UNSUB}">x</a>`, unsubscribe_url: UNSUB, unsubscribe_one_click_url: 'https://api.example.com/api/engage/unsubscribe/t' },
      })).message.id;
      const gate = async (purpose: 'marketing' | 'transactional') => M.evaluateGate(t.org, await make(purpose));
      const missing = async () => (await C.getSendReadiness(t.org, 'live', 'email')).problems.map((p) => p.code);
      return { t, gate, missing };
    };
    it('is refused until it says who sent it and how to reach them; what a customer waits for is not', async () => {
      process.env.SEND_MODE = 'live';
      const { t, gate, missing } = await live();
      const refused = { kind: 'deny', code: 'company_missing', reasons: [{ rule: 'sender', code: 'company_missing' }] };
      expect(await missing()).toEqual(['no_company', 'no_reply_address']);
      expect(await gate('marketing')).toMatchObject(refused);
      expect((await gate('transactional')).kind).toBe('allow');
      await company(t, AS);
      expect(await missing()).toEqual(['no_reply_address']);
      expect(await gate('marketing')).toMatchObject(refused);
      await reply(t, REPLY);
      expect(await missing()).toEqual([]);
      expect((await gate('marketing')).kind).toBe('allow');
    });
    it('turning sending on needs them too; a test shop does not', async () => {
      process.env.SEND_MODE = 'live';
      const { t } = await live();
      await sql(t.org, 'UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1', [t.org]);
      const r = await app.http('/settings/send-enabled', { method: 'PUT', token: t.admin, body: { enabled: true } });
      expect([r.status, (r.json.problems as Array<{ code: string }>).map((p) => p.code)]).toEqual([409, ['no_company', 'no_reply_address']]);
      expect((await C.getSendReadiness(t.org, 'sandbox', 'email')).problems.map((p) => p.code)).not.toContain('no_company');
      expect((await C.getSendReadiness(t.org, 'live', 'whatsapp')).problems.map((p) => p.code)).not.toContain('no_company');
    });
  });
});
