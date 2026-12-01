import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The theme store runs while the app module loads, before any page mounts. Storage that is blocked or throws must not
 * stop the module from loading, and the page must still get a theme.
 */

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

async function loadThemeStore() {
  vi.resetModules();
  const mod = await import('@/stores/themeStore');
  return mod.useThemeStore;
}

describe('theme store with browser storage that throws', () => {
  it('loads with the default theme instead of throwing', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('storage blocked', 'SecurityError');
    });
    const store = await loadThemeStore();
    expect(store.getState().theme).toBe('dark');
  });

  it('keeps the chosen theme for the page when it cannot be saved', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('storage blocked', 'SecurityError');
    });
    const store = await loadThemeStore();
    expect(() => store.getState().setTheme('light')).not.toThrow();
    expect(store.getState().theme).toBe('light');
  });
});

describe('theme store with working storage', () => {
  it('restores a stored light theme', async () => {
    localStorage.setItem('theme', 'light');
    const store = await loadThemeStore();
    expect(store.getState().theme).toBe('light');
  });
});
