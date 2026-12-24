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

const NOT_FOUND = /This page has moved or does not exist|Bu sayfa taşındı veya mevcut değil/;

function open(address: string) {
  return render(<MemoryRouter initialEntries={[address]}><App /></MemoryRouter>);
}

async function openHome(address: string) {
  const view = open(address);
  await waitFor(() => expect(view.container.querySelector('[data-block="solutions"]')).not.toBeNull(), { timeout: 5000 });
  return view;
}

describe.each(['en', 'tr'])('growth homepage (%s)', (lang) => {
  it('has exactly six core blocks in order', async () => {
    const { container } = await openHome(`/${lang}/growth`);
    const blocks = [...container.querySelectorAll('main [data-block]')].map((el) => el.getAttribute('data-block'));
    expect(blocks).toEqual(['canvas', 'engage', 'lucy', 'experience', 'messaging', 'solutions']);
    expect(document.documentElement.lang).toBe(lang);
  });

  it('has four Engage cards with one destination each', async () => {
    const { container } = await openHome(`/${lang}/growth`);
    const cards = [...container.querySelectorAll('.gc-bento > .gc-proof')];
    expect(cards).toHaveLength(4);
    expect(cards.map((card) => card.querySelector('.gc-proof-link a')?.getAttribute('href'))).toEqual([
      `/${lang}/products/email`, `/${lang}/growth#experience`, `/${lang}/products/customer-journeys`, `/${lang}/products/customer-intelligence`,
    ]);
  });

  it('links only to pages that exist, including the header menus', async () => {
    const home = await openHome(`/${lang}/growth`);
    const hrefs = [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!))]
      .filter((href) => href.startsWith('/'));
    home.unmount();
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

describe('growth homepage addresses', () => {
  it('moves an older ?lang= address to the language path', async () => {
    const { container } = await openHome('/growth?lang=tr');
    expect(container.querySelector('a.gc-primary')?.getAttribute('href')).toBe('/tr/growth#experience');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('büyümeye');
  });

  it('opens the pop-up example from the Convert card', async () => {
    const { container } = await openHome('/en/growth');
    const link = within(container.querySelector<HTMLElement>('.gc-convert')!).getByRole('link', { name: 'Try a pop-up' });
    fireEvent.click(link);
    const experience = within(container.querySelector<HTMLElement>('#experience')!);
    await waitFor(() => expect(experience.getByRole('tab', { name: 'Pop-up' })).toHaveAttribute('aria-selected', 'true'));
  });
});
