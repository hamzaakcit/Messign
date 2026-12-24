import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { decide, inSegment, sampleCustomers } from '@/site/design-gallery/growth-canvas/product/customerExample';
import { journeyLog, journeySamples, orderRateDifference } from '@/site/design-gallery/growth-canvas/product/journeyExample';
import { pushOutcome, pushQueued } from '@/site/design-gallery/growth-canvas/product/pushExample';
import { plainTurkish, smsCount } from '@/site/design-gallery/growth-canvas/product/smsExample';
import { whatsappAudience, whatsappOutcome } from '@/site/design-gallery/growth-canvas/product/whatsappExample';
import { skipsDevLoginScreen } from '@/site/paths';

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

// jsdom has no layout, so it lacks the scrolling that in-page links use.
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { vi.unstubAllGlobals(); });

const NOT_FOUND = /This page has moved or does not exist|Bu sayfa taşındı veya mevcut değil/;

function open(address: string) {
  return render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
}

async function openPage(address: string) {
  const view = open(address);
  await waitFor(() => expect(view.container.querySelector('[data-block="related"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}

const stepTab = (container: HTMLElement, index: number) =>
  within(container.querySelector<HTMLElement>('.gc-demo')!).getAllByRole('tab')[index]!;
const panel = (container: HTMLElement) => container.querySelector<HTMLElement>('.gc-demo-stage')!;
const one = <T extends Element = HTMLElement>(container: HTMLElement, selector: string) => panel(container).querySelector<T & HTMLElement>(selector)!;
const results = (container: HTMLElement) => [...panel(container).querySelectorAll('.gc-demo-results dd > b')].map((el) => Number(el.textContent));

const pages = [
  { path: 'whatsapp', demo: 'cart-to-order', steps: { en: ['Template', 'Conversation', 'Results'], tr: ['Şablon', 'Sohbet', 'Sonuçlar'] } },
  { path: 'sms', demo: 'brief-to-phone', steps: { en: ['Write', 'Length', 'On a phone'], tr: ['Yazın', 'Uzunluk', 'Telefonda'] } },
  { path: 'web-push', demo: 'yes-to-click', steps: { en: ['Opt in', 'Notification', 'Results'], tr: ['İzin', 'Bildirim', 'Sonuçlar'] } },
  { path: 'on-site-marketing', demo: 'store-to-signal', steps: { en: ['Consent', 'The visit', 'Pop-up draft'], tr: ['İzin', 'Ziyaret', 'Pop-up taslağı'] } },
  { path: 'customer-journeys', demo: 'seven-days', steps: { en: ['Set up', 'Seven days', 'Results'], tr: ['Kurulum', 'Yedi gün', 'Sonuçlar'] } },
  { path: 'customer-intelligence', demo: 'one-customer', steps: { en: ['Customer', 'Segment', 'Message'], tr: ['Müşteri', 'Segment', 'Mesaj'] } },
] as const;

describe.each(pages.flatMap((page) => (['en', 'tr'] as const).map((lang) => ({ ...page, lang }))))('/$lang/products/$path', ({ path, demo, steps, lang }) => {
  const address = `/${lang}/products/${path}`;

  it('has the five product page blocks in order, and is not indexed', async () => {
    const { container } = await openPage(address);
    expect([...container.querySelectorAll('main [data-block]')].map((el) => el.getAttribute('data-block')))
      .toEqual(['hero', 'experience', 'capabilities', 'use-cases', 'related']);
    expect(document.documentElement.lang).toBe(lang);
    // Added by a passive effect, which can run after the page's blocks appear.
    await waitFor(() => expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex'));
    expect(container.querySelector('[data-block="hero"] a.gc-primary')?.getAttribute('href')).toBe(`${address}#${demo}`);
    expect(container.querySelector(`#${demo}`)).not.toBeNull();
    // Each capability card has its picture.
    for (const picture of container.querySelectorAll('.gc-pp-vignette')) expect(picture.children.length).toBeGreaterThan(0);
  });

  it('walks through its three steps and back to the first', async () => {
    const { container } = await openPage(address);
    const tabs = within(container.querySelector<HTMLElement>('.gc-demo')!).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(steps[lang].map((name, index) => `${index + 1}${name}`));
    const next = container.querySelector<HTMLButtonElement>('.gc-demo-next button')!;
    for (let index = 0; index < 3; index += 1) {
      expect(panel(container)).toHaveAttribute('aria-labelledby', tabs[index]!.id);
      fireEvent.click(next);
      expect(tabs[(index + 1) % 3]).toHaveFocus();
    }
    fireEvent.keyDown(stepTab(container, 0), { key: 'End' });
    expect(stepTab(container, 2)).toHaveAttribute('aria-selected', 'true');
  });

  it('requests nothing and asks for no permission while the visitor tries every control', async () => {
    const request = vi.fn();
    const requestPermission = vi.fn();
    const register = vi.fn();
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('Notification', Object.assign(vi.fn(), { requestPermission, permission: 'default' }));
    vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator), { serviceWorker: { register } }));
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const { container } = await openPage(address);
    for (let index = 0; index < 3; index += 1) {
      fireEvent.click(stepTab(container, index));
      // Two rounds: a press can reveal further controls.
      for (let round = 0; round < 2; round += 1) {
        for (const control of panel(container).querySelectorAll<HTMLElement>('button, input[type=checkbox]')) fireEvent.click(control);
      }
      for (const input of panel(container).querySelectorAll<HTMLInputElement>('input:not([type=checkbox]), textarea')) {
        fireEvent.change(input, { target: { value: 'x' } });
      }
    }
    expect(request).not.toHaveBeenCalled();
    expect(xhr).not.toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
    xhr.mockRestore();
  });

  it('links only to pages that exist, including the header and footer', async () => {
    const page = await openPage(address);
    // A menu's links exist only while it is open.
    fireEvent.click(page.container.querySelector<HTMLButtonElement>('.mn-desktop button.mn-trigger')!);
    const hrefs = [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!))]
      .filter((href) => href.startsWith('/'));
    page.unmount();
    // The header's product menu leads to the other product pages in the same language.
    for (const product of ['email', ...pages.map((entry) => entry.path)]) expect(hrefs).toContain(`/${lang}/products/${product}`);
    for (const href of hrefs) {
      const view = open(href);
      await waitFor(() => expect(view.container.querySelector('h1, [data-testid="login-email"]')).not.toBeNull(), { timeout: 5000 });
      expect(screen.queryByRole('heading', { name: NOT_FOUND }), href).toBeNull();
      const anchor = href.split('#')[1];
      if (anchor) expect(view.container.querySelector(`#${anchor}`), href).not.toBeNull();
      view.unmount();
    }
  }, 60_000);
});

