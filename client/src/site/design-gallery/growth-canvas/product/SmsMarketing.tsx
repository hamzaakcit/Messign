import { Check, ShieldCheck, Sparkles } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { HeroPath, HeroStop } from './DemoParts';
import { ProductPage } from './ProductPage';
import { SmsDemo, SmsPhone } from './SmsDemo';
import { smsCopy, type SmsDemoCopy } from './smsCopy';
import { smsCount } from './smsExample';

/** The hero: a brief, the text on a phone, and what is known about it before it goes anywhere. */
function HeroPicture({ t }: { t: SmsDemoCopy }) {
  const { parts } = smsCount(t.versions.first.text);
  return <HeroPath label={t.visualLabel} stops={[
    <HeroStop icon={<Sparkles size={18} aria-hidden />} label={t.flow.start}>{t.flow.startText}</HeroStop>,
    <SmsPhone sender={t.sender} time={t.phone.now} text={t.versions.first.text} />,
    <HeroStop icon={<ShieldCheck size={18} aria-hidden />} label={t.flow.end}>
      {parts === 1 ? t.flow.oneEnd : t.flow.manyEnd.replace('{count}', String(parts))}
    </HeroStop>,
  ]} />;
}

/** One small picture per capability group, built from the same sample text. */
function capabilityPictures(t: SmsDemoCopy) {
  const { pictures, versions } = t;
  return {
    write: <>
      <p className="gc-demo-line"><del>{versions.first.text}</del></p>
      <p className="gc-demo-line"><b>{versions.shorter.text}</b></p>
      <span className="gc-demo-chip">{pictures.copy}</span>
    </>,
    consent: <>
      <p className="gc-demo-verdict">{pictures.granted}<Check size={15} /></p>
      <p className="gc-demo-verdict" data-blocked>{pictures.withdrawn}</p>
    </>,
    data: <>
      <p className="gc-demo-line"><b>{t.length.sampleName}</b></p>
      <p className="gc-demo-line">{pictures.source}</p>
      <code className="gc-demo-line" dir="ltr">order_completed</code>
    </>,
    channels: <>
      {pictures.channels.map((channel) => <p key={channel} className="gc-demo-verdict">{channel}<Check size={15} /></p>)}
    </>,
  };
}

/** The SMS Marketing product page: the shared five blocks around the "brief to phone" example. */
export function SmsMarketing() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const { page, demo } = smsCopy[lang];

  return <ProductPage content={page} demoId="brief-to-phone" visual={<HeroPicture t={demo} />} visuals={capabilityPictures(demo)}>
    {/* Keyed by language: the typed values are sample text in one language. */}
    <SmsDemo key={lang} t={demo} />
  </ProductPage>;
}
