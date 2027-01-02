/**
 * The people of a shop hear when something breaks (LW-09, ADR-068), on real Postgres: the ops check runs with a mail box in
 * place of the provider. When an email leaves, to whom, how often, what happens when it cannot leave, and that a shop never
 * hears about another one.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageShopAlerts.integration.test.ts
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { DEFAULT_THRESHOLDS } from '../../engage/ops/thresholds.js';
import type { StaffEmail } from '../../engage/ops/staffMail.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const ORIGIN = 'https://app.example.com';

describe.skipIf(!adminUrl)('emails to the people of a shop (real Postgres)', () => {
  let f: TenancyFixture;
  let O: typeof import('../../engage/ops/monitor.js');
  let M: typeof import('../../engage/messaging/index.js');
  let A: typeof import('../../engage/settings/people.js');
  let creds: typeof import('../../engage/credentials.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const admin = (text: string, params: unknown[] = []) => f.admin.query(text, params);

  interface Tn { org: string; userId: string; email: string; name: string }
  const tenant = async (): Promise<Tn> => {
    const name = `Alerts ${u()}`;
    const t = await f.provisionTenant(name);
    await admin(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [t.organization.id]);
    await admin(`UPDATE reimbursement_users SET full_name = 'Ayşe Demir' WHERE id = $1`, [t.admin.userId]);
    const email = (await admin(`SELECT email FROM reimbursement_users WHERE id = $1`, [t.admin.userId])).rows[0].email as string;
    return { org: t.organization.id, userId: t.admin.userId, email, name };
  };
  const as = (t: Tn) => ({ organizationId: t.org, userId: t.userId, authUserId: 'x', role: 'admin', orgSlug: 'x', product: 'engage' });
  const person = async (t: Tn, role = 'employee', signIn = true): Promise<{ id: string; email: string }> => {
    const email = `p-${u()}@example.com`;
    const id = (await admin(`INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Mehmet Kaya', $4, 'active') RETURNING id`,
      [t.org, signIn ? `auth-${u()}` : null, email, role])).rows[0].id as string;
    return { id, email };
  };
  const account = (t: Tn) => creds.createAccount(t.org, t.userId, { channel: 'email', provider: 'mock', mode: 'test', label: `a-${u()}`, config: { from_address: 'news@shop.example' }, secrets: { webhook_secret: `w-${u()}` } });
  const spend = (t: Tn, minor: number, at: Date) => admin(
    `INSERT INTO engage.spend_buckets (organization_id, channel, currency, bucket, amount_minor) VALUES ($1, 'email', 'TRY', date_trunc('hour', $3::timestamptz), $2)
     ON CONFLICT (organization_id, channel, currency, bucket) DO UPDATE SET amount_minor = EXCLUDED.amount_minor`, [t.org, minor, at]);
  const limited = async (t: Tn, capMinor: number, unit = 10) => {
    await account(t);
    await M.addRateCard(t.org, { channel: 'email', category: 'marketing', unitCostMinor: unit, currency: 'TRY' });
    await M.setBudgetCap(t.org, 'email', capMinor, 'TRY');
  };
  /** The records of the sending address are gone, or there again. */
  const records = async (t: Tn, ok: boolean, at: Date) => {
    await admin(`INSERT INTO engage.email_domain_checks (organization_id, domain, passed, spf, dkim, dmarc, checked_at, channel_account_id)
                 SELECT $1, 'shop.example', $2, $3::jsonb, '[{"ok":true,"selector":"s1"}]'::jsonb, '{"ok":true}'::jsonb, $4, id FROM engage.channel_accounts WHERE organization_id = $1 AND channel = 'email' LIMIT 1`,
    [t.org, ok, JSON.stringify(ok ? { ok: true } : { ok: false, code: 'spf_missing' }), at]);
    if (ok) await admin(`INSERT INTO engage.tenant_readiness (organization_id, channel, item, value, recorded_at) VALUES ($1, 'email', 'email_domain_authenticated', 'shop.example', $2)`, [t.org, at]);
    else await admin(`DELETE FROM engage.tenant_readiness WHERE organization_id = $1 AND item = 'email_domain_authenticated'`, [t.org]);
  };
  interface Got { to: string; email: StaffEmail }
  const box = (takes: (to: string) => boolean = () => true) => {
    const got: Got[] = [];
    return { got, mail: async (to: string, email: StaffEmail) => { const ok = takes(to); if (ok) got.push({ to, email }); return ok; } };
  };
  const operators: string[] = [];
  const check = (orgs: Tn[], mail: ReturnType<typeof box>['mail'] | null, at: Date, grace?: number) => O.runOpsCheck({
    onlyOrganizations: orgs.map((t) => t.org), send: async (text) => { operators.push(text); return { configured: true, ok: true }; }, queueFailures: async () => ({}), heartbeat: false,
    now: () => at, shop: { mail, origin: ORIGIN }, ...(grace === undefined ? {} : { thresholds: { ...DEFAULT_THRESHOLDS, resolveGraceMinutes: grace } }),
  });
  // A day in the middle of a month, so that the hours of a test stay in one month.
  const START = new Date('2027-01-12T09:00:00Z');
  const after = (ms: number) => new Date(START.getTime() + ms);

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    O = await import('../../engage/ops/monitor.js');
    M = await import('../../engage/messaging/index.js');
    A = await import('../../engage/settings/people.js');
    creds = await import('../../engage/credentials.js');
  }, 90_000);
  beforeEach(() => { process.env.SEND_MODE = 'live'; operators.length = 0; });
  afterEach(() => { delete process.env.SEND_MODE; });
  afterAll(async () => { spies.forEach((s) => s.mockRestore()); await f?.teardown(); });

  it('the limit: one email at four fifths, one when it is reached, nothing in between and nothing to the operators', async () => {
    const t = await tenant();
    await limited(t, 1000);
    const b = box();
    await spend(t, 790, START);
    expect((await check([t], b.mail, START)).shopPeople).toBe(0);
    await spend(t, 800, START);
    expect((await check([t], b.mail, after(5 * MIN))).shopPeople).toBe(1);
    expect(b.got).toHaveLength(1);
    expect(b.got[0]).toMatchObject({ to: t.email, email: { subject: 'Four fifths of your monthly limit are used' } });
    expect(b.got[0]!.email.text).toContain('Hello Ayşe,');
    expect(b.got[0]!.email.text).toContain('8 TL of 10 TL. At the limit no more emails go out until 1 February.');
    expect(b.got[0]!.email.text).toContain(`for ${t.name}`);
    expect(b.got[0]!.email.text).toContain(`${ORIGIN}/marketing?section=settings`);
    await check([t], b.mail, after(10 * MIN));
    await check([t], b.mail, after(5 * 24 * HOUR));
    expect(b.got).toHaveLength(1);
    await spend(t, 995, START);
    await check([t], b.mail, after(5 * 24 * HOUR + 5 * MIN));
    expect(b.got.map((x) => x.email.subject)).toEqual(['Four fifths of your monthly limit are used', 'Your monthly limit is reached']);
    expect(operators).toEqual([]);
  });

  it('raising the limit ends it without a word, and the next month starts again', async () => {
    const t = await tenant();
    await limited(t, 1000);
    await spend(t, 900, START);
    const b = box();
    await check([t], b.mail, START);
    await M.setBudgetCap(t.org, 'email', 5000, 'TRY');
    await check([t], b.mail, after(1 * HOUR));
    expect((await admin(`SELECT state FROM engage.ops_alerts WHERE organization_id = $1`, [t.org])).rows).toEqual([{ state: 'resolved' }]);
    expect(b.got).toHaveLength(1);
    await M.setBudgetCap(t.org, 'email', 1000, 'TRY');
    await check([t], b.mail, after(2 * HOUR));
    expect(b.got).toHaveLength(1); // the same thing within six hours
    await check([t], b.mail, after(7 * HOUR));
    expect(b.got).toHaveLength(2); // it is still so
    expect((await check([t], b.mail, new Date('2027-02-01T09:00:00Z'))).found).toEqual([]);
  });

  it('missing records: told at once, once more after three days, and when they are back', async () => {
    const t = await tenant();
    await account(t);
    await records(t, false, after(-MIN));
    const b = box();
    await check([t], b.mail, START);
    await check([t], b.mail, after(2 * 24 * HOUR));
    await check([t], b.mail, after(3 * 24 * HOUR));
    await check([t], b.mail, after(9 * 24 * HOUR));
    expect(b.got.map((x) => x.email.subject)).toEqual(['Your emails are on hold', 'Still: Your emails are on hold']);
    expect(b.got[0]!.email.text).toContain('Something is wrong with the records of shop.example: there is no SPF record.');
    expect(operators.length).toBeGreaterThan(0); // the operators hear of this one as before
    await records(t, true, after(9 * 24 * HOUR + MIN));
    await check([t], b.mail, after(9 * 24 * HOUR + 2 * HOUR), 30);
    await check([t], b.mail, after(9 * 24 * HOUR + 3 * HOUR), 30);
    expect(b.got.map((x) => x.email.subject).slice(2)).toEqual(['Your sending address works again']);
  });

  it('ended, but not because it works: a check by hand that fails is not good news', async () => {
    const t = await tenant();
    await account(t);
    await records(t, false, after(-MIN));
    const b = box();
    await check([t], b.mail, START);
    await admin(`UPDATE engage.email_domain_checks SET checked_by = $2 WHERE organization_id = $1`, [t.org, t.userId]);
    await check([t], b.mail, after(2 * HOUR), 30);
    expect((await admin(`SELECT state FROM engage.ops_alerts WHERE organization_id = $1`, [t.org])).rows).toEqual([{ state: 'resolved' }]);
    expect(b.got).toHaveLength(1);
  });

  it('nothing is on hold while nothing is sent: then the records are not worth an email', async () => {
    const t = await tenant();
    await account(t);
    await records(t, false, after(-MIN));
    const b = box();
    process.env.SEND_MODE = 'sandbox';
    await check([t], b.mail, START);
    process.env.SEND_MODE = 'live';
    await admin(`UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1`, [t.org]);
    await check([t], b.mail, after(5 * MIN));
    expect(b.got).toEqual([]);
    await admin(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [t.org]);
    await check([t], b.mail, after(10 * MIN));
    expect(b.got).toHaveLength(1); // now it matters
  });

  it('two things at the same time are one email', async () => {
    const t = await tenant();
    await limited(t, 1000);
    await spend(t, 900, START);
    await records(t, false, after(-MIN));
    const b = box();
    await check([t], b.mail, START);
    expect(b.got.map((x) => x.email.subject)).toEqual(['Your emails are on hold (and 1 more)']);
    expect(b.got[0]!.email.text).toContain('Four fifths of your monthly limit are used');
  });

  it('goes to the admins, to a member who asked for it, and never to who has no account or said no', async () => {
    const t = await tenant();
    await limited(t, 1000);
    await spend(t, 900, START);
    const [second, asked, silent, gone] = [await person(t, 'admin'), await person(t), await person(t), await person(t, 'admin', false)];
    await A.setAlerts(as(t), asked.id, true);
    await A.setAlerts(as(t), t.userId, false);
    const b = box();
    expect((await check([t], b.mail, START)).shopPeople).toBe(2);
    expect(b.got.map((x) => x.to).sort()).toEqual([second.email, asked.email].sort());
    expect(b.got.map((x) => x.to)).not.toContain(silent.email);
    expect(b.got.map((x) => x.to)).not.toContain(gone.email);
    expect(b.got.every((x) => !x.email.text.includes('@') && !x.email.html.includes('@'))).toBe(true); // nobody reads the address of another
  });

  it('with nobody chosen it is not counted as said, and who is chosen later hears it', async () => {
    const t = await tenant();
    await limited(t, 1000);
    await spend(t, 900, START);
    await A.setAlerts(as(t), t.userId, false);
    const b = box();
    await check([t], b.mail, START);
    expect(b.got).toEqual([]);
    await A.setAlerts(as(t), t.userId, true);
    await check([t], b.mail, after(5 * MIN));
    expect(b.got).toHaveLength(1);
  });

  it('when the provider takes nothing it is tried again; when it takes one of two, that is enough', async () => {
    const t = await tenant();
    await limited(t, 1000);
    await spend(t, 900, START);
    const second = await person(t, 'admin');
    const shut = box(() => false);
    expect((await check([t], shut.mail, START)).shopPeople).toBe(0);
    const half = box((to) => to === second.email);
    expect((await check([t], half.mail, after(5 * MIN))).shopPeople).toBe(1);
    const b = box();
    await check([t], b.mail, after(10 * MIN));
    expect(b.got).toEqual([]);
  });

  it('while it is not set up nothing leaves, nothing is marked, and the check goes on', async () => {
    const t = await tenant();
    await limited(t, 1000);
    await spend(t, 900, START);
    const r = await check([t], null, START);
    expect(r).toMatchObject({ errors: 0, shopPeople: 0, opened: 1 });
    expect((await admin(`SELECT shop_told_at, shop_told_times FROM engage.ops_alerts WHERE organization_id = $1`, [t.org])).rows).toEqual([{ shop_told_at: null, shop_told_times: 0 }]);
  });

  it('a mail box that breaks stops neither the other shops nor the operators', async () => {
    const [a, b2] = [await tenant(), await tenant()];
    for (const t of [a, b2]) { await limited(t, 1000); await spend(t, 900, START); }
    const b = box();
    const r = await check([a, b2], async (to, email) => { if (to === a.email) throw new Error('broken'); return b.mail(to, email); }, START);
    expect(r.errors).toBe(1);
    expect(b.got.map((x) => x.to)).toEqual([b2.email]);
  });

  it('a shop hears only about itself', async () => {
    const [a, b2] = [await tenant(), await tenant()];
    for (const t of [a, b2]) await limited(t, 1000);
    await spend(a, 900, START);
    const b = box();
    await check([a, b2], b.mail, START);
    expect(b.got.map((x) => x.to)).toEqual([a.email]);
    expect(b.got[0]!.email.text).not.toContain(b2.name);
  });

  it('a shop that sends nothing but has a website is looked at too', async () => {
    const t = await tenant();
    const work = async () => (await f.engage.withEngageScheduler((c) => c.query('SELECT organization_id FROM engage.ops_work(1000, $1::uuid[])', [[t.org]]))).rowCount;
    expect(await work()).toBe(0);
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    try {
      const site = `https://shop-${u()}.example.com`;
      await admin(`INSERT INTO engage.website_installations (organization_id, origin, environment, label, status, verification_status, verification_proof_method, verification_proof_hash, verified_at, verification_expires_at)
                   VALUES ($1, $2, 'production', 'Shop', 'active', 'verified', 'dns', repeat('a', 64), $3, $4)`, [t.org, site, after(-25 * 24 * HOUR), after(3 * 24 * HOUR)]);
      expect(await work()).toBe(1);
      const b = box();
      await check([t], b.mail, START);
      await check([t], b.mail, after(4 * 24 * HOUR));
      expect(b.got.map((x) => x.email.subject)).toEqual(['Your pop-ups stop on 15 January', 'Your pop-ups are not shown']);
      await admin(`UPDATE engage.website_installations SET verification_expires_at = $2, verified_at = $3 WHERE organization_id = $1`, [t.org, after(40 * 24 * HOUR), after(5 * 24 * HOUR)]);
      await check([t], b.mail, after(5 * 24 * HOUR), 30);
      expect(b.got.map((x) => x.email.subject).slice(2)).toEqual(['Your pop-ups are shown again']);
    } finally { delete process.env.ENGAGE_WEBSITE_ENVIRONMENT; }
  });
});
