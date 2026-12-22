import { useLocale } from '../../../i18n/LocaleContext';
import { EmailDemo, EmailPreview } from './EmailDemo';
import { emailCopy } from './emailCopy';
import { ProductPage } from './ProductPage';

/** The Email Marketing product page: the shared five blocks around the "from idea to inbox" example. */
export function EmailMarketing() {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  const { page, demo } = emailCopy[lang];
  const { greetingBefore, sampleName, greetingAfter } = demo.personalize;

  const visual = <div className="gc-mail-window" role="img" aria-label={demo.visualLabel}>
    <div className="gc-mail-screen">
      <p className="gc-mail-subject"><b>{demo.subject}</b><span lang="en">{demo.brand}</span></p>
      <EmailPreview t={demo} version="first" greeting={`${greetingBefore}${sampleName}${greetingAfter}`} />
    </div>
  </div>;

  return <ProductPage content={page} demoId="idea-to-inbox" visual={visual}>
    {/* Keyed by language: the typed values are sample text in one language. */}
    <EmailDemo key={lang} t={demo} />
  </ProductPage>;
}
