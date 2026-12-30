/** PX-15 (ADR-060), the parts without a database: goals, one piece at a time, the shop's tone, the days and the surprises. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../services/ai/gateway.js', () => ({ generateText: vi.fn(), AiBudgetExceededError: class extends Error {} }));
const { buildChangePrompt, buildDesign, buildPopupPrompt, POPUP_AI_SYSTEM_PROMPT, TEXT_PIECES, toVersion } = await import('../../engage/website/popupAiDraft.js');
const { buildRewritePrompt, onlyPieceChanged } = await import('../../engage/website/popupAiPiece.js');
const { themesFor } = await import('../../engage/website/popupAiSurprise.js');
const { carriesAnOffer, voiceLines, voicePrompt } = await import('../../engage/website/popupVoice.js');
const { listShoppingDays, SHOPPING_DAYS } = await import('../../engage/website/shoppingDays.js');
const { containsPersonalData } = await import('../../engage/copy/personalData.js');
const { DEFAULT_LOOK } = await import('../../engage/website/popupDress.js');
const { validatePopupDesign } = await import('../../engage/website/popupSchema.js');
type Idea = import('../../engage/website/popupAiDraft.js').PopupIdea;
type Task = import('../../engage/website/popupAiDraft.js').Task;
type Node = import('../../engage/website/popupSchema.js').PopupNode;

const BRIEF = 'İlk siparişe %10 indirim, kod HOSGELDIN10. E-posta iste.';
const PICTURE = 'https://cdn.example/summer.jpg';
const idea = (over: Partial<Idea> = {}): Idea => ({
  name: 'Hoş geldin', format: 'centered_modal', trigger: 'delay', heading: 'İlk siparişinize özel', text: 'Kodunuz sizi bekliyor.', button: 'Kodu al',
  fields: ['email'], coupon: 'HOSGELDIN10', success: 'Teşekkürler!', layout: 'side_panel', eyebrow: 'Yeni üyelere', highlight: '%10', note: 'Tek kullanımlıktır.', ends_at: null, ...over,
});
const task = (over: Partial<Task> = {}): Task => ({ language: 'tr', brief: BRIEF, link: 'https://shop.example/a', picture: null, changes: [], brand: null, goal: null, audience: null, voice: [], ...over });
const all = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(all)];

describe('a goal the model cannot choose', () => {
  it('makes the button ask for notifications, whatever the model wrote, and offers a way out', () => {
    for (const format of ['centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar'] as const) {
      const { document } = buildDesign(idea({ format }), 'tr', 'https://shop.example/a', null, null, 'push');
      const nodes = all(document.root);
      expect(validatePopupDesign(document)).toMatchObject({ ok: true });
      expect(nodes.filter((n) => n.type === 'button').map((n) => (n.props.action as { type: string }).type)).toEqual(format === 'top_announcement_bar' ? ['enable_push'] : ['enable_push', 'close']);
      expect(nodes.some((n) => ['email_field', 'coupon_code', 'form'].includes(n.type))).toBe(false);
    }
  });
  it('always has a field for the address, and refuses a pop-up for a code without one', () => {
    for (const format of ['centered_modal', 'top_announcement_bar'] as const) {
      const nodes = all(toVersion(idea({ format, fields: [] }), task({ goal: 'email' })).document.root);
      expect(nodes.filter((n) => n.type === 'email_field')).toHaveLength(1);
      expect(nodes.filter((n) => n.type === 'email_permission')).toHaveLength(1);
    }
    expect(all(toVersion(idea(), task({ goal: 'email' })).document.root).filter((n) => n.type === 'email_field')).toHaveLength(1);
    expect(() => toVersion(idea({ coupon: null }), task({ goal: 'code' }))).toThrowError(expect.objectContaining({ reasons: ['coupon_missing'] }));
    expect(toVersion(idea({ coupon: null }), task()).name).toBeTruthy();
  });
  it('opens a cart reminder when a cart is left, and tells the model that it does not know the cart', () => {
    expect(toVersion(idea({ trigger: 'page_load' }), task({ goal: 'cart' })).trigger).toEqual({ type: 'cart_abandonment', inactivityMinutes: 5 });
    expect(toVersion(idea({ trigger: 'page_load' }), task()).trigger).toEqual({ type: 'page_load' });
    expect(buildPopupPrompt({ language: 'tr', brief: BRIEF, goal: 'cart' }).user).toContain('You do not know what is in the cart');
  });
  it('is part of a change too, and left out when there is none', () => {
    const change = { language: 'tr' as const, brief: BRIEF, idea: idea(), palette: DEFAULT_LOOK, change: 'daha koyu' };
    expect(buildChangePrompt({ ...change, goal: 'push' }).user).toContain('turns on browser notifications');
    expect(buildChangePrompt(change).user).not.toContain('Goal:');
  });
  it('the rules for every text are still in the instructions', () => {
    expect(POPUP_AI_SYSTEM_PROMPT).toContain('Never write a number, percentage, price, date or code that is not in the brief.');
    expect(POPUP_AI_SYSTEM_PROMPT).not.toContain('${');
  });
});

describe('only this piece', () => {
  it('names the pieces a version shows, and no others', () => {
    expect(toVersion(idea(), task()).pieces).toEqual(['heading', 'text', 'button', 'eyebrow', 'note', 'success']);
    expect(toVersion(idea({ fields: [], success: '', note: '', eyebrow: '' }), task({ picture: PICTURE })).pieces).toEqual(['heading', 'text', 'button', 'picture']);
    // A bar has one line and a button.
    expect(toVersion(idea({ format: 'top_announcement_bar', fields: [], coupon: null }), task({ picture: PICTURE })).pieces).toEqual(['heading', 'text', 'button']);
  });
  it('accepts a new text in every format, layout and piece, and refuses it when anything else moved', () => {
    for (const format of ['centered_modal', 'slide_in', 'floating_notification', 'bottom_announcement_bar'] as const) {
      for (const layout of ['centered', 'side_panel', 'top_band', 'solid'] as const) for (const highlight of ['%10', '']) for (const picture of [PICTURE, null]) {
        const from = idea({ format, layout, highlight, ...(format === 'bottom_announcement_bar' ? { fields: [], coupon: null } : {}) });
        const before = toVersion(from, task({ picture }));
        for (const piece of TEXT_PIECES.filter((p) => before.pieces.includes(p))) {
          const next = 'Yepyeni ve epeyce daha uzun bir başlık, iki satır';
          const words = piece === 'button' ? 'Hemen al' : next;
          const after = toVersion({ ...from, [piece]: words }, task({ picture }));
          expect(onlyPieceChanged(before, after, piece, from[piece], words), `${format} ${layout} ${piece}`).toBe(true);
          const more = toVersion({ ...from, [piece]: words, [piece === 'button' ? 'heading' : 'button']: 'Başka bir söz' }, task({ picture }));
          expect(onlyPieceChanged(before, more, piece, from[piece], words)).toBe(false);
        }
      }
    }
  });
  it('sees a changed colour, moment, format, layout or link', () => {
    const before = toVersion(idea(), task());
    const look = { background: '#000000', text: '#ffffff', accent: '#d5001c', accent_end: null, button: '#d5001c', button_text: '#ffffff', corners: 'soft' as const, font: 'modern' as const };
    for (const over of [{ look }, { trigger: 'page_load' as const }, { format: 'slide_in' as const }, { layout: 'solid' as const }, { name: 'Başka' }]) {
      expect(onlyPieceChanged(before, toVersion(idea({ heading: 'Yeni', ...over }), task()), 'heading', idea().heading, 'Yeni')).toBe(false);
    }
    const open = idea({ fields: [], success: '' });
    expect(onlyPieceChanged(toVersion(open, task()), toVersion({ ...open, heading: 'Yeni' }, task({ link: 'https://evil.example/' })), 'heading', open.heading, 'Yeni')).toBe(false);
  });
  it('a picture may be replaced, and nothing with it', () => {
    const other = 'https://cdn.example/winter.jpg';
    const before = toVersion(idea(), task({ picture: PICTURE }));
    expect(onlyPieceChanged(before, toVersion(idea(), task({ picture: other })), 'picture', PICTURE, other)).toBe(true);
    expect(onlyPieceChanged(before, toVersion(idea({ button: 'Al' }), task({ picture: other })), 'picture', PICTURE, other)).toBe(false);
    expect(onlyPieceChanged(before, toVersion(idea(), task()), 'picture', PICTURE, '')).toBe(false);
  });
  it('asks for one text and gives the rest as context', () => {
    const { system, user } = buildRewritePrompt({ language: 'tr', piece: 'heading', words: 'Eski', around: 'Kodu al', brief: BRIEF, wish: 'daha sıcak', voice: ['Sizi görmek güzel'] });
    expect(system).toContain('{"text": string}');
    for (const part of ['Rewrite the heading', 'Eski', 'Kodu al', 'daha sıcak', '- Sizi görmek güzel', 'At most 60']) expect(user).toContain(part);
  });
});

describe('how the shop writes', () => {
  const design = (...children: object[]) => ({ root: { type: 'container', props: {}, children } });
  const heading = (text: string) => ({ type: 'heading', props: { text } });

  it.each([
    'İlk siparişinize %10 indirim', 'Yüzde yirmi indirim başladı', 'On gün boyunca sizinle', 'Sepette 50 TL sizden', 'Kodunuz sizi bekliyor', 'YAZFIRSATI ile alışverişe başlayın',
    'Kargo bedava, hemen alın', 'Ücretsiz kargo sizi bekliyor', '31 Aralık son gün', 'Pazar gününe kadar sürüyor', 'Mayısa özel fiyatlar', 'Half the price for you', 'Twenty percent off everything',
    'Use the code SUMMER today', 'Free shipping for you', 'Only until Sunday', 'Kupon kazanın',
  ])('leaves out a line that belongs to one offer: %s', (line) => {
    expect(carriesAnOffer(line)).toBe(true);
    expect(voiceLines([design(heading(line))])).toEqual([]);
  });
  it.each(['Sizi yeniden görmek güzel', 'İlk siparişinize özel indirim', 'Off your very first order', 'Something new is on its way', 'YENİ SEZON SİZLERLE', 'Kalpten bir hediye seçin'])('keeps a line that shows a tone: %s', (line) => {
    expect(voiceLines([design(heading(line))])).toEqual([line]);
  });

  it('never learns from what a customer said (PX-16): the AI does not get to see ratings and quotes', () => {
    expect(voiceLines([design({ type: 'testimonial', props: { stars: 5, quote: 'Harika bir alışveriş deneyimiydi', author: 'Test Müşteri' } })])).toEqual([]);
  });
  it('never takes a code, an address, a contact detail or a placeholder, wherever it stands', () => {
    const lines = voiceLines([design(
      { type: 'coupon_code', props: { code: 'Bahar' } }, heading('Bahar geldi, hoş geldi'), heading('Bize yazın: ayse@example.com'), heading('Merhaba {{first_name}}, hoş geldin'),
      heading('Hepsi www.shop.com adresinde'), { type: 'form', props: { successMessage: 'Sizi aramıza bekleriz' }, children: [{ type: 'email_permission', props: { label: 'E-posta almak istiyorum' } }] },
      { type: 'text', props: { text: 'Küçük harfli koşullar burada', variant: 'small' } }, { type: 'text', props: { text: 'Sevdikleriniz için seçtik' } })]);
    expect(lines).toEqual(['Sevdikleriniz için seçtik']);
  });
  it('takes a few lines, each once, and survives a design it does not know', () => {
    const many = Array.from({ length: 30 }, (_, i) => heading(`Sizin için seçtik ${'a'.repeat(i + 1)}`));
    expect(voiceLines([design(...many)])).toHaveLength(8);
    expect(voiceLines([design(heading('Sizin için seçtik')), design(heading('Sizin için  seçtik'))])).toEqual(['Sizin için seçtik']);
    expect(voiceLines([null, 7, {}, { root: null }, { root: { children: 'x' } }, design(heading('x'.repeat(400)))])).toEqual([]);
  });
  it('goes into the prompt as a tone only, and an old number is still an invented one', async () => {
    expect(voicePrompt([])).toEqual([]);
    expect(buildPopupPrompt({ language: 'tr', brief: BRIEF, voice: ['Sizi görmek güzel'] }).user).toMatch(/Take only the tone[\s\S]*- Sizi görmek güzel\nBrief:/);
    expect(() => toVersion(idea({ heading: '%15 indirim' }), task({ voice: ['Sizi görmek güzel'] }))).toThrow(/did not pass/);
  });
});

describe('the days and the surprises', () => {
  const on = (iso: string) => Object.fromEntries(listShoppingDays(new Date(iso)).map((d) => [d.id, d.when]));

  it('knows the days that move, over several years', () => {
    expect(on('2026-01-05T09:00:00Z')).toMatchObject({ 'mothers-day': '10 May 2026', 'fathers-day': '21 June 2026', 'black-friday': '27 November 2026', 'cyber-monday': '30 November 2026', 'eleven-eleven': '11 November 2026' });
    expect(on('2026-12-30T09:00:00Z')).toMatchObject({ 'new-year': '31 December 2026', 'mothers-day': '9 May 2027', 'fathers-day': '20 June 2027', 'black-friday': '26 November 2027', 'cyber-monday': '29 November 2027', bayram: null });
    // The fourth Thursday can be the 28th, and then the Monday is in December.
    expect(on('2030-06-01T09:00:00Z')).toMatchObject({ 'black-friday': '29 November 2030', 'cyber-monday': '2 December 2030' });
  });
  it('gives the next one first, and one without a date last', () => {
    const days = listShoppingDays(new Date('2026-12-30T09:00:00Z'));
    expect(days.map((d) => d.id).slice(0, 3)).toEqual(['new-year', 'valentines-day', 'childrens-day']);
    expect(days.at(-1)?.id).toBe('bayram');
    expect(days).toHaveLength(Object.keys(SHOPPING_DAYS).length);
    expect(days.find((d) => d.id === 'valentines-day')?.line).toBe("Occasion: Valentine's Day (in Turkish: Sevgililer Günü), 14 February 2027. Gift ideas for Valentine's Day.");
    for (const d of days) expect(containsPersonalData(d.line)).toBe(false);
  });
  it('only a day of discounts asks for one', () => {
    expect(listShoppingDays().filter((d) => d.sale).map((d) => d.id).sort()).toEqual(['black-friday', 'cyber-monday', 'eleven-eleven', 'november-sale']);
  });
  it('shows other themes each time, promises nothing, and picks up a day that is near', () => {
    const summer = new Date('2026-07-15T09:00:00Z');
    const seen = [0, 1].flatMap((round) => themesFor(round, summer).map((t) => t.brief));
    expect(new Set(seen).size).toBe(6);
    for (const round of [0, 1, 2, 3]) for (const t of themesFor(round, summer)) expect(t.brief).toMatch(/There is no discount, no gift and no other offer\.$/);
    expect(themesFor(0, new Date('2027-02-01T09:00:00Z'))[0]!.brief).toContain('Sevgililer Günü');
    expect(themesFor(0, summer)[0]!.brief).not.toContain('Occasion');
    // A sale day would need a discount, and we do not make one up.
    expect(themesFor(0, new Date('2026-11-05T09:00:00Z'))[0]!.brief).toContain("Teachers' Day");
  });
});
