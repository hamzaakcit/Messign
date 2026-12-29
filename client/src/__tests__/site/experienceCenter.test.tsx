import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { journeyLog, messagesIn } from '@/site/design-gallery/growth-canvas/product/journeyExample';
import { formats, readJourney, readSample, withJourney, withSample } from '@/site/design-gallery/growth-canvas/experience/samples';
import { experiencePaths } from '@/site/growth/experiencePaths';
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
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const NOT_FOUND = /This page has moved or does not exist|Bu sayfa taşındı veya mevcut değil/;
const langs = ['en', 'tr'] as const;
const text = {
  en: {
    runner: 'First run of the day', night: 'One night, 10% off', subject: 'Subject line', headline: 'Headline', body: 'Text', caption: 'Caption', heading: 'Heading',
    reset: 'Reset', restored: 'The sample is back as it was.', empty: 'The headline is empty, so none is shown.', first: 'A calmer evening starts here.',
    onPicture: 'Put the headline on the picture', square: 'Square 1:1', story: 'Story', play: 'Play the storyboard', pause: 'Pause',
    welcome: 'Welcome', oneDay: '1 day', stop: 'End the journey when the customer orders', toMachine: 'Move this journey through a week',
    day: 'Day', orders: 'orders', unsubscribes: 'unsubscribes from email', playWeek: 'Play the week', over: 'Start over', both: 'Email and WhatsApp',
  },
  tr: {
    runner: 'Günün ilk koşusu', night: 'Bir gece, %10 indirim', subject: 'Konu satırı', headline: 'Başlık', body: 'Metin', caption: 'Açıklama', heading: 'Başlık',
    reset: 'Sıfırlayın', restored: 'Örnek ilk hâline döndü.', empty: 'Başlık boş olduğu için gösterilmiyor.', first: 'Daha sakin bir akşam burada başlar.',
    onPicture: 'Başlığı görselin üzerine koyun', square: 'Kare 1:1', story: 'Hikâye', play: 'Hikâye taslağını oynatın', pause: 'Duraklatın',
    welcome: 'Hoş geldin', oneDay: '1 gün', stop: 'Müşteri sipariş verince yolculuğu bitir', toMachine: 'Bu yolculuğu bir hafta ilerletin',
    day: 'Gün', orders: 'sipariş verir', unsubscribes: 'e-posta aboneliğinden çıkar', playWeek: 'Haftayı oynatın', over: 'Baştan başlayın', both: 'E-posta ve WhatsApp',
  },
};

