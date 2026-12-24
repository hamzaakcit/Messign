import { Check, PlayCircle, ShoppingBag } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { HeroPath, HeroStop } from './DemoParts';
import { JourneyDemo } from './JourneyDemo';
import { journeyCopy, type JourneyDemoCopy } from './journeyCopy';
import { journeySamples, orderRateDifference } from './journeyExample';
import { ProductPage } from './ProductPage';

/** The hero: what starts the journey, what it does, and what ends it. */
function HeroPicture({ t }: { t: JourneyDemoCopy }) {
  const { cart } = t.journeys;
  return <HeroPath label={t.visualLabel} stops={[
    <HeroStop icon={<PlayCircle size={18} aria-hidden />} label={t.flow.start}>{cart.start}</HeroStop>,
    <div className="gc-demo-screen">
      <p className="gc-jr-head"><b>{cart.name}</b></p>
      <ol className="gc-jr-steps">
        {[cart.first, t.build.waitLine[3], cart.second].map((line, index) => <li key={line}><small>{t.build.kinds[index + 1]}</small><span>{line}</span></li>)}
      </ol>
    </div>,
    <HeroStop icon={<ShoppingBag size={18} aria-hidden />} label={t.flow.end}>{t.flow.endText}</HeroStop>,
  ]} />;
}

function capabilityPictures({ pictures, build, results }: JourneyDemoCopy, percent: (value: number) => string) {
  const { journey, holdout } = orderRateDifference(journeySamples.large);
  return {
    start: <>
      <code className="gc-demo-line">cart_updated</code>
      <p className="gc-demo-line">{pictures.segment}</p>
      <p className="gc-demo-line">{pictures.date}</p>
    </>,
    steps: <>
      <p className="gc-demo-line"><b>{build.waits[3]}</b></p>
      <p className="gc-demo-verdict">{pictures.canGet}<Check size={15} /></p>
      <span className="gc-demo-chip">WhatsApp</span>
    </>,
    control: <>
      <p className="gc-demo-verdict">{build.states.approved}<Check size={15} /></p>
      <p className="gc-demo-verdict">{build.states.active}<Check size={15} /></p>
    </>,
    results: <>
      <div className="gc-demo-splitbar"><i style={{ flexGrow: journey }} /><i style={{ flexGrow: holdout }} /></div>
      <p className="gc-demo-legend"><span>{results.groups.journey}: {percent(journey)}</span><span>{pictures.holdout}: {percent(holdout)}</span></p>
    </>,
  };
}

/** The Customer Journeys page: the shared five blocks around the "seven days" example. */
export function CustomerJourneys() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const { page, demo } = journeyCopy[lang];
  const percent = (value: number) => new Intl.NumberFormat(locale.tag, { style: 'percent' }).format(value);

  return <ProductPage content={page} demoId="seven-days" visual={<HeroPicture t={demo} />} visuals={capabilityPictures(demo, percent)}>
    <JourneyDemo key={lang} t={demo} />
  </ProductPage>;
}
