import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { EngageWorkspace, Tab } from '../engageWorkspace';
import { hrefOf, tabInAddress } from './places';

/**
 * Keeps the open place and the address the same. Moving in the page writes the address; Back, Forward or a link moves the
 * page. A move asks the open editor first (leaveGuard): when it refuses, the address goes back to where the person is.
 */
export function useFrameAddress(workspace: EngageWorkspace, { onHub, hasOffers }: { onHub: boolean; hasOffers: boolean }): void {
  const location = useLocation();
  const how = useNavigationType();
  const navigate = useNavigate();
  const { tab, goTo } = workspace;
  const asked = tabInAddress(location.search, hasOffers);
  // `?engageTab=` (from the email studio) opens a place together with a panel; useEngageWorkspace reads and removes it.
  const opensPanel = new URLSearchParams(location.search).has('engageTab');
  const write = useCallback((to: Tab, replace: boolean) => { void navigate(hrefOf(to), { replace }); }, [navigate]);

  useEffect(() => {
    if (!onHub || opensPanel) return;
    // A bare address is the first page when somebody went there, and "still here" when a parameter was only cleaned away.
    const want = asked ?? (how === 'REPLACE' ? tab : 'lucy');
    if (want !== tab) {
      if (!goTo(want)) write(tab, false);
    } else if (!asked && tab !== 'lucy') write(tab, true);
    // Only a change of the address counts here; a change of the place is the effect below.
  }, [location.key, onHub]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (onHub && !opensPanel && (asked ?? 'lucy') !== tab) write(tab, false);
    // Only a change of the place counts here.
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
}