describe.each(pages)('/products/$path addresses', ({ path }) => {
  it('serves the unprefixed address in English and moves an older ?lang= address', async () => {
    const english = await openPage(`/products/${path}`);
    expect(document.documentElement.lang).toBe('en');
    english.unmount();
    const { container } = await openPage(`/products/${path}?lang=tr`);
    expect(container.querySelector('[data-block="hero"] a.gc-primary')?.getAttribute('href')).toContain(`/tr/products/${path}#`);
  });

  it('opens during local auto-login without the sign-in screen', () => {
    for (const prefix of ['', '/en', '/tr']) expect(skipsDevLoginScreen(`${prefix}/products/${path}`)).toBe(true);
  });
});

describe('WhatsApp example', () => {
  const text = {
    en: { sample: 'Alex', filled: 'Hello Alex, your Lavender Night Cream is still in your cart.', fallback: 'Hello there,', written: 'As written', nameLabel: 'First name in the sample profile', cart: 'Return to your cart', order: 'Place the order', stop: 'Stop', thanks: 'Thank you, Alex.' },
    tr: { sample: 'Deniz', filled: 'Merhaba Deniz, Lavantalı Gece Kremi sepetinizde duruyor.', fallback: 'Merhaba değerli müşterimiz,', written: 'Yazıldığı gibi', nameLabel: 'Örnek profildeki ad', cart: 'Sepete dön', order: 'Siparişi ver', stop: 'İptal', thanks: 'Teşekkürler Deniz.' },
  };

  it.each(['en', 'tr'] as const)('fills the template, shows the fallback and blocks a gap (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/products/whatsapp`);
    const body = () => panel(container).querySelector('[data-testid="wa-body"]')?.textContent;
    expect(body()).toBe(t.filled);
    fireEvent.click(within(panel(container)).getByRole('button', { name: t.written }));
    expect(body()).toContain('{{1}}');
    expect(body()).toContain('{{2}}');

    fireEvent.click(within(panel(container)).getAllByRole('button', { pressed: false })[0]!);
    fireEvent.change(within(panel(container)).getByRole('textbox', { name: t.nameLabel }), { target: { value: ' ' } });
    expect(body()).toContain(t.fallback);
    fireEvent.click(one(container, 'input[type=checkbox]'));
    expect(body()).toBeUndefined();
    expect(one(container, '.gc-wa-blocked')).toBeInTheDocument();
    // Nothing arrives in the conversation either, and nothing is marked as done.
    fireEvent.click(stepTab(container, 1));
    expect(panel(container).querySelector('[data-testid="wa-body"]')).toBeNull();
    expect(panel(container).querySelectorAll('.gc-wa-trace li[data-done="true"]')).toHaveLength(0);
  });

  it.each(['en', 'tr'] as const)('goes from the reminder to an order, or stops (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/products/whatsapp`);
    fireEvent.click(stepTab(container, 1));
    const done = () => panel(container).querySelectorAll('.gc-wa-trace li[data-done="true"]').length;
    const phone = () => within(one(container, '.gc-wa-phone'));
    expect(done()).toBe(2);

    fireEvent.click(phone().getByRole('button', { name: t.cart }));
    await waitFor(() => expect(phone().getByRole('button', { name: t.order })).toHaveFocus());
    fireEvent.click(phone().getByRole('button', { name: t.order }));
    expect(done()).toBe(5);
    expect(one(container, '#gc-wa-thanks').textContent).toContain(t.thanks);
    await waitFor(() => expect(one(container, '#gc-wa-thanks')).toHaveFocus());

    fireEvent.click(one(container, '.gc-demo-controls .gc-demo-choices button'));
    expect(done()).toBe(2);
    fireEvent.click(phone().getByRole('button', { name: t.stop }));
    expect(one(container, '.gc-wa-reply').textContent).toBe(t.stop);
    expect(one(container, '.gc-wa-optout')).toBeInTheDocument();
    expect(done()).toBe(2);
    expect(panel(container).querySelector('#gc-wa-thanks')).toBeNull();
  });

  it('accounts for everyone in the sample send', async () => {
    const { container } = await openPage('/en/products/whatsapp');
    fireEvent.click(stepTab(container, 2));
    const values = results(container);
    expect(values).toEqual([241, 9, 18, 20, 32]);
    expect(values.reduce((sum, value) => sum + value, 0)).toBe(whatsappAudience);
    // The account's starting limit is what makes the rest wait.
    expect(whatsappOutcome.sent + whatsappOutcome.failed).toBe(250);
  });
});

