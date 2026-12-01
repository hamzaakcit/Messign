import { Link } from 'react-router-dom';
import { useCatalog } from './i18n/LocaleContext';
import { useSiteHref } from './i18n/hooks';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/**
 * Access page. It is kept at its address and is not in the primary navigation. It states how access works today:
 * existing customers sign in, and the Messign team provisions accounts. It offers no contact form, address, or request
 * action, because none exists.
 */
export function ContactPage(): JSX.Element {
  const catalog = useCatalog();
  const hrefFor = useSiteHref();
  const copy = catalog.contact;
  useSiteMeta(copy.meta.title, copy.meta.description);

  return (
    <SiteContainer>
      <PageHeader kicker={copy.kicker} title={copy.title} lede={copy.lede} />
      <div className="grid gap-4 pb-20 md:grid-cols-2">
        <article className="rounded-[28px] border border-[#d5deea] bg-white p-7">
          <h2 className="text-[1.4rem] font-medium tracking-[-0.03em]">{copy.cards.account.title}</h2>
          <p className="mt-3 text-[15px] leading-7 text-[#3d4d63]">{copy.cards.account.text}</p>
          <Link to="/login" className="mt-5 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
            {copy.cards.account.link}
          </Link>
        </article>
        <article className="rounded-[28px] border border-[#d5deea] bg-white p-7">
          <h2 className="text-[1.4rem] font-medium tracking-[-0.03em]">{copy.cards.product.title}</h2>
          <p className="mt-3 text-[15px] leading-7 text-[#3d4d63]">{copy.cards.product.text}</p>
          <Link to={hrefFor('/engage')} className="mt-5 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
            {copy.cards.product.link}
          </Link>
        </article>
      </div>
    </SiteContainer>
  );
}
