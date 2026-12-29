import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { GROWTH_SITEMAP_PATHS } from '@/site/growth/sitemapPaths';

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

const SITE = 'https://www.messign.com';
const head = (selector: string, attribute: string) => document.head.querySelector(selector)?.getAttribute(attribute) ?? null;

describe.each(['en', 'tr'])('%s pages the sitemap lists', (lang) => {
  const titles: string[] = [];
  const descriptions: string[] = [];

  it.each(GROWTH_SITEMAP_PATHS)('%s can be indexed and names itself', async (path) => {
    render(<MemoryRouter initialEntries={[`/${lang}/${path}`]}><App /></MemoryRouter>);
    await waitFor(() => expect(head('link[rel="canonical"]', 'href')).toBe(`${SITE}/${lang}/${path}`), { timeout: 5000 });
    expect(head('meta[name="robots"]', 'content')).toBeNull();
    for (const [tag, segment] of [['en', 'en'], ['tr', 'tr'], ['x-default', 'en']]) {
      expect(head(`link[hreflang="${tag}"]`, 'href')).toBe(`${SITE}/${segment}/${path}`);
    }
    const description = head('meta[name="description"]', 'content') ?? '';
    expect(description.length).toBeGreaterThan(20);
    titles.push(document.title);
    descriptions.push(description);
    cleanup();
  });

  it('gives each page its own title and description', () => {
    expect(new Set(titles).size).toBe(GROWTH_SITEMAP_PATHS.length);
    expect(new Set(descriptions).size).toBe(GROWTH_SITEMAP_PATHS.length);
  });
});

describe('the same pages without a language', () => {
  it.each(GROWTH_SITEMAP_PATHS)('/%s names the English page', async (path) => {
    render(<MemoryRouter initialEntries={[`/${path}`]}><App /></MemoryRouter>);
    await waitFor(() => expect(head('link[rel="canonical"]', 'href')).toBe(`${SITE}/en/${path}`), { timeout: 5000 });
    cleanup();
  });
});