describe('SMS example', () => {
  it('counts a text the way the SMS alphabets do', () => {
    expect(smsCount('a'.repeat(160))).toMatchObject({ unicode: false, parts: 1, limit: 160 });
    expect(smsCount('a'.repeat(161))).toMatchObject({ parts: 2, limit: 153 });
    expect(smsCount('ş'.repeat(70))).toMatchObject({ unicode: true, parts: 1, limit: 70 });
    expect(smsCount('ş'.repeat(71))).toMatchObject({ parts: 2, limit: 67 });
    // An extension-table character takes two places; é, Ç, ö and ü are in the basic alphabet, ç and ı are not.
    expect(smsCount('€')).toMatchObject({ unicode: false, length: 2 });
    expect(smsCount('éÇöü').unicode).toBe(false);
    expect(smsCount('çı').outside).toEqual(['ç', 'ı']);
    expect(smsCount(plainTurkish('çğışİĞŞ')).unicode).toBe(false);
  });

  it.each([
    { lang: 'en', special: 'With an emoji', plain: 'Plain text', useName: 'Start with the customer’s name', before: '1 part', after: '2 parts', optOut: 'Reply STOP to opt out.' },
    { lang: 'tr', special: 'Türkçe harflerle', plain: 'Sade harflerle', useName: 'Müşterinin adıyla başlayın', before: '1 parça', after: '2 parça', optOut: 'Almak istemiyorsanız İPTAL yazın.' },
  ])('follows an edited draft into the count and onto the phone ($lang)', async ({ lang, special, plain, useName, before, after, optOut }) => {
    const { container } = await openPage(`/${lang}/products/sms`);
    const editor = () => one<HTMLTextAreaElement>(container, 'textarea');
    fireEvent.click(stepTab(container, 1));
    fireEvent.click(within(panel(container)).getByRole('button', { name: plain }));
    expect(one(container, '.gc-sms-parts').textContent).toBe(before);
    fireEvent.click(within(panel(container)).getByRole('button', { name: special }));
    expect(one(container, '.gc-sms-parts').textContent).toBe(after);
    fireEvent.click(within(panel(container)).getByRole('checkbox', { name: useName }));
    expect(one(container, '.gc-sms-whole').textContent).toMatch(/^Auréa Skin: (Alex|Deniz), /);

    fireEvent.click(stepTab(container, 0));
    fireEvent.change(editor(), { target: { value: 'Night sale' } });
    expect(panel(container).querySelectorAll('.gc-demo-choices [aria-pressed="true"]')).toHaveLength(0);
    fireEvent.click(stepTab(container, 2));
    expect(one(container, '.gc-sms-bubble').textContent).toContain('Night sale');
    expect(one(container, '.gc-sms-bubble').textContent).toContain(lang === 'tr' ? 'İPTAL' : optOut);
  });

  it('warns about a sender name it would refuse and a missing way to stop', async () => {
    const { container } = await openPage('/en/products/sms');
    fireEvent.click(stepTab(container, 2));
    const sender = within(panel(container)).getByRole('textbox', { name: 'Sender name' });
    expect(sender).toHaveAttribute('aria-invalid', 'false');
    fireEvent.change(sender, { target: { value: 'AB' } });
    expect(sender).toHaveAttribute('aria-invalid', 'true');
    expect(one(container, '.gc-sms-from b').textContent).toBe('—');
    fireEvent.click(one(container, 'input[type=checkbox]'));
    expect(within(panel(container)).getByRole('status').textContent).toBe('A marketing text needs to say how to stop.');
    expect(one(container, '.gc-sms-bubble').textContent).not.toContain('STOP');
    expect([...panel(container).querySelectorAll('.gc-demo-samples li')].map((li) => li.getAttribute('data-tone'))).toEqual(['ok', 'stop', 'stop']);
  });

  // The engage product has no SMS sending, so the page has to say so.
  it.each([
    { lang: 'en', question: 'Does Messign send the SMS?', answer: /^Not today\./ },
    { lang: 'tr', question: 'SMS’i Messign mi gönderiyor?', answer: /^Bugün hayır\./ },
  ])('says that Messign does not send SMS ($lang)', async ({ lang, question, answer }) => {
    await openPage(`/${lang}/products/sms`);
    const details = screen.getByText(question).closest('details')!;
    expect(details.querySelector('p')!.textContent).toMatch(answer);
  });
});

