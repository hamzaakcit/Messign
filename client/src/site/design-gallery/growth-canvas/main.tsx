import { lazy, StrictMode, Suspense, useEffect, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { SiteFooter } from '../../SiteFooter';
import { useHashNavigation } from '../../SiteShell';
import { LocaleProvider, useCatalog, useLocale } from '../../i18n/LocaleContext';
import { takeContentFocusRequest } from '../../i18n/LanguageSelector';
import { SITE_ORIGIN } from '../../i18n/paths';
import { browserStorage, readSavedLocale } from '../../i18n/preference';
import { NavigationHeader } from '../../navigation/NavigationHeader';
import { publicResponse, RELEASE_LOCALES } from '../../release/request';
import './base.css';
import './growth.css';
import './night.css';
import { Canvas } from './Canvas';
import { Engage } from './Engage';
import { Experience } from './Experience';
import { Global } from './Global';
import { Lucy } from './Lucy';
import { LucyStudio } from './LucyStudio';
import { Solutions } from './Solutions';
import { growthCopy } from './copy';
import { refinementCopy } from './refinementCopy';
import { runner } from './media';

const PublicPages = lazy(() => import('../../release/PublicReleaseRoutes').then((pages) => ({ default: pages.PublicReleaseRoutes })));

function Frame({ children }: { children: ReactNode }) {
  const catalog = useCatalog();
  const { pathname, hash } = useLocation();
  useHashNavigation();

  useEffect(() => {
    if (takeContentFocusRequest(pathname) && !hash) document.getElementById('content')?.focus({ preventScroll: true });
  }, [pathname, hash]);

  return <div className="ms-site gc-shell">
    <a className="gc-skip" href="#content">{catalog.chrome.skipToContent}</a>
    <NavigationHeader isAuthenticated={false} campaignImage={runner} />
    <main id="content" className="gc-main" tabIndex={-1}>{children}</main>
    <SiteFooter />
  </div>;
}

function Home() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const copy = growthCopy[lang];
  const labels = refinementCopy[lang];

  useEffect(() => {
    document.title = copy.title;
  }, [copy.title]);

  return <>
    <Canvas copy={copy} labels={labels.hero} />
    <Engage copy={copy} labels={labels.engage} locale={locale.id} apiLabels={labels.global} />
    <Lucy copy={copy} labels={labels.lucy} />
    <Experience copy={copy} labels={labels} />
    <Global copy={copy} labels={labels.global} />
    <Solutions copy={copy} />
  </>;
}

function ReviewRoutes() {
  const { pathname, search, hash } = useLocation();
  const page = publicResponse(pathname);
  const isHome = page.kind === 'page' && page.id === 'home';
  // The new Lucy page is written in English and Turkish; other languages keep the release overview.
  const isLucy = page.kind === 'page' && page.id === 'lucy' && ['en', 'tr'].includes(page.locale.id);
  const auth = pathname === '/login' || pathname === '/signup';
  useEffect(() => {
    if (auth) window.location.assign(`${SITE_ORIGIN}${pathname}${search}${hash}`);
  }, [auth, pathname, search, hash]);
  useEffect(() => {
    if (page.kind !== 'page') return;
    const url = new URL(window.location.href);
    url.searchParams.set('lang', page.locale.id);
    if (isHome) url.searchParams.delete('page');
    else url.searchParams.set('page', pathname);
    url.hash = hash;
    window.history.replaceState(null, '', url);
  }, [isHome, pathname, hash, page.kind, page.kind === 'page' ? page.locale.id : undefined]);
  if (auth) return null;
  if (!isHome && !isLucy) return <PublicPages />;
  return <LocaleProvider entry={page.locale}><Frame>{isLucy ? <LucyStudio /> : <Home />}</Frame></LocaleProvider>;
}

const url = new URL(location.href);
const explicit = url.searchParams.get('lang');
const language = RELEASE_LOCALES.find(({ id }) => id === explicit)?.id
  ?? readSavedLocale(browserStorage(), RELEASE_LOCALES)
  ?? navigator.languages.map((tag) => tag.toLowerCase().split('-')[0])
    .find((tag) => RELEASE_LOCALES.some(({ id }) => id === tag))
  ?? 'en';
const requested = url.searchParams.get('page');
const requestedPage = requested ? publicResponse(requested) : null;
const start = requestedPage?.kind === 'page' && requestedPage.locale.id === language ? requestedPage.canonical : `/${language}/`;

createRoot(document.getElementById('growth-review')!).render(
  <StrictMode><MemoryRouter initialEntries={[start + url.hash]}>
    <Suspense fallback={null}><ReviewRoutes /></Suspense>
  </MemoryRouter></StrictMode>,
);
