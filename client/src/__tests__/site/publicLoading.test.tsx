import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { useAuthStore } from '@/stores/authStore';
import type { User } from '@/types';

/**
 * The real auth store, not a mock: these cases exercise how App.tsx waits for hydration, the fail-safe that unlocks it,
 * and what the header and private routes show once the store is ready.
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

// Live notifications are not under test here; the subscriber is a separate socket consumer.
vi.mock('@/components/notifications/NotificationSocketSubscriber', () => ({
  NotificationSocketSubscriber: () => null,
}));

vi.mock('@/lib/socket', () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
  getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
}));

/** The timeout App.tsx waits before it unlocks a store whose hydration callback never ran. */
const FAIL_SAFE_MS = 2500;
const SIGNED_OUT = { user: null, accessToken: null, expiresAt: null, mustChangePassword: false, isAuthenticated: false, isAdmin: false };
const SIGNED_IN = {
  user: { id: 'user-1', email: 'user@example.com', name: 'Test User', role: 'employee' } as unknown as User,
  accessToken: 'test-token',
  expiresAt: Date.now() + 60_000,
  isAuthenticated: true,
};

/** Links on the page that point at the workspace home. */
const workspaceLinks = () => screen.queryAllByRole('link').filter((a) => a.getAttribute('href') === '/dashboard');

beforeEach(() => {
  // The production behaviour: no development auto-login, which is a separate, dev-only path.
  vi.stubEnv('DEV', false);
  // Leaves `_hasHydrated` alone: the first case reads the value the store was created with.
  useAuthStore.setState({ ...SIGNED_OUT });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  useAuthStore.setState({ ...SIGNED_OUT, _hasHydrated: true });
});

describe('public pages while the session is restored', () => {
  it('shows the public page on the first render, with no loading placeholder', () => {
    // This case runs first, so the store is still in the state its creation left it in: rehydrated from empty storage.
    expect(useAuthStore.getState()._hasHydrated).toBe(true);
    render(
      <MemoryRouter initialEntries={['/engage']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('keeps the placeholder until the fail-safe runs, shows the page once, and does not loop', () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    useAuthStore.setState({ _hasHydrated: false }); // the hydration callback has not reported yet

    render(
      <MemoryRouter initialEntries={['/engage']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText('Loading…')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(FAIL_SAFE_MS - 1);
    });
    expect(screen.getByText('Loading…')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(useAuthStore.getState()._hasHydrated).toBe(true);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    const failSafeWarnings = warn.mock.calls.filter(([message]) => String(message).includes('Auth hydration'));
    expect(failSafeWarnings).toHaveLength(1);
  });
});

describe('private addresses while the session is restored', () => {
  it('keeps a private address behind the placeholder, then sends a signed-out visitor to sign-in', () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    useAuthStore.setState({ _hasHydrated: false });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByTestId('login-email')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(FAIL_SAFE_MS);
    });
    expect(screen.getByTestId('login-email')).toBeInTheDocument();
  });
});

describe('the public header after the session is restored', () => {
  it('offers sign-in and no workspace link to a signed-out visitor', () => {
    render(
      <MemoryRouter initialEntries={['/engage']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('site-login')).toBeInTheDocument();
    expect(workspaceLinks()).toHaveLength(0);
  });

  it('offers the workspace link, and no sign-in link, to a signed-in visitor', () => {
    useAuthStore.setState(SIGNED_IN);
    render(
      <MemoryRouter initialEntries={['/engage']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('site-login')).not.toBeInTheDocument();
    expect(workspaceLinks().length).toBeGreaterThan(0);
  });
});
