/**
 * POST /website/installations/:id/popup-campaigns/ai-draft (WP 8K) on real Postgres + HTTP, with the model replaced by a
 * stub that records every prompt.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePopupAiDraft.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { AiBudgetExceededError } from '../../services/ai/metering.js';

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock('../../services/ai/gateway.js', async () => ({
  generateText: generate,
  AiBudgetExceededError: (await import('../../services/ai/metering.js')).AiBudgetExceededError,
}));

const BRIEF = 'İlk siparişe %10 indirim, kod HOSGELDIN10. E-posta adresini iste.';
const ANSWER = {
  name: 'Hoş geldin indirimi', format: 'slide_in', trigger: 'exit_intent', heading: 'İlk siparişinize %10 indirim', text: 'Kodu e-posta adresinizle alın.',
  button: 'Kodu al', fields: ['email'], coupon: 'HOSGELDIN10', success: 'Teşekkürler!',
};

describe.skipIf(!adminUrl)('AI pop-up drafts (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);
  interface Tn { org: string; admin: string; member: string; inst: string }

  async function tenant(on = true): Promise<Tn> {
    const t = await f.provisionTenant(`PopupAi ${u()}`);
    const org = t.organization.id;
    const admin = token(t.admin.authUserId, org);
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`]);
    const created = await app.http('/website/installations', { token: admin, body: { origin: `https://shop-${u()}.example.com`, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const inst = String(created.json.id);
    if (on) {
      await f.admin.query(
        `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
          WHERE organization_id = $1 AND id = $2`, [org, inst]);
      expect((await app.http(`/website/installations/${inst}/activate`, { token: admin, body: {} })).status).toBe(200);
    }
    return { org, admin, member: token(member, org), inst };
  }
  const ask = (t: Tn, body: Record<string, unknown> = {}, over: { token?: string; inst?: string } = {}) =>
    app.http(`/website/installations/${over.inst ?? t.inst}/popup-campaigns/ai-draft`, { token: over.token ?? t.admin, body: { brief: BRIEF, language: 'tr', ...body } });
  const campaigns = async (t: Tn) => (await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_popup_campaigns WHERE organization_id = $1`, [t.org])).rows[0].n as number;

  let t: Tn;
  beforeAll(async () => { process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production'; f = await setupTenancyFixture(); app = await startEngageApp(); t = await tenant(); }, 120_000);
  afterAll(async () => { delete process.env.ENGAGE_WEBSITE_ENVIRONMENT; await app?.close(); await f?.teardown(); });
  beforeEach(() => { generate.mockReset(); generate.mockResolvedValue(JSON.stringify(ANSWER)); });

  it('makes a draft that nobody sees yet, marked as written by AI', async () => {
    const r = await ask(t);
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({
      name: 'Hoş geldin indirimi', status: 'draft', current: null, trigger: { type: 'exit_intent' },
      frequencyCaps: { maxImpressionsPerSession: 1, suppressAfterConversion: true }, draft: { format: 'slide_in', createdVia: 'ai_draft', isDraft: true },
    });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ tenantId: t.org, prompt: expect.stringContaining(BRIEF) }));
  });

  it.each([
    ['page_load', { type: 'page_load' }], ['delay', { type: 'delay', afterSeconds: 10 }],
    ['scroll_percentage', { type: 'scroll_percentage', percent: 50 }], ['exit_intent', { type: 'exit_intent' }],
  ])('saves a draft for every moment the AI can choose: %s', async (trigger, saved) => {
    generate.mockResolvedValue(JSON.stringify({ ...ANSWER, trigger }));
    const r = await ask(t);
    expect(r.status).toBe(201);
    expect(r.json.trigger).toEqual(saved);
  });

  it('saves the look the AI chose', async () => {
    const look = { background: '#0b0b0b', text: '#ffffff', button: '#d5001c', button_text: '#ffffff', corners: 'square' };
    generate.mockResolvedValue(JSON.stringify({ ...ANSWER, look }));
    const r = await ask(t, { brief: `${BRIEF} Porsche design` });
    expect(r.status).toBe(201);
    expect(r.json.draft).toMatchObject({ designDocument: { root: { props: { background: '#0b0b0b', color: '#ffffff', borderRadius: 0 } } } });
    expect(JSON.stringify(r.json.draft)).toContain('"background":"#d5001c"');
  });

  it('does not send the link to the model, and uses it for the button', async () => {
    generate.mockResolvedValue(JSON.stringify({ ...ANSWER, fields: [], success: '' }));
    const r = await ask(t, { link: 'https://shop.example.com/firsat' });
    expect(r.status).toBe(201);
    expect(JSON.stringify(r.json.draft)).toContain('https://shop.example.com/firsat');
    expect(JSON.stringify(generate.mock.calls)).not.toContain('firsat');
  });

  it.each([
    ['a short description', { brief: 'indirim' }], ['an unknown language', { language: 'de' }],
    ['a script as link', { link: 'javascript:alert(1)' }], ['an email address', { brief: 'Ayşe için indirim yaz: ayse@example.com' }],
    ['a phone number', { brief: 'Müşteri 0532 123 45 67 numarasını arasın' }],
  ])('refuses %s before the model is asked', async (_what, body) => {
    const before = await campaigns(t);
    expect((await ask(t, body)).status).toBe(400);
    expect(generate).not.toHaveBeenCalled();
    expect(await campaigns(t)).toBe(before);
  });

  it('is for admins, and only for their own website', async () => {
    const other = await tenant();
    expect((await ask(t, {}, { token: t.member })).status).toBe(403);
    expect((await ask(t, {}, { inst: other.inst })).status).toBe(404);
    expect((await ask(t, {}, { inst: randomUUID() })).status).toBe(404);
    expect(generate).not.toHaveBeenCalled();
  });

  it('asks the model nothing for a website that is not verified and turned on', async () => {
    const off = await tenant(false);
    expect((await ask(off)).status).toBe(409);
    expect(generate).not.toHaveBeenCalled();
  });

  it('saves nothing when the answer is refused, and says why without repeating it', async () => {
    const before = await campaigns(t);
    generate.mockResolvedValue(JSON.stringify({ ...ANSWER, heading: '%70 indirim' }));
    const invented = await ask(t);
    expect(invented.status).toBe(422);
    expect(invented.json).toMatchObject({ code: 'ai_rejected', reasons: ['number_not_in_brief'] });
    expect(JSON.stringify(invented.json)).not.toContain('70');
    generate.mockResolvedValue('Sorry, I cannot do that.');
    expect((await ask(t)).json).toMatchObject({ reasons: ['output_not_valid'] });
    expect(await campaigns(t)).toBe(before);
  });

  it('answers 402 when the budget is used up and 502 when the model fails', async () => {
    const before = await campaigns(t);
    generate.mockRejectedValue(new AiBudgetExceededError(t.org));
    expect((await ask(t)).status).toBe(402);
    generate.mockRejectedValue(new Error('provider said: %10 indirim'));
    const down = await ask(t);
    expect(down.status).toBe(502);
    expect(JSON.stringify(down.json)).not.toContain('provider said');
    expect(await campaigns(t)).toBe(before);
  });
});
