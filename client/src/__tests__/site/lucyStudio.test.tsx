import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';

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

async function openLucy(address: string) {
  const view = open(address);
  await waitFor(() => expect(view.container.querySelector('[data-stage="analyze"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}

const stageNames = { en: ['Create', 'Publish', 'Engage', 'Analyze'], tr: ['Üret', 'Yayınla', 'Etkileşim', 'Analiz et'] };

describe.each(['en', 'tr'] as const)('Lucy Studio page (%s)', (lang) => {
  it('groups the campaign as Create, Publish, Engage and Analyze', async () => {
    const { container } = await openLucy(`/${lang}/lucy-studio`);
    expect([...container.querySelectorAll('main [data-stage]')].map((el) => el.id)).toEqual(['create', 'publish', 'engage', 'analyze']);
    const links = [...container.querySelectorAll('.gc-ls-stages a')];
    expect(links.map((a) => a.textContent)).toEqual(stageNames[lang]);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['create', 'publish', 'engage', 'analyze'].map((id) => `/${lang}/lucy-studio#${id}`));
    expect(document.documentElement.lang).toBe(lang);
    // Added by a passive effect, which can run after the page's blocks appear.
    await waitFor(() => expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://www.messign.com/${lang}/lucy-studio`));
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
    // The header menu points at these two anchors.
    expect(container.querySelector('#campaign-brief')).not.toBeNull();
    expect(container.querySelector('#creative-review')).not.toBeNull();
  });

  it('shows the one campaign in ten formats', async () => {
    const { container } = await openLucy(`/${lang}/lucy-studio`);
    const tabs = within(container.querySelector<HTMLElement>('.gc-ls-formats')!).getAllByRole('tab');
    expect(tabs).toHaveLength(10);
    const panel = container.querySelector<HTMLElement>('#gc-ls-format-panel')!;
    for (const tab of tabs) {
      fireEvent.click(tab);
      expect(tab).toHaveAttribute('aria-selected', 'true');
      expect(panel).toHaveAttribute('aria-labelledby', tab.id);
      expect(panel.querySelector('.gc-ls-preview')!.textContent + panel.querySelector('.gc-ls-preview')!.innerHTML).toMatch(/Auréa|img/);
    }
  });

  it('sends nothing anywhere while the visitor tries every control', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const open_ = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const { container } = await openLucy(`/${lang}/lucy-studio`);
    for (const button of container.querySelectorAll<HTMLButtonElement>('main button')) fireEvent.click(button);
    expect(request).not.toHaveBeenCalled();
    expect(open_).not.toHaveBeenCalled();
    open_.mockRestore();
  });

  it('links only to pages that exist, including the header and footer', async () => {
    const page = await openLucy(`/${lang}/lucy-studio`);
    const hrefs = [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!))]
      .filter((href) => href.startsWith('/'));
    page.unmount();
    expect(hrefs.length).toBeGreaterThan(10);
    for (const href of hrefs) {
      const view = open(href);
      await waitFor(() => expect(view.container.querySelector('h1, [data-testid="login-email"]')).not.toBeNull(), { timeout: 5000 });
      expect(screen.queryByRole('heading', { name: NOT_FOUND }), href).toBeNull();
      const anchor = href.split('#')[1];
      if (anchor) expect(view.container.querySelector(`#${anchor}`), href).not.toBeNull();
      view.unmount();
    }
  }, 30_000);
});

describe.each(['en', 'tr'] as const)('homepage Lucy block (%s)', (lang) => {
  it('opens the Lucy Studio page and shows the campaign as messages', async () => {
    const view = open(`/${lang}/growth`);
    await waitFor(() => expect(view.container.querySelector('#lucy')).not.toBeNull(), { timeout: 5000 });
    const lucy = view.container.querySelector<HTMLElement>('#lucy')!;
    expect(lucy.querySelector('.gc-lucy-heading a')?.getAttribute('href')).toBe(`/${lang}/lucy-studio`);
    expect(within(lucy).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(stageNames[lang]);
    expect([...lucy.querySelectorAll('[data-channel-format]')].map((el) => el.getAttribute('data-channel-format')))
      .toEqual(['sms', 'whatsapp', 'push', 'popup']);
  });
});

describe('Lucy Studio addresses', () => {
  it('serves the unprefixed address in English', async () => {
    await openLucy('/lucy-studio');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('One campaign, shaped for every format.');
  });

  it('moves an older ?lang= address to the language path', async () => {
    const { container } = await openLucy('/lucy-studio?lang=tr');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tek kampanya, her biçime uygun.');
    expect(container.querySelector('.gc-ls-stages a')?.getAttribute('href')).toBe('/tr/lucy-studio#create');
  });
});
