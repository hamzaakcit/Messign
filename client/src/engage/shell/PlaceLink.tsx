import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** A real link (it can be opened in a new tab) that moves inside the page on a plain click. */
export function PlaceLink({ to, onGo, current, className, testId, children }: {
  to: string; onGo: () => void; current?: boolean; className?: string; testId?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Link
      to={to}
      className={className}
      data-testid={testId}
      aria-current={current ? 'page' : undefined}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onGo();
      }}
    >
      {children}
    </Link>
  );
}
