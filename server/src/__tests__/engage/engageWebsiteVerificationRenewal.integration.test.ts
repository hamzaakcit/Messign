/**
 * Automatic renewal of a website's domain proof (ADR-032) on real Postgres and the real engage router, with a fake DNS
 * resolver and file fetch: the proof that passed is looked at again before the window closes, and only a proof that is
 * still there moves it. Also the Settings attention item for a website whose renewal does not work.
 * ENGAGE_TEST_ADMIN_URL=postgresql://postgres@127.0.0.1:5433/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteVerificationRenewal.integration.test.ts
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { websiteVerifyDeps } from '../../engage/website/verification.js';
import { renewDueVerifications, renewVerification } from '../../engage/website/verificationRenewal.js';
import { getAttention } from '../../engage/settings/attention.js';
import { describeCondition } from '../../engage/ops/describe.js';

const DAY = 86_400_000;
type Method = 'dns' | 'file';

describe.skipIf(!adminUrl)('website verification renewal (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const logged: string[] = [];
  const u = () => Math.random().toString(36).slice(2, 10);

  // The fake internet: TXT records by name, and files by origin. A function is called for its answer, or its error.
  const txt = new Map<string, string[][] | (() => Promise<string[][]>)>();
  const files = new Map<string, string | (() => Promise<{ body: Buffer } | { error: string }>)>();
  const dnsError = (code: string) => Object.assign(new Error(code), { code });

  interface Site { org: string; admin: string; id: string; origin: string; record: string; token: string; method: Method }
  const path = (s: Pick<Site, 'id'>, rest = '') => `/website/installations/${s.id}${rest}`;
  const sql = (text: string, params: unknown[]) => f.admin.query(text, params);
  const age = (s: Pick<Site, 'id'>) => Promise.all([
    sql(`UPDATE engage.website_verification_checks SET checked_at = checked_at - interval '1 minute' WHERE installation_id = $1`, [s.id]),
    sql(`UPDATE engage.website_installations SET verification_challenge_set_at = verification_challenge_set_at - interval '1 minute' WHERE id = $1`, [s.id]),
  ]);
  const place = (s: Pick<Site, 'record' | 'origin'>, method: Method, code: string) =>
    (method === 'dns' ? txt.set(s.record, [[`messign-site-verify=${code}`]]) : files.set(s.origin, `${code}\n`));
  const unplace = (s: Site) => { txt.delete(s.record); files.delete(s.origin); };

  async function verifyByHand(s: Omit<Site, 'token' | 'method'>, method: Method): Promise<string> {
    await age(s);
    const code = String((await app.http(path(s, '/verification'), { token: s.admin, body: {} })).json.challengeToken);
    place(s, method, code);
    expect((await app.http(path(s, '/verification/check'), { token: s.admin, body: { method } })).json).toMatchObject({ passed: true, automatic: false });
    return code;
  }
  /** A website an admin verified and turned on, through the API. */
  async function verified(method: Method = 'dns', activate = true): Promise<Site> {
    const t = await f.provisionTenant(`Renew ${u()}`);
    const org = t.organization.id;
    const admin = token(t.admin.authUserId, org);
    const host = `shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: admin, body: { origin: `https://${host}`, environment: 'production' } });
    const base = { org, admin, id: String(created.json.id), origin: `https://${host}`, record: `_messign-site.${host}` };
    const code = await verifyByHand(base, method);
    if (activate) expect((await app.http(path(base, '/activate'), { token: admin, body: {} })).status).toBe(200);
    return { ...base, token: code, method };
  }
  /** Moves the whole history back, so the window closes in `days` and the 24-hour challenge is long over. */
  async function closesIn(s: Site, days: number): Promise<void> {
    const { at } = await row(s);
    const back = (at.getTime() - Date.now()) / DAY - days;
    await sql(`UPDATE engage.website_installations SET verified_at = verified_at - $2 * interval '1 day', verification_expires_at = verification_expires_at - $2 * interval '1 day',
                 verification_challenge_expires_at = verification_challenge_expires_at - $2 * interval '1 day', verification_challenge_set_at = verification_challenge_set_at - $2 * interval '1 day' WHERE id = $1`, [s.id, back]);
    await sql(`UPDATE engage.website_verification_checks SET checked_at = checked_at - $2 * interval '1 day' WHERE installation_id = $1`, [s.id, back]);
  }
  const row = async (s: Pick<Site, 'id'>) => (await sql(
    `SELECT verification_expires_at AS at, verification_status AS status, verification_proof_hash AS hash, verification_proof_method AS method FROM engage.website_installations WHERE id = $1`, [s.id])).rows[0] as { at: Date; status: string; hash: string | null; method: Method | null };
  const daysLeft = async (s: Site) => ((await row(s)).at.getTime() - Date.now()) / DAY;
  const automatic = async (s: Site) => (await sql(
    `SELECT method, passed, code FROM engage.website_verification_checks WHERE installation_id = $1 AND checked_by IS NULL ORDER BY checked_at`, [s.id])).rows as Array<{ method: Method; passed: boolean; code: string }>;
  const renew = (s: Site) => renewVerification(s.org, s.id, 'production');
  const attention = async (s: Site) => (await getAttention(s.org)).filter((i) => i.code === 'website_verification_lapsing');

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { logged.push(JSON.stringify(a)); });
    app = await startEngageApp();
  }, 90_000);
  beforeEach(() => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    clearWebsiteLimits();
    websiteVerifyDeps.txt = { resolveTxt: async (name) => {
      const v = txt.get(name);
      if (!v) throw dnsError('ENODATA');
      return typeof v === 'function' ? v() : v;
    } };
    websiteVerifyDeps.fetchFile = async (origin) => {
      const v = files.get(origin);
      if (v === undefined) return { error: 'http_404' };
      return typeof v === 'function' ? v() : { body: Buffer.from(v) };
    };
  });
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    websiteVerifyDeps.fetchFile = undefined;
    vi.restoreAllMocks();
    await app?.close();
    await f?.teardown();
  });

  describe('a proof that is still there', () => {
    it('keeps a live website live, and still reports it as verified', async () => {
      const s = await verified();
      expect((await app.http(path(s, '/mode'), { method: 'PUT', token: s.admin, body: { mode: 'live' } })).status).toBe(200);
      await closesIn(s, 3);
      expect(await renew(s)).toBe('renewed');
      expect(await daysLeft(s)).toBeGreaterThan(29.9);
      expect((await app.http(path(s), { method: 'GET', token: s.admin })).json).toMatchObject({ mode: 'live', status: 'active', verificationStatus: 'verified', verificationMethod: 'dns' });
    });

    it.each(['dns', 'file'] as const)('moves the window 30 days ahead after the code itself expired (%s)', async (method) => {
      const s = await verified(method);
      await closesIn(s, 3);
      await renewDueVerifications(1000);
      expect(await daysLeft(s)).toBeGreaterThan(29.9);
      expect(await daysLeft(s)).toBeLessThanOrEqual(30);
      expect(await automatic(s)).toEqual([{ method, passed: true, code: 'match' }]);
      expect((await app.http(path(s), { method: 'GET', token: s.admin })).json).toMatchObject({ status: 'active', verificationStatus: 'verified', verificationMethod: method });
      const checks = (await app.http(path(s, '/verification'), { method: 'GET', token: s.admin })).json.checks as Array<{ automatic: boolean }>;
      expect(checks.map((c) => c.automatic)).toEqual([true, false]);
    });

    it('keeps the site answered past the day the first window would have closed', async () => {
      const s = await verified();
      const siteKey = String((await app.http(path(s, '/keys'), { token: s.admin, body: {} })).json.siteKey);
      const resolve = async () => (await fetch(`${app.baseUrl}/website/v1/resolve`, { method: 'POST', headers: { 'content-type': 'application/json', origin: s.origin, 'x-site-key': siteKey }, body: '{}' })).status;
      for (let month = 0; month < 3; month++) {
        await closesIn(s, 1);
        expect(await renew(s)).toBe('renewed');
        await closesIn(s, 15);
        expect(await resolve()).toBe(200);
      }
      unplace(s);
      await closesIn(s, 1);
      expect(await renew(s)).toBe('failed');
      expect(await resolve()).toBe(200);
      await closesIn(s, -0.01);
      expect(await resolve()).toBe(403);
    });

    it('still looks for the proof that passed when a newer code was created and never checked', async () => {
      const s = await verified();
      await age(s);
      const newer = String((await app.http(path(s, '/verification'), { token: s.admin, body: {} })).json.challengeToken);
      await closesIn(s, 5);
      expect(await renew(s)).toBe('renewed');
      // The newer code alone is not a proof anyone accepted.
      place(s, 'dns', newer);
      await closesIn(s, 5);
      expect(await renew(s)).toBe('failed');
      expect((await automatic(s)).at(-1)).toMatchObject({ code: 'mismatch' });
    });

    it('follows the admin to a new proof and stops accepting the old one', async () => {
      const s = await verified('dns');
      const second = await verifyByHand(s, 'file');
      expect(second).not.toBe(s.token);
      expect((await row(s)).method).toBe('file');
      files.delete(s.origin); // only the first proof, the DNS record, is left
      await closesIn(s, 5);
      expect(await renew(s)).toBe('failed');
      expect(await automatic(s)).toEqual([{ method: 'file', passed: false, code: 'http_404' }]);
    });

    it('stores and logs only the hash of the code', async () => {
      const s = await verified();
      await closesIn(s, 5);
      await renew(s);
      expect((await row(s)).hash).toMatch(/^[0-9a-f]{64}$/);
      const stored = (await sql(`SELECT row_to_json(i)::text AS t FROM engage.website_installations i WHERE id = $1`, [s.id])).rows[0]!.t as string;
      expect(stored).not.toContain(s.token);
      expect(logged.join('\n')).not.toContain(s.token);
    });
  });

  describe('a proof that is not there', () => {
    it.each([
      ['is gone', 'absent', (s: Site) => unplace(s)],
      ['holds another code', 'mismatch', (s: Site) => place(s, 'dns', `msv_${'x'.repeat(43)}`)],
      ['is next to a second record', 'ambiguous', (s: Site) => { txt.set(s.record, [[`messign-site-verify=${s.token}`], ['messign-site-verify=other']]); }],
      ['cannot be looked up', 'lookup_failed', (s: Site) => { txt.set(s.record, async () => { throw dnsError('ETIMEOUT'); }); }],
    ])('leaves the open window exactly as it was when the record %s', async (_name, code, change) => {
      const s = await verified();
      await closesIn(s, 5);
      const before = await row(s);
      change(s);
      expect(await renew(s)).toBe('failed');
      expect(await row(s)).toEqual(before);
      expect(await automatic(s)).toEqual([{ method: 'dns', passed: false, code }]);
    });

    it('is tried again after six hours, and renews once the record is back', async () => {
      const s = await verified();
      await closesIn(s, 5);
      unplace(s);
      expect(await renew(s)).toBe('failed');
      place(s, 'dns', s.token);
      expect(await renew(s)).toBe('skipped');
      await sql(`UPDATE engage.website_verification_checks SET checked_at = checked_at - interval '7 hours' WHERE installation_id = $1`, [s.id]);
      await renewDueVerifications(1000);
      expect(await daysLeft(s)).toBeGreaterThan(29);
      expect((await automatic(s)).map((c) => c.passed)).toEqual([false, true]);
    });
  });

  describe('what is never renewed', () => {
    it('a window that is not close to its end', async () => {
      const s = await verified();
      await closesIn(s, 15);
      expect(await renew(s)).toBe('skipped');
      await renewDueVerifications(1000);
      expect(await automatic(s)).toEqual([]);
    });

    it('a window that has closed, also when the record is still there', async () => {
      const s = await verified();
      await closesIn(s, -0.01);
      await renewDueVerifications(1000);
      expect(await renew(s)).toBe('skipped');
      expect(await daysLeft(s)).toBeLessThan(0);
      expect(await automatic(s)).toEqual([]);
    });

    it('a website that was turned off', async () => {
      const s = await verified();
      await closesIn(s, 5);
      await app.http(path(s, '/disable'), { token: s.admin, body: {} });
      await renewDueVerifications(1000);
      expect(await renew(s)).toBe('skipped');
      expect(await daysLeft(s)).toBeLessThan(6);
    });

    it('a website with no remembered proof', async () => {
      const s = await verified();
      await closesIn(s, 5);
      await sql(`UPDATE engage.website_installations SET verification_proof_hash = NULL, verification_proof_method = NULL WHERE id = $1`, [s.id]);
      expect(await renew(s)).toBe('skipped');
    });

    it('a website of another environment, or any while the environment is not set', async () => {
      const s = await verified();
      await closesIn(s, 5);
      process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'staging';
      expect((await renewDueVerifications(1000)).due).toBe(0);
      expect(await renewVerification(s.org, s.id, 'staging')).toBe('skipped');
      delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
      expect((await renewDueVerifications(1000)).due).toBe(0);
      expect(await automatic(s)).toEqual([]);
    });

    it('another tenant\'s website', async () => {
      const [a, b] = [await verified(), await verified()];
      await closesIn(b, 5);
      expect(await renewVerification(a.org, b.id, 'production')).toBe('skipped');
      expect(await daysLeft(b)).toBeLessThan(6);
    });

    it.each([
      ['closes', (s: Site) => closesIn(s, -0.01)],
      ['belongs to a website that is turned off', (s: Site) => app.http(path(s, '/disable'), { token: s.admin, body: {} })],
      ['gets a new proof', (s: Site) => verifyByHand(s, 'file')],
    ])('a window that %s while the record is being read', async (_name, during) => {
      const s = await verified();
      await closesIn(s, 5);
      let after: Date | undefined;
      txt.set(s.record, async () => { await during(s); after = (await row(s)).at; return [[`messign-site-verify=${s.token}`]]; });
      expect(await renew(s)).toBe('skipped');
      expect((await row(s)).at).toEqual(after);
      expect(await automatic(s)).toEqual([]);
    });
  });

  it('goes on to the next website when one throws', async () => {
    const [bad, good] = [await verified('file'), await verified('file')];
    await closesIn(bad, 1);
    await closesIn(good, 2);
    files.set(bad.origin, async () => { throw new Error('boom'); });
    const s = await renewDueVerifications(1000);
    expect(s.error).toBe(1);
    expect(await daysLeft(bad)).toBeLessThan(2);
    expect(await daysLeft(good)).toBeGreaterThan(29);
    files.delete(bad.origin);
  });

  describe('the attention item', () => {
    it('comes in the last 7 days when renewal failed, turns critical when the window closes, and goes with a new proof', async () => {
      const s = await verified();
      unplace(s);
      await closesIn(s, 10);
      await renew(s);
      expect(await attention(s)).toEqual([]);
      await closesIn(s, 6);
      await renew(s);
      const [warning, ...rest] = await attention(s);
      expect(rest).toEqual([]);
      expect(warning).toMatchObject({ subject: s.id, severity: 'warning', data: { origin: s.origin, method: 'dns', reason: 'absent', closed: false } });
      expect((Date.now() - new Date(warning!.since!).getTime()) / DAY).toBeCloseTo(4, 1); // the first failure, not the last
      expect(describeCondition({ rule: warning!.code, subject: s.id, data: warning!.data })).toBe(`the domain proof of website ${s.id} closes within 7 days and could not be renewed (absent)`);

      await closesIn(s, -1);
      const [closed] = await attention(s);
      expect(closed).toMatchObject({ severity: 'critical', data: { reason: 'absent', closed: true } });
      expect(closed!.since).toBe((await row(s)).at.toISOString());

      await verifyByHand(s, 'dns');
      expect(await attention(s)).toEqual([]);
    });

    it('goes by itself once the record is back and a renewal passes', async () => {
      const s = await verified();
      await closesIn(s, 5);
      place(s, 'dns', 'wrong');
      await renew(s);
      expect((await attention(s))[0]!.data.reason).toBe('mismatch');
      place(s, 'dns', s.token);
      await sql(`UPDATE engage.website_verification_checks SET checked_at = checked_at - interval '7 hours' WHERE installation_id = $1`, [s.id]);
      expect(await renew(s)).toBe('renewed');
      expect(await attention(s)).toEqual([]);
    });

    it('also comes when the job never looked, or when there is no proof to look for', async () => {
      const s = await verified();
      await closesIn(s, 5);
      expect((await attention(s))[0]).toMatchObject({ severity: 'warning', since: null, data: { reason: 'not_checked' } });
      await sql(`UPDATE engage.website_installations SET verification_proof_hash = NULL, verification_proof_method = NULL WHERE id = $1`, [s.id]);
      expect((await attention(s))[0]).toMatchObject({ data: { reason: 'no_proof', method: null } });
    });

    it('says nothing about a website that is not on, and is shown by the route to its own admin only', async () => {
      const pending = await verified('dns', false);
      await closesIn(pending, 2);
      expect(await attention(pending)).toEqual([]);
      const s = await verified();
      await closesIn(s, 2);
      const items = (await app.http('/settings/attention', { method: 'GET', token: s.admin })).json.items as Array<{ code: string; subject: string }>;
      expect(items).toMatchObject([{ code: 'website_verification_lapsing', subject: s.id }]);
      expect((await app.http('/settings/attention', { method: 'GET', token: pending.admin })).json).toEqual({ items: [] });
      await app.http(path(s, '/disable'), { token: s.admin, body: {} });
      expect(await attention(s)).toEqual([]);
    });
  });

  it('migration 167 remembers the proof of windows that were open before it, unless the code was replaced since', async () => {
    const backfill = /UPDATE engage\.website_installations AS i[\s\S]*?;/.exec(readFileSync(new URL('../../migrations/167_engage_website_verification_renewal.sql', import.meta.url), 'utf8'))![0];
    const [kept, replaced] = [await verified('file'), await verified('dns')];
    await age(replaced);
    await app.http(path(replaced, '/verification'), { token: replaced.admin, body: {} });
    const before = await row(kept);
    for (const s of [kept, replaced]) await sql(`UPDATE engage.website_installations SET verification_proof_hash = NULL, verification_proof_method = NULL WHERE id = $1`, [s.id]);
    await f.admin.query(backfill);
    expect(await row(kept)).toEqual(before);
    expect(await row(replaced)).toMatchObject({ hash: null, method: null });
  });
});
