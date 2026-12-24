/** AI campaign creation (WP 8K), the parts without a database: reading the answer, refusing it, building the design. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../services/ai/gateway.js', () => ({ generateText: vi.fn(), AiBudgetExceededError: class extends Error {} }));
const { buildDesign, buildPopupPrompt, parsePopupIdea, popupIdeaProblems } = await import('../../engage/website/popupAiDraft.js');
const { validatePopupDesign } = await import('../../engage/website/popupSchema.js');
type Idea = import('../../engage/website/popupAiDraft.js').PopupIdea;
type Node = import('../../engage/website/popupSchema.js').PopupNode;

const BRIEF = 'İlk siparişe %10 indirim, kod HOSGELDIN10. 1.000 TL üzeri ücretsiz kargo. E-posta iste.';
const idea = (over: Partial<Idea> = {}): Idea => ({
  name: 'Hoş geldin', format: 'centered_modal', trigger: 'delay', heading: 'İlk siparişinize %10 indirim', text: '1000 TL üzeri kargo ücretsiz.',
  button: 'Kodu al', fields: ['email'], coupon: 'HOSGELDIN10', success: 'Teşekkürler!', ...over,
});
const all = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(all)];
const types = (node: Node) => all(node).map((n) => n.type);

describe('reading the answer', () => {
  it('takes one JSON object, also inside a code fence', () => {
    expect(parsePopupIdea(JSON.stringify(idea()))).toEqual(idea());
    expect(parsePopupIdea(`\`\`\`json\n${JSON.stringify(idea())}\n\`\`\``)).toEqual(idea());
  });
  it.each([
    ['prose', 'Here is your pop-up!'], ['a list', '[]'], ['a format we do not offer', JSON.stringify({ ...idea(), format: 'fullscreen_overlay' })],
    ['a field we do not offer', JSON.stringify({ ...idea(), fields: ['national_id'] })], ['no heading', JSON.stringify({ ...idea(), heading: ' ' })],
    ['a code with spaces', JSON.stringify({ ...idea(), coupon: 'ten percent' })],
  ])('refuses %s', (_what, raw) => { expect(parsePopupIdea(raw)).toBeNull(); });
});

describe('refusing what the brief does not say', () => {
  it('passes a faithful answer, whatever the thousands mark', () => { expect(popupIdeaProblems(idea(), BRIEF)).toEqual([]); });
  it.each([
    ['an invented discount', { heading: '%50 indirim' }, 'number_not_in_brief'],
    ['an invented code', { coupon: 'BEDAVA' }, 'coupon_not_in_brief'],
    ['a web address', { text: 'https://evil.example adresine gidin' }, 'link_not_allowed'],
    ['markup', { text: '<img src=x onerror=alert(1)>' }, 'markup_not_allowed'],
    ['a placeholder nobody fills in', { heading: 'Merhaba {{first_name}}' }, 'markup_not_allowed'],
    ['an email address', { success: 'Bize yazın: ayse@example.com' }, 'personal_data:email'],
  ])('refuses %s', (_what, over, code) => { expect(popupIdeaProblems(idea(over), BRIEF)).toContain(code); });
});

describe('building the design', () => {
  it('every combination passes the design rules and can be closed', () => {
    const formats = ['centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar', 'bottom_announcement_bar'] as const;
    for (const format of formats) {
      for (const fields of [[], ['email'], ['phone', 'first_name'], ['email', 'phone', 'first_name']] as Idea['fields'][]) {
        for (const coupon of ['KOD1', null]) {
          for (const link of ['https://shop.example/a', null]) {
            const design = buildDesign(idea({ format, fields, coupon }), 'tr', link);
            expect(validatePopupDesign(design.document)).toMatchObject({ ok: true });
            expect(types(design.document.root).filter((t) => t === 'close_button')).toHaveLength(1);
          }
        }
      }
    }
  });
  it('puts our own, unticked consent checkbox next to a contact field, and none next to a name alone', () => {
    const consent = (fields: Idea['fields']) => all(buildDesign(idea({ fields }), 'tr', null).document.root).find((n) => n.type === 'consent_checkbox');
    expect(consent(['email'])?.props).toEqual({ category: 'website_marketing', label: 'Pazarlama e-postaları almak istiyorum', required: true });
    expect(consent(['email', 'phone'])?.props.label).toBe('Pazarlama mesajları almak istiyorum');
    expect(consent(['first_name'])).toBeUndefined();
  });
  it('a bar with a form becomes a window', () => {
    expect(buildDesign(idea({ format: 'top_announcement_bar' }), 'tr', null).format).toBe('centered_modal');
    expect(buildDesign(idea({ format: 'top_announcement_bar', fields: [] }), 'tr', null).format).toBe('top_announcement_bar');
  });
  it('gives the code after the form is sent, or at once without a form', () => {
    const withForm = buildDesign(idea(), 'tr', null).document.root;
    expect(types(withForm)).not.toContain('coupon_code');
    expect(all(withForm).find((n) => n.type === 'form')?.props.successMessage).toBe('Teşekkürler! Kodunuz: HOSGELDIN10');
    expect(types(buildDesign(idea({ fields: [] }), 'tr', null).document.root)).toContain('coupon_code');
  });
  it('the button opens only the address the marketer gave', () => {
    const action = (link: string | null) => all(buildDesign(idea({ fields: [] }), 'en', link).document.root).find((n) => n.type === 'button')?.props.action;
    expect(action('https://shop.example/sale')).toEqual({ type: 'open_url', url: 'https://shop.example/sale', newTab: false });
    expect(action(null)).toEqual({ type: 'close' });
  });
});

it('the prompt holds the brief and the language, nothing else about the shop', () => {
  expect(buildPopupPrompt({ language: 'tr', brief: 'Kargo bedava' }).user).toBe('Language: write every text in Turkish, with correct characters for that language.\nBrief:\nKargo bedava');
});
