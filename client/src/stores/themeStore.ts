import { create } from 'zustand';

const STORAGE_KEY = 'theme';

export type Theme = 'dark' | 'light';

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
}

/**
 * Storage can be blocked or throw (private windows, disabled site data). This runs while the module loads, before any
 * page mounts, so a throw here would leave every page blank. The default theme is used instead.
 */
function getStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    /* unavailable storage: default theme */
  }
  return 'dark';
}

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const useThemeStore = create<ThemeState>((set) => {
  const initial = getStoredTheme();
  applyTheme(initial);
  return {
    theme: initial,
    setTheme: (theme) => {
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        /* the choice lasts for this page only */
      }
      applyTheme(theme);
      set({ theme });
    },
  };
});
