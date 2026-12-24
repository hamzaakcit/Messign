import { Check, Database, Users, X } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { CustomerDemo, CustomerHead } from './CustomerDemo';
import { customerCopy, type CustomerDemoCopy } from './customerCopy';
import { HeroPath, HeroStop } from './DemoParts';
import { ProductPage } from './ProductPage';

/** The hero: data from the store, the customer's record, and the segment it leads to. */
function HeroPicture({ t }: { t: CustomerDemoCopy }) {
  return <HeroPath label={t.visualLabel} stops={[
    <HeroStop icon={<Database size={18} aria-hidden />} label={t.flow.start}>{t.flow.startText}</HeroStop>,
    <div className="gc-demo-screen"><CustomerHead t={t} email /></div>,
    <HeroStop icon={<Users size={18} aria-hidden />} label={t.flow.end}>{t.flow.endText}</HeroStop>,
  ]} />;
}

function capabilityPictures({ pictures, message, record }: CustomerDemoCopy) {
  return {
    record: <>
      <p className="gc-demo-line"><b>C-1042</b></p>
      <code className="gc-demo-line">order_completed</code>
      <span className="gc-demo-chip">{pictures.journey}</span>
    </>,
    consent: <>
      <p className="gc-demo-verdict">{record.emailYes}<Check size={15} /></p>
      <p className="gc-demo-verdict" data-blocked>{record.whatsappNo}<X size={15} /></p>
    </>,
    segments: <>
      <p className="gc-demo-line">{pictures.spent}</p>
      <p className="gc-demo-line">{record.emailYes}</p>
      <span className="gc-demo-chip">{pictures.count}</span>
    </>,
    decisions: <>
      <p className="gc-demo-verdict">{message.decisions.sent}<Check size={15} /></p>
      <p className="gc-demo-verdict" data-blocked>{message.checks.frequency_cap[1]}<X size={15} /></p>
    </>,
  };
}

/** The Customer Intelligence page: the shared five blocks around the "one customer" example. */
export function CustomerIntelligence() {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  const { page, demo } = customerCopy[lang];

  return <ProductPage content={page} demoId="one-customer" visual={<HeroPicture t={demo} />} visuals={capabilityPictures(demo)}>
    <CustomerDemo key={lang} t={demo} />
  </ProductPage>;
}
