/**
 * What the first line of Settings says (LW-06): do emails go out, who stopped them, what waits, and how the four connections
 * are doing. Real Postgres and HTTP. Also ADR-065: a live email waits while the records of the shop's address are gone, instead
 * of being refused, and that waiting does not raise a second alert.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageState.integration.test.ts
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { DEFAULT_THRESHOLDS } from '../../engage/ops/thresholds.js';
import type { StateView } from '../../engage/settings/state.js';

const DAY = 24 * 3600_000;
const GOOD: Record<string, string[][]> = { 'shop.example': [['v=spf1 include:mail.example ~all']], '_dmarc.shop.example': [['v=DMARC1; p=none']] };

describe.skipIf(!adminUrl)('the state of a shop (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let creds: typeof import('../../engage/credentials.js');
  let D: typeof import('../../engage/settings/emailDomain.js');
  let S: typeof import('../../engage/settings/state.js');
  let M: typeof import('../../engage/messaging/index.js');
  let P: typeof import('../../engage/profiles.js');
  let resolver: typeof import('../../engage/settings/emailDomain.js')['emailDomainDeps']['resolver'];
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const admin = (text: string, params: unknown[] = []) => f.admin.query(text, params);
  const useDns = (txt: Record<string, string[][]>, cname = true): void => {
    const none = Object.assign(new Error('ENODATA'), { code: 'ENODATA' });
    D.emailDomainDeps.resolver = {
      resolveTxt: async (n: string) => { const v = txt[n]; if (!v) throw none; return v; },
      resolveCname: async (n: string) => { if (!cname || n !== 's1._domainkey.shop.example') throw none; return ['s1.mail.example']; },
    };
  };

  interface Tn { org: string; userId: string; admin: string; member: string }
  const tenant = async (): Promise<Tn> => {
    const t = await f.provisionTenant(`State ${u()}`);
    const org = t.organization.id;
    const member = `member-${u()}`;
    await admin(`INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`, [org, member, `${member}@example.com`]);
    return { org, userId: t.admin.userId, admin: token(t.admin.authUserId, org), member: token(member, org) };
  };
  const account = async (t: Tn, channel: 'email' | 'iys' | 'whatsapp' = 'email', mode: 'test' | 'live' = 'test'): Promise<string> => (await creds.createAccount(t.org, t.userId,
    channel === 'email' ? { channel, provider: 'mock', mode, label: `a-${u()}`, config: { from_address: 'news@shop.example' }, secrets: { webhook_secret: `whsec_${u()}` } }
      : channel === 'iys' ? { channel, provider: 'mock', mode, label: 'iys', config: { iys_code: 100001, brand_code: 100001 }, secrets: { username: 'mock-user', password: 'mock-password' } }
        : { channel, provider: 'mock', mode, label: 'wa', config: { phone_number_id: '1234567890' }, secrets: { access_token: 'tok-secret', app_secret: 'app-secret', verify_token: 'verify-secret' } })).id;
  const state = async (t: Tn, now?: Date): Promise<StateView> => S.getState(t.org, t.userId, now);
  const read = async (tok: string): Promise<StateView> => {
    const r = await app.http('/settings/state', { token: tok });
    expect(r.status).toBe(200);
    return r.json as unknown as StateView;
  };
  const priced = async (t: Tn): Promise<void> => {
    for (const category of ['marketing', 'transactional'] as const) await M.addRateCard(t.org, { channel: 'email', category, unitCostMinor: 1, currency: 'TRY' });
    await M.setBudgetCap(t.org, 'email', 1_000_000, 'TRY');
  };
  const customer = async (t: Tn): Promise<string> => {
    const p = await P.upsertProfile(t.org, { externalId: `s-${u()}`, email: `${u()}@example.com` });
    await P.recordConsent(t.org, p.id, { channel: 'email', status: 'granted', source: 'api', evidence: { test: 'lw06' } });
    return p.id;
  };
  const message = async (t: Tn, accountId: string, profileId: string): Promise<string> => (await M.createMessage(t.org, {
    profileId, channel: 'email', purpose: 'transactional', channelAccountId: accountId, idempotencyKey: `k-${u()}`,
    content: { subject: 'Hello', html: '<p>Hi</p><a href="https://example.com/u/x">unsubscribe</a>', unsubscribe_url: 'https://example.com/u/x', unsubscribe_one_click_url: 'https://api.example.com/api/engage/unsubscribe/t' },
  })).message.id;
  const setSending = (t: Tn, enabled: boolean) => app.http('/settings/send-enabled', { method: 'PUT', token: t.admin, body: { enabled } });

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    process.env.ENGAGE_PUBLIC_APP_URL = 'https://app.example.com';
    process.env.ENGAGE_PUBLIC_API_URL = 'https://api.example.com';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    creds = await import('../../engage/credentials.js');
    D = await import('../../engage/settings/emailDomain.js');
    S = await import('../../engage/settings/state.js');
    M = await import('../../engage/messaging/index.js');
    P = await import('../../engage/profiles.js');
    resolver = D.emailDomainDeps.resolver;
    app = await startEngageApp();
  }, 90_000);
  beforeEach(() => { process.env.SEND_MODE = 'sandbox'; process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production'; });
  afterEach(() => { D.emailDomainDeps.resolver = resolver; delete process.env.SEND_MODE; delete process.env.ENGAGE_WEBSITE_ENVIRONMENT; });
  afterAll(async () => { spies.forEach((s) => s.mockRestore()); await app?.close(); await f?.teardown(); });

  describe('who may read it', () => {
    it('everybody in the shop, nobody else, and only their own shop', async () => {
      const [a, b] = [await tenant(), await tenant()];
      await account(a);
      expect((await app.http('/settings/state', {})).status).toBe(401);
      expect((await read(a.member)).connections.email).toMatchObject({ state: 'wait', domain: 'shop.example', from: 'news@shop.example' });
      expect((await read(a.admin)).connections.email.domain).toBe('shop.example');
      expect((await read(b.admin)).connections.email).toEqual({ state: 'none', domain: null, from: null, senderName: null, reason: 'no_account', checkedAt: null, records: null });
    });
    it('holds no key and no person', async () => {
      const t = await tenant();
      for (const c of ['email', 'iys', 'whatsapp'] as const) await account(t, c);
      const p = await customer(t);
      await message(t, (await creds.listAccounts(t.org)).find((x) => x.channel === 'email')!.id, p);
      const text = JSON.stringify(await read(t.member));
      expect(text).not.toMatch(/whsec_|tok-secret|app-secret|verify-secret|mock-user|mock-password|@example\.com/);
      expect(text).not.toContain(p);
      expect(JSON.parse(text)).toMatchObject({ whatsapp: true });
    });
    it('a new shop has nothing connected, nothing waiting and has never sent', async () => {
      expect(await read((await tenant()).admin)).toMatchObject({
        sending: 'never', stopped: null, sendMode: 'sandbox', waiting: { email: 0, other: 0 }, whatsapp: false,
        connections: { website: { state: 'none', sites: [] }, store: { state: 'none', reason: null, lastOrderAt: null, lastCartAt: null }, email: { state: 'none' }, iys: { state: 'none', data: null } },
      });
    });
  });

  describe('the rules (LW-07)', () => {
    const put = (t: Tn, path: string, body: unknown) => app.http(path, { method: 'PUT', token: t.admin, body });

    it('a new shop: no limit and no price yet, quiet from 21:00 to 09:00, three a week, read by everybody', async () => {
      const p = await f.provisionTenant(`Rules ${u()}`, { asNew: true });
      const r = await read(token(p.admin.authUserId, p.organization.id));
      expect(r.rules).toMatchObject({ limit: null, price: null, quiet: { start: '21:00', end: '09:00' }, often: { max: 3, windowHours: 168 }, timezone: 'Europe/Istanbul' });
      const t = await tenant();
      await priced(t);
      expect((await read(t.member)).rules).toEqual((await read(t.admin)).rules);
    });

    it('quiet follows the clock of the shop, across midnight', async () => {
      const t = await tenant();
      expect((await put(t, '/settings/gate', { timezone: 'Europe/Istanbul', quietHours: { start: '22:30', end: '08:00' }, frequencyCap: { max: 2, windowHours: 168 } })).status).toBe(200);
      for (const [at, now] of [['2027-03-10T19:29:00Z', false], ['2027-03-10T19:30:00Z', true], ['2027-03-11T04:59:00Z', true], ['2027-03-11T05:00:00Z', false]] as const) {
        expect((await state(t, new Date(at))).rules, at).toMatchObject({ quiet: { start: '22:30', end: '08:00', now }, often: { max: 2, windowHours: 168 } });
      }
      expect((await put(t, '/settings/gate', { timezone: 'Europe/Istanbul', quietHours: null, frequencyCap: { max: 2, windowHours: 168 } })).status).toBe(200);
      expect((await read(t.admin)).rules.quiet).toBeNull();
    });

    it('what is used counts from the first of the month in the shop\'s time zone, and the limit is reached when the gate says so', async () => {
      const t = await tenant();
      const a = await account(t);
      await admin(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [t.org]);
      await M.addRateCard(t.org, { channel: 'email', category: 'transactional', unitCostMinor: 40, currency: 'TRY' });
      await M.addRateCard(t.org, { channel: 'email', category: 'marketing', unitCostMinor: 40, currency: 'TRY' });
      await M.setBudgetCap(t.org, 'email', 100, 'TRY');
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const p = await customer(t);
        const email = (await admin(`SELECT value_normalized AS v FROM engage.identifiers WHERE profile_id = $1 AND type = 'email'`, [p])).rows[0].v as string;
        await M.addAllowlistEntry(t.org, 'email', email);
        ids.push(await message(t, a, p));
      }
      const now = new Date(Date.now() + 3 * 3600_000); // the month in Istanbul
      expect((await state(t)).rules.limit).toMatchObject({ capMinor: 100, spentMinor: 0, currency: 'TRY', reached: false });
      expect(await M.evaluateGate(t.org, ids[0]!)).toMatchObject({ kind: 'allow' });
      expect((await state(t)).rules.limit).toMatchObject({ spentMinor: 40, reached: false });
      expect(await M.evaluateGate(t.org, ids[1]!)).toMatchObject({ kind: 'allow' });
      expect((await state(t)).rules).toMatchObject({ limit: { spentMinor: 80, reached: true }, price: { unitMinor: 40, currency: 'TRY' } });
      expect(await M.evaluateGate(t.org, ids[2]!)).toMatchObject({ kind: 'deny', code: 'budget_exceeded' });
      // Next month it starts again.
      const [y, m] = [now.getUTCFullYear(), now.getUTCMonth()];
      const later = (await state(t, new Date(Date.UTC(y, m + 1, 15)))).rules.limit!;
      expect(later).toMatchObject({ spentMinor: 0, reached: false });
      const after = new Date(Date.UTC(y, m + 2, 1));
      expect(later.renewsOn).toBe(`${after.getUTCFullYear()}-${String(after.getUTCMonth() + 1).padStart(2, '0')}-01`);
      // 22:30 UTC on the last of January is already February in Istanbul.
      expect((await state(t, new Date('2027-01-31T20:30:00Z'))).rules.limit!.renewsOn).toBe('2027-02-01');
      expect((await state(t, new Date('2027-01-31T22:30:00Z'))).rules.limit!.renewsOn).toBe('2027-03-01');
    });

    it('the price is the one in effect; one that starts later does not count yet', async () => {
      const t = await tenant();
      await account(t);
      await M.addRateCard(t.org, { channel: 'email', category: 'marketing', unitCostMinor: 4, currency: 'TRY' });
      await admin(`INSERT INTO engage.rate_cards (organization_id, channel, category, unit_cost_minor, currency, effective_from) VALUES ($1, 'email', 'marketing', 900, 'TRY', now() + interval '3 days')`, [t.org]);
      expect((await read(t.admin)).rules.price).toEqual({ unitMinor: 4, currency: 'TRY' });
      expect((await state(t, new Date(Date.now() + 4 * DAY))).rules.price).toEqual({ unitMinor: 900, currency: 'TRY' });
    });
  });

  describe('sending', () => {
    it('is told apart: never on, on, stopped by you, by another admin, by Messign', async () => {
      const t = await tenant();
      await account(t);
      await priced(t);
      expect(await read(t.admin)).toMatchObject({ sending: 'never', stopped: null });
      expect((await setSending(t, true)).status).toBe(200);
      expect(await read(t.admin)).toMatchObject({ sending: 'on', stopped: null });
      expect((await setSending(t, false)).status).toBe(200);
      const mine = await read(t.admin);
      expect(mine).toMatchObject({ sending: 'stopped', stopped: { by: 'you' } });
      expect(Math.abs(Date.now() - Date.parse(mine.stopped!.at))).toBeLessThan(60_000);
      expect(await read(t.member)).toMatchObject({ sending: 'stopped', stopped: { by: 'admin' } }); // no name, no id
      expect(JSON.stringify(await read(t.member))).not.toContain(t.userId);
      // The last time counts, and an operator's script is Messign.
      await admin(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [t.org]);
      await admin(`UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1`, [t.org]);
      expect(await read(t.admin)).toMatchObject({ sending: 'stopped', stopped: { by: 'messign' } });
    });
    it('says what else is missing, without the switches the answer already names', async () => {
      const t = await tenant();
      process.env.SEND_MODE = 'live';
      const s = await read(t.admin);
      expect(s.sendMode).toBe('live');
      expect(s.missing.map((p) => p.code)).toEqual(['no_email_account', 'no_rate_card', 'no_budget_cap', 'no_company', 'no_reply_address', 'readiness_missing']);
      expect(s.missing.at(-1)!.items).toEqual(['dpa_signed', 'email_domain_authenticated']);
      delete process.env.SEND_MODE;
      const off = await read(t.admin);
      expect(off.sendMode).toBe('off');
      expect(off.missing.map((p) => p.code)).not.toContain('send_mode_off');
    });
    it('notices a price and a limit in different currencies, which would stop every email', async () => {
      const t = await tenant();
      await account(t);
      await M.addRateCard(t.org, { channel: 'email', category: 'marketing', unitCostMinor: 3, currency: 'USD' });
      await M.setBudgetCap(t.org, 'email', 100_000, 'TRY');
      expect((await read(t.admin)).missing.map((p) => p.code)).toContain('currency_mismatch');
      await M.setBudgetCap(t.org, 'email', 100_000, 'USD');
      expect((await read(t.admin)).missing.map((p) => p.code)).not.toContain('currency_mismatch');
    });
    it('counts what could leave now: not what is planned for later, not what is too old', async () => {
      const t = await tenant();
      const a = await account(t);
      const p = await customer(t);
      const ids = [await message(t, a, p), await message(t, a, p), await message(t, a, p), await message(t, a, p)];
      expect((await read(t.admin)).waiting).toEqual({ email: 4, other: 0 });
      await admin(`UPDATE engage.messages SET next_attempt_at = now() + interval '3 hours' WHERE id = $1`, [ids[0]]);
      await admin(`UPDATE engage.messages SET expires_at = now() - interval '1 minute' WHERE id = $1`, [ids[1]]);
      await admin(`UPDATE engage.messages SET status = 'sent' WHERE id = $1`, [ids[2]]);
      expect((await read(t.admin)).waiting).toEqual({ email: 1, other: 0 });
      await admin(`UPDATE engage.messages SET status = 'queued' WHERE id = $1`, [ids[2]]); // undo the hand edit
    });
    it('counts the notifications of the website that wait, up to a day old', async () => {
      const t = await tenant();
      const site = await website(t);
      const visitor = await visit(t, site, 1);
      const campaign = (await admin(`INSERT INTO engage.website_push_campaigns (organization_id, installation_id, name, title, body) VALUES ($1, $2, 'N', 'T', 'B') RETURNING id`, [t.org, site])).rows[0].id;
      for (const late of ['5 minutes', '30 hours', '-2 hours']) {
        const sub = (await admin(`INSERT INTO engage.website_push_subscriptions (organization_id, installation_id, visitor_id, endpoint_hash, secret_ciphertext, key_id, browser_hint) VALUES ($1, $2, $3, $4, $5, 'k1', 'Chrome') RETURNING id`,
          [t.org, site, visitor, randomBytes(32).toString('hex'), Buffer.from([0])])).rows[0].id;
        await admin(`INSERT INTO engage.website_push_sends (organization_id, campaign_id, subscription_id, next_attempt_at) VALUES ($1, $2, $3, now() - $4::interval)`, [t.org, campaign, sub, late]);
      }
      expect((await read(t.admin)).waiting).toEqual({ email: 0, other: 1 });
    });
  });

  const website = async (t: Tn, o: { status?: string; mode?: string; ends?: number; environment?: string } = {}): Promise<string> => {
    const status = o.status ?? 'active';
    return (await admin(
      `INSERT INTO engage.website_installations (organization_id, origin, environment, mode, status, verification_status, verified_at, verification_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 = 'verified' THEN now() - interval '40 days' END, CASE WHEN $6 = 'verified' THEN now() + make_interval(days => $7) END) RETURNING id`,
      [t.org, `https://${u()}.example`, o.environment ?? 'production', o.mode ?? 'live', status, status === 'pending' ? 'unverified' : 'verified', o.ends ?? 25])).rows[0].id;
  };
  const visit = async (t: Tn, site: string, hoursAgo: number): Promise<string> => (await admin(
    `INSERT INTO engage.website_visitors (id, organization_id, installation_id, token_prefix, visitor_hash, environment, created_at, expires_at, creation_id)
     VALUES (gen_random_uuid(), $1, $2, 'mvi_abcd1234', $3, 'production', now() - make_interval(hours => $4), now() + interval '90 days', gen_random_uuid()) RETURNING id`,
    [t.org, site, randomBytes(32).toString('hex'), hoursAgo])).rows[0].id;

  describe('the website', () => {
    const one = async (t: Tn) => { const w = (await read(t.admin)).connections.website; return [w.state, w.sites[0]?.state, w.sites[0]?.reason]; };
    it('goes from unconfirmed to test, to waiting for a visit, to working', async () => {
      const t = await tenant();
      const site = await website(t, { status: 'pending', mode: 'test' });
      expect(await one(t)).toEqual(['wait', 'wait', 'unconfirmed']);
      await admin(`UPDATE engage.website_installations SET status = 'active', verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [site]);
      expect(await one(t)).toEqual(['wait', 'wait', 'test_mode']);
      await admin(`UPDATE engage.website_installations SET mode = 'live' WHERE id = $1`, [site]);
      expect(await one(t)).toEqual(['wait', 'wait', 'no_visit']);
      await visit(t, site, 5);
      const w = (await read(t.admin)).connections.website;
      expect(w).toMatchObject({ state: 'ok', sites: [{ id: site, state: 'ok', reason: null, proof: null }] });
      expect(Math.round((Date.now() - Date.parse(w.sites[0]!.lastVisitAt!)) / 3600_000)).toBe(5);
    });
    it('takes the newest sign of a visit: a page view counts too', async () => {
      const t = await tenant();
      const site = await website(t);
      const visitor = await visit(t, site, 30);
      await admin('SELECT engage.ensure_website_event_partition(now())');
      await admin(`INSERT INTO engage.website_events (organization_id, installation_id, visitor_id, client_consent_id, client_event_id, name, category, policy_version, occurred_at)
        VALUES ($1, $2, $3, gen_random_uuid(), $4, 'page_viewed', 'analytics', 1, now())`, [t.org, site, visitor, `w-${u()}`]);
      const at = (await read(t.admin)).connections.website.sites[0]!.lastVisitAt!;
      expect(Date.now() - Date.parse(at)).toBeLessThan(60_000);
    });
    it('warns while the proof is about to end and is broken once it has, with the reason', async () => {
      const t = await tenant();
      const site = await website(t, { ends: 3 });
      await visit(t, site, 1);
      expect(await one(t)).toEqual(['wait', 'wait', 'proof_ending']);
      await admin(`UPDATE engage.website_installations SET verification_expires_at = now() - interval '1 hour' WHERE id = $1`, [site]);
      const w = (await read(t.admin)).connections.website;
      expect(w).toMatchObject({ state: 'bad', sites: [{ state: 'bad', reason: 'proof_ended', proof: { code: 'no_proof', method: null } }] });
    });
    it('with several addresses the worst that needs somebody counts, but an unfinished one does not hide a working one', async () => {
      const t = await tenant();
      await visit(t, await website(t), 1);
      await website(t, { status: 'pending', mode: 'test' });
      expect((await read(t.admin)).connections.website).toMatchObject({ state: 'ok', sites: [{}, {}] });
      await website(t, { ends: -1 });
      expect((await read(t.admin)).connections.website.state).toBe('bad');
    });
    it('leaves out one that was turned off, one of another environment, and everything when this server has none', async () => {
      const t = await tenant();
      await website(t, { status: 'disabled', mode: 'test' });
      await website(t, { environment: 'staging' });
      expect((await read(t.admin)).connections.website).toEqual({ state: 'none', sites: [] });
      await website(t);
      delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
      expect((await read(t.admin)).connections.website).toEqual({ state: 'none', sites: [] });
    });
  });

  describe('the store', () => {
    const event = async (t: Tn, name: string, daysAgo: number, properties: Record<string, unknown> = {}): Promise<void> => {
      const { trackEvents } = await import('../../engage/ingest.js');
      const { externalId } = await P.upsertProfile(t.org, { externalId: `e-${u()}` });
      const r = await trackEvents(t.org, [{ client_event_id: `c-${u()}`, external_id: externalId, name, occurred_at: new Date(Date.now() - daysAgo * DAY).toISOString(),
        properties: { ...(name === 'cart_updated' ? { cart_id: 'c1', items: [] } : { order_id: 'o1' }), ...properties } }] as never);
      expect(r[0]!.status).toBe('accepted');
    };
    it('is connected by what the store itself sends, not by a file with old orders', async () => {
      const t = await tenant();
      await event(t, 'order_completed', 0, { source: 'import' });
      expect((await read(t.admin)).connections.store).toEqual({ state: 'none', reason: null, lastOrderAt: null, lastCartAt: null });
      await event(t, 'cart_updated', 0);
      const s = (await read(t.admin)).connections.store;
      expect(s).toMatchObject({ state: 'wait', reason: 'no_order', lastOrderAt: null }); // nothing would stop a reminder
      expect(s.lastCartAt).not.toBeNull();
      await event(t, 'order_completed', 0);
      expect((await read(t.admin)).connections.store).toMatchObject({ state: 'ok', reason: null, lastCartAt: s.lastCartAt });
    });
    it('that went quiet is worth a look', async () => {
      const t = await tenant();
      await event(t, 'order_completed', 13);
      expect((await read(t.admin)).connections.store.state).toBe('ok');
      expect((await state(t, new Date(Date.now() + 2 * DAY))).connections.store).toMatchObject({ state: 'wait', reason: 'quiet' });
    });
  });

  describe('the sending address and İYS', () => {
    const email = async (t: Tn) => { const e = (await read(t.admin)).connections.email; return [e.state, e.reason]; };
    it('goes through not checked, records missing, working, and a check that is too old', async () => {
      const t = await tenant();
      await account(t);
      expect(await email(t)).toEqual(['wait', 'not_checked']);
      useDns({ 'shop.example': GOOD['shop.example']! }, false);
      await D.runEmailDomainCheck(t.org, t.userId, { dkimSelectors: ['s1'] });
      expect((await read(t.member)).connections.email).toMatchObject({ state: 'bad', reason: 'records_missing', records: { spf: 'found', dkim: [{ selector: 's1', code: 'dkim_missing' }], dmarc: 'dmarc_missing' } });
      await admin(`UPDATE engage.email_domain_checks SET checked_at = checked_at - interval '1 minute' WHERE organization_id = $1`, [t.org]);
      useDns(GOOD);
      await D.runEmailDomainCheck(t.org, t.userId, {});
      expect(await email(t)).toEqual(['ok', null]);
      await admin(`UPDATE engage.tenant_readiness SET recorded_at = now() - interval '31 days' WHERE organization_id = $1`, [t.org]);
      expect(await email(t)).toEqual(['wait', 'check_old']);
    });
    it('a check of the address the shop had before says nothing about the new one', async () => {
      const t = await tenant();
      const first = await account(t);
      useDns(GOOD);
      await D.runEmailDomainCheck(t.org, t.userId, { dkimSelectors: ['s1'] });
      await admin(`UPDATE engage.channel_accounts SET config = '{"from_address":"news@other.example"}' WHERE id = $1`, [first]);
      expect((await read(t.admin)).connections.email).toMatchObject({ state: 'wait', reason: 'not_checked', domain: 'other.example', from: 'news@other.example', checkedAt: null, records: null });
    });
    it('two active addresses are a problem', async () => {
      const t = await tenant();
      await account(t);
      await account(t);
      expect(await email(t)).toEqual(['bad', 'several_accounts']);
    });
    it('İYS waits for the first look, works, and is broken when it has not answered for days', async () => {
      const t = await tenant();
      await account(t, 'iys');
      expect((await read(t.admin)).connections.iys).toMatchObject({ state: 'wait', lastPullAt: null, data: { pullStatus: 'never' } });
      await admin(`INSERT INTO engage.iys_sync_state (organization_id, last_pull_at, last_pull_attempt_at, last_pull_outcome) VALUES ($1, now(), now(), 'ok') ON CONFLICT (organization_id) DO UPDATE SET last_pull_at = now()`, [t.org]);
      expect((await read(t.admin)).connections.iys).toMatchObject({ state: 'ok', data: { pullStatus: 'ok', late: 0 } });
      expect((await state(t, new Date(Date.now() + 4 * DAY))).connections.iys.state).toBe('bad');
    });
  });

  describe('a live email while the records of the address are gone (ADR-065)', () => {
    const live = async () => {
      const t = await tenant();
      const a = await account(t, 'email', 'live');
      await priced(t);
      await admin(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [t.org]);
      await admin(`INSERT INTO engage.tenant_readiness (organization_id, channel, item, value) VALUES ($1, 'email', 'dpa_signed', 'yes')`, [t.org]);
      useDns(GOOD);
      await D.runEmailDomainCheck(t.org, t.userId, { dkimSelectors: ['s1'] });
      process.env.SEND_MODE = 'live';
      return { t, a, p: await customer(t) };
    };
    const lose = async (t: Tn): Promise<void> => {
      for (const [table, at] of [['email_domain_checks', 'checked_at'], ['tenant_readiness', 'recorded_at']]) await admin(`UPDATE engage.${table} SET ${at} = ${at} - interval '2 days' WHERE organization_id = $1`, [t.org]);
      useDns({ 'shop.example': GOOD['shop.example']! });
      expect(await D.recheckEmailDomain(t.org)).toBe('failed');
    };
    const row = async (id: string) => (await admin(`SELECT m.status, (SELECT count(*)::int FROM engage.send_decisions d WHERE d.message_id = m.id) AS decisions FROM engage.messages m WHERE m.id = $1`, [id])).rows[0];

    it('waits without a word in the records, and goes on when they are back', async () => {
      const { t, a, p } = await live();
      const id = await message(t, a, p);
      expect(await M.evaluateGate(t.org, id)).toMatchObject({ kind: 'allow' });
      await lose(t);
      const waits = await message(t, a, p);
      expect(await M.dispatchMessage(t.org, waits)).toEqual({ outcome: 'held', code: 'email_domain_missing' });
      expect(await row(waits)).toEqual({ status: 'queued', decisions: 0 });
      expect(await read(t.member)).toMatchObject({ sending: 'on', waiting: { email: 2 }, connections: { email: { state: 'bad', records: { spf: 'found', dmarc: 'dmarc_missing' } } } });
      await admin(`UPDATE engage.email_domain_checks SET checked_at = checked_at - interval '1 minute' WHERE organization_id = $1`, [t.org]);
      useDns(GOOD);
      await D.runEmailDomainCheck(t.org, t.userId, {});
      expect(await M.evaluateGate(t.org, waits)).toMatchObject({ kind: 'allow' });
    });
    it('is refused when it has become too old, or when something else is missing as well', async () => {
      const { t, a, p } = await live();
      await lose(t);
      const old = await message(t, a, p);
      await admin(`UPDATE engage.messages SET expires_at = now() - interval '1 minute' WHERE id = $1`, [old]);
      expect(await M.evaluateGate(t.org, old)).toMatchObject({ kind: 'deny', code: 'expired' });
      await admin(`DELETE FROM engage.tenant_readiness WHERE organization_id = $1 AND item = 'dpa_signed'`, [t.org]);
      expect(await M.evaluateGate(t.org, await message(t, a, p))).toMatchObject({ kind: 'deny', code: 'readiness_missing', reasons: [{ missing: ['dpa_signed', 'email_domain_authenticated'] }] });
      await admin(`INSERT INTO engage.tenant_readiness (organization_id, channel, item, value) VALUES ($1, 'email', 'dpa_signed', 'yes')`, [t.org]);
      await admin(`UPDATE engage.channel_accounts SET mode = 'test' WHERE id = $1`, [a]);
      expect(await M.evaluateGate(t.org, await message(t, a, p))).toMatchObject({ kind: 'deny', code: 'account_mode_mismatch' });
    });
    it('is one alert, not two: the emails that wait for the records are not "stuck"', async () => {
      const { t, a, p } = await live();
      const id = await message(t, a, p);
      await admin(`UPDATE engage.messages SET next_attempt_at = now() - interval '20 minutes' WHERE id = $1`, [id]);
      const { takeSnapshot } = await import('../../engage/ops/snapshot.js');
      expect((await takeSnapshot(t.org, DEFAULT_THRESHOLDS)).queue.overdue).toBe(1);
      await lose(t);
      const s = await takeSnapshot(t.org, DEFAULT_THRESHOLDS);
      expect(s.queue.overdue).toBe(0);
      expect(s.attention.map((i) => i.code)).toEqual(['email_domain_lost']);
      // In test mode the records do not matter, so an email that waits there really is late.
      process.env.SEND_MODE = 'sandbox';
      expect((await takeSnapshot(t.org, DEFAULT_THRESHOLDS)).queue.overdue).toBe(1);
    });
  });
});
