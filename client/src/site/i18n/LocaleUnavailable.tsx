import { useLocation } from 'react-router-dom';
import { useCatalog } from './LocaleContext';
import { localizedPath, splitLocalePath } from './paths';
import { sourceLocale } from './locales';
import { usePublicSiteConfig } from './config';
import { Link } from 'react-router-dom';
import { SiteContainer, useSiteMeta } from '../ui';

/**
 * Address of a locale that is in the registry but not published, for example /tr/engage. It does not render a translated
 * or a machine-translated page, and it does not claim that one is coming. It says that this page is not available in the
 * language, links to the English page of the same route, and is kept out of search results.
 */
export function LocaleUnavailablePage(): JSX.Element {
  const catalog = useCatalog();
  const { pathname, search, hash } = useLocation();
  useSiteMeta(catalog.localeUi.unavailable.meta.title, undefined, { noindex: true });
  const { registry } = usePublicSiteConfig();
  const rest = splitLocalePath(pathname, registry).rest;
  const english = localizedPath(`${rest}${search}${hash}`, sourceLocale(registry));

  return (
    <SiteContainer>
      <section className="max-w-[40rem] pb-24 pt-20 sm:pt-28" aria-labelledby="unavailable-heading">
        <h1 id="unavailable-heading" className="text-[clamp(2.1rem,4.4vw,3.25rem)] font-medium leading-[1.05] tracking-[-0.035em] text-[#101828]">
          {catalog.localeUi.unavailable.title}
        </h1>
        <p className="mt-5 text-[17px] leading-7 text-[#3d4d63]">{catalog.localeUi.unavailable.lede}</p>
        <p className="mt-10">
          <Link to={english} className="text-[15px] font-medium text-[#1a56db] hover:underline">
            {catalog.localeUi.unavailable.english}
          </Link>
        </p>
      </section>
    </SiteContainer>
  );
}
