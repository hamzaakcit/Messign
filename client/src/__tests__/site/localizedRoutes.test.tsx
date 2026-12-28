import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { PUBLIC_ROUTE_MAP, SITEMAP_CANONICAL_PATHS } from '@/site/i18n/routeMap';
import { LOCALE_REGISTRY } from '@/site/i18n/locales';
import { canonicalPathFor } from '@/site/i18n/paths';
import { skipsDevLoginScreen } from '@/site/paths';

vi.mock('@/stores/authStore', () => {
  const state = {
    user: null,
    isAuthenticated: false,
    mustChangePassword: false,
    _hasHydrated: true,
    accessToken: null,
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn(),
    clearError: vi.fn(),
    updateUser: vi.fn(),
  };
  const useAuthStore = Object.assign(
    (selector?: (value: typeof state) => unknown) => (selector ? selector(state) : state),
    { getState: () => state, setState: vi.fn() },
  );
  return { useAuthStore };
});

vi.mock('@/lib/socket', () => ({
  connectSocket: vi.fn(),
  getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
}));

const NOT_FOUND_HEADING = 'This page has moved or does not exist.';

function renderAt(path: string): ReturnType<typeof render> {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

/** The first heading of the public page, or null when the page is not a public one. */
async function publicHeading(): Promise<string | null> {
  const heading = await screen.findByRole('heading', { level: 1 }, { timeout: 3000 });
  return heading.textContent;
}

function canonicalHref(): string | null {
  return document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null;
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

afterEach(() => {
  cleanup();
  document.documentElement.setAttribute('lang', 'en');
  document.documentElement.removeAttribute('dir');
  document.head.querySelectorAll('link[rel="canonical"], link[rel="alternate"], meta[name="robots"]').forEach((node) => node.remove());
  document.title = 'Messign Workspace';
});

describe('every public page: legacy address and locale-aware English address', () => {
  for (const route of PUBLIC_ROUTE_MAP) {
    it(`${route.name}: ${route.legacy} and ${route.localized} show the same page`, async () => {
      const legacy = renderAt(route.legacy);
      const legacyHeading = await publicHeading();
      legacy.unmount();

      const localized = renderAt(route.localized);
      const localizedHeading = await publicHeading();
      localized.unmount();

      expect(legacyHeading).toBeTruthy();
      expect(localizedHeading).toBe(legacyHeading);
    });

    it(`${route.name}: ${route.legacy} declares ${route.localized} as its canonical address`, async () => {
      if (route.name === 'not-found') return; // noindex: covered below
      const view = renderAt(route.legacy);
      await publicHeading();
      expect(canonicalHref()).toBe(`https://www.messign.com${route.localized}`);
      view.unmount();
    });
  }

  it('maps each legacy address to the canonical path the head reports', () => {
    for (const route of PUBLIC_ROUTE_MAP) {
      expect(canonicalPathFor(route.legacy)).toBe(route.localized);
      expect(canonicalPathFor(route.localized)).toBe(route.localized);
    }
  });

  it('not-found declares no canonical, because it is noindex and not a search result', async () => {
    const view = renderAt('/not-found');
    await publicHeading();
    expect(canonicalHref()).toBeNull();
    view.unmount();
  });

  it('keeps the sitemap to the canonical English content pages', () => {
    for (const path of SITEMAP_CANONICAL_PATHS) {
      expect(PUBLIC_ROUTE_MAP.map((route) => route.localized)).toContain(path);
    }
  });
});

describe('legacy links keep working', () => {
  it('keeps a hash on an unprefixed address, so /engage#approval still reaches the approval section', async () => {
    renderAt('/engage#approval');
    await publicHeading();
    expect(document.getElementById('approval')).not.toBeNull();
  });

  it('keeps a query string on a localised address', async () => {
    renderAt('/en/engage?from=newsletter');
    expect(await publicHeading()).toBe('From context to a controlled send.');
  });

  it('keeps the homepage workflow hash on the English address', async () => {
    renderAt('/en/#workflow');
    await publicHeading();
    expect(document.getElementById('workflow')).not.toBeNull();
  });
});

describe('addresses that must not show a public page', () => {
  it('renders not-found for an unknown page under the English address space', async () => {
    renderAt('/en/no-such-page');
    expect(await screen.findByRole('heading', { level: 1, name: NOT_FOUND_HEADING })).toBeInTheDocument();
    // The tag is set just after the heading is drawn.
    await waitFor(() => expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex'));
  });

  it('renders not-found for a solutions address that has no page, localised or not', async () => {
    renderAt('/en/solutions/industries/no-such-industry');
    expect(await screen.findByRole('heading', { level: 1, name: NOT_FOUND_HEADING })).toBeInTheDocument();
  });

  it('does not treat the unsubscribe address as a public page under a locale', async () => {
    renderAt('/en/u/some-token');
    expect(await screen.findByRole('heading', { level: 1, name: NOT_FOUND_HEADING })).toBeInTheDocument();
  });

  it('does not return the English homepage for an unknown locale segment', async () => {
    renderAt('/xx/engage');
    await waitFor(() => expect(screen.getByTestId('login-email')).toBeInTheDocument());
    expect(screen.queryByTestId('site-home')).toBeNull();
    expect(screen.queryByTestId('site-engage')).toBeNull();
  });
});

describe('planned locales are reserved, never translated', () => {
  for (const entry of LOCALE_REGISTRY.filter((item) => item.status === 'planned')) {
    it(`/${entry.segment}/engage shows the unavailable page and offers the English page, with no pages for ${entry.id}`, async () => {
      renderAt(`/${entry.segment}/engage`);
      expect(await screen.findByRole('heading', { level: 1, name: 'This page is not available in this language.' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Read this page in English' })).toHaveAttribute('href', '/en/engage');
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
      expect(canonicalHref()).toBeNull();
      expect(document.body.textContent ?? '').not.toMatch(/coming soon|under construction|translation in progress/i);
    });
  }

  it('sends a workspace path under a reserved segment to the workspace, not to a public page', async () => {
    renderAt('/zz/dashboard');
    await waitFor(() => expect(screen.getByTestId('login-email')).toBeInTheDocument());
    expect(document.querySelector('.ms-site')).toBeNull();
  });

  it('shows the Turkish not-found page for an unknown page under a published locale, never the English one', async () => {
    renderAt('/tr/dashboard');
    expect(await screen.findByRole('heading', { level: 1, name: 'Bu sayfa taşındı veya mevcut değil.' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('tr');
  });
});

describe('sign-in, sign-up and workspace routes are unchanged', () => {
  it('keeps login on /login', async () => {
    renderAt('/login');
    await waitFor(() => expect(screen.getByTestId('login-email')).toBeInTheDocument());
    expect(document.querySelector('.ms-site')).toBeNull();
  });

  it('keeps sign-up on /signup, outside the public shell', async () => {
    renderAt('/signup');
    await waitFor(() => expect(document.querySelector('.ms-site')).toBeNull());
  });

  it('sends an anonymous visitor from the workspace to login, as before', async () => {
    renderAt('/dashboard');
    await waitFor(() => expect(screen.getByTestId('login-email')).toBeInTheDocument());
  });

  it('sends an anonymous visitor from the admin area to login, as before', async () => {
    renderAt('/admin/dashboard');
    await waitFor(() => expect(screen.getByTestId('login-email')).toBeInTheDocument());
    expect(document.querySelector('.ms-site')).toBeNull();
  });
});

describe('development sign-in bypass', () => {
  it('skips the dev sign-in screen for every public address, with or without a locale segment', () => {
    for (const path of ['/', '/en', '/en/', '/en/engage', '/engage', '/en/developers', '/tr/engage', '/en/solutions/wholesale', '/en/u/x', '/u/x']) {
      expect(skipsDevLoginScreen(path), path).toBe(true);
    }
  });

  it('keeps the dev sign-in screen for sign-in and workspace paths, localised or not', () => {
    for (const path of ['/login', '/en/login', '/dashboard', '/tr/dashboard', '/xx/engage']) {
      expect(skipsDevLoginScreen(path), path).toBe(false);
    }
  });
});

describe('head and document language are set on public pages and restored after them', () => {
  it('sets title, canonical and lang on an English page, then removes the canonical when the page leaves', async () => {
    const view = renderAt('/en/engage');
    await publicHeading();
    expect(document.title).toBe('Messign Engage: profiles, consent, journeys and approval');
    expect(document.documentElement.getAttribute('lang')).toBe('en');
    expect(document.documentElement.getAttribute('dir')).toBe('ltr');
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    view.unmount();
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(0);
    expect(document.title).toBe('Messign Workspace');
  });

  it('moves the canonical with the page when the visitor navigates within the public site', async () => {
    const view = renderAt('/en/engage');
    await publicHeading();
    expect(canonicalHref()).toBe('https://www.messign.com/en/engage');
    view.unmount();
    const next = renderAt('/en/company');
    await publicHeading();
    expect(canonicalHref()).toBe('https://www.messign.com/en/company');
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    next.unmount();
  });
});
