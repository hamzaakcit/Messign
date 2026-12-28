/** AI campaign creation (WP 8K), the parts without a database: reading the answer, refusing it, building the design. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../services/ai/gateway.js', () => ({ generateText: vi.fn(), AiBudgetExceededError: class extends Error {} }));
const { buildChangePrompt, buildDesign, buildPopupPrompt, endOf, parsePopupIdea, popupIdeaProblems, VERSION_COUNT } = await import('../../engage/website/popupAiDraft.js');
const { contrast } = await import('../../engage/website/popupDress.js');
const { containsPersonalData } = await import('../../engage/copy/personalData.js');
const { validatePopupDesign } = await import('../../engage/website/popupSchema.js');
type Idea = import('../../engage/website/popupAiDraft.js').PopupIdea;
type Node = import('../../engage/website/popupSchema.js').PopupNode;

const BRIEF = 'İlk siparişe %10 indirim, kod HOSGELDIN10. 1.000 TL üzeri ücretsiz kargo. E-posta iste.';
const idea = (over: Partial<Idea> = {}): Idea => ({
  name: 'Hoş geldin', format: 'centered_modal', trigger: 'delay', heading: 'İlk siparişinize %10 indirim', text: '1000 TL üzeri kargo ücretsiz.',
  button: 'Kodu al', fields: ['email'], coupon: 'HOSGELDIN10', success: 'Teşekkürler!',
  layout: 'side_panel', eyebrow: 'Yeni üyelere özel', highlight: '%10', note: '', ends_at: null, ...over,
});
/** Two days from now, as the model writes a date. */
const soon = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
const PICTURE = 'https://cdn.example/summer.jpg';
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
  it('does without a layout or the small texts when they cannot be used', () => {
    const { layout: _l, eyebrow: _e, highlight: _h, note: _n, ...words } = idea();
    const plain = { layout: 'centered', eyebrow: '', highlight: '', note: '' };
    expect(parsePopupIdea(JSON.stringify(words))).toMatchObject(plain);
    expect(parsePopupIdea(JSON.stringify({ ...words, layout: 'spiral', eyebrow: 7, highlight: 'an offer far too long for large type', note: null }))).toMatchObject(plain);
  });
});

