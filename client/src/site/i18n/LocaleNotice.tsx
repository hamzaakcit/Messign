import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { format } from './format';
import { useCatalog, useLocale } from './LocaleContext';
import { type LocaleEntry } from './locales';
import { usePublicSiteConfig } from './config';
import { localizedPath, splitLocalePath } from './paths';
import { browserStorage, dismissNotice, readDismissedNotice, readSavedLocale, writeSavedLocale } from './preference';
import { localeNoticeFor, resolveLocale } from './resolve';

/**
 * Offers the visitor a language that is published and that their saved choice or browser languages point to. It never
 * redirects and never changes the page: the visitor chooses, or dismisses it. An explicit locale in the URL suppresses it,
 * because the URL is the visitor's choice for that page. With only English published, nothing is offered.
 */
export function LocaleNotice({ registry: override }: { registry?: readonly LocaleEntry[] }): JSX.Element | null {
  const registry = override ?? usePublicSiteConfig().registry;
  const current = useLocale();
  const catalog = useCatalog();
  const { pathname, search, hash } = useLocation();
  const [offer, setOffer] = useState<LocaleEntry | null>(null);

  useEffect(() => {
    const storage = browserStorage();
    const split = splitLocalePath(pathname, registry);
    if (split.locale) {
      setOffer(null);
      return;
    }
    const resolution = resolveLocale({
      urlSegment: split.segment,
      savedChoice: readSavedLocale(storage, registry),
      browserLanguages: typeof navigator !== 'undefined' ? navigator.languages : null,
      registry,
    });
    const candidate = localeNoticeFor(resolution, current);
    const dismissed = candidate !== null && readDismissedNotice(storage, registry) === candidate.id;
    setOffer(candidate && !dismissed ? candidate : null);
  }, [pathname, current, registry]);

  if (!offer) return null;

  const notice = catalog.localeUi.notice;
  return (
    <section className="ms-locale-notice" aria-label={catalog.localeUi.selector.label} lang={current.tag}>
      <p className="ms-locale-notice__text">{format(notice.question, { language: offer.nativeName })}</p>
      <div className="ms-locale-notice__actions">
        <Link
          to={localizedPath(`${pathname}${search}${hash}`, offer)}
          lang={offer.tag}
          dir={offer.dir}
          onClick={() => writeSavedLocale(browserStorage(), offer.id, registry)}
          className="ms-locale-notice__link"
        >
          {format(notice.switch, { language: offer.nativeName })}
        </Link>
        <button
          type="button"
          className="ms-locale-notice__dismiss"
          onClick={() => {
            dismissNotice(browserStorage(), offer.id, registry);
            setOffer(null);
          }}
        >
          {format(notice.keep, { language: current.nativeName })}
        </button>
      </div>
    </section>
  );
}