describe('Web Push example', () => {
  const text = {
    en: { button: 'Notify me about new arrivals', allow: 'Allow', block: 'Block', reset: 'Start over', title: 'Title', action: 'See the cream', opened: 'Opens aurea.example/night', viewed: 'Viewed the night cream', later: 'Tomorrow 10:00' },
    tr: { button: 'Yeni ürünleri haber ver', allow: 'İzin ver', block: 'Engelle', reset: 'Baştan alın', title: 'Başlık', action: 'Kremi inceleyin', opened: 'aurea.example/gece açılır', viewed: 'Gece kremine bakanlar', later: 'Yarın 10.00' },
  };

  it.each(['en', 'tr'] as const)('asks only after the visitor presses, and takes either answer (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/products/web-push`);
    const button = (name: string) => within(panel(container)).queryByRole('button', { name });
    expect(button(t.allow)).toBeNull();
    fireEvent.click(button(t.button)!);
    await waitFor(() => expect(button(t.allow)).toHaveFocus());
    fireEvent.click(button(t.allow)!);
    expect(one(container, '.gc-push-status').dataset.state).toBe('allowed');
    await waitFor(() => expect(one(container, '.gc-push-status')).toHaveFocus());
    fireEvent.click(button(t.reset)!);
    fireEvent.click(button(t.button)!);
    fireEvent.click(button(t.block)!);
    expect(one(container, '.gc-push-status').dataset.state).toBe('blocked');
  });

  it.each(['en', 'tr'] as const)('carries the typed title and choices into the notification (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/products/web-push`);
    fireEvent.click(stepTab(container, 1));
    const title = within(panel(container)).getByRole('textbox', { name: t.title });
    fireEvent.change(title, { target: { value: 'Back tonight' } });
    expect(one(container, '.gc-push-note').textContent).toContain('Back tonight');
    fireEvent.click(within(panel(container)).getByRole('button', { name: t.viewed }));
    fireEvent.click(within(panel(container)).getByRole('button', { name: t.later }));
    expect(one(container, '.gc-push-summary').textContent).toContain(t.viewed);
    expect(one(container, '.gc-push-summary').textContent).toContain(t.later);
    fireEvent.click(within(panel(container)).getByRole('button', { name: t.action }));
    expect(one(container, '.gc-push-opened').textContent).toBe(t.opened);
    fireEvent.change(title, { target: { value: '  ' } });
    expect(panel(container).querySelector('.gc-push-note')).toBeNull();
    expect(one(container, '.gc-push-empty')).toBeInTheDocument();
  });

  it('accounts for every queued subscription in the sample results', async () => {
    const { container } = await openPage('/en/products/web-push');
    fireEvent.click(stepTab(container, 2));
    expect(results(container)).toEqual([pushOutcome.accepted, pushOutcome.clicked, pushOutcome.failed]);
    expect(results(container).reduce((sum, value) => sum + value, 0)).toBe(pushQueued);
  });
});

