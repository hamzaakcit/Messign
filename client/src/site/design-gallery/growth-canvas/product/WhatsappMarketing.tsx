import { Ban, Check, PackageCheck, ShoppingCart } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { HeroPath, HeroStop } from './DemoParts';
import { ProductPage } from './ProductPage';
import { ChatBar, TemplateBubble, WhatsappDemo } from './WhatsappDemo';
import { whatsappCopy, type WhatsappDemoCopy } from './whatsappCopy';
import { whatsappOutcome } from './whatsappExample';

/** The hero: a cart left at the store, the reminder in the chat, and the order that follows. */
function HeroPicture({ t }: { t: WhatsappDemoCopy }) {
  return <HeroPath label={t.visualLabel} stops={[
    <HeroStop icon={<ShoppingCart size={18} aria-hidden />} label={t.flow.start}>{t.flow.startText}</HeroStop>,
    <div className="gc-wa-mini">
      <ChatBar t={t} />
      <div className="gc-wa-wall"><TemplateBubble t={t} name={t.template.sampleName} product={t.product} /></div>
    </div>,
    <HeroStop icon={<PackageCheck size={18} aria-hidden />} label={t.flow.end}>{t.flow.endText}</HeroStop>,
  ]} />;
}

/** One small picture per capability group, built from the same sample message. */
function capabilityPictures(t: WhatsappDemoCopy, number: (value: number) => string) {
  const { pictures, results, template } = t;
  return {
    templates: <>
      <span className="gc-demo-chip">{pictures.approved}</span>
      <code className="gc-demo-line" dir="ltr">{`${t.greetingBefore}{{1}}${t.greetingAfter}`}</code>
      <p className="gc-demo-line"><b>{`${t.greetingBefore}${template.sampleName}${t.greetingAfter}`}</b></p>
    </>,
    journeys: <>
      <code className="gc-demo-line" dir="ltr">cart_added</code>
      <p className="gc-demo-line"><b>{pictures.wait}</b></p>
      <code className="gc-demo-line" dir="ltr">order_completed</code>
    </>,
    checks: <>
      <p className="gc-demo-verdict">{results.checks[0]}<Check size={15} /></p>
      <p className="gc-demo-verdict">{results.checks[3]}<Check size={15} /></p>
      <p className="gc-demo-verdict" data-blocked>{pictures.suppressed}<Ban size={15} /></p>
    </>,
    results: <>
      <div className="gc-demo-splitbar">
        <i style={{ flexGrow: whatsappOutcome.sent }} />
        <i style={{ flexGrow: whatsappOutcome.waiting }} />
      </div>
      <p className="gc-demo-legend">
        <span>{pictures.sent}: {number(whatsappOutcome.sent)}</span>
        <span>{pictures.waiting}: {number(whatsappOutcome.waiting)}</span>
      </p>
    </>,
  };
}

/** The WhatsApp Business product page: the shared five blocks around the "cart to order" example. */
export function WhatsappMarketing() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const { page, demo } = whatsappCopy[lang];
  const number = (value: number) => new Intl.NumberFormat(locale.tag).format(value);

  return <ProductPage content={page} demoId="cart-to-order" visual={<HeroPicture t={demo} />} visuals={capabilityPictures(demo, number)}>
    {/* Keyed by language: the typed values are sample text in one language. */}
    <WhatsappDemo key={lang} t={demo} />
  </ProductPage>;
}
