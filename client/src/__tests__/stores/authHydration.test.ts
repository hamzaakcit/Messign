import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/types';

vi.mock('@/lib/api', () => ({
  authAPI: {
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  },
  API_ORIGIN: '',
  assertNotHtmlApiResponse: vi.fn(),
}));

vi.mock('@/lib/authToken', () => ({
  getAccessToken: vi.fn(() => null),
  setAccessToken: vi.fn(),
  registerAccessTokenReader: vi.fn(),
}));

vi.mock('@/lib/socket', () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
  getSocket: vi.fn(() => ({ on: vi.fn(), off: vi.fn() })),
}));

const STORAGE_KEY = 'messign-auth';
const USER = { id: 'user-1', email: 'user@example.com', name: 'Test User', role: 'employee' } as unknown as User;

/** A persisted snapshot in the shape the store writes (version 0, the same as persist's default). */
function snapshot(state: Record<string, unknown>): string {
  return JSON.stringify({
    state: {
      user: null,
      accessToken: null,
      expiresAt: null,
      mustChangePassword: false,
      isAuthenticated: false,
      isAdmin: false,
      ...state,
    },
    version: 0,
  });
}

/** A fresh copy of the store module, so each case runs the store's own hydration against the storage it set up. */
async function loadAuthStore() {
  vi.resetModules();
  const mod = await import('@/stores/authStore');
  return mod.useAuthStore;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('auth store hydration', () => {
  it('is hydrated as soon as it is created, when nothing is stored', async () => {
    const store = await loadAuthStore();
    expect(store.persist.hasHydrated()).toBe(true);
    expect(store.getState()._hasHydrated).toBe(true);
    expect(store.getState().isAuthenticated).toBe(false);
  });

  it('restores a stored signed-in session and is hydrated at the same moment', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      snapshot({ user: USER, accessToken: 'stored-token', expiresAt: Date.now() + 60_000, isAuthenticated: true }),
    );
    const store = await loadAuthStore();
    expect(store.getState()._hasHydrated).toBe(true);
    expect(store.getState().isAuthenticated).toBe(true);
    expect(store.getState().user?.id).toBe('user-1');
  });

  it('treats a malformed stored snapshot as no session, drops it, and is still hydrated', async () => {
    localStorage.setItem(STORAGE_KEY, '{not valid json');
    const store = await loadAuthStore();
    expect(store.getState()._hasHydrated).toBe(true);
    expect(store.getState().isAuthenticated).toBe(false);
    expect(store.getState().accessToken).toBeNull();
    // The bad text is gone; the store has written back its signed-out default in its place.
    const stored = localStorage.getItem(STORAGE_KEY);
    expect(stored).not.toContain('not valid json');
    expect(JSON.parse(stored ?? '{}').state?.isAuthenticated ?? false).toBe(false);
  });

  it('is hydrated with no session when browser storage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    const store = await loadAuthStore();
    expect(store.getState()._hasHydrated).toBe(true);
    expect(store.getState().isAuthenticated).toBe(false);
    expect(store.getState().user).toBeNull();
  });

  it('clears a stored signed-in flag that has no user, once hydration has run', async () => {
    // A half-written session: the flag and a token, but no user. The rehydrate callback must drop it.
    localStorage.setItem(STORAGE_KEY, snapshot({ accessToken: 'stored-token', isAuthenticated: true }));
    const store = await loadAuthStore();
    expect(store.getState().isAuthenticated).toBe(false);
    expect(store.getState().accessToken).toBeNull();
  });
});
