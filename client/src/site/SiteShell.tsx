import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { usePublicSiteConfig } from './i18n/config';
import { LocaleProvider, useCatalog, useLocale } from './i18n/LocaleContext';
import { takeContentFocusRequest } from './i18n/LanguageSelector';
import { LocaleNotice } from './i18n/LocaleNotice';
import { PublicLocaleBoundary } from './i18n/LocaleLoading';
import { pageLocaleForPathname, splitLocalePath } from './i18n/paths';
import { SiteFooter } from './SiteFooter';
import { SiteNav } from './SiteNav';
import { NavigationHeader } from './navigation/NavigationHeader';
import { NAVIGATION_ENABLED } from './navigation/registry';
import { RELEASE_LOCALES } from './release/request';
import './site.css';

/** Reads the reduced-motion preference. A missing matchMedia (old browsers, some test environments) means no preference. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Moves the page to the section named by the URL hash, after the page has rendered.
 * - No hash: the page starts at the top (a route change, or a back or forward step to a page without a hash).
 * - A hash that matches an element: scroll to it (instant under reduced motion), then focus it without scrolling again,
 *   so keyboard users continue from the section and no scroll loop starts.
 * - A hash that matches nothing: the page stays where it is.
 */
/** The element a hash names, or null when the hash is empty, malformed or names nothing on the page. */
function hashTargetElement(hash: string): HTMLElement | null {
  let id: string;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
  return id ? document.getElementById(id) : null;
}

export function useHashNavigation(): void {
  const { pathname, hash, key } = useLocation();
  const navigationKey = NAVIGATION_ENABLED ? key : undefined;

  useEffect(() => {
    const goToSection = (): void => {
      const target = hashTargetElement(hash);
      if (!target) return;
      target.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };

    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return undefined;
    }
    goToSection();
    // On a direct load the browser finishes its own scroll restoration after scripts run, which can undo the first
    // move. Repeat the move once the page has loaded. This does not change the focus or the section.
    if (document.readyState !== 'complete') {
      window.addEventListener('load', goToSection, { once: true });
      return () => window.removeEventListener('load', goToSection);
    }
    return undefined;
  }, [pathname, hash, navigationKey]);
}

/**
 * Chrome for the public website. It does not mount the workspace shell,
 * and it does not change the session.
 *
 * The page's locale comes from the URL: a published locale segment names it, and an unprefixed address is the English page.
 * The locale is provided to every component below, which sets <html lang> and <html dir> for the public page.
 */
export function SiteShell({ isAuthenticated = false }: { isAuthenticated?: boolean }): JSX.Element {
  const { pathname } = useLocation();
  const { registry } = usePublicSiteConfig();
  const entry = pageLocaleForPathname(pathname, registry);
  return (
    <PublicLocaleBoundary entry={entry}>
      <LocaleProvider entry={entry}>
        <SiteChrome isAuthenticated={isAuthenticated} />
      </LocaleProvider>
    </PublicLocaleBoundary>
  );
}

function SiteChrome({ isAuthenticated }: { isAuthenticated: boolean }): JSX.Element {
  const catalog = useCatalog();
  const { pathname, hash, key } = useLocation();
  const locale = useLocale();
  const navigationKey = NAVIGATION_ENABLED ? key : undefined;
  const overFilm = splitLocalePath(pathname).rest === '/';
  // Runs after useHashNavigation (declared above), so a valid hash target has already taken focus when this runs.
  useHashNavigation();

  // After a language chosen in the selector, focus goes to the new page: the selector may have been replaced while the new
  // language loaded, and focus would otherwise be lost to the page body. A valid hash target keeps the focus it was given.
  useEffect(() => {
    if (!takeContentFocusRequest(pathname)) return;
    if (hashTargetElement(hash)) return;
    document.getElementById('content')?.focus({ preventScroll: true });
  }, [pathname, hash, navigationKey]);

  useEffect(() => {
    const previousBackground = document.body.style.background;
    document.body.style.background = '#f3f5f8';
    return () => {
      document.body.style.background = previousBackground;
    };
  }, []);

  return (
    <div className="ms-site">
      <a
        href="#content"
        className="ms-skip-link sr-only fixed start-0 top-0 focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2"
      >
        {catalog.chrome.skipToContent}
      </a>
      {NAVIGATION_ENABLED && RELEASE_LOCALES.includes(locale)
        ? <NavigationHeader isAuthenticated={isAuthenticated} />
        : <SiteNav isAuthenticated={isAuthenticated} overFilm={overFilm} />}
      {!overFilm && <LocaleNotice />}
      <main id="content" tabIndex={-1}>
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
