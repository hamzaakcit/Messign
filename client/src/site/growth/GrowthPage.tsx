import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SiteFooter } from '../SiteFooter';
import { useHashNavigation } from '../SiteShell';
import { LocaleProvider, useCatalog, useLocale } from '../i18n/LocaleContext';
import { takeContentFocusRequest } from '../i18n/LanguageSelector';
import { LOCALE_REGISTRY, type LocaleEntry } from '../i18n/locales';
import { NavigationHeader } from '../navigation/NavigationHeader';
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

/**
 * Growth Canvas homepage, served at /growth for review. It is not linked from navigation and is marked noindex.
 * The homepage at / is unchanged. Copy is English and Turkish; other locales fall back to English copy here.
 */
export function GrowthPage(): JSX.Element {
  const lang = new URLSearchParams(useLocation().search).get('lang') === 'tr' ? 'tr' : 'en';
  const entry: LocaleEntry = LOCALE_REGISTRY.find((item) => item.id === lang) ?? LOCALE_REGISTRY[0]!;
  return <LocaleProvider entry={entry}><GrowthHome /></LocaleProvider>;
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
