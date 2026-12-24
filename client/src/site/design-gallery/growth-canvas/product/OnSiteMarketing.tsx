import { Activity, Check, Eye, X } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { HeroPath, HeroStop } from './DemoParts';
import { OnSiteDemo } from './OnSiteDemo';
import { onSiteCopy, type OnSiteDemoCopy } from './onSiteCopy';
import { ProductPage } from './ProductPage';

/** The hero: a visitor arrives, answers the consent question, and only then is the visit recorded. */
function HeroPicture({ t }: { t: OnSiteDemoCopy }) {
  return <HeroPath label={t.visualLabel} stops={[
    <HeroStop icon={<Eye size={18} aria-hidden />} label={t.flow.start}>{t.flow.startText}</HeroStop>,
    <div className="gc-site-consent">
      <p>{t.consent.question}</p>
      <div><span>{t.consent.reject}</span><span>{t.consent.accept}</span></div>
    </div>,
    <HeroStop icon={<Activity size={18} aria-hidden />} label={t.flow.end}>{t.flow.endText}</HeroStop>,
  ]} />;
}

function capabilityPictures({ pictures, popup }: OnSiteDemoCopy) {
  return {
    consent: <>
      <p className="gc-demo-verdict">{pictures.analytics}<Check size={15} /></p>
      <p className="gc-demo-verdict" data-blocked>{pictures.marketing}<X size={15} /></p>
    </>,
    events: <>
      <code className="gc-demo-line">product_view</code>
      <code className="gc-demo-line">add_to_cart</code>
      <span className="gc-demo-chip">{pictures.recorded}</span>
    </>,
    popups: <>
      <p className="gc-demo-line"><b>{popup.formats.modal}</b></p>
      <p className="gc-demo-line">{popup.formats.slide}</p>
      <span className="gc-demo-chip">{popup.draft}</span>
    </>,
    return: <>
      <p className="gc-demo-line"><b>{pictures.push}</b></p>
      <p className="gc-demo-verdict">{pictures.subscribed}<Check size={15} /></p>
    </>,
  };
}

/** The On-site Marketing page: the shared five blocks around the "store to signal" example. */
export function OnSiteMarketing() {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  const { page, demo } = onSiteCopy[lang];

  return <ProductPage content={page} demoId="store-to-signal" visual={<HeroPicture t={demo} />} visuals={capabilityPictures(demo)}>
    <OnSiteDemo key={lang} t={demo} />
  </ProductPage>;
}
