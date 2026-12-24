import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { conditionsOf, factsIn, isIn, lifeOf, monthsIn } from '@/site/design-gallery/growth-canvas/experience/passportExample';
import { firstVisit, matchesAudience, visitStore, type StoreAction } from '@/site/design-gallery/growth-canvas/experience/storefrontExample';

vi.mock('@/stores/authStore', () => {
  const state = {
    user: null, isAuthenticated: false, mustChangePassword: false, _hasHydrated: true, accessToken: null,
    login: vi.fn().mockResolvedValue(undefined), logout: vi.fn(), clearError: vi.fn(), updateUser: vi.fn(),
  };
  const useAuthStore = Object.assign(
    (selector?: (value: typeof state) => unknown) => (selector ? selector(state) : state),
    { getState: () => state, setState: vi.fn() },
  );
  return { useAuthStore };
});
vi.mock('@/lib/socket', () => ({ connectSocket: vi.fn(), getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })) }));

const langs = ['en', 'tr'] as const;
async function openPage(address: string) {
  const view = render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
  await waitFor(() => expect(view.container.querySelector('[data-block="close"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}
const one = <T extends HTMLElement = HTMLElement>(container: HTMLElement, selector: string) => container.querySelector<T>(selector)!;
/** Only the example itself: searching the whole page by role is slow. */
const example = () => within(one(document.body, 'main [data-block="work"]'));
const press = (name: string | RegExp) => fireEvent.click(example().getByRole('button', { name }));

describe('the sample store', () => {
  const after = (...actions: StoreAction[]) => actions.reduce(visitStore, firstVisit);
  const yes: StoreAction = { do: 'answer', consent: 'all' };

  it('keeps nothing from before the answer or after a no, so nobody matches', () => {
    const shopping: StoreAction[] = [{ do: 'visit', place: 'night' }, { do: 'add', product: 'night' }, { do: 'return' }];
    const refused = after({ do: 'answer', consent: 'essential' }, ...shopping);
    expect(refused.events.length).toBeGreaterThan(3);
    expect(refused.events.some((event) => event.recorded)).toBe(false);
    for (const id of ['returning', 'looked', 'left'] as const) expect(matchesAudience(id, refused)).toBe(false);
    expect(after(yes, ...shopping).events.map((event) => event.recorded)).toEqual([false, true, true, true, true]);
  });

  it('matches a left cart until the order, and a return only on a later visit', () => {
    const left = after(yes, { do: 'visit', place: 'night' }, { do: 'add', product: 'night' });
    expect([matchesAudience('left', left), matchesAudience('returning', left)]).toEqual([true, false]);
    const back = visitStore(left, { do: 'return' });
    expect(matchesAudience('returning', back)).toBe(true);
    expect(back.cart).toEqual(['night']);
    const bought = visitStore(back, { do: 'order' });
    expect([bought.place, matchesAudience('left', bought)]).toEqual(['ordered', false]);
  });

  it('opens its pop-up once, after the answer, and never when there is none', () => {
    expect(firstVisit.popupOpen).toBe(false);
    const open = after(yes);
    expect(open.popupOpen).toBe(true);
    expect(visitStore(visitStore(open, { do: 'dismiss' }), { do: 'return' }).popupOpen).toBe(false);
    expect(visitStore(open, { do: 'click' }).place).toBe('night');
    expect(after({ do: 'choose', popup: 'none' }, yes)).toMatchObject({ popupOpen: false, events: [{ name: 'page_view' }] });
  });
});

describe('the customer’s year', () => {
  it('counts only what has happened by the month', () => {
    expect(factsIn(lifeOf.steady, 1)).toEqual({ orders: 1, daysSince: 30, email: true, whatsapp: false });
    expect(factsIn(lifeOf.once, 0)).toMatchObject({ orders: 0, daysSince: null });
    expect(factsIn({ ...lifeOf.steady, emailEnded: 6 }, 5).email).toBe(true);
    expect(factsIn({ ...lifeOf.steady, emailEnded: 6 }, 6).email).toBe(false);
  });

  it('moves the customer in and out of segments as time passes and consent changes', () => {
    expect(monthsIn('first', lifeOf.once)).toEqual([1, 2, 3]);
    expect(monthsIn('quiet', lifeOf.once)).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
    expect(monthsIn('quiet', lifeOf.back)).toEqual([4, 5, 6, 7, 11]);
    expect(monthsIn('loyal', { ...lifeOf.steady, emailEnded: 8 })).toEqual([5, 6, 7]);
    const facts = factsIn({ ...lifeOf.steady, emailEnded: 8 }, 9);
    expect(isIn('loyal', facts)).toBe(false);
    expect(conditionsOf('loyal', facts)).toEqual([{ id: 'spent', met: true }, { id: 'email', met: false }]);
  });
});

const text = {
  en: {
    accept: 'Accept all', add: 'Add to cart', cart: 'Cart (1)', order: 'Place the order', over: 'Start over', none: 'None', matches: 'Matches', noMatch: 'No match',
    name: 'First name in the sample profile', off: '20% off', email: 'Email', ready: 'Mark as ready', pass: 'Pass to a colleague', answer: 'Your answer', reopen: 'Open again',
    waiting: 'Waiting', month: 'Month', once: 'Bought once', withdraws: 'withdraws email consent', illustration: /Messign has no inbox/, inIt: 'In it', out: 'Not in it', alex: 'Alex', push: 'Web push',
  },
  tr: {
    accept: 'Tümünü kabul et', add: 'Sepete ekleyin', cart: 'Sepet (1)', order: 'Siparişi verin', over: 'Baştan başlayın', none: 'Yok', matches: 'Uyuyor', noMatch: 'Uymuyor',
    name: 'Örnek profildeki ad', off: '%20 indirim', email: 'E-posta', ready: 'Hazır olarak işaretleyin', pass: 'Ekip arkadaşınıza aktarın', answer: 'Yanıtınız', reopen: 'Yeniden açın',
    waiting: 'Bekleyenler', month: 'Ay', once: 'Bir kez aldı', withdraws: 'e-posta iznini geri çeker', illustration: /gelen kutusu yoktur/, inIt: 'İçinde', out: 'Dışında', alex: 'Deniz', push: 'Web bildirimi',
  },
};

describe.each(langs)('the four experiences (%s)', (lang) => {
  const t = text[lang];
  const matched = (container: HTMLElement) => [...container.querySelectorAll('.gc-sf-audiences li')].map((el) => el.getAttribute('data-match') === 'true');

  it('Living Storefront: a visit shows in Messign’s view, and starting over clears it', async () => {
    const { container } = await openPage(`/${lang}/experience/living-storefront`);
    expect(container.querySelector('.gc-sf-popup')).toBeNull();
    press(t.accept);
    fireEvent.click(one(container, '.gc-sf-popup .gc-site-buy'));
    press(t.add);
    expect(example().getByRole('button', { name: t.cart })).toBeInTheDocument();
    expect(matched(container)).toEqual([false, true, true]);
    fireEvent.click(one(container, '.gc-sf-view .gc-site-buy'));
    press(t.order);
    expect(matched(container)).toEqual([false, true, false]);
    expect([...container.querySelectorAll('.gc-sf-events code')].map((el) => el.textContent))
      .toEqual(['order_completed', 'page_view', 'add_to_cart', 'product_view', 'popup_click', 'popup_impression', 'page_view']);
    press(t.over);
    expect(container.querySelectorAll('.gc-sf-events li')).toHaveLength(1);
    expect(example().getByRole('button', { name: t.accept })).toBeInTheDocument();
  });

  it('Campaign Transformer: the offer follows into each channel, with what that channel can carry', async () => {
    const { container } = await openPage(`/${lang}/experience/campaign-transformer`);
    press(t.off);
    fireEvent.change(example().getByRole('textbox', { name: t.name }), { target: { value: 'Mira' } });
    const card = () => one(container, '.gc-ct-piece');
    const seen: Record<string, { picture: boolean; name: boolean }> = {};
    for (const channel of [t.email, 'WhatsApp', 'SMS', t.push]) {
      press(channel);
      expect(card().textContent).toContain('RUN20');
      expect(card().textContent).not.toMatch(/[{}]/);
      seen[channel] = { picture: card().querySelector('.gc-ct-card img') !== null, name: card().textContent!.includes('Mira') };
    }
    expect(Object.values(seen)).toEqual([{ picture: true, name: true }, { picture: false, name: true }, { picture: false, name: true }, { picture: true, name: false }]);
    fireEvent.change(example().getByRole('textbox', { name: t.name }), { target: { value: ' ' } });
    for (const channel of [t.email, 'WhatsApp', 'SMS']) {
      press(channel);
      expect(card().textContent).not.toMatch(/[{}]|: ,|  /);
    }
    press(lang === 'en' ? 'Reset' : 'Sıfırlayın');
    expect(card().getAttribute('data-channel')).toBe('email');
    expect(card().textContent).toContain(t.alex);
    expect(card().textContent).toContain('RUN15');
  });

  it('Social Inbox: says it is an illustration, prepares no answer to a health question, and starts over', async () => {
    const { container } = await openPage(`/${lang}/experience/social-inbox`);
    expect(screen.getByText(t.illustration)).toBeInTheDocument();
    const list = one(container, '.gc-si-list');
    const states = () => [...list.querySelectorAll('i')].map((el) => el.getAttribute('data-status'));
    fireEvent.change(example().getByRole('textbox', { name: t.answer }), { target: { value: ' ' } });
    expect(example().getByRole('button', { name: t.ready })).toBeDisabled();
    fireEvent.change(example().getByRole('textbox', { name: t.answer }), { target: { value: 'My own words' } });
    press(t.ready);
    expect(states()[0]).toBe('ready');
    expect(example().getByRole('textbox', { name: t.answer })).toHaveAttribute('readonly');
    fireEvent.click(within(list).getAllByRole('button')[4]!);
    expect(example().queryByRole('textbox', { name: t.answer })).toBeNull();
    expect(example().queryByRole('button', { name: t.ready })).toBeNull();
    press(t.pass);
    expect(states()[4]).toBe('person');
    press(`${t.waiting} (3)`);
    expect(list.querySelectorAll('button')).toHaveLength(3);
    press(t.over);
    expect(states()).toEqual(Array(5).fill('waiting'));
    expect(example().getByRole<HTMLTextAreaElement>('textbox', { name: t.answer }).value).not.toBe('My own words');
  });

  it('Customer Intelligence: the month and what the customer does decide the segments', async () => {
    const { container } = await openPage(`/${lang}/experience/customer-intelligence`);
    const slider = example().getByRole('slider', { name: t.month });
    const membership = () => [...container.querySelectorAll('.gc-ps-segments > ul > li')].map((el) => el.getAttribute('data-in') === 'true');
    expect(membership()).toEqual([false, true, false, true]);
    press(t.withdraws);
    expect(membership()).toEqual([false, false, false, true]);
    press(t.withdraws);
    expect(membership()).toEqual([false, true, false, true]);
    press(t.once);
    fireEvent.change(slider, { target: { value: '2' } });
    expect(membership()).toEqual([true, false, false, false]);
    fireEvent.change(slider, { target: { value: '9' } });
    expect(membership()).toEqual([false, false, true, false]);
    expect(slider.getAttribute('aria-valuetext')).toBe(lang === 'en' ? 'October' : 'Ekim');
    press(t.over);
    expect(membership()).toEqual([false, true, false, true]);
  });
});
