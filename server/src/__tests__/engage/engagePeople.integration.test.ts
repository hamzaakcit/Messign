/**
 * The people of a shop (LW-04) on real Postgres and the real HTTP stack: who gets its emails, finding somebody by what one
 * remembers of them, and stopping emails to one person for good.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engagePeople.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { fold } from '../../engage/people.js';

describe('fold', () => {
  it('makes a name comparable however it was typed', () => {
    expect(['IŞIL Çağlar', 'ışıl çağlar', 'Isil Caglar', 'Işıl Çağlar'.normalize('NFD'), 'İSIL CAĞLAR'].map(fold)).toEqual(Array(5).fill('isil caglar'));
    expect(fold('Kâmil Öztürk')).toBe('kamil ozturk');
  });
});

describe.skipIf(!adminUrl)('people (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let P: typeof import('../../engage/profiles.js');
  let I: typeof import('../../engage/ingest.js');
  let X: typeof import('../../engage/import/run.js');
  let E: typeof import('../../engage/customerData.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const sql = (org: string, text: string, params: unknown[] = []) => f.engage.withEngageTenant(org, (c) => c.query(text, params));

  interface Tn { org: string; userId: string; token: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`People ${u()}`);
    return { org: t.organization.id, userId: t.admin.userId, token: token(t.admin.authUserId, t.organization.id) };
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Reply = Promise<{ status: number; json: any }>;
  const get = (t: Tn, path: string) => app.http(path, { token: t.token }) as Reply;
  const stop = (t: Tn, id: string) => app.http(`/profiles/${id}/stop-emails`, { method: 'POST', token: t.token, body: {} }) as Reply;
  const person = (t: Tn, id: string, more: { email?: string | null; phone?: string; first?: string; last?: string } = {}) => P.upsertProfile(t.org, {
    externalId: id, email: more.email === undefined ? `${id}-${u()}@example.com` : more.email, phone: more.phone,
    attributes: { ...(more.first ? { first_name: more.first } : {}), ...(more.last ? { last_name: more.last } : {}) },
  });
  const yes = (t: Tn, id: string) => P.recordConsent(t.org, id, { channel: 'email', status: 'granted', source: 'web', evidence: { form: 'signup' } });
  const list = async (t: Tn, query: string): Promise<string[]> =>
    ((await get(t, `/profiles?${query}`)).json.profiles as Array<{ externalId: string }>).map((p) => p.externalId);
  const file = (t: Tn, rows: string[]) => X.runImport(t.org, 'profiles', rows.join('\n'));

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    P = await import('../../engage/profiles.js');
    I = await import('../../engage/ingest.js');
    X = await import('../../engage/import/run.js');
    E = await import('../../engage/customerData.js');
    app = await startEngageApp();
  }, 90_000);
  afterAll(async () => {
    spies.forEach((s) => s.mockRestore());
    await app?.close();
    await f?.teardown();
  });

  it('says for everybody whether an email reaches them, and the numbers are the list', async () => {
    const t = await tenant();
    const ids: Record<string, string> = {};
    for (const id of ['said-yes', 'silent', 'said-no', 'shop-had-no-yes', 'bounced', 'invalid', 'spam', 'left', 'deleted']) ids[id] = (await person(t, id)).id;
    ids['no-address'] = (await person(t, 'no-address', { email: null, phone: '+905321112233' })).id;
    for (const id of ['said-yes', 'bounced', 'invalid', 'spam', 'left', 'no-address', 'shop-had-no-yes', 'deleted']) await yes(t, ids[id]!);
    await P.recordConsent(t.org, ids['said-no']!, { channel: 'email', status: 'revoked', source: 'web' });
    await P.recordConsent(t.org, ids['shop-had-no-yes']!, { channel: 'email', status: 'revoked', source: 'import', evidence: { reason: P.NEVER_GIVEN } });
    await P.recordConsent(t.org, ids['left']!, { channel: 'email', status: 'revoked', source: 'unsubscribe_link' });
    for (const [id, reason] of [['bounced', 'hard_bounce'], ['invalid', 'invalid'], ['spam', 'complaint']] as const) {
      await P.addSuppression(t.org, 'email', (await P.getProfile(t.org, ids[id]!)).identifiers.email!, reason);
    }
    await E.eraseCustomer(t.org, ids.deleted!, 'deleted');
    // Consent for another channel says nothing about emails.
    await P.recordConsent(t.org, ids.silent!, { channel: 'whatsapp', status: 'granted', source: 'web', evidence: { form: 'x' } });

    const rows = (await get(t, '/profiles?who=all')).json.profiles as Array<{ externalId: string; status: string }>;
    expect(Object.fromEntries(rows.map((r) => [r.externalId, r.status]))).toEqual({
      'said-yes': 'yes', silent: 'ask', 'shop-had-no-yes': 'ask', 'said-no': 'no', spam: 'no', left: 'no', bounced: 'bad', invalid: 'bad', 'no-address': 'none',
    });
    expect((await get(t, '/profiles/counts')).json).toEqual({ all: 9, yes: 1, ask: 2, no: 5, none: 1 });
    expect(await list(t, 'who=yes')).toEqual(['said-yes']);
    expect((await list(t, 'who=ask')).sort()).toEqual(['shop-had-no-yes', 'silent']);
    expect((await list(t, 'who=no')).sort()).toEqual(['bounced', 'invalid', 'left', 'said-no', 'spam']);
    expect(await list(t, 'who=none')).toEqual(['no-address']);
    expect((await get(t, '/profiles?who=everyone')).status).toBe(400);
    // The old screen asks without a part and still lists a deleted customer as deleted.
    expect((await get(t, '/profiles')).json.profiles).toHaveLength(10);

    const other = await tenant();
    expect((await get(other, '/profiles/counts')).json).toEqual({ all: 0, yes: 0, ask: 0, no: 0, none: 0 });
    expect((await app.http('/profiles/counts', {})).status).toBe(401);
  });

  it('finds a person by parts of the name, the address or the phone number, in any spelling', async () => {
    const t = await tenant();
    await person(t, 'no-1', { first: 'Işıl', last: 'Çağlar', email: `isilc-${u()}@example.com`, phone: '0532 111 22 33' });
    await person(t, 'no-2', { first: 'İpek Nur', last: 'Sezer', email: `ipek_${u()}@magaza.example` });
    await person(t, 'no-3', { first: 'Mert', email: null, phone: '+4915112345678' });
    const mine = `list_${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}`;
    await person(t, mine, { email: `anon-${u()}@example.com` });
    const find = (q: string) => list(t, `who=all&q=${encodeURIComponent(q)}`);
    for (const q of ['ışıl', 'ISIL', 'isil caglar', 'çağlar ışıl', 'IŞIL', 'cag', 'isilc-', '0532 111', '532 1112233', '+90 532', 'no-1']) expect(await find(q), q).toEqual(['no-1']);
    for (const q of ['ipek', 'İPEK SEZER', 'ipek_', '@magaza', 'magaza.example', 'sezer ipek']) expect(await find(q), q).toEqual(['no-2']);
    expect(await find('1511 2345')).toEqual(['no-3']);
    for (const q of ['ipek%', '_pek', 'ışıl sezer', 'nobody@example.com', 'list_', '0000-4000']) expect(await find(q), q).toEqual([]);
    expect((await find('no-')).sort()).toEqual(['no-1', 'no-2', 'no-3']);
    expect(await find('   ')).toHaveLength(4);
    expect((await get(t, `/profiles?q=${'x'.repeat(201)}`)).status).toBe(400);
  });

  it('goes page by page inside one part of the list', async () => {
    const t = await tenant();
    for (let i = 0; i < 7; i++) { const p = await person(t, `p-${i}`); if (i % 2 === 0) await yes(t, p.id); }
    const one = (await get(t, '/profiles?who=yes&limit=3')).json;
    expect(one.profiles.map((p: { externalId: string }) => p.externalId)).toEqual(['p-6', 'p-4', 'p-2']);
    const two = (await get(t, `/profiles?who=yes&limit=3&cursor=${one.nextCursor}`)).json;
    expect(two).toMatchObject({ profiles: [{ externalId: 'p-0' }], nextCursor: null });
  });

  it('adds up what a person bought, and shows the last order in the list', async () => {
    const t = await tenant();
    const p = await person(t, 'buyer');
    await person(t, 'looker');
    const event = (name: string, at: string, properties: Record<string, unknown>, who = 'buyer') => ({ client_event_id: `e-${u()}`, external_id: who, name, occurred_at: at, properties });
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const last = day(2);
    await I.trackEvents(t.org, [
      event('order_completed', day(40), { order_id: '1', total: 1200.5, currency: 'TRY' }), event('order_completed', last, { order_id: '2', total: '99.50', currency: 'TRY' }),
      event('order_completed', day(9), { order_id: '3', total: 20, currency: 'EUR' }), event('order_completed', day(8), { order_id: '4', total: 'free' }),
      event('product_viewed', day(1), { product_id: 'x' }), event('product_viewed', day(1), { product_id: 'x' }, 'looker'),
    ]);
    expect((await get(t, `/profiles/${p.id}/trail`)).json).toMatchObject({ status: 'ask', orders: { count: 4, totals: [{ currency: 'TRY', amount: 1300 }, { currency: 'EUR', amount: 20 }] } });
    const rows = (await get(t, '/profiles?who=all')).json.profiles as Array<{ externalId: string; lastOrderAt: string | null; lastEventAt: string }>;
    expect(rows.find((r) => r.externalId === 'buyer')!.lastOrderAt).toBe(last);
    expect(rows.find((r) => r.externalId === 'looker')).toMatchObject({ lastOrderAt: null, lastEventAt: expect.any(String) });
  });

  describe('stopping emails to one person', () => {
    it('is for good: the address is blocked, who did it is kept, and no later file undoes it', async () => {
      const t = await tenant();
      const email = `stop-${u()}@example.com`;
      const p = await person(t, 'stop-1', { email });
      await yes(t, p.id);
      expect(await stop(t, p.id)).toMatchObject({ status: 200 });
      expect(await stop(t, p.id)).toMatchObject({ status: 200 }); // again: nothing new

      const ledger = (await sql(t.org, `SELECT status, source, evidence FROM engage.consents WHERE profile_id = $1 ORDER BY recorded_at`, [p.id])).rows;
      expect(ledger).toMatchObject([{ status: 'granted' }, { status: 'revoked', source: 'import', evidence: { method: 'stopped_in_app', stopped_by: t.userId } }]);
      expect((await sql(t.org, `SELECT reason FROM engage.suppressions WHERE value_normalized = $1`, [email])).rows).toEqual([{ reason: 'manual' }]);
      expect((await get(t, `/profiles/${p.id}/trail`)).json.status).toBe('no');

      await file(t, ['external_id,email,consent_email,consent_recorded_at,consent_evidence_ref', `stop-1,${email},granted,${new Date(Date.now() + 1000).toISOString()},checkout`]);
      expect((await get(t, `/profiles/${p.id}/trail`)).json).toMatchObject({ status: 'no', profile: { consents: { email: 'revoked' } } });
      // Not even with a new address, which nobody blocked.
      await file(t, ['external_id,email,consent_email,consent_recorded_at,consent_evidence_ref', `stop-1,new-${email},granted,${new Date(Date.now() + 5000).toISOString()},checkout`]);
      expect((await get(t, `/profiles/${p.id}/trail`)).json).toMatchObject({ status: 'no', profile: { identifiers: { email: `new-${email}` } } });
    });

    it('counts even when the last yes has a date ahead of the clock', async () => {
      const t = await tenant();
      const p = await person(t, 'ahead');
      await P.recordConsent(t.org, p.id, { channel: 'email', status: 'granted', source: 'web', evidence: { form: 'x' }, recordedAt: new Date(Date.now() + 60_000) });
      await stop(t, p.id);
      expect((await P.getProfile(t.org, p.id)).consents.email).toBe('revoked');
    });

    it('is a real no for somebody the shop only had no yes from', async () => {
      const t = await tenant();
      const p = await person(t, 'never');
      await P.recordConsent(t.org, p.id, { channel: 'email', status: 'revoked', source: 'import', evidence: { reason: P.NEVER_GIVEN } });
      await stop(t, p.id);
      expect((await sql(t.org, `SELECT count(*)::int AS n FROM engage.consents WHERE profile_id = $1`, [p.id])).rows[0].n).toBe(2);
      expect((await get(t, `/profiles/${p.id}/trail`)).json.status).toBe('no');
    });

    it('is for admins, for people of this shop, and for people who have an address', async () => {
      const t = await tenant();
      const p = await person(t, 'x');
      expect((await stop(await tenant(), p.id)).status).toBe(404);
      expect((await stop(t, 'not-a-uuid')).status).toBe(404);
      expect(await stop(t, (await person(t, 'phone-only', { email: null, phone: '+905550001122' })).id)).toMatchObject({ status: 409, json: { error: 'This person has no email address' } });
      await E.eraseCustomer(t.org, p.id, 'x');
      expect(await stop(t, p.id)).toMatchObject({ status: 409, json: { error: 'This customer\'s data was deleted' } });
      expect((await app.http(`/profiles/${p.id}/stop-emails`, { method: 'POST', body: {} })).status).toBe(401);
      const member = `member-${u()}`;
      await f.admin.query(
        `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
        [t.org, member, `${member}@example.com`]);
      expect((await app.http(`/profiles/${p.id}/stop-emails`, { method: 'POST', token: token(member, t.org), body: {} })).status).toBe(403);
    });
  });
});
