import { Link } from 'react-router-dom';
import { useCatalog } from './i18n/LocaleContext';
import { PrimaryLink, SecondaryLink, SiteContainer, useSiteMeta } from './ui';

/**
 * Public not-found page. It is rendered for unknown public addresses and unknown solution slugs. It does not claim an
 * HTTP 404 status: the hosting configuration is outside this page, and the page only says what the visitor can do next.
 * It is kept out of search results.
 */
export function SiteNotFound(): JSX.Element {
  const catalog = useCatalog();
  const copy = catalog.notFound;
  useSiteMeta(copy.meta.title, copy.meta.description, { noindex: true });

  return (
    <SiteContainer>
      <section className="max-w-[40rem] pb-24 pt-20 sm:pt-28" aria-labelledby="not-found-heading">
        <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#1a56db]">{copy.brand}</p>
        <h1 id="not-found-heading" className="mt-4 text-[clamp(2.1rem,4.4vw,3.25rem)] font-medium leading-[1.05] tracking-[-0.035em] text-[#101828]">
          {copy.title}
        </h1>
        <p className="mt-5 text-[17px] leading-7 text-[#3d4d63]">{copy.lede}</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <PrimaryLink href="/engage">{copy.explore}</PrimaryLink>
          <SecondaryLink href="/">{copy.home}</SecondaryLink>
        </div>
        <p className="mt-10 text-[14px] text-[#5c6b80]">
          {copy.signedIn.before}{' '}
          <Link to="/login" className="font-medium text-[#1a56db] hover:underline">
            {copy.signedIn.link}
          </Link>
          {copy.signedIn.after}
        </p>
      </section>
    </SiteContainer>
  );
}
