import { Component, Suspense, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { CatalogLoadError } from './catalogs';
import { useDocumentLanguage } from './LocaleContext';
import { LanguageSelector } from './LanguageSelector';
import type { LocaleEntry } from './locales';
import { statusCopyFor } from './statusCopy';

/**
 * Wraps a public page in a published locale. While the locale's catalog loads, a status in that language is shown, with
 * the language choice still available so a visitor can change their mind (never English copy). If the catalog cannot load,
 * the message says so, and offers a retry. Other errors are not handled here and go to the outer boundary, so a real bug is
 * not described as a loading failure.
 *
 * The boundary is not remounted when the language changes: the language choice keeps its focus while the new page loads. Its
 * error state is cleared when the locale changes, so a failure in one language does not carry over to another.
 */
export function PublicLocaleBoundary({
  entry,
  children,
  onRetry = reloadPage,
}: {
  entry: LocaleEntry;
  children: ReactNode;
  /** What "Try again" does. A browser that has cached a failed module import needs a new page to fetch it again. */
  onRetry?: () => void;
}): JSX.Element {
  return (
    <LoadFailureBoundary entry={entry} onRetry={onRetry}>
      <Suspense fallback={<CatalogPending entry={entry} />}>{children}</Suspense>
    </LoadFailureBoundary>
  );
}

function reloadPage(): void {
  window.location.reload();
}

/** The status shown while the catalog loads. It sets lang and dir first, so the message already lays out in the right direction. */
function CatalogPending({ entry }: { entry: LocaleEntry }): JSX.Element {
  useDocumentLanguage(entry);
  useEffect(() => {
    document.title = 'Messign';
  }, []);
  const copy = statusCopyFor(entry.id);
  return (
    <div className="ms-site ms-locale-status">
      <div className="ms-locale-status__bar">
        <LanguageSelector current={entry} label={copy.language} />
      </div>
      <p role="status" aria-live="polite" aria-busy="true" className="ms-locale-status__message">
        {copy.loading}
      </p>
    </div>
  );
}

function CatalogFailed({ entry, onRetry }: { entry: LocaleEntry; onRetry: () => void }): JSX.Element {
  useDocumentLanguage(entry);
  const copy = statusCopyFor(entry.id);
  return (
    <div className="ms-site ms-locale-status">
      <div className="ms-locale-status__bar">
        <LanguageSelector current={entry} label={copy.language} />
      </div>
      <div role="alert" className="ms-locale-status__message">
        <h1>{copy.failedTitle}</h1>
        <p>{copy.failedText}</p>
        <button type="button" className="ms-locale-status__retry" onClick={onRetry}>
          {copy.retry}
        </button>
      </div>
    </div>
  );
}

interface BoundaryProps {
  entry: LocaleEntry;
  children: ReactNode;
  onRetry: () => void;
}

interface BoundaryState {
  readonly caught: unknown;
  readonly hasError: boolean;
  /** The locale the state belongs to. A different locale starts with no error. */
  readonly forLocale: string;
}

class LoadFailureBoundary extends Component<BoundaryProps, BoundaryState> {
  constructor(props: BoundaryProps) {
    super(props);
    this.state = { caught: null, hasError: false, forLocale: props.entry.id };
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    return props.entry.id === state.forLocale ? null : { caught: null, hasError: false, forLocale: props.entry.id };
  }

  static getDerivedStateFromError(caught: unknown): Partial<BoundaryState> {
    return { caught, hasError: true };
  }

  componentDidCatch(caught: unknown, info: ErrorInfo): void {
    if (!(caught instanceof CatalogLoadError)) {
      // Not a loading failure: leave it to the outer boundary, which reports it. Logged here so the component stack is kept.
      console.error(caught, info.componentStack);
    }
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    if (this.state.caught instanceof CatalogLoadError) {
      return <CatalogFailed entry={this.props.entry} onRetry={this.props.onRetry} />;
    }
    throw this.state.caught;
  }
}
