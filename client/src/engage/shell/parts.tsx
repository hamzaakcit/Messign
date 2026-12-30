import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** The shared pieces of the new look (ADR-062). Screens that move into it use these instead of `../ui`. */

export function PageHead({ title, text, action }: { title: string; text?: string; action?: ReactNode }): JSX.Element {
  return (
    <header className="lw-head">
      <div><h1 tabIndex={-1}>{title}</h1>{text && <p>{text}</p>}</div>
      {action}
    </header>
  );
}

/** `main` is the one next step on a screen; everything else is `quiet`. */
export function LwButton({ kind = 'quiet', testId, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'quiet'; testId?: string }): JSX.Element {
  return <button type="button" {...rest} data-testid={testId} className={`lw-btn ${kind === 'main' ? 'lw-btn-main' : ''} ${className}`} />;
}

export function Notice({ children, action, testId }: { children: ReactNode; action?: ReactNode; testId?: string }): JSX.Element {
  return <div className="lw-notice" data-testid={testId}><p>{children}</p>{action}</div>;
}
