import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { SiteFooter } from '../SiteFooter';
import { useHashNavigation } from '../SiteShell';
import { LocaleProvider, useCatalog } from '../i18n/LocaleContext';
import { LocaleNotice } from '../i18n/LocaleNotice';
import { takeContentFocusRequest } from '../i18n/LanguageSelector';
import { productionPublicSiteConfig, PublicSiteConfigProvider } from '../i18n/config';
import { NavigationHeader } from '../navigation/NavigationHeader';
import { LinkResolverContext } from '../navigation/linkResolver';
import { navigationHref } from '../navigation/registry';
import { RELEASE_ENABLED } from '../release/request';
import type { ExperiencePath } from './experiencePaths';
import { GROWTH_LOCALES } from './locales';
import { previewHref, type ProductSlug } from './previewLinks';
import type { SolutionPath } from './solutionPaths';
import '../design-gallery/growth-canvas/base.css';
import '../design-gallery/growth-canvas/growth.css';
import '../design-gallery/growth-canvas/night.css';
import { runner } from '../design-gallery/growth-canvas/media';

const config = { ...productionPublicSiteConfig, registry: GROWTH_LOCALES };
const linkResolver = RELEASE_ENABLED ? navigationHref : previewHref;

/**
 * The frame of the Growth Canvas pages: the homepage in English and Turkish (/, /en/, /tr/), /lucy-studio, the product
 * pages under /products, the Experience Center under /experience and the Solutions pages under /solutions. All but the homepage are marked noindex. They are
 * written in English and Turkish, so only those two are offered, except on the homepage: it is the site's front door, so
 * its language menu offers every published language and each of the others opens that language's homepage.
 */
export function PreviewPage({ name, isAuthenticated = false, children }: {
  name: 'home' | 'lucy-studio' | `products/${ProductSlug}` | ExperiencePath | SolutionPath; isAuthenticated?: boolean; children: ReactNode;
}): JSX.Element {
  const home = name === 'home';
  const { pathname, search, hash } = useLocation();
  const segment = pathname.split('/')[1];
  const entry = GROWTH_LOCALES.find((item) => item.segment === segment) ?? GROWTH_LOCALES[0]!;
  const wanted = GROWTH_LOCALES.find((item) => item.id === new URLSearchParams(search).get('lang'));

  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = entry.id;
    return () => { document.documentElement.lang = previous; };
  }, [entry.id]);

  // The language lives in the path, so that in-page links keep it. Older ?lang= addresses move there.
  if (wanted && segment !== wanted.segment) return <Navigate to={`/${wanted.segment}/${home ? '' : name}${hash}`} replace />;

  return <PublicSiteConfigProvider value={home ? productionPublicSiteConfig : config}>
    <LinkResolverContext.Provider value={linkResolver}>
      <LocaleProvider entry={entry}><PreviewFrame home={home} isAuthenticated={isAuthenticated}>{children}</PreviewFrame></LocaleProvider>
    </LinkResolverContext.Provider>
  </PublicSiteConfigProvider>;
}

function PreviewFrame({ home, isAuthenticated, children }: { home: boolean; isAuthenticated: boolean; children: ReactNode }): JSX.Element {
  const catalog = useCatalog();
  const { pathname, hash } = useLocation();
  useHashNavigation();

  useEffect(() => {
    if (home) return undefined;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    const previous = meta.content;
    meta.content = 'noindex';
    const element = meta;
    return () => {
      if (created) element.remove();
      else element.content = previous;
    };
  }, [home]);

  useEffect(() => {
    if (takeContentFocusRequest(pathname) && !hash) document.getElementById('content')?.focus({ preventScroll: true });
  }, [pathname, hash]);

  return <div className="ms-site gc-shell">
    <a className="gc-skip" href="#content">{catalog.chrome.skipToContent}</a>
    <NavigationHeader isAuthenticated={isAuthenticated} campaignImage={runner} />
    {home && <LocaleNotice />}
    <main id="content" className="gc-main" tabIndex={-1}>{children}</main>
    <SiteFooter />
  </div>;
}
