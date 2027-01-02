import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import App from '@/App';
import { authAPI } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

/** The whole way: an address, the sign-in page, and back to that address. The workspace itself is replaced by a stand-in. */
vi.mock('@/lib/api', () => ({
  authAPI: { login: vi.fn(), logout: vi.fn(), refresh: vi.fn(), changePassword: vi.fn() },
  API_ORIGIN: '',
  assertNotHtmlApiResponse: vi.fn(),
}));
vi.mock('@/lib/socket', () => ({ connectSocket: vi.fn(), disconnectSocket: vi.fn(), getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })) }));
vi.mock('@/components/notifications/NotificationSocketSubscriber', () => ({ NotificationSocketSubscriber: () => null }));
vi.mock('@/components/layout/AppShell', () => ({ AppShell: () => <div data-testid="workspace" /> }));
vi.mock('@/engage/SurfaceGate', () => ({ SurfaceGate: ({ children }: { children: ReactNode }) => children }));

function Where(): JSX.Element {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}
const open = (address: string) => render(
  <MemoryRouter initialEntries={[address]}>
    <App />
    <Routes><Route path="*" element={<Where />} /></Routes>
  </MemoryRouter>,
);
const accept = (mustChangePassword = false) => vi.mocked(authAPI.login).mockResolvedValue({
  success: true, data: { accessToken: 't', expiresIn: 900, user: { id: 'u1', email: 'admin@example.com', role: 'admin' }, mustChangePassword },
} as never);
async function signIn(): Promise<void> {
  fireEvent.change(await screen.findByTestId('login-email'), { target: { value: 'admin@messign.com' } });
  fireEvent.change(screen.getByTestId('login-password'), { target: { value: 'test123' } });
  await act(async () => { fireEvent.click(screen.getByTestId('login-submit')); });
}

beforeEach(() => {
  vi.stubEnv('DEV', false);
  vi.clearAllMocks();
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isAdmin: false, mustChangePassword: false, _hasHydrated: true });
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('signing in', () => {
  it('opens the page that was asked for', async () => {
    accept();
    open('/marketing?section=customers');
    expect(screen.getByTestId('address')).toHaveTextContent('/login');
    await signIn();
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/marketing?section=customers'));
  });

  it('opens the workspace when the person came to the sign-in page itself', async () => {
    accept();
    open('/login');
    await signIn();
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/dashboard'));
  });

  it('stays on the sign-in page after a wrong password, and still remembers the page', async () => {
    vi.mocked(authAPI.login).mockRejectedValueOnce(new Error('Invalid email or password'));
    open('/marketing?section=customers');
    await signIn();
    expect(screen.getByTestId('address')).toHaveTextContent('/login');
    accept();
    await signIn();
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/marketing?section=customers'));
  });

  it('opens it after a password that had to be changed first', async () => {
    accept(true);
    vi.mocked(authAPI.changePassword).mockResolvedValue({} as never);
    open('/marketing?section=customers');
    await signIn();
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/force-password-change'));
    const [current, fresh, again] = [...document.querySelectorAll<HTMLInputElement>('form input')];
    fireEvent.change(current!, { target: { value: 'test123' } });
    for (const field of [fresh!, again!]) fireEvent.change(field, { target: { value: 'New-pass-123!' } });
    await act(async () => { fireEvent.submit(document.querySelector('form')!); });
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/marketing?section=customers'));
  });
});
