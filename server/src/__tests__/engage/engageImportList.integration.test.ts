/**
 * A list of customers without customer numbers (LW-03, ADR-063), on real Postgres: who a row is, what a file may not
 * change, and the numbers in people that the screen shows before anything is written.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageImportList
 */
import { randomBytes } from 'crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

const queued: Array<Record<string, unknown>> = [];
vi.mock('../../services/jobQueue.js', () => ({
  JOB_NAMES: { ENGAGE_IMPORT: 'engage/import' },
  enqueueJob: async (_name: string, data: Record<string, unknown>) => { queued.push(data); return 'job-1'; },
  registerJobHandler: async () => 'w1',
}));

describe.skipIf(!adminUrl)('a list without customer numbers (real Postgres)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let A: string; let B: string; let tokA: string;
  let run: typeof import('../../engage/import/run.js');
  let profiles: typeof import('../../engage/profiles.js');
  const H = 'email,first_name,last_name,consent_email,consent_recorded_at,consent_evidence_ref\n';
  const u = () => Math.random().toString(36).slice(2, 8);
  const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();
  const sql = (org: string, text: string, params: unknown[] = []) => f.engage.withEngageTenant(org, (c) => c.query(text, params));
  const list = (csv: string, opts: { dryRun?: boolean; org?: string; importId?: string } = {}) =>
    run.runImport(opts.org ?? A, 'profiles', H + csv, { match: 'email', dryRun: opts.dryRun, importId: opts.importId });
  const yes = (email: string, ago = 30, name = 'Ayşe,Kaya') => `${email},${name},granted,${day(ago)},At checkout\n`;
  const who = async (email: string, org = A) => (await sql(org,
    `SELECT p.id, p.external_id, p.attributes, cs.status, (SELECT count(*)::int FROM engage.consents k WHERE k.profile_id = p.id) AS answers
       FROM engage.identifiers i JOIN engage.profiles p ON p.id = i.profile_id
       LEFT JOIN engage.consent_state cs ON cs.profile_id = p.id AND cs.channel = 'email'
      WHERE i.type = 'email' AND i.is_active AND i.value_normalized = $1`, [email])).rows[0];
  const people = async (org = A) => (await sql(org, 'SELECT count(*)::int AS n FROM engage.profiles')).rows[0].n as number;

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex'); // deleting a person's data needs it
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
    run = await import('../../engage/import/run.js');
    profiles = await import('../../engage/profiles.js');
    app = await startEngageApp();
    A = f.A.organization.id; B = f.B.organization.id;
    tokA = token(f.A.admin.authUserId, A);
  }, 90_000);
  afterAll(async () => { vi.restoreAllMocks(); await app?.close(); await f?.teardown(); });

  describe('who a row is', () => {
    it('adds new people with an ID of our own, their name and their yes; the same file again changes nothing', async () => {
      const x = u();
      const csv = yes(`a-${x}@example.com`) + `b-${x}@example.com,Mert,Polat,,,\n`;
      const first = await list(csv);
      expect(first.counts.people).toEqual({ added: 2, known: 0, emailable: 1, stopped: 0 });
      const a = await who(`a-${x}@example.com`);
      expect(a).toMatchObject({ status: 'granted', answers: 1, attributes: { first_name: 'Ayşe', last_name: 'Kaya' } });
      expect(a.external_id).toMatch(/^list_[0-9a-f-]{36}$/);
      const again = await list(csv);
      expect(again.counts.people).toEqual({ added: 0, known: 2, emailable: 1, stopped: 0 });
      expect(await who(`a-${x}@example.com`)).toEqual(a);
    });

    it('updates somebody the store already sent, and keeps their customer number', async () => {
      const x = u(); const email = `s-${x}@example.com`;
      await profiles.upsertProfile(A, { externalId: `shop-${x}`, email, attributes: { city: 'Izmir' } });
      const r = await list(yes(email.toUpperCase()));
      expect(r.counts.people).toEqual({ added: 0, known: 1, emailable: 1, stopped: 0 });
      expect(await who(email)).toMatchObject({ external_id: `shop-${x}`, status: 'granted', attributes: { city: 'Izmir', first_name: 'Ayşe' } });
    });

    it('counts a person once however often the file repeats them, also far apart', async () => {
      const x = u(); const email = `twice-${x}@example.com`;
      const filler = Array.from({ length: 600 }, (_, i) => `f${i}-${x}@example.com,,,,,`).join('\n');
      const r = await list(`${yes(email)}${filler}\n${email},Ayşe,Demir,not_given,,\n`);
      expect(r.counts).toMatchObject({ rows: 602, merged_duplicates: 1, rows_rejected: 0, people: { added: 601, known: 0, emailable: 1, stopped: 0 } });
      expect(await who(email), 'an empty box on another row does not undo the yes').toMatchObject({ status: 'granted', attributes: { last_name: 'Demir' } });
    });

    it('leaves out rows without a usable address and names their lines, never the address', async () => {
      const x = u();
      const r = await list(`${yes(`ok-${x}@example.com`)}broken-${x}@,Selin,Kurt,,,\n,Onur,Acar,,,\n`);
      expect(r.counts).toMatchObject({ rows_rejected: 2, people: { added: 1 } });
      expect(r.counts.problems).toEqual({ invalid_email: { rows: 1, lines: [3] }, missing_email: { rows: 1, lines: [4] } });
      expect(JSON.stringify(r)).not.toContain(`broken-${x}`);
    });

    it('another shop with the same address has its own person', async () => {
      const x = u(); const email = `both-${x}@example.com`;
      await list(yes(email)); await list(`${email},,,,,\n`, { org: B });
      const [a, b] = [await who(email), await who(email, B)];
      expect(a.id).not.toBe(b.id);
      expect(b.status).toBeNull();
    });

    it('never brings back somebody whose data was deleted', async () => {
      const x = u(); const email = `gone-${x}@example.com`;
      await list(yes(email));
      const { eraseCustomer } = await import('../../engage/customerData.js');
      const before = await who(email);
      await eraseCustomer(A, before.id, before.external_id);
      const n = await people();
      const r = await list(yes(email));
      expect(r.counts).toMatchObject({ created: 0, rows_rejected: 1, problems: { profile_erased: { rows: 1, lines: [2] } }, people: { added: 0, known: 0 } });
      expect(await people()).toBe(n);
      expect(await who(email)).toBeUndefined();
    });

    it('refuses a file that has customer numbers after all, and one without an email column', async () => {
      await expect(run.runImport(A, 'profiles', 'external_id,email\n1,a@example.com\n', { match: 'email' })).rejects.toThrow(/customer numbers/);
      await expect(run.runImport(A, 'profiles', 'first_name\nAyşe\n', { match: 'email' })).rejects.toThrow(/email/);
      await expect(run.runImport(A, 'profiles', 'email\na@example.com\n'), 'without match=email a number is needed, as before').rejects.toThrow(/external_id/);
    });
  });

  describe('what a file may not change', () => {
    it('a yes never undoes an unsubscribe, however new its date is, and does not pile up in the ledger', async () => {
      const x = u(); const email = `left-${x}@example.com`;
      await list(yes(email, 40));
      const { id } = await who(email);
      await profiles.recordConsent(A, id, { channel: 'email', status: 'revoked', source: 'unsubscribe_link', recordedAt: new Date(Date.now() - 10 * 86400_000) });
      for (let i = 0; i < 2; i++) {
        const r = await list(yes(email, 0));
        expect(r.counts).toMatchObject({ consents_recorded: 0, consents_skipped: 1, problems: { consent_said_no: { rows: 1, lines: [2] } }, people: { known: 1, emailable: 0 } });
      }
      expect(await who(email)).toMatchObject({ status: 'revoked', answers: 2 });
    });

    it('nor a no from a web form after which the shop also said no', async () => {
      const x = u(); const email = `form-${x}@example.com`;
      await list(yes(email, 40));
      const { id } = await who(email);
      await profiles.recordConsent(A, id, { channel: 'email', status: 'revoked', source: 'web', recordedAt: new Date(Date.now() - 9 * 86400_000) });
      await profiles.recordConsent(A, id, { channel: 'email', status: 'revoked', source: 'api', recordedAt: new Date(Date.now() - 5 * 86400_000) });
      await list(yes(email, 1));
      expect((await who(email)).status).toBe('revoked');
    });

    it('a newer yes replaces a no that only the shop sent; an older one does not', async () => {
      const x = u(); const email = `store-${x}@example.com`;
      await list(yes(email, 60));
      const { id } = await who(email);
      await profiles.recordConsent(A, id, { channel: 'email', status: 'revoked', source: 'api', recordedAt: new Date(Date.now() - 20 * 86400_000) });
      expect((await list(yes(email, 30))).counts.problems).toHaveProperty('consent_said_no');
      expect((await who(email)).status).toBe('revoked');
      expect((await list(yes(email, 5))).counts.people).toMatchObject({ emailable: 1 });
      expect((await who(email)).status).toBe('granted');
    });

    it('"the shop has no yes" takes back a yes from the shop, but not one the person gave on a form', async () => {
      const x = u(); const shop = `box-${x}@example.com`; const form = `popup-${x}@example.com`;
      await list(yes(shop) + `${form},,,,,\n`);
      await profiles.recordConsent(A, (await who(form)).id, { channel: 'email', status: 'granted', source: 'web', evidence: { form: 'pop-up' } });
      const csv = `${shop},,,not_given,,\n${form},,,not_given,,\nnew-${x}@example.com,,,not_given,,\n`;
      const r = await list(csv);
      expect(r.counts.people).toEqual({ added: 1, known: 2, emailable: 1, stopped: 1 });
      expect((await who(shop)).status).toBe('revoked');
      expect((await who(form)).status).toBe('granted');
      expect((await who(`new-${x}@example.com`)), 'no yes is not a no').toMatchObject({ status: null, answers: 0 });
      expect((await list(csv)).counts.people).toMatchObject({ stopped: 0 });
      expect((await who(shop)).answers).toBe(2);
    });

    it('a real refusal in the file always counts', async () => {
      const x = u(); const email = `no-${x}@example.com`;
      await list(`${email},,,,,\n`);
      await profiles.recordConsent(A, (await who(email)).id, { channel: 'email', status: 'granted', source: 'web', evidence: { form: 'pop-up' } });
      const r = await list(`${email},,,revoked,,\n`);
      expect(r.counts.people).toMatchObject({ emailable: 0, stopped: 1 });
      expect((await who(email)).status).toBe('revoked');
    });

    it('a refusal without a date counts even when the clock of the last yes was ahead; one that is older than the yes does not', async () => {
      const x = u(); const email = `clock-${x}@example.com`;
      await list(`${email},,,,,\n`);
      await sql(A, `INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence, recorded_at)
                    VALUES ($1, $2, 'email', 'granted', 'web', '{"form":"pop-up"}', now() + interval '3 seconds')`, [A, (await who(email)).id]);
      const old = await list(`${email},,,revoked,${day(20)},\n`);
      expect(old.counts.people).toMatchObject({ emailable: 1, stopped: 0 });
      expect((await who(email)).answers, 'nothing is written that has no effect').toBe(1);
      const now = await list(`${email},,,revoked,,\n`);
      expect(now.counts.people).toMatchObject({ emailable: 0, stopped: 1 });
      expect((await who(email)).status).toBe('revoked');
    });

    it('a yes without its date adds the person without a yes', async () => {
      const x = u();
      const r = await list(`nodate-${x}@example.com,,,granted,,At checkout\n`);
      expect(r.counts).toMatchObject({ people: { added: 1, emailable: 0 }, problems: { consent_evidence_missing: { rows: 1, lines: [2] } } });
    });

    it('an address that bounced or complained is not counted as reachable', async () => {
      const x = u(); const email = `bounce-${x}@example.com`;
      await profiles.addSuppression(A, 'email', email, 'hard_bounce');
      expect((await list(yes(email))).counts.people).toMatchObject({ added: 1, emailable: 0 });
    });
  });

  describe('the check before it', () => {
    it('gives the numbers of the real run and writes nothing', async () => {
      const x = u(); const known = `k-${x}@example.com`;
      await list(yes(known));
      const csv = `${known},,,not_given,,\n${yes(`n1-${x}@example.com`)}n2-${x}@example.com,,,,,\nbad\n${yes(`n1-${x}@example.com`)}`;
      const before = { n: await people(), known: await who(known) };
      const check = await list(csv, { dryRun: true });
      expect({ n: await people(), known: await who(known) }).toEqual(before);
      expect(check.counts).toMatchObject({ rows: 5, merged_duplicates: 1, rows_rejected: 1, people: { added: 2, known: 1, emailable: 1, stopped: 1 } });
      expect((await list(csv)).counts).toEqual(check.counts);
    });

    it('two lists with the same new people at the same time end as one set of people', async () => {
      const x = u();
      const rows = Array.from({ length: 700 }, (_, i) => yes(`p${i}-${x}@example.com`));
      const [a, b, c] = await Promise.all([list(rows.join('')), list([...rows].reverse().join('')), list(rows.join(''), { dryRun: true })]);
      expect(a.counts.people!.added + b.counts.people!.added).toBe(700);
      for (const r of [a, b, c]) expect(r.counts.people).toMatchObject({ emailable: 700 });
      expect((await sql(A, `SELECT count(*)::int AS n FROM engage.identifiers WHERE value_normalized LIKE $1`, [`p%-${x}@example.com`])).rows[0].n).toBe(700);
    });

    it('a shop writes one list at a time, and another shop does not wait for it', async () => {
      const x = u();
      const ended: string[] = [];
      let begun = (): void => {}; let goOn = (): void => {};
      const hasBegun = new Promise<void>((r) => { begun = r; });
      const mayGoOn = new Promise<void>((r) => { goOn = r; });
      const first = run.runImport(A, 'profiles', H + yes(`one-${x}@example.com`), { match: 'email', onChunk: async () => { begun(); await mayGoOn; } })
        .then(() => ended.push('first'));
      await hasBegun;
      const second = list(yes(`two-${x}@example.com`)).then(() => ended.push('second'));
      const check = list(yes(`three-${x}@example.com`), { dryRun: true }).then(() => ended.push('check'));
      await list(yes(`one-${x}@example.com`), { org: B }).then(() => ended.push('other shop'));
      await new Promise((r) => setTimeout(r, 400)); // long enough for the two others, if they did not wait
      const beforeTheFirstEnded = [...ended];
      goOn();
      await Promise.all([first, second, check]);
      expect(beforeTheFirstEnded).toEqual(['other shop']);
    });

    it('counts a long list quickly for a new shop, which the database has no statistics about', async () => {
      const x = u();
      for (const t of ['identifiers', 'consent_state', 'suppressions']) await f.admin.query(`ALTER TABLE engage.${t} SET (autovacuum_enabled = false)`);
      await list(Array.from({ length: 8000 }, (_, i) => yes(`long${i}-${x}@example.com`)).join(''));
      const { countEmailable } = await import('../../engage/import/importers.js');
      const ids = (await sql(A, `SELECT profile_id FROM engage.identifiers WHERE value_normalized LIKE $1`, [`long%-${x}@example.com`])).rows.map((r) => r.profile_id as string);
      const began = Date.now();
      expect(await f.engage.withEngageTenant(A, (c) => countEmailable(c, A, ids))).toBe(8000);
      expect(Date.now() - began, 'a tenth of a second here; five seconds when everybody is compared with everybody').toBeLessThan(2000);
    }, 60_000);

    it('a sign-up with the same address in the same moment does not stop the list', async () => {
      const x = u();
      const emails = Array.from({ length: 60 }, (_, i) => `race${i}-${x}@example.com`);
      const [r] = await Promise.all([
        list(emails.map((e) => yes(e)).join('')),
        ...emails.map((email) => profiles.upsertProfile(A, { externalId: `web-${email}`, email }).catch((err: unknown) => {
          expect(err, 'the other side may be told that the address is taken').toBeTruthy();
        })),
      ]);
      expect(r.counts.people!.added + r.counts.people!.known).toBe(60);
      expect(r.counts.people!.emailable).toBe(60);
    }, 30_000);
  });

  describe('HTTP and the job', () => {
    const post = (path: string, body: string) => fetch(`${app.baseUrl}${path}`, { method: 'POST', headers: { 'content-type': 'text/csv; charset=utf-8', authorization: `Bearer ${tokA}` }, body });

    it('passes match=email to the job, and every yes leads back to the upload', async () => {
      queued.length = 0;
      const x = u(); const email = `http-${x}@example.com`;
      const res = await post('/imports?kind=profiles&match=email', H + yes(email));
      expect(res.status).toBe(202);
      const { id } = (await res.json()) as { id: string };
      expect(queued).toEqual([{ importId: id, organizationId: A, match: 'email' }]);
      await run.runImportJob(queued[0] as { importId: string; organizationId: string; match: 'email' });
      const mine = await app.http(`/imports/${id}`, { token: tokA });
      expect(mine.json).toMatchObject({ status: 'completed', counts: { people: { added: 1, known: 0, emailable: 1, stopped: 0 } } });
      expect((await sql(A, `SELECT evidence FROM engage.consents WHERE profile_id = $1`, [(await who(email)).id])).rows[0].evidence)
        .toMatchObject({ evidence_ref: 'At checkout', import_id: id });
    });

    it('refuses an unknown match, and orders by email', async () => {
      expect((await post('/imports?kind=profiles&match=phone', `${H}`)).status).toBe(400);
      expect((await post('/imports?kind=orders&match=email', `${H}`)).status).toBe(400);
    });

    it('the customer list shows the name', async () => {
      const x = u(); const email = `named-${x}@example.com`;
      await list(`${yes(email)}half-${x}@example.com,Ece,,,,\nnone-${x}@example.com,,,,,\n`);
      const name = async (q: string) => ((await app.http(`/profiles?q=${encodeURIComponent(q)}`, { token: tokA })).json.profiles as Array<{ name: string | null }>)[0]!.name;
      expect(await name(email)).toBe('Ayşe Kaya');
      expect(await name(`half-${x}@example.com`)).toBe('Ece');
      expect(await name(`none-${x}@example.com`)).toBeNull();
    });
  });
});
