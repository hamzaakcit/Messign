import { Ban, Check, Send, Sparkles } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { EmailDemo, EmailPreview } from './EmailDemo';
import { emailCopy, type EmailDemoCopy } from './emailCopy';
import { emailAudience, emailOutcome } from './emailExample';
import { ProductPage } from './ProductPage';

const greetingFor = (t: EmailDemoCopy) => `${t.personalize.greetingBefore}${t.personalize.sampleName}${t.personalize.greetingAfter}`;

/** The hero: a brief, the draft made from it, and the same email arriving. */
function HeroPicture({ t }: { t: EmailDemoCopy }) {
  return <div className="gc-mail-window" role="img" aria-label={t.visualLabel}>
    <p className="gc-mail-stop"><Sparkles size={18} aria-hidden /><small>{t.flow.brief}</small><span>{t.flow.briefText}</span></p>
    <i />
    <EmailPreview t={t} version="first" greeting={greetingFor(t)} />
    <i />
    <p className="gc-mail-stop"><Send size={18} aria-hidden /><small>{t.flow.inbox}</small><span><b lang="en">{t.brand}</b> · {t.subject}</span></p>
  </div>;
}

/** One small picture per capability group, built from the same sample campaign. */
function capabilityPictures(t: EmailDemoCopy, number: (value: number) => string) {
  const { personalize, deliver, vignette } = t;
  const outcome = emailOutcome(true);
  return {
    write: <>
      <span className="gc-mail-chip">{t.versions.shorter.name}</span>
      <p className="gc-mail-line"><del>{t.versions.first.headline}</del></p>
      <p className="gc-mail-line"><b>{t.versions.shorter.headline}</b></p>
    </>,
    templates: <>
      <code className="gc-mail-line" dir="ltr">{`${personalize.greetingBefore}{{first_name}}${personalize.greetingAfter}`}</code>
      <p className="gc-mail-line"><b>{greetingFor(t)}</b></p>
    </>,
    campaigns: <>
      <p><b>{deliver.consented.replace('{count}', number(emailAudience.consented))}</b></p>
      <div className="gc-mail-splitbar">
        <i style={{ flexGrow: emailAudience.consented - outcome.heldOut }} />
        <i style={{ flexGrow: outcome.heldOut }} />
      </div>
      <p className="gc-mail-legend">
        <span>{vignette.send}: {number(emailAudience.consented - outcome.heldOut)}</span>
        <span>{vignette.hold}: {number(outcome.heldOut)}</span>
      </p>
    </>,
    checks: <>
      <p className="gc-mail-verdict">{deliver.checks[0]}<Check size={15} /></p>
      <p className="gc-mail-verdict">{deliver.checks[5]}<Check size={15} /></p>
      <p className="gc-mail-verdict" data-blocked>{deliver.outcomes.suppressed}<Ban size={15} /></p>
    </>,
  };
}

/** The Email Marketing product page: the shared five blocks around the "from idea to inbox" example. */
export function EmailMarketing() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const { page, demo } = emailCopy[lang];
  const number = (value: number) => new Intl.NumberFormat(locale.tag).format(value);

  return <ProductPage content={page} demoId="idea-to-inbox" visual={<HeroPicture t={demo} />} visuals={capabilityPictures(demo, number)}>
    {/* Keyed by language: the typed values are sample text in one language. */}
    <EmailDemo key={lang} t={demo} />
  </ProductPage>;
}
