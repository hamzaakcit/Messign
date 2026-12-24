import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { SiteFooter } from '../SiteFooter';
import { useHashNavigation } from '../SiteShell';
import { LocaleProvider, useCatalog } from '../i18n/LocaleContext';
import { takeContentFocusRequest } from '../i18n/LanguageSelector';
import { productionPublicSiteConfig, PublicSiteConfigProvider } from '../i18n/config';
import { NavigationHeader } from '../navigation/NavigationHeader';
import { LinkResolverContext } from '../navigation/linkResolver';
import { navigationHref } from '../navigation/registry';
import { RELEASE_ENABLED } from '../release/request';
import type { ExperiencePath } from './experiencePaths';
import { GROWTH_LOCALES } from './locales';
import { previewHref, type ProductSlug } from './previewLinks';
import '../design-gallery/growth-canvas/base.css';
import '../design-gallery/growth-canvas/growth.css';
import '../design-gallery/growth-canvas/night.css';
import { runner } from '../design-gallery/growth-canvas/media';

const config = { ...productionPublicSiteConfig, registry: GROWTH_LOCALES };
const linkResolver = RELEASE_ENABLED ? navigationHref : previewHref;

/**
 * The frame of the Growth Canvas review pages (/growth, /lucy-studio, the product pages under /products and the
 * Experience Center under /experience, with their /en and /tr addresses). They are not linked from the live site and are
 * marked noindex. They are written in English and Turkish, so only those two are offered.
 */
export function PreviewPage({ name, children }: { name: 'growth' | 'lucy-studio' | `products/${ProductSlug}` | ExperiencePath; children: ReactNode }): JSX.Element {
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
  if (wanted && segment !== wanted.segment) return <Navigate to={`/${wanted.segment}/${name}${hash}`} replace />;

  return <PublicSiteConfigProvider value={config}>
    <LinkResolverContext.Provider value={linkResolver}>
      <LocaleProvider entry={entry}><PreviewFrame>{children}</PreviewFrame></LocaleProvider>
    </LinkResolverContext.Provider>
  </PublicSiteConfigProvider>;
}

function PreviewFrame({ children }: { children: ReactNode }): JSX.Element {
  const catalog = useCatalog();
  const { pathname, hash } = useLocation();
  useHashNavigation();

  useEffect(() => {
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
  }, []);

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
