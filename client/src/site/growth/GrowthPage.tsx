import { useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SiteFooter } from '../SiteFooter';
import { useHashNavigation } from '../SiteShell';
import { LocaleProvider, useCatalog, useLocale } from '../i18n/LocaleContext';
import { takeContentFocusRequest } from '../i18n/LanguageSelector';
import { productionPublicSiteConfig, PublicSiteConfigProvider } from '../i18n/config';
import { NavigationHeader } from '../navigation/NavigationHeader';
import { LinkResolverContext } from '../navigation/linkResolver';
import { navigationHref } from '../navigation/registry';
import { RELEASE_ENABLED } from '../release/request';
import { GROWTH_LOCALES } from './locales';
import { previewHref } from './previewLinks';
import '../design-gallery/growth-canvas/base.css';
import '../design-gallery/growth-canvas/growth.css';
import { Canvas } from '../design-gallery/growth-canvas/Canvas';
import { Engage } from '../design-gallery/growth-canvas/Engage';
import { Experience } from '../design-gallery/growth-canvas/Experience';
import { Global } from '../design-gallery/growth-canvas/Global';
import { Lucy } from '../design-gallery/growth-canvas/Lucy';
import { growthCopy } from '../design-gallery/growth-canvas/copy';
import { refinementCopy } from '../design-gallery/growth-canvas/refinementCopy';
import { runner } from '../design-gallery/growth-canvas/media';

const config = { ...productionPublicSiteConfig, registry: GROWTH_LOCALES };
const linkResolver = RELEASE_ENABLED ? navigationHref : previewHref;

/**
 * Growth Canvas homepage, served at /growth, /en/growth and /tr/growth for review. It is not linked from navigation and is
 * marked noindex. The homepage at / is unchanged. The page is written in English and Turkish, so only those two are offered.
 */
export function GrowthPage(): JSX.Element {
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
  if (wanted && segment !== wanted.segment) return <Navigate to={`/${wanted.segment}/growth${hash}`} replace />;

  return <PublicSiteConfigProvider value={config}>
    <LinkResolverContext.Provider value={linkResolver}>
      <LocaleProvider entry={entry}><GrowthHome /></LocaleProvider>
    </LinkResolverContext.Provider>
  </PublicSiteConfigProvider>;
}

function GrowthHome(): JSX.Element {
  const locale = useLocale();
  const catalog = useCatalog();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const copy = growthCopy[lang];
  const labels = refinementCopy[lang];
  const { pathname, hash } = useLocation();
  useHashNavigation();

  useEffect(() => {
    document.title = copy.title;
  }, [copy.title]);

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
    <main id="content" className="gc-main" tabIndex={-1}>
      <Canvas copy={copy} labels={labels.hero} />
      <Engage copy={copy} labels={labels.engage} locale={locale.id} apiLabels={labels.global} />
      <Lucy copy={copy} labels={labels.lucy} />
      <Experience copy={copy} labels={labels} />
      <Global copy={copy} labels={labels.global} />
      <div className="gc-closing"><div className="gc-container"><h2>{copy.close}</h2>
        <Link className="gc-primary" to="#experience">{copy.try}<ArrowRight size={18} aria-hidden /></Link>
      </div></div>
    </main>
    <SiteFooter />
  </div>;
}
