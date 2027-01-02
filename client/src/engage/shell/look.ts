import { useEffect, useLayoutEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { create } from 'zustand';
import { useThemeStore } from '@/stores/themeStore';
import { useUIStore } from '@/stores/uiStore';

/**
 * Which look this browser shows (ADR-062). The old look is what everybody gets. `/marketing?look=new` turns the new one
 * on in this browser and `?look=old` turns it off. It is a preference, not a permission: both looks show the same records
 * and the server decides what a person may do.
 */
export type Look = 'old' | 'new';

const STORAGE_KEY = 'messign-look';

function storedLook(): Look {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'new' ? 'new' : 'old';
  } catch {
    return 'old'; // storage can be blocked (private windows)
  }
}

export const useLookStore = create<{ look: Look; setLook: (look: Look) => void }>((set) => ({
  look: storedLook(),
  setLook: (look) => {
    try {
      localStorage.setItem(STORAGE_KEY, look);
    } catch {
      /* the choice lasts for this visit only */
    }
    set({ look });
  },
}));

/** The look to draw, after taking `?look=` from the address into the browser's memory. */
export function useLook(): Look {
  const { look, setLook } = useLookStore();
  const [params, setParams] = useSearchParams();
  const asked = params.get('look');
  const wanted = asked === 'new' || asked === 'old' ? asked : null;
  useEffect(() => {
    if (!wanted) return;
    setLook(wanted);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('look');
      return next;
    }, { replace: true });
  }, [wanted, setLook, setParams]);
  return wanted ?? look;
}

/**
 * While the new look is drawn, the app's sidebar and header step aside, and the page is light whatever the saved theme
 * is. Set on the document because editors and tooltips are drawn outside the frame. Everything goes back on leaving.
 */
export function useOwnFrame(active: boolean): void {
  const setOwnFrame = useUIStore((s) => s.setOwnFrame);
  useLayoutEffect(() => {
    if (!active) return undefined;
    const root = document.documentElement;
    setOwnFrame(true);
    root.dataset.look = 'new';
    root.setAttribute('data-theme', 'light');
    return () => {
      setOwnFrame(false);
      delete root.dataset.look;
      root.setAttribute('data-theme', useThemeStore.getState().theme);
    };
  }, [active, setOwnFrame]);
}
