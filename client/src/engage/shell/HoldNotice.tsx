import { holdOf } from '../state/words';
import { useShopState } from '../state/useShopState';
import type { Tab } from '../engageWorkspace';
import { LwButton, Notice } from './parts';

/** Emails were stopped or cannot go out: said where somebody would wonder why nothing leaves (LW-06). */
export function HoldNotice({ isAdmin, go }: { isAdmin: boolean; go: (tab: Tab) => void }): JSX.Element | null {
  const { data } = useShopState();
  const hold = data ? holdOf(data) : null;
  if (!hold) return null;
  return (
    <Notice testId="hold-notice" action={<LwButton onClick={() => go('settings')}>{isAdmin ? 'Open Settings' : 'See why'}</LwButton>}>
      <b>{hold.title}.</b> {hold.list ? 'Settings shows what is missing.' : hold.text}
    </Notice>
  );
}
