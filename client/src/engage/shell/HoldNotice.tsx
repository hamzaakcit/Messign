import { Moon } from 'lucide-react';
import { holdOf, quietNow } from '../state/words';
import { useShopState } from '../state/useShopState';
import type { Tab } from '../engageWorkspace';
import { LwButton, Notice } from './parts';

/**
 * Emails were stopped or cannot go out: said where somebody would wonder why nothing leaves (LW-06). `quiet`: also that it is
 * night, where emails are sent (LW-07). That is no problem, so it is a line and not a box.
 */
export function HoldNotice({ isAdmin, go, quiet = false }: { isAdmin: boolean; go: (tab: Tab) => void; quiet?: boolean }): JSX.Element | null {
  const { data } = useShopState();
  const hold = data ? holdOf(data) : null;
  if (!hold) {
    const night = quiet && data ? quietNow(data) : null;
    return night ? <p className="lw-night" data-testid="night-notice"><Moon size={18} aria-hidden />{night}</p> : null;
  }
  return (
    <Notice testId="hold-notice" action={<LwButton onClick={() => go('settings')}>{isAdmin ? 'Open Settings' : 'See why'}</LwButton>}>
      <b>{hold.title}.</b> {hold.list ? 'Settings shows what is missing.' : hold.text}
    </Notice>
  );
}
