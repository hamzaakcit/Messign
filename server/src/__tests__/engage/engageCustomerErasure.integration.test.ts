/**
 * Deleting and exporting one customer's data (WP-35, ADR-034) on real Postgres and the real HTTP stack.
 * Acceptance: erasure leaves pseudonymised ledger rows and a hash of the address, and an erased address is never messaged
 * again, whichever way it comes back.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageCustomerErasure.integration.test.ts
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { SEEDERS } from './helpers/seeders.js';

describe.skipIf(!adminUrl)('deleting and exporting a customer (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let M: typeof import('../../engage/messaging/index.js');
  let P: typeof import('../../engage/profiles.js');
  let T: typeof import('../../engage/templates/templates.js');
  let J: typeof import('../../engage/journeys/journeys.js');
  let E: typeof import('../../engage/journeys/engine.js');
  let I: typeof import('../../engage/ingest.js');
  let D: typeof import('../../engage/customerData.js');
  let run: typeof import('../../engage/import/run.js');
  let creds: typeof import('../../engage/credentials.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const KEY = randomBytes(32).toString('hex');
  const u = () => Math.random().toString(36).slice(2, 10);
  const phoneNo = () => `+9050${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sql = async (org: string, text: string, params: unknown[] = []): Promise<any[]> => (await f.engage.withEngageTenant(org, (c) => c.query(text, params))).rows;

  interface Tn { org: string; userId: string; admin: string; member: string; account: string; secret: string; template: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Erase ${u()}`);
    const org = t.organization.id;
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`]);
    await sql(org, `UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [org]);
    await M.addRateCard(org, { channel: 'email', category: 'marketing', unitCostMinor: 1, currency: 'TRY' });
    await M.setBudgetCap(org, 'email', 1_000_000, 'TRY');
    const secret = `whsec_${u()}`;
    const a = await creds.createAccount(org, t.admin.userId, { channel: 'email', provider: 'mock', mode: 'test', label: `m-${u()}`, config: {}, secrets: { webhook_secret: secret } });
    await T.createTemplate(org, t.admin.userId, { key: 'news', name: 'News', subject: 'Merhaba {{first_name | default: "okur"}}', html: '<p>Merhaba {{first_name | default: "okur"}}</p><a href="{{unsubscribe_url}}">Çık</a>' });
    return { org, userId: t.admin.userId, admin: token(t.admin.authUserId, org), member: token(member, org), account: a.id, secret, template: (await T.listTemplates(org))[0]!.id };
  }
  const send = async (t: Tn, profileId: string) => (await T.createTemplatedMessage(t.org, {
    profileId, templateId: t.template, purpose: 'marketing', channelAccountId: t.account, idempotencyKey: `order-${u()}` })).message;
  const consent = (t: Tn, id: string) => P.recordConsent(t.org, id, { channel: 'email', status: 'granted', source: 'web', evidence: { form: 'x' } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = (t: Tn, path: string, body: unknown = {}, who = t.admin) => app.http(path, { token: who, body }) as Promise<{ status: number; json: any }>;
  const erase = async (t: Tn, id: string, externalId: string) => {
    const r = await post(t, `/profiles/${id}/erase`, { confirm: externalId });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    return r.json;
  };

  /** Every engage table, as text: the tables that still contain the value for this tenant. */
  async function tablesContaining(org: string, value: string): Promise<string[]> {
    const tables = (await f.admin.query<{ t: string }>(
      `SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'engage' AND c.relkind IN ('r', 'p') AND NOT c.relispartition ORDER BY 1`)).rows.map((r) => r.t);
    const found: string[] = [];
    for (const t of tables) {
      const r = await f.admin.query(`SELECT 1 FROM engage.${t} x WHERE organization_id = $1 AND position(lower($2) IN lower(x::text)) > 0 LIMIT 1`, [org, value]);
      if (r.rowCount) found.push(t);
    }
    return found;
  }

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = KEY;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    process.env.ENGAGE_PUBLIC_APP_URL = 'https://app.example.com';
    process.env.ENGAGE_PUBLIC_API_URL = 'https://api.example.com';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    M = await import('../../engage/messaging/index.js');
    P = await import('../../engage/profiles.js');
    T = await import('../../engage/templates/templates.js');
    J = await import('../../engage/journeys/journeys.js');
    E = await import('../../engage/journeys/engine.js');
    I = await import('../../engage/ingest.js');
    D = await import('../../engage/customerData.js');
    run = await import('../../engage/import/run.js');
    creds = await import('../../engage/credentials.js');
    app = await startEngageApp();
  }, 90_000);
  afterEach(() => {
    delete process.env.SEND_MODE;
    process.env.ENGAGE_MASTER_KEY = KEY;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
  });
  afterAll(async () => {
    spies.forEach((s) => s.mockRestore());
    await app?.close();
    await f?.teardown();
  });

  /** A customer with something in every place a customer's data can be. */
  async function fullCustomer(t: Tn) {
    const x = u();
    const ext = `kitap-${x}`; const email = `ayse-${x}@example.com`; const oldEmail = `eski-${x}@example.com`; const phone = phoneNo();
    const name = `Ayşegül${x}`; const ip = '203.0.113.77'; const title = `Kürk Mantolu ${x}`; const answer = `Serbest cevap ${x}`; const page = `/kitap/gizli-${x}`;
    await P.upsertProfile(t.org, { externalId: ext, email: oldEmail });
    const p = await P.upsertProfile(t.org, { externalId: ext, email, phone, attributes: { first_name: name }, timezone: 'Europe/Istanbul', locale: 'tr' });
    await M.addAllowlistEntry(t.org, 'email', email);
    await P.recordConsent(t.org, p.id, { channel: 'email', status: 'granted', source: 'web',
      evidence: { ip, note: `${name} signed at the till`, text_version: 'v3', evidence_ref: `form-${email}`, method: 'checkout' } });
    await P.addSuppression(t.org, 'email', oldEmail, 'hard_bounce');

    const { journey } = await J.createJourney(t.org, t.userId, { key: `j-${x}`, name: 'Sepet', definition: {
      trigger: { type: 'event', event: 'basket_filled' }, steps: [{ id: 'wait', type: 'delay', minutes: 600 }, { id: 'end', type: 'exit' }] } });
    await J.approveJourneyVersion(t.org, t.userId, journey.id, 1);
    await J.activateJourneyVersion(t.org, t.userId, journey.id, 1);
    const track = await I.trackEvents(t.org, [
      { client_event_id: `ev-${x}-1`, external_id: ext, name: 'basket_filled', occurred_at: new Date().toISOString(), properties: { items: [{ title }] } },
      { client_event_id: `ev-${x}-2`, external_id: ext, name: 'page_note', occurred_at: new Date().toISOString(), properties: { title } },
    ] as never);
    expect(track.map((r) => r.status)).toEqual(['accepted', 'accepted']);
    await E.runJourneyTick({ onlyOrganizations: [t.org] });
    expect(await sql(t.org, `SELECT status FROM engage.enrollments WHERE profile_id = $1`, [p.id])).toEqual([{ status: 'active' }]);

    process.env.SEND_MODE = 'sandbox';
    const sent = await send(t, p.id);
    expect(await M.dispatchMessage(t.org, sent.id)).toMatchObject({ outcome: 'sent' });
    delete process.env.SEND_MODE;
    const queued = await send(t, p.id);

    // A pop-up form sent from a browser with page views, a consent record and a push subscription.
    const client = await f.admin.connect();
    let visitor: string;
    try {
      await SEEDERS.website_popup_leads!(client, t.org);
      await SEEDERS.website_consent_links!(client, t.org);
      const link = (await client.query(`SELECT visitor_id, installation_id, client_consent_id, policy_version FROM engage.website_consent_links WHERE organization_id = $1`, [t.org])).rows[0];
      visitor = link.visitor_id;
      await client.query(`UPDATE engage.website_popup_leads SET profile_id = $2, visitor_id = $3, fields = $4 WHERE organization_id = $1`,
        [t.org, p.id, visitor, JSON.stringify({ email, answer })]);
      await client.query('SELECT engage.ensure_website_event_partition(now())');
      for (const [i, v] of [visitor, null].entries()) {
        await client.query(
          `INSERT INTO engage.website_events (organization_id, installation_id, visitor_id, client_consent_id, client_event_id, name, category, policy_version, occurred_at, properties)
           VALUES ($1, $2, $3, $4, $5, 'page_viewed', 'analytics', $6, now(), $7)`,
          [t.org, link.installation_id, v, link.client_consent_id, `w-${x}-${i}`, link.policy_version, JSON.stringify({ url: page })]);
        await client.query(`INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at) VALUES ($1, $2, $3, gen_random_uuid(), now())`,
          [t.org, link.installation_id, `w-${x}-${i}`]);
      }
      await client.query(`INSERT INTO engage.website_push_subscriptions (organization_id, installation_id, visitor_id, endpoint_hash, secret_ciphertext, key_id, browser_hint) VALUES ($1, $2, $3, $4, $5, 'k1', 'Chrome')`,
        [t.org, link.installation_id, visitor, randomBytes(32).toString('hex'), Buffer.from([0])]);
    } finally { client.release(); }
    return { id: p.id, ext, email, oldEmail, phone, name, ip, title, answer, page, sent: sent.id, queued: queued.id, visitor, x };
  }

  describe('erasure', () => {
    it('acceptance: nothing that identifies the person is left in any engage table, and the ledgers stay without it', async () => {
      const t = await tenant();
      const c = await fullCustomer(t);
      const personal = { ext: c.ext, email: c.email, oldEmail: c.oldEmail, phone: c.phone, name: c.name, ip: c.ip, title: c.title, answer: c.answer, page: c.page, note: 'signed at the till' };
      for (const [k, v] of Object.entries(personal)) expect(await tablesContaining(t.org, v), `${k} is stored before`).not.toEqual([]);

      const r = await erase(t, c.id, c.ext);
      expect(r).toMatchObject({ events: 2, messages: 2, journeys: 1, consents: 1, formAnswers: 1, pageEvents: 2 });
      for (const [k, v] of Object.entries(personal)) expect(await tablesContaining(t.org, v), `${k} is left`).toEqual([]);

      const [profile] = await sql(t.org, `SELECT external_id, attributes, timezone, locale, erased_at FROM engage.profiles WHERE id = $1`, [c.id]);
      expect(profile).toMatchObject({ external_id: `erased:${c.id}`, attributes: {}, timezone: null, locale: null });
      expect(profile.erased_at).not.toBeNull();
      // The consent ledger: what, when and how, without who.
      const [ledger] = await sql(t.org, `SELECT channel, status, source, evidence FROM engage.consents WHERE profile_id = $1`, [c.id]);
      expect(ledger).toEqual({ channel: 'email', status: 'granted', source: 'web', evidence: { method: 'checkout', text_version: 'v3', erased: true, removed: ['evidence_ref', 'ip', 'note'] } });
      // The message ledger: the sent one keeps its status, cost and decisions; the waiting one is stopped.
      const messages = await sql(t.org, `SELECT id, status, error_code, content, cost_estimate_minor::int AS cost,
          (SELECT count(*)::int FROM engage.send_decisions d WHERE d.message_id = m.id) AS decisions FROM engage.messages m WHERE profile_id = $1`, [c.id]);
      const by = new Map(messages.map((m) => [m.id, m]));
      expect(by.get(c.sent)).toMatchObject({ status: 'sent', cost: 1, decisions: 1, content: { erased: true, template_id: t.template, template_version: 1 } });
      expect(by.get(c.queued)).toMatchObject({ status: 'blocked', error_code: 'profile_erased', content: { erased: true } });
      expect(await sql(t.org, `SELECT status, end_reason, payload FROM engage.enrollments WHERE profile_id = $1`, [c.id])).toEqual([{ status: 'exited', end_reason: 'profile_erased', payload: {} }]);
      // The browser and its push subscription are gone; the form stays counted, without its answers.
      expect(await sql(t.org, `SELECT 1 FROM engage.website_visitors WHERE id = $1`, [c.visitor])).toEqual([]);
      expect(await sql(t.org, `SELECT 1 FROM engage.website_push_subscriptions WHERE visitor_id = $1`, [c.visitor])).toEqual([]);
      expect(await sql(t.org, `SELECT fields, visitor_id FROM engage.website_popup_leads WHERE profile_id = $1`, [c.id])).toEqual([{ fields: {}, visitor_id: null }]);
      expect(await sql(t.org, `SELECT type FROM engage.erased_identifiers WHERE profile_id = $1 ORDER BY type`, [c.id])).toEqual([{ type: 'email' }, { type: 'email' }, { type: 'external' }, { type: 'phone' }]);

      const [audit] = await sql(t.org, `SELECT actor, subject_id, details FROM engage.audit_log WHERE action = 'customer.erased'`);
      expect(audit).toMatchObject({ actor: `user:${t.userId}`, subject_id: c.id, details: { events: 2, messages: 2 } });
      expect((await sql(t.org, `SELECT ok FROM engage.verify_audit_chain($1)`, [t.org]))[0].ok).toBe(true);

      // The customer page still opens, and says so.
      const trail = await app.http(`/profiles/${c.id}/trail`, { token: t.admin });
      expect(trail.status).toBe(200);
      expect((trail.json.profile as { erasedAt: string }).erasedAt).toBe(r.erasedAt);
    });

    it('acceptance: an erased address is never messaged again, whichever way it comes back', async () => {
      const t = await tenant();
      const x = u();
      const email = `don-${x}@example.com`; const phone = phoneNo();
      const p = await P.upsertProfile(t.org, { externalId: `first-${x}`, email, phone });
      await consent(t, p.id);
      await erase(t, p.id, `first-${x}`);
      expect(await P.isSuppressed(t.org, 'email', email)).toBe(true);
      expect(await P.isSuppressed(t.org, 'whatsapp', phone)).toBe(true);
      expect(await P.isSuppressed(t.org, 'email', `other-${x}@example.com`)).toBe(false);

      // By import, under a new customer ID, with a new consent.
      const csv = `external_id,email,phone,consent_email,consent_recorded_at,consent_evidence_ref\nsecond-${x},${email.toUpperCase()},${phone},granted,2026-12-01,form\n`;
      expect((await run.runImport(t.org, 'profiles', csv)).counts).toMatchObject({ created: 1, consents_recorded: 1 });
      const back = (await P.findProfileByExternalId(t.org, `second-${x}`))!;
      expect(back.identifiers).toEqual({ email, phone });
      await M.addAllowlistEntry(t.org, 'email', email);
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchMessage(t.org, (await send(t, back.id)).id)).toEqual({ outcome: 'blocked', code: 'suppressed' });
      expect(await sql(t.org, `SELECT channel, reason FROM engage.suppressions WHERE organization_id = $1 ORDER BY channel`, [t.org])).toEqual(
        ['call', 'email', 'sms', 'whatsapp'].map((channel) => ({ channel, reason: 'erased' })));
      // The gate asks the hash itself, so it does not depend on whoever stored the address.
      await f.admin.query(`DELETE FROM engage.suppressions WHERE organization_id = $1`, [t.org]);
      expect(await M.dispatchMessage(t.org, (await send(t, back.id)).id)).toEqual({ outcome: 'blocked', code: 'suppressed' });

      // By the API: the address moves to a third customer.
      await P.upsertProfile(t.org, { externalId: `second-${x}`, email: null });
      const third = await P.upsertProfile(t.org, { externalId: `third-${x}`, email });
      await consent(t, third.id);
      expect(await M.dispatchMessage(t.org, (await send(t, third.id)).id)).toEqual({ outcome: 'blocked', code: 'suppressed' });
      // Another tenant has its own key and its own customers.
      const other = await tenant();
      expect(await P.isSuppressed(other.org, 'email', email)).toBe(false);
    });

    it('the store\'s own export does not bring the customer back: the customer ID stays refused', async () => {
      const t = await tenant();
      const x = u();
      const p = await P.upsertProfile(t.org, { externalId: `gone-${x}`, email: `gone-${x}@example.com` });
      await erase(t, p.id, `gone-${x}`);
      await expect(P.upsertProfile(t.org, { externalId: `gone-${x}`, attributes: { a: 1 } })).rejects.toThrow(/erased/);
      const r = await run.runImport(t.org, 'profiles', `external_id,email\ngone-${x},gone-${x}@example.com\nnew-${x},new-${x}@example.com\n`);
      expect(r.counts).toMatchObject({ created: 1, rows_rejected: 1 });
      expect(r.errors[0]).toMatchObject({ line: 2, code: 'profile_erased' });
      expect((await I.trackEvents(t.org, [{ client_event_id: `e-${x}`, external_id: `gone-${x}`, name: 'page_note', occurred_at: new Date().toISOString(), properties: {} }] as never))[0]!.status).toBe('rejected');
      expect(await tablesContaining(t.org, `gone-${x}`)).toEqual([]);
    });

    it('an old address that another customer uses now is left to that customer', async () => {
      const t = await tenant();
      const x = u();
      const shared = `ortak-${x}@example.com`;
      const p = await P.upsertProfile(t.org, { externalId: `p-${x}`, email: shared });
      await P.upsertProfile(t.org, { externalId: `p-${x}`, email: `yeni-${x}@example.com` });
      const owner = await P.upsertProfile(t.org, { externalId: `owner-${x}`, email: shared });
      await M.addAllowlistEntry(t.org, 'email', shared);
      await consent(t, owner.id);
      await erase(t, p.id, `p-${x}`);
      expect(await P.isSuppressed(t.org, 'email', shared)).toBe(false);
      expect(await P.isSuppressed(t.org, 'email', `yeni-${x}@example.com`)).toBe(true);
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchMessage(t.org, (await send(t, owner.id)).id)).toMatchObject({ outcome: 'sent' });
    });

    it('needs an admin and the exact customer ID, only in the own organization, and happens once', async () => {
      const t = await tenant();
      const other = await tenant();
      const x = u();
      const p = await P.upsertProfile(t.org, { externalId: `Ayşe ${x}`, email: `c-${x}@example.com` });
      expect((await post(t, `/profiles/${p.id}/erase`, { confirm: `Ayşe ${x}` }, t.member)).status).toBe(403);
      expect((await post(other, `/profiles/${p.id}/erase`, { confirm: `Ayşe ${x}` })).status).toBe(404);
      expect((await post(t, `/profiles/not-a-uuid/erase`, { confirm: 'x' })).status).toBe(404);
      for (const confirm of [undefined, '', `ayşe ${x}`, p.id]) {
        expect(await post(t, `/profiles/${p.id}/erase`, { confirm })).toMatchObject({ status: 400, json: { code: 'confirm_mismatch' } });
      }
      expect((await P.getProfile(t.org, p.id)).erasedAt).toBeNull();
      await erase(t, p.id, `Ayşe ${x}`);
      expect(await post(t, `/profiles/${p.id}/erase`, { confirm: `erased:${p.id}` })).toMatchObject({ status: 409, json: { code: 'already_erased' } });
      expect(await post(t, `/profiles/${p.id}/export`)).toMatchObject({ status: 409, json: { code: 'already_erased' } });
      expect(await sql(t.org, `SELECT 1 FROM engage.audit_log WHERE action = 'customer.erased'`)).toHaveLength(1);
    });

    it('a write that began before the erasure waits for it and is then refused; nothing about the person appears later', async () => {
      const t = await tenant();
      const x = u();
      const p = await P.upsertProfile(t.org, { externalId: `race-${x}`, email: `race-${x}@example.com` });
      // An event that already looked the customer up, held open while the erasure starts.
      const pool = f.engage.getEngagePool();
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query(`SELECT set_config('app.current_tenant', $1, true)`, [t.org]);
        await c.query(`INSERT INTO engage.events (organization_id, profile_id, client_event_id, name, occurred_at) VALUES ($1, $2, $3, 'page_note', now())`, [t.org, p.id, `r-${x}-1`]);
        const erasing = D.eraseCustomer(t.org, p.id, `race-${x}`);
        await new Promise((r) => setTimeout(r, 200));
        await c.query('COMMIT');
        expect((await erasing).events).toBe(1);
        await expect(sql(t.org, `INSERT INTO engage.events (organization_id, profile_id, client_event_id, name, occurred_at) VALUES ($1, $2, $3, 'page_note', now())`, [t.org, p.id, `r-${x}-2`])).rejects.toThrow(/erased/);
      } finally { c.release(); }
      // A new consent is refused; the unsubscribe link in an old email still works.
      await expect(consent(t, p.id)).rejects.toThrow(/erased/);
      await P.recordConsent(t.org, p.id, { channel: 'email', status: 'revoked', source: 'unsubscribe_link', evidence: { via: 'page' } });
    });

    it('the database alone refuses another tenant, a missing hash, and any other change of an ended journey', async () => {
      const t = await tenant();
      const other = await tenant();
      const x = u();
      const p = await P.upsertProfile(t.org, { externalId: `db-${x}`, email: `db-${x}@example.com` });
      const hash = 'a'.repeat(64);
      await expect(sql(other.org, `SELECT engage.erase_profile($1, $2, '[]')`, [t.org, p.id])).rejects.toThrow(/outside the current tenant/);
      await expect(sql(other.org, `SELECT engage.erase_profile($1, $2, '[]')`, [other.org, p.id])).rejects.toThrow(/unknown profile/);
      await expect(sql(t.org, `SELECT engage.erase_profile($1, $2, $3)`, [t.org, p.id, JSON.stringify([{ type: 'external', value: `db-${x}`, hash }])])).rejects.toThrow(/hash is missing/);
      expect((await P.getProfile(t.org, p.id)).erasedAt).toBeNull();
      for (const text of [`DELETE FROM engage.erased_identifiers`, `INSERT INTO engage.erased_identifiers (organization_id, type, value_hash, profile_id) VALUES ('${t.org}', 'email', '${hash}', '${p.id}')`,
        `DELETE FROM engage.erasure_keys`, `UPDATE engage.erasure_keys SET secret_ciphertext = '\\x00'`]) {
        await expect(sql(t.org, text), text).rejects.toThrow(/permission denied/);
      }
    });

    it('a late bounce report does not store the address again', async () => {
      const t = await tenant();
      const x = u();
      const email = `bounce-${x}@example.com`;
      const p = await P.upsertProfile(t.org, { externalId: `b-${x}`, email });
      await M.addAllowlistEntry(t.org, 'email', email);
      await consent(t, p.id);
      process.env.SEND_MODE = 'sandbox';
      const out = await M.dispatchMessage(t.org, (await send(t, p.id)).id);
      await erase(t, p.id, `b-${x}`);
      const report = await M.ingestProviderEvents(t.org, 'mock', [{ providerMessageId: (out as { providerMessageId: string }).providerMessageId, type: 'bounced', providerEventId: `pe-${x}`, occurredAt: new Date(), suppress: { reason: 'hard_bounce', addresses: [email] } }] as never);
      expect(report).toMatchObject({ applied: 1, suppressed: 0 });
      expect(await tablesContaining(t.org, email)).toEqual([]);
    });

    it('an opt-out not yet reported to İYS keeps its address until it is, and only that', async () => {
      const t = await tenant();
      const x = u();
      const email = `iys-${x}@example.com`;
      await creds.createAccount(t.org, t.userId, { channel: 'iys', provider: 'mock', mode: 'test', label: 'iys', config: { iys_code: 100001, brand_code: 100001 }, secrets: { username: 'u', password: 'p' } });
      const p = await P.upsertProfile(t.org, { externalId: `i-${x}`, email });
      await consent(t, p.id);
      await P.recordConsent(t.org, p.id, { channel: 'email', status: 'revoked', source: 'unsubscribe_link', evidence: { via: 'page' } });
      await erase(t, p.id, `i-${x}`);
      expect(await tablesContaining(t.org, email)).toEqual(['iys_outbox']);
      expect(await sql(t.org, `SELECT status, recipient FROM engage.iys_outbox`)).toEqual([{ status: 'pending', recipient: email }]);
    });

    it('changing the master key keeps erased addresses blocked; without the key the gate denies instead of guessing', async () => {
      const t = await tenant();
      const x = u();
      const email = `key-${x}@example.com`;
      const p = await P.upsertProfile(t.org, { externalId: `k-${x}`, email });
      await erase(t, p.id, `k-${x}`);
      const next = randomBytes(32).toString('hex');
      const live = await P.upsertProfile(t.org, { externalId: `live-${x}`, email: `live-${x}@example.com` });
      await M.addAllowlistEntry(t.org, 'email', `live-${x}@example.com`);
      await consent(t, live.id);
      const waiting = await send(t, live.id);

      process.env.ENGAGE_MASTER_KEY = next;
      process.env.ENGAGE_MASTER_KEY_ID = 'k2';
      process.env.SEND_MODE = 'sandbox';
      await expect(P.isSuppressed(t.org, 'email', email)).rejects.toThrow();
      expect(await M.dispatchMessage(t.org, waiting.id)).toEqual({ outcome: 'blocked', code: 'gate_error' });

      process.env.ENGAGE_MASTER_KEYS_OLD = `k1:${KEY}`;
      expect(await creds.rewrapTenant(t.org)).toBe(2); // the email account and the erasure key
      delete process.env.ENGAGE_MASTER_KEYS_OLD;
      expect(await P.isSuppressed(t.org, 'email', email)).toBe(true);
      expect(await creds.rewrapTenant(t.org)).toBe(0);
    });
  });

  describe('export', () => {
    it('acceptance: one document holds everything stored about the customer, and the export is on the record', async () => {
      const t = await tenant();
      const c = await fullCustomer(t);
      const noise = await P.upsertProfile(t.org, { externalId: `noise-${c.x}`, email: `noise-${c.x}@example.com` });
      await consent(t, noise.id);
      const r = await post(t, `/profiles/${c.id}/export`);
      expect(r.status).toBe(200);
      const text = JSON.stringify(r.json);
      for (const v of [c.ext, c.email, c.oldEmail, c.phone, c.name, c.ip, c.title, c.answer, c.page, 'signed at the till']) expect(text, v).toContain(v);
      expect(text).not.toContain('noise-');
      expect(r.json).toMatchObject({
        customer: { customerId: c.ext, attributes: { first_name: c.name }, timezone: 'Europe/Istanbul', locale: 'tr' },
        blockedAddresses: [{ channel: 'email', value: c.oldEmail, reason: 'hard_bounce' }],
        journeys: [{ journey: 'Sepet', status: 'active' }],
        formAnswers: [{ popup: 'Seed campaign', answers: { email: c.email, answer: c.answer } }],
        browsers: [{ pushSubscriptions: [{ browser: 'Chrome', status: 'active' }] }],
        incomplete: [],
      });
      expect([r.json.addresses, r.json.consents, r.json.events, r.json.messages, r.json.websiteEvents].map((x: unknown[]) => x.length)).toEqual([4, 1, 2, 2, 2]);
      expect((await sql(t.org, `SELECT actor, subject_id, details FROM engage.audit_log WHERE action = 'customer.exported'`))[0])
        .toEqual({ actor: `user:${t.userId}`, subject_id: c.id, details: { incomplete: false } });
    });

    it('says which parts were cut short, and needs an admin of the same organization', async () => {
      const t = await tenant();
      const other = await tenant();
      const x = u();
      const p = await P.upsertProfile(t.org, { externalId: `x-${x}`, email: `x-${x}@example.com`, phone: phoneNo() });
      const doc = await D.exportCustomer(t.org, p.id, 1);
      expect(doc.addresses).toHaveLength(1);
      expect(doc.incomplete).toEqual(['addresses']);
      expect((await post(t, `/profiles/${p.id}/export`, {}, t.member)).status).toBe(403);
      expect((await post(other, `/profiles/${p.id}/export`)).status).toBe(404);
      expect((await app.http(`/profiles/${p.id}/export`, { body: {} })).status).toBe(401);
    });
  });
});