describe('On-site example', () => {
  const text = {
    en: { reject: 'Reject non-essential', accept: 'Accept all', view: 'View the cream', cart: 'Add to cart', order: 'Place the order', all: 'Accepted all', top: 'Top', coupon: 'Coupon code', bar: 'Top bar', heading: 'Heading', question: 'Can we publish a pop-up from Messign?', answer: /^Yes\. .*not in the app yet\.$/ },
    tr: { reject: 'Zorunlu olmayanları reddet', accept: 'Tümünü kabul et', view: 'Kremi inceleyin', cart: 'Sepete ekleyin', order: 'Siparişi verin', all: 'Tümünü kabul etti', top: 'Üstte', coupon: 'Kupon kodu', bar: 'Üst çubuk', heading: 'Başlık', question: 'Messign’den pop-up yayımlayabilir miyiz?', answer: /^Evet\. .*henüz uygulamada yok\.$/ },
  };
  const press = (container: HTMLElement, name: string) => fireEvent.click(within(panel(container)).getByRole('button', { name }));
  const recorded = (container: HTMLElement) => [...panel(container).querySelectorAll('.gc-site-log li')].map((li) => li.getAttribute('data-recorded'));

  it.each(['en', 'tr'] as const)('records only what the visitor has agreed to (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/products/on-site-marketing`);
    press(container, t.top);
    expect(one(container, '.gc-site-stack').dataset.place).toBe('top');
    press(container, t.reject);
    await waitFor(() => expect(one(container, '#gc-site-saved')).toHaveFocus());

    fireEvent.click(stepTab(container, 1));
    press(container, t.view);
    expect(recorded(container)).toEqual(['false', 'false']);
    // A yes counts from then on; it does not bring back what came before it.
    press(container, t.all);
    press(container, t.cart);
    press(container, t.order);
    expect(recorded(container)).toEqual(['false', 'false', 'true', 'true']);
    await waitFor(() => expect(one(container, '#gc-site-done')).toHaveFocus());
  });

  it.each(['en', 'tr'] as const)('lays out a pop-up, and says what publishing one covers (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/products/on-site-marketing`);
    fireEvent.click(stepTab(container, 2));
    expect(one(container, '.gc-site-popup').textContent).toContain('NIGHT10');
    fireEvent.click(within(panel(container)).getByRole('checkbox', { name: t.coupon }));
    expect(one(container, '.gc-site-popup').textContent).not.toContain('NIGHT10');
    fireEvent.change(within(panel(container)).getByRole('textbox', { name: t.heading }), { target: { value: 'Good night' } });
    expect(one(container, '.gc-site-popup').textContent).toContain('Good night');
    press(container, t.bar);
    expect(one(container, '.gc-site-popup').dataset.format).toBe('bar');
    expect(screen.getByText(t.question).closest('details')!.querySelector('p')!.textContent).toMatch(t.answer);
  });
});

