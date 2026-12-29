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

  describe('three versions, and changes in words (PX-04)', () => {
    const post = (t: Tn, what: 'versions' | 'change' | 'draft', body: object, over: { token?: string; inst?: string } = {}) =>
      app.http(`/website/installations/${over.inst ?? t.inst}/${what === 'draft' ? 'popup-campaigns/ai-draft' : `popup-ai/${what}`}`, { token: over.token ?? t.admin, body: { brief: BRIEF, language: 'tr', ...body } });
    interface Version { name: string; format: string; document: { root: { props: Record<string, unknown> } }; idea: Record<string, unknown>; changes: string[]; endsAt: string | null }
    /** Answers with the layout each request asks for, as the model does. */
    const obedient = (over: object = {}) => generate.mockImplementation(async ({ prompt }: { prompt: string }) => (
      JSON.stringify({ ...ANSWER, format: 'centered_modal', layout: /use the layout "(\w+)"/.exec(prompt)?.[1] ?? 'centered', ...over })));
    const versionsOf = (r: { json: unknown }) => (r.json as { versions: Version[] }).versions;

    it('gives three that look different, and saves nothing', async () => {
      obedient();
      const before = await campaigns(t);
      const r = await post(t, 'versions', {});
      expect(r.status).toBe(200);
      expect(r.json).toMatchObject({ leftOut: 0 });
      expect(new Set(versionsOf(r).map((v) => JSON.stringify(v.document.root)))).toHaveProperty('size', 3);
      expect(versionsOf(r).map((v) => v.idea.layout)).toEqual(['side_panel', 'solid', 'top_band']);
      expect(generate).toHaveBeenCalledTimes(3);
      expect(await campaigns(t)).toBe(before);
    });

    it('tries another layout where a small format makes two the same, but keeps one that the brief asked for', async () => {
      obedient({ format: 'slide_in' });
      expect(versionsOf(await post(t, 'versions', {})).map((v) => v.idea.layout)).toEqual(['side_panel', 'solid', 'centered']);
      obedient({ layout: 'side_panel' });
      expect(versionsOf(await post(t, 'versions', {})).map((v) => v.idea.layout)).toEqual(['side_panel', 'side_panel', 'side_panel']);
    });

    it('leaves out a version that fails the checks, and refuses only when none is left', async () => {
      obedient();
      generate.mockResolvedValueOnce(JSON.stringify({ ...ANSWER, heading: '%70 indirim' }));
      const two = await post(t, 'versions', {});
      expect(two.json).toMatchObject({ leftOut: 1 });
      expect(versionsOf(two)).toHaveLength(2);
      generate.mockReset().mockResolvedValue(JSON.stringify({ ...ANSWER, heading: '%70 indirim' }));
      expect((await post(t, 'versions', {})).json).toMatchObject({ code: 'ai_rejected', reasons: ['number_not_in_brief'] });
      generate.mockReset().mockRejectedValue(new AiBudgetExceededError(t.org));
      expect((await post(t, 'versions', {})).status).toBe(402);
    });

    it('changes one version, and the change counts for the checks from then on', async () => {
      obedient();
      const first = versionsOf(await post(t, 'versions', {}))[0]!;
      generate.mockReset().mockResolvedValue(JSON.stringify({ ...first.idea, heading: 'Şimdi %20 indirim', look: null }));
      const r = await post(t, 'change', { idea: first.idea, changes: first.changes, change: 'indirim %20 olsun' });
      expect(r.status).toBe(200);
      const { version, unchanged } = r.json as unknown as { version: Version; unchanged: boolean };
      expect(unchanged).toBe(false);
      expect(version.changes).toEqual(['indirim %20 olsun']);
      expect(generate.mock.calls[0]![0].prompt).toContain('indirim %20 olsun');

      // Saving asks the model nothing, and needs the changes: without them, 20 is a number nobody wrote.
      generate.mockReset();
      expect((await post(t, 'draft', { idea: version.idea })).json).toMatchObject({ reasons: ['number_not_in_brief'] });
      const saved = await post(t, 'draft', { idea: version.idea, changes: version.changes });
      expect(saved.status).toBe(201);
      expect(saved.json).toMatchObject({ status: 'draft', current: null, draft: { createdVia: 'ai_draft', designDocument: version.document } });
      expect(generate).not.toHaveBeenCalled();
    });

    it('says when nothing changed, and keeps the look of the shop with its logo when only words change', async () => {
      const own = await tenant();
      const look = { background: '#fff8f0', text: '#222222', accent: '#ff8000', button: '#c8102e', buttonText: '#ffffff', corners: 'round', font: 'elegant', logoUrl: 'https://cdn.shop.com/logo.png', iconUrl: null };
      expect((await app.http(`/website/installations/${own.inst}/brand-look`, { method: 'PUT', token: own.admin, body: { look } })).status).toBe(200);
      const idea = { ...ANSWER, format: 'centered_modal', layout: 'centered', look: null };
      const seen = { background: '#FFF8F0', text: '#222222', accent: '#ff8000', accent_end: null, button: '#c8102e', button_text: '#ffffff', corners: 'round', font: 'elegant' };
      generate.mockResolvedValue(JSON.stringify({ ...idea, look: seen }));
      const same = await post(own, 'change', { idea, change: 'geri sayım ekle' });
      expect(same.json).toMatchObject({ unchanged: true, version: { idea: { look: null } } });
      expect(generate.mock.calls[0]![0].prompt).toContain('#fff8f0');
      generate.mockResolvedValue(JSON.stringify({ ...idea, heading: 'Merhaba', look: seen }));
      expect(JSON.stringify((await post(own, 'change', { idea, change: 'başlık kısa olsun' })).json)).toContain('logo.png');
      generate.mockResolvedValue(JSON.stringify({ ...idea, look: { ...seen, background: '#000000', text: '#ffffff' } }));
      const dark = await post(own, 'change', { idea, change: 'daha koyu' });
      expect(dark.json).toMatchObject({ unchanged: false, version: { document: { root: { props: { background: '#000000' } } } } });
      expect(JSON.stringify(dark.json)).not.toContain('logo.png');
    });

    it.each([
      ['personal data in a change', { change: 'ayse@example.com yaz' }], ['personal data in an earlier change', { changes: ['ara 0532 123 45 67'] }],
      ['an empty change', { change: ' ' }], ['a change that is too long', { change: 'a'.repeat(301) }], ['too many changes', { changes: Array(31).fill('daha koyu') }],
      ['an idea that is none', { idea: { heading: 'x' } }], ['an idea with an invented offer', { idea: { ...ANSWER, heading: '%90' } }],
    ])('refuses %s before the model is asked', async (_what, body) => {
      expect([400, 422]).toContain((await post(t, 'change', { idea: ANSWER, change: 'daha koyu', ...body })).status);
      expect(generate).not.toHaveBeenCalled();
    });

    it('is for admins, and only for their own website', async () => {
      const other = await tenant();
      for (const what of ['versions', 'change', 'draft'] as const) {
        expect((await post(t, what, { idea: ANSWER, change: 'daha koyu' }, { token: t.member })).status).toBe(403);
        expect((await post(t, what, { idea: ANSWER, change: 'daha koyu' }, { inst: other.inst })).status).toBe(404);
      }
      expect(generate).not.toHaveBeenCalled();
    });
  });

  describe('guided creation (PX-15)', () => {
    type Body = Record<string, unknown>;
    interface Version { name: string; format: string; trigger: unknown; document: { root: unknown }; idea: Body; changes: string[]; basis: Body; pieces: string[] }
    const call = (who: Tn, path: string, body: Body | null, over: { token?: string; inst?: string } = {}) =>
      app.http(`/website/installations/${over.inst ?? who.inst}/${path}`, { token: over.token ?? who.admin, ...(body ? { body: { language: 'tr', ...body } } : {}) });
    const IDEA = { ...ANSWER, format: 'centered_modal', layout: 'side_panel', eyebrow: 'Yeni üyelere', highlight: '%10', note: '', look: null };
    const says = (answer: unknown) => generate.mockReset().mockResolvedValue(JSON.stringify(answer));
    const publish = async (who: Tn, words: string[], code = 'ESKIKOD99') => {
      const node = (type: string, props: Body, i: number) => ({ id: `n-${i}`, type, props });
      const made = await app.http(`/website/installations/${who.inst}/popup-campaigns`, { token: who.admin, body: { name: 'Old', format: 'centered_modal',
        designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [...words.map((text, i) => node('heading', { text, level: 2 }, i)), node('coupon_code', { code }, 99)] } } } });
      expect(made.status).toBe(201);
      expect((await app.http(`/website/installations/${who.inst}/popup-campaigns/${String(made.json.id)}/publish`, { token: who.admin, body: {} })).status).toBe(200);
      return String(made.json.id);
    };

    it('a goal and an audience from the form reach the saved draft, whatever the model answers', async () => {
      says(IDEA);
      const made = await call(t, 'popup-ai/versions', { brief: 'Bildirimleri açmaya davet et', goal: 'push', audience: 'returning' });
      // The stub answers with numbers that are not in this brief, so every version is refused: the checks still run.
      expect(made.json).toMatchObject({ code: 'ai_rejected' });
      says({ ...IDEA, heading: 'Yenilikleri kaçırmayın', highlight: '', coupon: null });
      const r = await call(t, 'popup-ai/versions', { brief: 'Bildirimleri açmaya davet et', goal: 'push', audience: 'returning' });
      const version = (r.json as unknown as { versions: Version[] }).versions[0]!;
      expect(version.basis).toEqual({ brief: 'Bildirimleri açmaya davet et', goal: 'push', audience: 'returning', imageUrl: null });
      expect(JSON.stringify(version.document)).toContain('"enable_push"');
      expect(JSON.stringify(version.document)).not.toContain('email_field');
      const saved = await call(t, 'popup-campaigns/ai-draft', { ...version.basis, idea: version.idea, changes: version.changes });
      expect(saved.status).toBe(201);
      expect(saved.json).toMatchObject({ status: 'draft', audienceRule: { returning_visitors: true }, draft: { designDocument: version.document } });
      expect(generate).toHaveBeenCalledTimes(3);
    });

    it('a cart reminder waits for a cart that is left, and is saved like that', async () => {
      says({ ...IDEA, heading: 'Sepetiniz sizi bekliyor', highlight: '', coupon: null, fields: [], success: '' });
      expect((await call(t, 'popup-campaigns/ai-draft', { brief: 'Sepetini hatırlat', goal: 'cart' })).json).toMatchObject({ trigger: { type: 'cart_abandonment', inactivityMinutes: 5 } });
    });

    it('rewrites one piece, and nothing else, even when the model sends more', async () => {
      says({ text: 'Aramıza hoş geldiniz', button: 'HACKED', heading: 'HACKED', look: { background: '#000000' }, document: {} });
      const before = await campaigns(t);
      const r = await call(t, 'popup-ai/piece', { brief: BRIEF, idea: IDEA, piece: 'heading', wish: 'daha sıcak' });
      expect(r.status).toBe(200);
      const { version, unchanged } = r.json as unknown as { version: Version; unchanged: boolean };
      expect(unchanged).toBe(false);
      expect(version.idea).toMatchObject({ ...IDEA, heading: 'Aramıza hoş geldiniz' });
      expect(JSON.stringify(version)).not.toContain('HACKED');
      expect(version.changes).toEqual(['Only the heading: daha sıcak']);
      expect(generate).toHaveBeenCalledTimes(1);
      expect(generate.mock.calls[0]![0]).toMatchObject({ tenantId: t.org });
      expect(await campaigns(t)).toBe(before);
      // The result goes on like any other version.
      says({ text: 'Bir başkası' });
      expect((await call(t, 'popup-ai/piece', { ...version.basis, idea: version.idea, changes: version.changes, piece: 'button' })).json).toMatchObject({ version: { idea: { heading: 'Aramıza hoş geldiniz', button: 'Bir başkası' }, changes: version.changes } });
      says({ text: IDEA.button });
      expect((await call(t, 'popup-ai/piece', { brief: BRIEF, idea: IDEA, piece: 'button' })).json).toMatchObject({ unchanged: true });
    });

    it.each([
      ['an invented number', { text: '%70 indirim' }, 'number_not_in_brief'], ['a web address', { text: 'www.evil.example adresine gelin' }, 'link_not_allowed'],
      ['an empty text', { text: ' ' }, 'output_not_valid'], ['no text', { heading: 'x' }, 'output_not_valid'], ['prose', 'Sorry', 'output_not_valid'], ['a text that is too long', { text: 'a'.repeat(151) }, 'output_not_valid'],
    ])('refuses %s as a new heading, in a version and in the editor', async (_what, answer, reason) => {
      says(answer);
      expect(await call(t, 'popup-ai/piece', { brief: BRIEF, idea: IDEA, piece: 'heading' })).toMatchObject({ status: 422, json: { code: 'ai_rejected', reasons: [reason] } });
      expect(await call(t, 'popup-ai/rewrite', { piece: 'heading', words: 'Merhaba' })).toMatchObject({ status: 422, json: { reasons: [reason] } });
    });

    it('another picture asks the model nothing and moves nothing', async () => {
      const [old, next] = ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg'];
      generate.mockReset();
      const r = await call(t, 'popup-ai/piece', { brief: BRIEF, idea: IDEA, imageUrl: old, piece: 'picture', picture: next });
      expect(r.json).toMatchObject({ version: { idea: IDEA, basis: { imageUrl: next } }, unchanged: false });
      expect(JSON.stringify(r.json)).not.toContain(old);
      for (const body of [{ picture: 'http://cdn.example/b.jpg' }, { picture: 'javascript:alert(1)' }, {}, { imageUrl: null, picture: next }]) {
        expect((await call(t, 'popup-ai/piece', { brief: BRIEF, idea: IDEA, imageUrl: old, piece: 'picture', ...body })).status).toBe(400);
      }
      expect(generate).not.toHaveBeenCalled();
    });

    it('gives other words for one component in the editor', async () => {
      says({ text: 'İlk siparişte %10 sizden', extra: 1 });
      const r = await call(t, 'popup-ai/rewrite', { piece: 'heading', words: 'İlk siparişe %10 indirim', around: 'Kodu al', wish: 'daha kısa' });
      expect(r).toMatchObject({ status: 200, json: { words: 'İlk siparişte %10 sizden', unchanged: false } });
      expect(Object.keys(r.json)).toEqual(['words', 'unchanged']);
      expect(generate.mock.calls[0]![0].prompt).toContain('daha kısa');
    });

    it('takes the tone of what this website published, without its offers, and never that of another shop', async () => {
      const [own, other] = [await tenant(), await tenant()];
      await publish(own, ['Sizi yeniden görmek güzel', 'Bu hafta %35 indirim', 'ESKIKOD99 sizi bekliyor']);
      await publish(other, ['Başka dükkanın sesi böyle']);
      // A draft is no decision yet.
      await app.http(`/website/installations/${own.inst}/popup-campaigns`, { token: own.admin, body: { name: 'Draft', format: 'centered_modal', designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h', type: 'heading', props: { text: 'Henüz yayınlanmadı bu', level: 2 } }] } } } });
      expect((await call(own, 'popup-ai/form', null)).json).toMatchObject({ voice: ['Sizi yeniden görmek güzel'] });
      expect((await call(other, 'popup-ai/form', null)).json).toMatchObject({ voice: ['Başka dükkanın sesi böyle'] });

      says(IDEA);
      expect((await call(own, 'popup-ai/versions', { brief: BRIEF, useVoice: true })).status).toBe(200);
      const prompts = JSON.stringify(generate.mock.calls);
      expect(prompts).toContain('Sizi yeniden görmek güzel');
      for (const never of ['%35', 'ESKIKOD99', 'Başka dükkanın', 'Henüz yayınlanmadı']) expect(prompts).not.toContain(never);
      // The old offer stays unknown to the checks.
      says({ ...IDEA, heading: 'Yine %35 indirim' });
      expect((await call(own, 'popup-ai/versions', { brief: BRIEF, useVoice: true })).json).toMatchObject({ reasons: ['number_not_in_brief'] });
      says({ ...IDEA, coupon: 'ESKIKOD99' });
      expect((await call(own, 'popup-ai/versions', { brief: BRIEF, useVoice: true })).json).toMatchObject({ code: 'ai_rejected' });
      says(IDEA);
      await call(own, 'popup-ai/versions', { brief: BRIEF });
      expect(JSON.stringify(generate.mock.calls)).not.toContain('Sizi yeniden');
    });

    it('surprises with three ideas that cost three requests and save nothing', async () => {
      generate.mockReset().mockImplementation(async ({ prompt }: { prompt: string }) => JSON.stringify({
        ...IDEA, highlight: '', coupon: null, fields: [], success: '', heading: 'Sizi görmek güzel', text: 'Yenilere göz atın.', layout: /use the layout "(\w+)"/.exec(prompt)?.[1] }));
      const before = await campaigns(t);
      const first = await call(t, 'popup-ai/surprise', { round: 0 });
      expect(first.json).toMatchObject({ leftOut: 0 });
      expect(generate).toHaveBeenCalledTimes(3);
      for (const [options] of generate.mock.calls) expect(options).toMatchObject({ tenantId: t.org });
      const briefs = (r: { json: unknown }) => (r.json as { versions: Version[] }).versions.map((v) => v.basis.brief);
      expect(new Set([...briefs(first), ...briefs(await call(t, 'popup-ai/surprise', { round: 1 }))]).size).toBe(6);
      expect(await campaigns(t)).toBe(before);
      const [idea] = (first.json as unknown as { versions: Version[] }).versions;
      expect((await call(t, 'popup-campaigns/ai-draft', { ...idea!.basis, idea: idea!.idea, changes: [] })).status).toBe(201);
      expect((await call(t, 'popup-ai/surprise', { round: -1 })).status).toBe(400);
    });

    it('stops at the budget and when the model is away, without saving', async () => {
      const paths: Array<[string, Body]> = [['popup-ai/piece', { brief: BRIEF, idea: IDEA, piece: 'text' }], ['popup-ai/rewrite', { piece: 'text', words: 'Merhaba' }], ['popup-ai/surprise', {}]];
      const before = await campaigns(t);
      for (const [path, body] of paths) {
        generate.mockReset().mockRejectedValue(new AiBudgetExceededError(t.org));
        expect((await call(t, path, body)).status, path).toBe(402);
        generate.mockReset().mockRejectedValue(new Error('provider said: secret'));
        const down = await call(t, path, body);
        expect(down.status, path).toBe(502);
        expect(JSON.stringify(down.json)).not.toContain('secret');
      }
      expect(await campaigns(t)).toBe(before);
    });

    it.each([
      ['popup-ai/piece', { piece: 'heading', wish: 'ayse@example.com yaz' }], ['popup-ai/piece', { piece: 'heading', wish: 'a'.repeat(301) }], ['popup-ai/piece', { piece: 'highlight' }], ['popup-ai/piece', { piece: 'note' }],
      ['popup-ai/piece', { piece: '__proto__' }], ['popup-ai/piece', {}], ['popup-ai/versions', { goal: 'sms' }], ['popup-ai/versions', { goal: 'constructor' }], ['popup-ai/versions', { audience: 'men' }],
      ['popup-ai/rewrite', { piece: 'image', words: 'x' }], ['popup-ai/rewrite', { piece: 'heading', words: 'Ara: 0532 123 45 67' }], ['popup-ai/rewrite', { piece: 'heading', words: 'Merhaba', around: 'ayse@example.com' }],
      ['popup-ai/rewrite', { piece: 'heading', words: '' }], ['popup-ai/rewrite', { piece: 'heading', words: 'Merhaba', around: {} }], ['popup-ai/surprise', { language: 'de' }],
    ])('refuses a wrong request to %s before the model is asked: %o', async (path, body) => {
      expect((await call(t, path, { brief: BRIEF, idea: IDEA, ...body })).status).toBe(400);
      expect(generate).not.toHaveBeenCalled();
    });

    it('is for admins, and only for their own website that is on', async () => {
      const [other, off] = [await tenant(), await tenant(false)];
      const paths: Array<[string, Body | null]> = [['popup-ai/piece', { brief: BRIEF, idea: IDEA, piece: 'text' }], ['popup-ai/rewrite', { piece: 'text', words: 'Merhaba' }], ['popup-ai/surprise', {}], ['popup-ai/form', null]];
      for (const [path, body] of paths) {
        expect((await call(t, path, body, { token: t.member })).status, path).toBe(403);
        expect((await call(t, path, body, { inst: other.inst })).status, path).toBe(404);
        expect((await call(off, path, body)).status, path).toBe(409);
      }
      expect(generate).not.toHaveBeenCalled();
    });
  });

  describe('texts for a push notification (PX-06)', () => {
    const text = (over: object = {}) => ({ name: 'Hafta sonu', title: 'Hafta sonu fırsatı', body: 'Seçtiğimiz kitaplara göz atın.', buttons: [], ...over });
    const answers = (...versions: object[]) => generate.mockResolvedValue(JSON.stringify({ versions }));
    const texts = (who: Tn, body: object = {}, over: { token?: string; inst?: string } = {}) =>
      app.http(`/website/installations/${over.inst ?? who.inst}/push-ai-texts`, { token: over.token ?? who.admin, body: { brief: BRIEF, language: 'tr', ...body } });

    it('gives texts to choose from, counts them on the tenant, and saves nothing', async () => {
      answers(text(), text({ title: 'Kitap zamanı' }), text({ title: '%70 indirim' }));
      const r = await texts(t);
      expect(r.status).toBe(200);
      expect(r.json).toMatchObject({ versions: [{ title: 'Hafta sonu fırsatı' }, { title: 'Kitap zamanı' }], leftOut: 1 });
      expect(generate).toHaveBeenCalledTimes(1);
      expect(generate.mock.calls[0]![0]).toMatchObject({ tenantId: t.org });
      expect((await f.admin.query(`SELECT 1 FROM engage.website_push_campaigns WHERE organization_id = $1`, [t.org])).rowCount).toBe(0);
    });

    it('says why when no text is usable', async () => {
      answers(text({ title: '%70 indirim' }));
      expect(await texts(t)).toMatchObject({ status: 422, json: { code: 'ai_rejected', reasons: ['number_not_in_brief'] } });
    });

    it('refuses personal data, another website, a member and a website that is off, before the model is asked', async () => {
      const other = await tenant();
      const off = await tenant(false);
      expect((await texts(t, { brief: 'Ayşe için ayse@example.com adresine indirim' })).json).toMatchObject({ code: 'personal_data' });
      expect((await texts(t, { language: 'de' })).status).toBe(400);
      expect((await texts(t, {}, { inst: other.inst })).status).toBe(404);
      expect((await texts(t, {}, { token: t.member })).status).toBe(403);
      expect((await texts(off)).status).toBe(409);
      expect(generate).not.toHaveBeenCalled();
    });
  });
});
