/**
 * The parts of PX-16 (ADR-061) on real Postgres + HTTP: a design with all of them is saved, published and reaches a
 * website as it was made, and the check of a video belongs to admins of that website.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupNewParts.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { videoCheckDeps } from '../../engage/website/videoCheck.js';

const image = (id: string, props: object = {}) => ({ id, type: 'image', props: { src: 'https://shop.example/a.jpg', alt: 'Kitap', ...props } });
const DESIGN = {
  schemaVersion: 'popup-v1',
  root: {
    id: 'root', type: 'container', props: { background: '#14213d', mediaPicture: 'https://shop.example/bg.jpg', mediaVideo: 'https://shop.example/bg.mp4', mediaVeil: 40 },
    children: [
      { id: 'badge', type: 'corner_badge', props: { text: '%50 indirim', corner: 'right' } },
      { id: 'pictures', type: 'carousel', props: { height: 200 }, children: [image('one'), image('two', { zoom: 150, focusX: 20, effect: 'duotone', effectColor: '#112233' })] },
      { id: 'rating', type: 'testimonial', props: { stars: 4.5, quote: 'Çok hızlı geldi', author: 'Test Müşteri' } },
      { id: 'delivery', type: 'icon', props: { icon: 'truck', text: 'Ücretsiz kargo' } },
      { id: 'progress', type: 'step_progress', props: { look: 'dots' } },
    ],
  },
};

describe.skipIf(!adminUrl)('new pop-up parts (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const realFetch = videoCheckDeps.fetch;
  const fetchFile = vi.fn();
  const u = () => Math.random().toString(36).slice(2, 10);
  interface Tn { admin: string; member: string; inst: string; origin: string; siteKey: string }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Parts ${u()}`);
    const org = t.organization.id;
    const admin = token(t.admin.authUserId, org);
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`]);
    const origin = `https://shop-${u()}.example.com`;
    const inst = String((await app.http('/website/installations', { token: admin, body: { origin, environment: 'production', label: 'Shop' } })).json.id);
    await f.admin.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [org, inst]);
    expect((await app.http(`/website/installations/${inst}/activate`, { token: admin, body: {} })).status).toBe(200);
    expect((await app.http(`/website/installations/${inst}/mode`, { token: admin, method: 'PUT', body: { mode: 'live' } })).status).toBe(200);
    const siteKey = String((await app.http(`/website/installations/${inst}/keys`, { token: admin, body: {} })).json.siteKey);
    return { admin, member: token(member, org), inst, origin, siteKey };
  }

  let t: Tn;
  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    videoCheckDeps.fetch = fetchFile as never;
    f = await setupTenancyFixture(); app = await startEngageApp(); t = await tenant();
  }, 120_000);
  afterAll(async () => { delete process.env.ENGAGE_WEBSITE_ENVIRONMENT; videoCheckDeps.fetch = realFetch; await app?.close(); await f?.teardown(); });
  beforeEach(() => { fetchFile.mockReset(); });

  it('a design with all of them is saved, published, and reaches the website as it was made', async () => {
    const base = `/website/installations/${t.inst}/popup-campaigns`;
    const created = await app.http(base, { token: t.admin, body: { name: 'Parts', format: 'centered_modal' } });
    const id = String(created.json.id);
    const saved = await app.http(`${base}/${id}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: DESIGN } });
    expect(saved.status, JSON.stringify(saved.json)).toBe(200);
    expect((await app.http(`${base}/${id}/publish`, { token: t.admin, body: {} })).status).toBe(200);
    expect((await app.http(`${base}/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    const r = await fetch(`${app.baseUrl}/website/v1/popup-campaigns`, { headers: { origin: t.origin, 'x-site-key': t.siteKey } });
    const answer = await r.text();
    expect(r.status, answer).toBe(200);
    const { campaigns } = JSON.parse(answer) as { campaigns: Array<{ variants: Array<{ designDocument: unknown }> }> };
    expect(campaigns[0]!.variants[0]!.designDocument).toEqual(DESIGN);
  });

  it('a design with something else in them is refused', async () => {
    const base = `/website/installations/${t.inst}/popup-campaigns`;
    const id = String((await app.http(base, { token: t.admin, body: { name: 'Bad', format: 'centered_modal' } })).json.id);
    const bad = { ...DESIGN, root: { ...DESIGN.root, props: { mediaVideo: 'javascript:alert(1)' } } };
    expect((await app.http(`${base}/${id}/draft`, { token: t.admin, method: 'PUT', body: { designDocument: bad } })).status).toBe(400);
  });

  it('looks at a video for an admin of this website, and for nobody else', async () => {
    fetchFile.mockResolvedValue({ body: Buffer.from('\0\0\0\x20ftypisom', 'latin1'), url: 'https://shop.example/a.mp4' });
    const look = (who: string, inst = t.inst, body: object = { url: 'https://shop.example/a.mp4' }) => app.http(`/website/installations/${inst}/video-check`, { token: who, body });
    expect(await look(t.admin)).toMatchObject({ status: 200, json: { kind: 'video', sizeBytes: 12 } });
    expect((await look(t.admin, t.inst, {})).status).toBe(400);
    const calls = fetchFile.mock.calls.length;
    const other = await tenant();
    expect((await look(t.member)).status).toBe(403);
    for (const inst of [other.inst, randomUUID()]) expect((await look(t.admin, inst)).status).toBe(404);
    expect((await look(t.admin, 'x')).status).toBe(400);
    expect(fetchFile).toHaveBeenCalledTimes(calls);
  });
});