describe('Customer Journeys example', () => {
  const ids = (run: Parameters<typeof journeyLog>[0]) => journeyLog(run).map(({ id, day }) => `${id}@${day}`);

  it('stops for an order only when it comes before the second message', () => {
    expect(ids({ wait: 3, stopOnOrder: true, day: 2, orderedOn: null })).toEqual(['start@0', 'first@0']);
    expect(ids({ wait: 3, stopOnOrder: true, day: 7, orderedOn: 2 })).toEqual(['start@0', 'first@0', 'order@2', 'stopped@2']);
    expect(ids({ wait: 3, stopOnOrder: false, day: 7, orderedOn: 2 })).toEqual(['start@0', 'first@0', 'order@2', 'second@3', 'end@3']);
    expect(ids({ wait: 3, stopOnOrder: true, day: 5, orderedOn: 5 })).toEqual(['start@0', 'first@0', 'second@3', 'end@3', 'order@5']);
    // On the day of the second message, the message has already gone out.
    expect(ids({ wait: 1, stopOnOrder: true, day: 1, orderedOn: 1 })).toEqual(['start@0', 'first@0', 'second@1', 'end@1', 'order@1']);
  });

  it('calls a difference clear only when its interval leaves out zero', () => {
    const small = orderRateDifference(journeySamples.small);
    const large = orderRateDifference(journeySamples.large);
    expect(small.difference).toBeCloseTo(large.difference, 10);
    expect(small).toMatchObject({ clear: false });
    expect(small.low).toBeLessThan(0);
    expect(large).toMatchObject({ clear: true });
    expect(large.low).toBeGreaterThan(0);
  });

  it.each([
    { lang: 'en', approve: 'Approve', activate: 'Activate', wait: '1 day', next: 'Next day', order: 'Alex orders', reset: 'Back to day 0', email: 'Email only', unclear: 'No clear difference yet', clear: 'A clear difference', large: '10,000' },
    { lang: 'tr', approve: 'Onayla', activate: 'Yayına al', wait: '1 gün', next: 'Sonraki gün', order: 'Deniz sipariş verir', reset: '0. güne dönün', email: 'Yalnızca e-posta', unclear: 'Henüz belirgin bir fark yok', clear: 'Belirgin bir fark var', large: '10.000' },
  ])('goes from a draft through the week to the result ($lang)', async (t) => {
    const { container } = await openPage(`/${t.lang}/products/customer-journeys`);
    const press = (name: string) => fireEvent.click(within(panel(container)).getByRole('button', { name }));
    const state = () => one(container, '#gc-jr-state').dataset.state;
    const kinds = () => [...panel(container).querySelectorAll('.gc-jr-log li')].map((li) => li.getAttribute('data-kind'));
    press(t.approve);
    press(t.activate);
    expect(state()).toBe('active');
    await waitFor(() => expect(one(container, '#gc-jr-state')).toHaveFocus());
    press(t.wait);
    expect(state()).toBe('draft');

    fireEvent.click(stepTab(container, 1));
    press(t.order);
    expect(kinds()).toEqual(['start', 'first', 'order', 'stopped']);
    await waitFor(() => expect(one(container, '#gc-jr-status')).toHaveFocus());
    press(t.reset);
    for (let day = 0; day < 7; day += 1) press(t.next);
    expect(within(panel(container)).getByRole('button', { name: t.next })).toBeDisabled();
    expect(kinds()).toEqual(['start', 'first', 'second', 'end']);
    expect(one(container, '[data-kind=second]').textContent).toContain('WhatsApp');
    press(t.email);
    expect(one(container, '[data-kind=second]').textContent).not.toContain('WhatsApp');

    fireEvent.click(stepTab(container, 2));
    expect(one(container, '.gc-jr-verdict').textContent).toContain(t.unclear);
    press(t.large);
    expect(one(container, '.gc-jr-verdict').textContent).toContain(t.clear);
  });
});

