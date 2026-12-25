import { render, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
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

let address = '';
function Address(): null {
  const { pathname, hash } = useLocation();
  address = `${pathname}${hash}`;
  return null;
}

const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /><Address /></MemoryRouter>);
const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '';
const canonical = () => document.querySelector('link[rel="canonical"]')?.getAttribute('href');

async function openNewHome(path: string) {
  const view = open(path);
  await waitFor(() => expect(view.container.querySelector('[data-block="solutions"]')).not.toBeNull(), { timeout: 30000 });
  return view;
}

describe('the Growth Canvas design is the English and Turkish homepage', () => {
  it.each([
    ['/', 'en', '/en/'],
    ['/en', 'en', '/en/'],
    ['/en/', 'en', '/en/'],
    ['/tr/', 'tr', '/tr/'],
  ])('%s shows it, open to search engines', async (path, lang, canonicalPath) => {
    const { container } = await openNewHome(path);
    // The page writes its head in an effect, so on a slow machine that is a moment after its sections are there.
    await waitFor(() => expect(canonical()).toBe(`https://www.messign.com${canonicalPath}`));
    expect(document.documentElement.lang).toBe(lang);
    expect(container.querySelector('[data-testid="site-home"]')).toBeNull();
    expect(robots()).not.toContain('noindex');
    expect(document.title).not.toMatch(/Growth Canvas/);
  });

  it('offers every published language, so the other homepages stay reachable', async () => {
    const { container } = await openNewHome('/en/');
    const values = [...container.querySelectorAll('select.ms-language__select')[0]!.querySelectorAll('option')].map((o) => o.value);
    expect(values).toEqual(['en', 'tr', 'ar', 'es', 'fr', 'de', 'pt-BR']);
  });

  it('keeps the earlier homepage for the other languages', async () => {
    const { container } = open('/fr/');
    await waitFor(() => expect(container.querySelector('[data-testid="site-home"]')).not.toBeNull(), { timeout: 30000 });
    expect(container.querySelector('[data-block="solutions"]')).toBeNull();
  });

  it.each([
    ['/growth', '/en/'],
    ['/en/growth', '/en/'],
    ['/tr/growth#experience', '/tr/#experience'],
    ['/growth?lang=tr', '/tr/'],
    ['/?lang=tr', '/tr/'],
  ])('sends the review address %s to %s', async (path, target) => {
    await openNewHome(path);
    expect(address).toBe(target);
  });

  it('still has the section other public pages link to', async () => {
    const { container } = await openNewHome('/en/#workflow');
    expect(container.querySelector('#workflow')).not.toBeNull();
  });
});
