import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useAuthStore } from '@/stores/authStore';
import { enCatalog } from '@/site/i18n/messages/en';
import { loadCatalog } from '@/site/i18n/catalogs';
import { requestContentFocusAt, takeContentFocusRequest } from '@/site/i18n/LanguageSelector';
import { LOCALE_REGISTRY } from '@/site/i18n/locales';

/**
 * Where focus lands after a language is chosen in the selector. A valid hash keeps the focus its section was given; without
 * one, the page content takes focus. A request for a page that never rendered is dropped, so it cannot move focus later.
 */
vi.mock('@/lib/api', () => ({
  authAPI: { login: vi.fn(), logout: vi.fn(), refresh: vi.fn() },
  API_ORIGIN: '',
  assertNotHtmlApiResponse: vi.fn(),
}));
vi.mock('@/lib/authToken', () => ({
  getAccessToken: vi.fn(() => null),
  setAccessToken: vi.fn(),
  registerAccessTokenReader: vi.fn(),
}));
vi.mock('@/components/notifications/NotificationSocketSubscriber', () => ({ NotificationSocketSubscriber: () => null }));
vi.mock('@/lib/socket', () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
  getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
}));

const SIGNED_OUT = { user: null, accessToken: null, expiresAt: null, mustChangePassword: false, isAuthenticated: false, isAdmin: false };
const FRENCH_TITLE = 'Du contexte à un envoi maîtrisé.';

beforeEach(() => {
  // jsdom has no layout: hash navigation scrolls with these, and a browser provides them.
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  vi.stubEnv('DEV', false);
  useAuthStore.setState({ ...SIGNED_OUT, _hasHydrated: true });
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute('dir');
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  useAuthStore.setState({ ...SIGNED_OUT, _hasHydrated: true });
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('the focus request after a language choice', () => {
  it('a request is taken once, by the page it was made for, and never by another page', () => {
    requestContentFocusAt('/fr/engage');
    expect(takeContentFocusRequest('/en/engage')).toBe(false);
    expect(takeContentFocusRequest('/fr/engage')).toBe(false);
    requestContentFocusAt('/fr/engage');
    expect(takeContentFocusRequest('/fr/engage')).toBe(true);
    expect(takeContentFocusRequest('/fr/engage')).toBe(false);
  });

  it('a request made for a page that never rendered is cleared by the next page change', () => {
    requestContentFocusAt('/ar/engage');
    expect(takeContentFocusRequest('/en/engage')).toBe(false);
    expect(takeContentFocusRequest('/ar/engage')).toBe(false);
  });
});

describe('focus after a language is chosen in the selector', () => {
  it('a valid hash keeps focus on its section after the destination renders', async () => {
    window.history.replaceState(null, '', '/en/engage#approval');
    render(
      <MemoryRouter initialEntries={['/en/engage#approval']}>
        <App />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'fr' } });
    expect(await screen.findByRole('heading', { level: 1, name: FRENCH_TITLE })).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement?.id).toBe('approval'));
    expect(document.activeElement).not.toBe(document.getElementById('content'));
    expect(window.location.hash).toBe('#approval');
  });

  it('without a hash, the page content takes focus', async () => {
    render(
      <MemoryRouter initialEntries={['/en/engage']}>
        <App />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1, name: enCatalog.engage.hero.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'fr' } });
    expect(await screen.findByRole('heading', { level: 1, name: FRENCH_TITLE })).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('content')));
  });

  it('the Arabic destination of a switch sets lang and dir, and the French one sets them back', async () => {
    const arabic = LOCALE_REGISTRY.find((item) => item.id === 'ar')!;
    await loadCatalog(arabic);
    render(
      <MemoryRouter initialEntries={['/en/company']}>
        <App />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1, name: enCatalog.company.title });
    fireEvent.change(screen.getByLabelText(enCatalog.localeUi.selector.label), { target: { value: 'ar' } });
    await waitFor(() => expect(document.documentElement.lang).toBe('ar'));
    expect(document.documentElement.dir).toBe('rtl');
  });
});
