import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '@/App';
import { authAPI } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

/**
 * In local development the app signs in as the demo user in the background. Where that account does not exist (an engage
 * database, the browser tests) the attempt fails while someone may already be typing on the sign-in page.
 */
vi.mock('@/lib/api', () => ({
  authAPI: { login: vi.fn(), logout: vi.fn(), refresh: vi.fn() },
  API_ORIGIN: '',
  assertNotHtmlApiResponse: vi.fn(),
}));

vi.mock('@/lib/socket', () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
  getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
}));

beforeEach(() => {
  vi.stubEnv('DEV', true);
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isAdmin: false, _hasHydrated: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the development auto-login', () => {
  it('does not clear what was typed on the sign-in page when it fails', async () => {
    let refuse: (e: Error) => void = () => undefined;
    vi.mocked(authAPI.login).mockReturnValue(new Promise((_resolve, reject) => { refuse = reject; }));
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>,
    );
    expect(authAPI.login).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByTestId('login-email'), { target: { value: 'admin@example.com' } });

    await act(async () => { refuse(new Error('Invalid email or password')); });

    expect(screen.getByTestId('login-email')).toHaveValue('admin@example.com');
  });
});