describe('Customer Intelligence example', () => {
  it('delays for quiet hours alone and blocks for anything else', () => {
    expect(decide(true, 'day')).toEqual({ decision: 'sent', reasons: [] });
    expect(decide(true, 'night')).toEqual({ decision: 'later', reasons: ['quiet_hours'] });
    expect(decide(true, 'third').decision).toBe('blocked');
    expect(decide(false, 'night')).toEqual({ decision: 'blocked', reasons: ['suppressed', 'no_consent', 'quiet_hours'] });
  });

  it('combines conditions with all or any, and needs at least one', () => {
    const count = (...rule: [Parameters<typeof inSegment>[1], 'all' | 'any']) => sampleCustomers(0, true).filter((customer) => inSegment(customer, ...rule)).length;
    expect(count(['spent', 'consent'], 'all')).toBe(3);
    expect(count(['spent', 'consent'], 'any')).toBe(7);
    expect(count([], 'all')).toBe(0);
    expect(count([], 'any')).toBe(0);
  });

  it.each([
    { lang: 'en', order: 'Order a jar', leave: 'Unsubscribe from email', before: '4 of 8 sample customers', after: '3 of 8 sample customers', blocked: 'Blocked' },
    { lang: 'tr', order: 'Bir kavanoz sipariş et', leave: 'E-posta aboneliğinden çık', before: '8 örnek müşteriden 4 kişi', after: '8 örnek müşteriden 3 kişi', blocked: 'Engellendi' },
  ])('carries a change in the record into the segment and the message ($lang)', async (t) => {
    const { container } = await openPage(`/${t.lang}/products/customer-intelligence`);
    const press = (name: string) => fireEvent.click(within(panel(container)).getByRole('button', { name }));
    press(t.order);
    fireEvent.click(stepTab(container, 1));
    expect(one(container, '.gc-cu-count').textContent).toBe(t.before);
    fireEvent.click(stepTab(container, 0));
    press(t.leave);
    await waitFor(() => expect(one(container, '#gc-cu-newest')).toHaveFocus());
    fireEvent.click(stepTab(container, 1));
    expect(one(container, '.gc-cu-count').textContent).toBe(t.after);
    fireEvent.click(stepTab(container, 2));
    expect(one(container, '.gc-cu-decision').dataset.decision).toBe('blocked');
    expect(one(container, '.gc-cu-decision').textContent).toContain(t.blocked);
  });
});

// Both answers follow the app: the bar has English and Turkish labels, and a new website starts in test mode.
describe('On-site Marketing answers', () => {
  it.each([
    { lang: 'en', question: 'Which languages does the consent bar speak?', answer: /in English or Turkish\.$/ },
    { lang: 'tr', question: 'İzin çubuğu hangi dillerde?', answer: /Türkçe veya İngilizce olabilir\.$/ },
    { lang: 'en', question: 'Can we publish a pop-up from Messign?', answer: /^Yes\. A new website starts in test mode/ },
    { lang: 'tr', question: 'Messign’den pop-up yayımlayabilir miyiz?', answer: /^Evet\. Yeni bir site test modunda başlar/ },
  ])('$question', async ({ lang, question, answer }) => {
    await openPage(`/${lang}/products/on-site-marketing`);
    expect(screen.getByText(question).closest('details')!.querySelector('p')!.textContent).toMatch(answer);
  });
});
