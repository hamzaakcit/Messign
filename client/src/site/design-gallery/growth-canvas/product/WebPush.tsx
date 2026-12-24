import { Bell, Check, MousePointerClick } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { HeroPath, HeroStop } from './DemoParts';
import { ProductPage } from './ProductPage';
import { Notification, PushDemo } from './PushDemo';
import { pushCopy, type PushDemoCopy } from './pushCopy';
import { pushOutcome } from './pushExample';

/** The hero: the visitor's yes, the notification, and where a click goes. */
function HeroPicture({ t }: { t: PushDemoCopy }) {
  return <HeroPath label={t.visualLabel} stops={[
    <HeroStop icon={<Bell size={18} aria-hidden />} label={t.flow.start}>{t.flow.startText}</HeroStop>,
    <Notification t={t} title={t.compose.titleText} body={t.compose.bodyText} action={<span className="gc-push-action">{t.compose.button}</span>} />,
    <HeroStop icon={<MousePointerClick size={18} aria-hidden />} label={t.flow.end}>{t.flow.endText}</HeroStop>,
  ]} />;
}

/** One small picture per capability group, built from the same sample notification. */
function capabilityPictures(t: PushDemoCopy, number: (value: number) => string) {
  const { pictures, compose } = t;
  return {
    ask: <>
      <p className="gc-demo-line"><b>{pictures.button}</b></p>
      <p className="gc-demo-verdict">{pictures.subscribed}<Check size={15} /></p>
    </>,
    compose: <>
      <p className="gc-demo-line"><b>{compose.titleText}</b></p>
      <p className="gc-demo-line">{compose.bodyText}</p>
      <span className="gc-demo-chip">{compose.button}</span>
    </>,
    audience: <>
      <p className="gc-demo-line"><b>{pictures.all}</b></p>
      <p className="gc-demo-line">{pictures.viewed}</p>
      <span className="gc-demo-chip">{pictures.scheduled}</span>
    </>,
    results: <>
      <div className="gc-demo-splitbar">
        <i style={{ flexGrow: pushOutcome.accepted }} />
        <i style={{ flexGrow: pushOutcome.clicked }} />
      </div>
      <p className="gc-demo-legend">
        <span>{pictures.accepted}: {number(pushOutcome.accepted)}</span>
        <span>{pictures.clicked}: {number(pushOutcome.clicked)}</span>
      </p>
    </>,
  };
}

/** The Web Push product page: the shared five blocks around the "yes to click" example. */
export function WebPush() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const { page, demo } = pushCopy[lang];
  const number = (value: number) => new Intl.NumberFormat(locale.tag).format(value);

  return <ProductPage content={page} demoId="yes-to-click" visual={<HeroPicture t={demo} />} visuals={capabilityPictures(demo, number)}>
    {/* Keyed by language: the typed values are sample text in one language. */}
    <PushDemo key={lang} t={demo} />
  </ProductPage>;
}