describe('refusing what the brief does not say', () => {
  it('passes a faithful answer, whatever the thousands mark', () => { expect(popupIdeaProblems(idea(), BRIEF)).toEqual([]); });
  it.each([
    ['an invented discount', { heading: '%50 indirim' }, 'number_not_in_brief'],
    ['an invented discount in the large line', { highlight: '%50' }, 'number_not_in_brief'],
    ['an invented condition', { note: '750 TL üzeri' }, 'number_not_in_brief'],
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
        for (const coupon of ['KOD1', null]) for (const link of ['https://shop.example/a', null]) for (const picture of [PICTURE, null]) {
          for (const layout of ['centered', 'side_panel', 'top_band', 'solid'] as const) for (const highlight of ['%10', '']) {
            const design = buildDesign(idea({ ends_at: highlight ? soon : null, format, fields, coupon, layout, highlight, note: highlight && 'Son gün 31 Ocak' }), 'tr', link, picture);
            expect(validatePopupDesign(design.document)).toMatchObject({ ok: true });
            expect(types(design.document.root).filter((t) => t === 'close_button')).toHaveLength(1);
          }
        }
      }
    }
  });
  it('asks for permission in our own words next to an address, and for nothing next to a name alone', () => {
    const boxes = (fields: Idea['fields']) => all(buildDesign(idea({ fields }), 'tr', null).document.root)
      .filter((n) => n.type === 'consent_checkbox' || n.type === 'email_permission').map((n) => [n.type, n.props]);
    const email = ['email_permission', { label: 'Pazarlama e-postaları almak istiyorum' }];
    expect(boxes(['email'])).toEqual([email]);
    expect(boxes(['email', 'phone'])).toEqual([email]);
    expect(boxes(['phone'])).toEqual([['consent_checkbox', { category: 'website_marketing', label: 'Pazarlama mesajları almak istiyorum', required: true }]]);
    expect(boxes(['first_name'])).toEqual([]);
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

describe('the layout', () => {
  const root = (over: Partial<Idea>, picture: string | null = null) => buildDesign(idea(over), 'tr', null, picture).document.root;
  const find = (node: Node, type: string) => all(node).find((n) => n.type === type);

  it('puts the offer on a coloured side next to the words, one above the other on a phone', () => {
    const design = root({});
    expect(design.props).toMatchObject({ width: 'wide', edgeToEdge: true });
    const columns = find(design, 'columns')!;
    expect(columns.props).toMatchObject({ count: 2, gap: 0, stackOnPhone: true });
    expect(all(columns.children![0]!).map((n) => n.props.text).filter(Boolean)).toEqual(['%10']);
    expect(all(columns.children![1]!).map((n) => n.props.text).filter(Boolean)).toEqual(['Yeni üyelere özel', 'İlk siparişinize %10 indirim', '1000 TL üzeri kargo ücretsiz.']);
  });
  it('uses the picture as the side or the top, and keeps the offer as a label', () => {
    const side = root({}, PICTURE);
    expect(find(side, 'columns')!.children![0]).toMatchObject({ type: 'image', props: { src: PICTURE, fill: true } });
    expect(all(side).find((n) => n.props.variant === 'badge')?.props.text).toBe('%10');
    expect(root({ layout: 'centered' }, PICTURE).children![0]).toMatchObject({ type: 'image', props: { src: PICTURE, height: 220 } });
  });
  it('puts the title on the coloured part when there is no offer, and says it only once', () => {
    const band = root({ layout: 'top_band', highlight: '' }).children![0]!;
    const side = find(root({ layout: 'side_panel', highlight: '' }), 'columns')!.children![0]!;
    for (const part of [band, side]) {
      expect(part.props.background).toBe('#312e81');
      expect(all(part).map((n) => n.props.text).filter(Boolean)).toEqual(['Yeni üyelere özel', 'İlk siparişinize %10 indirim']);
    }
    for (const layout of ['centered', 'solid', 'side_panel', 'top_band'] as const) for (const highlight of ['', '%10']) {
      expect(all(root({ layout, highlight })).filter((n) => n.props.text === 'İlk siparişinize %10 indirim')).toHaveLength(1);
    }
  });
  it('fills the whole pop-up with the main colour, and turns the button around', () => {
    const design = root({ layout: 'solid' });
    expect(design.props).toMatchObject({ background: '#312e81', backgroundEnd: '#6d28d9', color: '#ffffff' });
    expect(all(design).find((n) => n.type === 'button')!.props).toMatchObject({ background: '#ffffff', color: '#312e81' });
  });
  it('shows a countdown to the end of the day the brief names, in Turkish time, and none to a moment that is over', () => {
    expect(find(root({ ends_at: soon }), 'countdown')?.props).toEqual({ endsAt: `${soon}T20:59:00.000Z`, expiredBehavior: 'hide' });
    expect(endOf(idea({ ends_at: `${soon}T18:30` }))).toBe(`${soon}T15:30:00.000Z`);
    for (const ends_at of ['2020-01-01', '2999-01-01', '2026-99-99', null]) expect(find(root({ ends_at }), 'countdown')).toBeUndefined();
    expect(parsePopupIdea(JSON.stringify({ ...idea(), ends_at: 'Sunday' }))?.ends_at).toBeNull();
  });
  it('gives the narrow formats a layout that fits them', () => {
    expect(find(root({ format: 'slide_in' }), 'columns')).toBeUndefined();
    expect(root({ format: 'floating_notification' }).props.edgeToEdge).toBeUndefined();
    expect(all(root({ format: 'top_announcement_bar', fields: [], heading: 'Bugüne özel' })).find((n) => n.type === 'text')?.props.text).toBe('%10 Bugüne özel 1000 TL üzeri kargo ücretsiz.');
  });
});

describe('the look', () => {
  const look = { background: '#0b0b0b', text: '#f5f5f5', button: '#d5001c', button_text: '#ffffff', corners: 'square' as const, accent: '#d5001c', accent_end: '#7a0010', font: 'condensed' as const };
  const dressed = (over: Partial<typeof look> | null, ideaOver: Partial<Idea> = {}) => {
    const root = buildDesign(idea({ look: over && { ...look, ...over }, ...ideaOver }), 'tr', null).document.root;
    return { root: root.props as Record<string, string>, button: all(root).find((n) => n.type === 'button')!.props as Record<string, string> };
  };

  it('dresses the pop-up and its button, with and without a form', () => {
    for (const fields of [['email'], []] as Idea['fields'][]) {
      const { root, button } = dressed({}, { fields });
      expect(root).toMatchObject({ background: '#0b0b0b', color: '#f5f5f5', borderRadius: 0, font: 'condensed' });
      expect(button).toMatchObject({ background: '#d5001c', color: '#ffffff', borderRadius: 0 });
    }
  });
  it('gives a pop-up our own look when the model gives none', () => {
    const { root, button } = dressed(null);
    expect(root).toMatchObject({ background: '#ffffff', color: '#1c1917', font: 'modern' });
    expect(button).toMatchObject({ background: '#312e81', color: '#ffffff', fullWidth: true });
  });
  it('replaces colours nobody could read or see', () => {
    expect(dressed({ text: '#1a1a1a' }).root.color).toBe('#ffffff');
    expect(dressed({ background: '#fafafa', text: '#eeeeee' }).root.color).toBe('#000000');
    expect(dressed({ button: '#ffd400', button_text: '#ffffff' }).button.color).toBe('#000000');
    expect(dressed({ button: '#0c0c0c' }).button).toMatchObject({ background: '#f5f5f5', color: '#0b0b0b' });
  });
  it('can always be read and passes the design rules, whatever the colours', () => {
    const shades = ['#000000', '#ffffff', '#767676', '#777777', '#d5001c', '#ffd400', '#0044ff'];
    for (const background of shades) for (const text of shades) for (const button of shades) for (const button_text of shades) {
      const design = dressed({ background, text, button, button_text });
      expect(contrast(design.root.color!, design.root.background!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(design.button.color!, design.button.background!)).toBeGreaterThanOrEqual(4.5);
    }
    for (const background of shades) for (const accent of shades) for (const accent_end of shades) for (const layout of ['centered', 'side_panel', 'solid'] as const) for (const highlight of ['%10', '']) {
      const root = buildDesign(idea({ layout, highlight, look: { ...look, background, accent, accent_end } }), 'tr', null).document.root;
      // Every text against the ground it is really on: its own, or that of the nearest part around it, at both ends of a gradient.
      const check = (node: Node, around: string[]): void => {
        const p = node.props as Record<string, string | undefined>;
        const grounds = p.background ? [p.background, p.backgroundEnd ?? p.background] : around;
        if (p.color) for (const ground of grounds) expect(contrast(p.color, ground)).toBeGreaterThanOrEqual(4.5);
        for (const child of node.children ?? []) check(child, grounds);
      };
      check(root, []);
    }
    for (const corners of ['square', 'soft', 'round'] as const) {
      expect(validatePopupDesign(buildDesign(idea({ look: { ...look, corners } }), 'tr', null).document)).toMatchObject({ ok: true });
    }
  });
  it('keeps the words when the look cannot be used', () => {
    for (const bad of [{ ...look, background: 'red' }, { ...look, button: 'url(https://evil.example)' }, { background: '#000000' }, 'dark', 7]) {
      const parsed = parsePopupIdea(JSON.stringify({ ...idea(), look: bad }));
      expect(parsed).toMatchObject({ heading: idea().heading, look: null });
    }
    expect(parsePopupIdea(JSON.stringify({ ...idea(), look }))?.look).toEqual(look);
  });
  it('colours written in the brief are not mistaken for personal data', () => {
    for (const color of ['#101010', '#05321234', '#d5001c, #ffffff']) expect(containsPersonalData(`Yeni üyelere indirim, zemin ${color}`)).toBe(false);
  });
});

describe('the prompts', () => {
  const now = new Date('2026-12-25T21:30:00Z');
  it('hold the brief, the language and the day in Türkiye, nothing else about the shop', () => {
    expect(buildPopupPrompt({ language: 'tr', brief: 'Kargo bedava', now }).user)
      .toMatch(/^Language: write every text in Turkish, with correct characters for that language\.\nToday: Saturday,? 26 December 2026\.\nBrief:\nKargo bedava$/);
  });
  it('ask for three different layouts, and leave the look to the shop when it has one', () => {
    const users = (hasBrandLook: boolean) => Array.from({ length: VERSION_COUNT }, (_, version) => buildPopupPrompt({ language: 'tr', brief: 'Kargo bedava', now, version, hasBrandLook }).user);
    expect(users(false).map((u) => /use the layout "(\w+)"/.exec(u)?.[1])).toEqual(['side_panel', 'solid', 'top_band']);
    expect(users(false).every((u) => u.includes('says nothing about colours'))).toBe(true);
    expect(users(true).some((u) => u.includes('says nothing about colours'))).toBe(false);
  });
  it('a change comes with the pop-up as it is and its real colours, and is no personal data by itself', () => {
    const palette = { background: '#101010', text: '#ffffff', accent: '#05321234'.slice(0, 7), accent_end: null, button: '#111111', button_text: '#222222', corners: 'soft', font: 'modern' } as const;
    const { user } = buildChangePrompt({ language: 'en', brief: 'Free shipping', idea: idea({ look: null, ends_at: '2026-12-31' }), palette, change: 'make it darker', now });
    expect(user).toContain(`"look":${JSON.stringify(palette)}`);
    expect(user).toContain('What the marketer wants to change now:\nmake it darker');
    expect(containsPersonalData(user)).toBe(false);
  });
});