const open = (address: string) => render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
async function openPage(address: string) {
  const view = open(address);
  await waitFor(() => expect(view.container.querySelector('[data-block="close"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}
const one = <T extends Element = HTMLElement>(container: HTMLElement, selector: string) => container.querySelector<T & HTMLElement>(selector)!;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (name: string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
const formatLink = (container: HTMLElement, format: string) => one(container, `.gc-xp-formats a[href*="/experience/${format}"]`);

describe.each(langs.flatMap((lang) => experiencePaths.map((path) => ({ lang, path }))))('/$lang/$path', ({ lang, path }) => {
  const address = `/${lang}/${path}`;

  it('has one heading and its own title, and can be indexed', async () => {
    const { container } = await openPage(address);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(document.documentElement.lang).toBe(lang);
    await waitFor(() => expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://www.messign.com${address}`));
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.title).toMatch(/ \| Messign$/);
    expect([...container.querySelectorAll('main [data-block]')].map((el) => el.getAttribute('data-block')))
      .toEqual(path === 'experience' ? ['hero', 'start', 'gallery', 'demos', 'close'] : ['hero', 'work', 'close']);
  });

  it('requests nothing, stores nothing and asks for no permission while every control is used', async () => {
    const request = vi.fn();
    const requestPermission = vi.fn();
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('Notification', Object.assign(vi.fn(), { requestPermission, permission: 'default' }));
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const { container } = await openPage(address);
    const store = vi.spyOn(Storage.prototype, 'setItem');
    const main = one(container, 'main');
    // Two rounds: a press can reveal further controls.
    for (let round = 0; round < 2; round += 1) {
      for (const control of main.querySelectorAll<HTMLElement>('button, input[type=checkbox]')) fireEvent.click(control);
    }
    for (const input of main.querySelectorAll<HTMLInputElement>('input:not([type=checkbox]):not([type=range]):not([type=file]), textarea')) {
      fireEvent.change(input, { target: { value: 'x' } });
    }
    for (const input of main.querySelectorAll<HTMLInputElement>('input[type=range]')) fireEvent.change(input, { target: { value: '7' } });
    for (const spy of [request, xhr, requestPermission, store]) expect(spy).not.toHaveBeenCalled();
    xhr.mockRestore();
    store.mockRestore();
  });

  it('is served without a language as well, moves an older ?lang= address, and skips the dev sign-in', async () => {
    for (const prefix of ['', '/en', '/tr']) expect(skipsDevLoginScreen(`${prefix}/${path}`)).toBe(true);
    await openPage(`/${path}?lang=${lang}`);
    expect(document.documentElement.lang).toBe(lang);
  });
});

describe.each(langs)('Experience Center links (%s)', (lang) => {
  it('lead only to pages and sections that exist', async () => {
    const hrefs = new Set<string>();
    for (const path of experiencePaths) {
      const page = await openPage(`/${lang}/${path}`);
      for (const link of document.querySelectorAll('a[href]')) hrefs.add(link.getAttribute('href')!);
      page.unmount();
    }
    const local = [...hrefs].filter((href) => href.startsWith('/'));
    for (const path of experiencePaths) expect(local.some((href) => href.split(/[?#]/)[0] === `/${lang}/${path}`), path).toBe(true);
    for (const href of local) {
      const view = open(href);
      await waitFor(() => expect(view.container.querySelector('h1, [data-testid="login-email"]')).not.toBeNull(), { timeout: 5000 });
      expect(screen.queryByRole('heading', { name: NOT_FOUND }), href).toBeNull();
      const anchor = href.split('#')[1];
      if (anchor) expect(view.container.querySelector(`#${anchor}`), href).not.toBeNull();
      view.unmount();
    }
  }, 60_000);

  it('come from the homepage and the header', async () => {
    const { container } = open(`/${lang}/growth`);
    await waitFor(() => expect(container.querySelector('#experience')).not.toBeNull(), { timeout: 5000 });
    expect(one(container, '.gc-example-footer a').getAttribute('href')).toBe(`/${lang}/experience`);
    expect(one(container, 'header').querySelector(`a[href="/${lang}/experience"]`)).not.toBeNull();
  });
});

describe('Choosing what to make', () => {
  it.each(langs)('carries the chosen idea into every format, and a finished piece into its own (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/experience`);
    fireEvent.click(within(one(container, '.gc-xp-ideas')).getByRole('button', { name: new RegExp(t.night) }));
    expect(within(one(container, '.gc-xp-open')).getByRole('status').textContent).toBeTruthy();
    const links = [...container.querySelectorAll('.gc-xp-open li a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(formats.map((format) => `/${lang}/experience/${format}?idea=night`));

    fireEvent.click(one(container, '.gc-xp-gallery li[data-idea=runner] a[href*="/experience/email"]'));
    await waitFor(() => expect(one(container, '.gc-demo-stage').dataset.format).toBe('email'));
    expect(screen.getByRole('button', { name: t.runner })).toHaveAttribute('aria-pressed', 'true');
    expect(one(container, '.gc-mail').textContent).toContain('Safari Athletics');
    // And back to the same idea.
    expect(one(container, '.gc-xp-back').getAttribute('href')).toBe(`/${lang}/experience?idea=runner`);
  });

  it('ignores an idea or a journey it does not know', () => {
    expect(readSample('?idea=nothing')).toBe('ritual');
    expect(withSample('/en/experience/email', 'ritual')).toBe('/en/experience/email');
    expect(readJourney('?journey=x&wait=9')).toEqual({ kind: 'cart', wait: 3, stopOnOrder: true });
    const rules = { kind: 'winback', wait: 1, stopOnOrder: false } as const;
    expect(readJourney(withJourney('', rules))).toEqual(rules);
  });
});

describe('Working on a format', () => {
  it.each(langs)('keeps the visitor’s words from format to format, one set for each idea, until a reset (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/experience/email`);
    const shown = (selector: string) => one(container, selector).textContent;
    const go = async (format: string) => {
      fireEvent.click(formatLink(container, format));
      await waitFor(() => expect(one(container, '.gc-demo-stage').dataset.format).toBe(format));
      expect(formatLink(container, format)).toHaveAttribute('aria-current', 'page');
    };
    type(t.subject, 'My subject');
    type(t.headline, 'My headline');
    type(t.body, 'My text');
    expect(shown('.gc-mail-inbox')).toContain('My subject');
    expect(shown('.gc-mail')).toContain('My headline');

    await go('image');
    expect(shown('.gc-xp-art')).toBe('My headline');
    await go('social-post');
    expect(shown('.gc-xp-caption')).toContain('My text');
    await go('video');
    expect(shown('.gc-xp-now')).toBe('My headline');
    await go('pop-up');
    expect(shown('.gc-site-popup')).toContain('My headline');
    // The pop-up editor writes the same headline.
    type(t.heading, 'Changed there');
    await go('journey');
    await go('email');
    expect(shown('.gc-mail')).toContain('Changed there');
    expect(shown('.gc-mail')).toContain('My text');

    press(t.night);
    expect(shown('.gc-mail')).not.toContain('Changed there');
    fireEvent.click(screen.getAllByRole('button', { pressed: false }).find((button) => button.closest('.gc-demo-choices'))!);
    expect(shown('.gc-mail')).toContain('Changed there');

    press(t.reset);
    expect(shown('.gc-mail')).toContain(t.first);
    expect(screen.getByText(t.restored)).toHaveAttribute('role', 'status');
    expect(screen.getByRole('button', { name: t.reset })).toBeInTheDocument();
  });

  it.each(langs)('says so when the headline is empty, and draws none (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/experience/image`);
    type(t.headline, '  ');
    expect(screen.getByText(t.empty)).toHaveAttribute('role', 'status');
    expect(container.querySelector('.gc-xp-art p')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: t.onPicture }));
    expect(screen.queryByText(t.empty)).toBeNull();
  });

  it.each(langs)('shows a picture in another shape and a post in another place (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/experience/image`);
    press(t.square);
    expect(one(container, '.gc-xp-art').dataset.shape).toBe('square');
    // The shoe has one small landscape picture, so it is shown whole instead of enlarged.
    press(t.runner);
    expect(one(container, '.gc-xp-art').dataset.whole).toBe('true');
    fireEvent.click(formatLink(container, 'social-post'));
    await waitFor(() => expect(container.querySelector('.gc-xp-post')).not.toBeNull());
    press(t.story);
    expect(one(container, '.gc-xp-art').dataset.shape).toBe('story');
  });

  it.each(langs)('plays the storyboard only when asked, once, and stops (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/experience/video`);
    const frame = () => [...container.querySelectorAll('.gc-xp-frames button')].findIndex((el) => el.getAttribute('aria-pressed') === 'true');
    vi.useFakeTimers();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(frame()).toBe(0);
    press(t.play);
    act(() => { vi.advanceTimersByTime(1_600); });
    expect(frame()).toBe(1);
    press(t.pause);
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(frame()).toBe(1);
    press(t.play);
    act(() => { vi.advanceTimersByTime(1_600); });
    act(() => { vi.advanceTimersByTime(1_600); });
    expect(frame()).toBe(2);
    expect(screen.getByRole('button', { name: t.play })).toBeInTheDocument();
    press(t.reset);
    expect(frame()).toBe(0);
  });

  it.each(langs)('opens the visitor’s journey in the Time Machine, and back (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/experience/journey`);
    press(t.welcome);
    press(t.oneDay);
    fireEvent.click(screen.getByRole('checkbox', { name: t.stop }));
    fireEvent.click(screen.getByRole('link', { name: t.toMachine }));
    await waitFor(() => expect(container.querySelector('.gc-tm')).not.toBeNull());
    expect(screen.getByRole('button', { name: t.welcome })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: t.oneDay })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('checkbox', { name: t.stop })).not.toBeChecked();
    const back = one(container, '.gc-tm > a').getAttribute('href')!;
    expect(readJourney(back.slice(back.indexOf('?')))).toEqual({ kind: 'welcome', wait: 1, stopOnOrder: false });
  });
});

describe('Journey Time Machine', () => {
  const ids = (run: Parameters<typeof journeyLog>[0]) => journeyLog(run).map(({ id, day }) => `${id}@${day}`);

  it('stops the email after an unsubscribe but not the journey, and leaves WhatsApp alone', () => {
    const run = { wait: 3, stopOnOrder: true, day: 7, orderedOn: null, unsubscribedOn: 1 };
    expect(ids({ ...run, whatsapp: false })).toEqual(['start@0', 'first@0', 'unsubscribed@1', 'blocked@3', 'end@3']);
    expect(ids({ ...run, whatsapp: true })).toEqual(['start@0', 'first@0', 'unsubscribed@1', 'second@3', 'end@3']);
    expect(messagesIn(journeyLog({ ...run, whatsapp: false }))).toBe(1);
    // On the day of the second message, the message has already gone out.
    expect(ids({ ...run, unsubscribedOn: 3, whatsapp: false })).toContain('second@3');
    // Nothing is shown before its day, so the week can be moved back.
    expect(ids({ ...run, day: 0, whatsapp: false })).toEqual(['start@0', 'first@0']);
  });

  it.each(langs)('compares two weeks, forwards and backwards (%s)', async (lang) => {
    const t = text[lang];
    const { container } = await openPage(`/${lang}/experience/journey-time-machine`);
    const day = (value: number) => fireEvent.change(screen.getByRole('slider', { name: t.day }), { target: { value: String(value) } });
    const lane = (name: string) => [...container.querySelectorAll(`[data-lane=${name}] .gc-jr-log li`)].map((li) => li.getAttribute('data-kind'));
    const verdict = () => one(container, '.gc-tm-verdict').dataset.verdict;
    expect(verdict()).toBe('same');
    day(2);
    press(t.orders);
    expect(screen.getByRole('button', { name: t.orders })).toHaveAttribute('aria-pressed', 'true');
    expect(verdict()).toBe('noChange');
    day(3);
    expect(lane('chosen')).toEqual(['start', 'first', 'order', 'stopped']);
    expect(lane('nothing')).toEqual(['start', 'first', 'second', 'end']);
    expect(verdict()).toBe('order');
    fireEvent.click(screen.getByRole('checkbox', { name: t.stop }));
    expect(verdict()).toBe('noChange');
    day(1);
    expect(verdict()).toBe('planned');
    press(t.unsubscribes);
    day(7);
    expect(lane('chosen')).toContain('blocked');
    expect(verdict()).toBe('unsubscribe');
    press(t.both);
    expect(verdict()).toBe('noChange');
    press(t.over);
    expect(screen.getByRole('slider', { name: t.day })).toHaveValue('0');
    expect(verdict()).toBe('same');
  });

  it.each(langs)('plays to the end of the week and stops (%s)', async (lang) => {
    const t = text[lang];
    await openPage(`/${lang}/experience/journey-time-machine`);
    vi.useFakeTimers();
    press(t.playWeek);
    for (let step = 0; step < 9; step += 1) act(() => { vi.advanceTimersByTime(900); });
    expect(screen.getByRole('slider', { name: t.day })).toHaveValue('7');
    expect(screen.getByRole('button', { name: t.playWeek })).toBeInTheDocument();
    press(t.playWeek);
    expect(screen.getByRole('slider', { name: t.day })).toHaveValue('0');
  });
});
