/**
 * The look of one website (PX-03, ADR-041) on real Postgres + HTTP. The website itself is a stub.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteBrandLook.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { brandReaderDeps } from '../../engage/website/brandReader.js';

const LOOK = {
  background: '#fff8f0', text: '#222222', accent: '#ff8000', button: '#c8102e', buttonText: '#ffffff', corners: 'round', font: 'elegant',
  logoUrl: 'https://cdn.shop.com/logo.png', iconUrl: 'https://cdn.shop.com/icon.png',
};

describe.skipIf(!adminUrl)('website look (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const realFetch = brandReaderDeps.fetch;
  const fetchPage = vi.fn();
  const u = () => Math.random().toString(36).slice(2, 10);
  interface Tn { org: string; admin: string; member: string; inst: string; origin: string }

  async function tenant(on = true): Promise<Tn> {
    const t = await f.provisionTenant(`Look ${u()}`);
    const org = t.organization.id;
    const admin = token(t.admin.authUserId, org);
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`]);
    const origin = `https://shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } });
    const inst = String(created.json.id);
    if (on) {
      await f.admin.query(
        `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
          WHERE organization_id = $1 AND id = $2`, [org, inst]);
      expect((await app.http(`/website/installations/${inst}/activate`, { token: admin, body: {} })).status).toBe(200);
    }
    return { org, admin, member: token(member, org), inst, origin };
  }
  const path = (inst: string, rest = '') => `/website/installations/${inst}/brand-look${rest}`;
  const save = (t: Tn, look: unknown, over: { token?: string; inst?: string } = {}) => app.http(path(over.inst ?? t.inst), { method: 'PUT', token: over.token ?? t.admin, body: { look } });
  const get = (t: Tn) => app.http(path(t.inst), { token: t.admin });
  const create = (t: Tn, body: object) => app.http(`/website/installations/${t.inst}/popup-campaigns`, { token: t.admin, body: { name: 'New', format: 'centered_modal', ...body } });

  let t: Tn;
  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    brandReaderDeps.fetch = fetchPage as never;
    f = await setupTenancyFixture(); app = await startEngageApp(); t = await tenant();
  }, 120_000);
  afterAll(async () => { delete process.env.ENGAGE_WEBSITE_ENVIRONMENT; brandReaderDeps.fetch = realFetch; await app?.close(); await f?.teardown(); });
  beforeEach(() => { fetchPage.mockReset(); });

  it('is empty at first, is saved, and is forgotten', async () => {
    expect((await get(t)).json).toEqual({ look: null });
    expect((await save(t, LOOK)).json).toEqual({ look: LOOK });
    expect((await get(t)).json).toEqual({ look: LOOK });
    expect((await save(t, null)).json).toEqual({ look: null });
    expect((await get(t)).json).toEqual({ look: null });
  });

  it('refuses a look with anything else in it, and a request without one', async () => {
    expect((await save(t, { ...LOOK, button: 'url(https://evil.example)' })).status).toBe(400);
    expect((await save(t, { ...LOOK, extra: 1 })).status).toBe(400);
    expect((await save(t, undefined)).status).toBe(400);
  });

  it('is for admins, and only for their own website', async () => {
    const other = await tenant();
    await save(other, LOOK);
    expect((await save(t, LOOK, { token: t.member })).status).toBe(403);
    for (const inst of [other.inst, randomUUID()]) {
      expect((await save(t, null, { inst })).status).toBe(404);
      expect((await app.http(path(inst), { token: t.admin })).status).toBe(404);
      expect((await app.http(path(inst, '/read'), { token: t.admin, body: {} })).status).toBe(404);
    }
    expect((await get(other)).json).toEqual({ look: LOOK });
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it('reads the website\'s own address and its styles, and saves nothing', async () => {
    fetchPage.mockImplementation(async (url: string) => (url.endsWith('.css')
      ? { url, body: Buffer.from('.btn{background:#c8102e}') } : { url, body: Buffer.from('<link rel="stylesheet" href="/a.css"><link rel=stylesheet href="https://fonts.googleapis.com/css">') }));
    const r = await app.http(path(t.inst, '/read'), { token: t.admin, body: { origin: 'https://evil.example' } });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ look: { button: '#c8102e' }, found: { colors: true } });
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([`${t.origin}/`, `${t.origin}/a.css`]);
    expect((await get(t)).json).toEqual({ look: null });
  });

  it('says that a website could not be read, and asks nothing of one that is not verified', async () => {
    fetchPage.mockResolvedValue({ error: 'http_403' });
    const r = await app.http(path(t.inst, '/read'), { token: t.admin, body: {} });
    expect(r.status).toBe(422);
    expect(r.json).toMatchObject({ code: 'site_unreadable' });
    fetchPage.mockClear();
    const off = await tenant(false);
    expect((await app.http(path(off.inst, '/read'), { token: off.admin, body: {} })).status).toBe(409);
    expect(fetchPage).not.toHaveBeenCalled();
    // It can still be filled in by hand.
    expect((await save(off, LOOK)).status).toBe(200);
  });

  it('stops reading after a few times a minute', async () => {
    const own = await tenant();
    fetchPage.mockResolvedValue({ error: 'timeout' });
    vi.stubEnv('ENGAGE_WEBSITE_BRAND_READ_PER_INSTALL_MIN', '2');
    const seen: number[] = [];
    for (let i = 0; i < 3; i += 1) seen.push((await app.http(path(own.inst, '/read'), { token: own.admin, body: {} })).status);
    vi.unstubAllEnvs();
    expect(seen).toEqual([422, 422, 429]);
  });

  it('a new pop-up starts with it only when asked, and an older one does not change', async () => {
    const own = await tenant();
    const plain = await create(own, { useBrandLook: true });
    expect((plain.json.draft as { designDocument: { root: { props: object } } }).designDocument.root.props).toEqual({});
    await save(own, LOOK);
    const dressed = await create(own, { useBrandLook: true });
    expect(dressed.json.draft).toMatchObject({ designDocument: { root: { props: { background: '#fff8f0', font: 'elegant', borderRadius: 24 } } } });
    const without = await create(own, {});
    expect((without.json.draft as { designDocument: { root: { props: object } } }).designDocument.root.props).toEqual({});
    const again = await app.http(`/website/installations/${own.inst}/popup-campaigns/${String(plain.json.id)}`, { token: own.admin });
    expect(JSON.stringify(again.json)).not.toContain('#fff8f0');
  });

  it('templates come in the look and with the address of the shop, and become the campaign as shown', async () => {
    const own = await tenant();
    interface Template { id: string; name: string; format: string; document: unknown; trigger: object; audienceRule: object; frequencyCaps: object }
    const list = async (query: string, who = own.admin) => {
      const r = await app.http(`/website/popup-templates${query}`, { token: who });
      return { status: r.status, ...(r.json as { templates: Template[]; hasLook: boolean }) };
    };
    const plain = await list(`?installation=${own.inst}&language=tr`);
    expect(plain.hasLook).toBe(false);
    expect(JSON.stringify(plain.templates)).toContain(`${own.origin}/`);
    expect(JSON.stringify(plain.templates)).not.toContain('//example.com');
    await save(own, LOOK);
    const dressed = await list(`?installation=${own.inst}&language=tr`);
    expect(dressed.hasLook).toBe(true);
    const first = dressed.templates.find((x) => x.id === 'first-order-discount')!;
    expect(JSON.stringify(first.document)).toContain('#fff8f0');
    expect(JSON.stringify((await list(`?installation=${own.inst}&colours=template`)).templates)).not.toContain('#fff8f0');

    const { name, format, trigger, audienceRule, frequencyCaps } = first;
    const made = await create(own, { name, format, trigger, audienceRule, frequencyCaps, designDocument: first.document, useBrandLook: true });
    expect(made.json).toMatchObject({ trigger, audienceRule, frequencyCaps, draft: { format, designDocument: first.document } });

    // Pages from before this change ask without a website. Another tenant's website stays unknown.
    expect((await list('')).templates).toHaveLength(30);
    expect((await list(`?installation=${t.inst}`)).status).toBe(404);
    expect((await list('?installation=nonsense')).status).toBe(404);
    expect((await list('?language=de')).status).toBe(400);
    expect((await list('', own.member)).status).toBe(403);
  });
});
