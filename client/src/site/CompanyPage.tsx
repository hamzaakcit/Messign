import { Link } from 'react-router-dom';
import { useCatalog } from './i18n/LocaleContext';
import { useSiteHref } from './i18n/hooks';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/** About page. It describes what Messign builds and who sends. It names no entity, role, or founder background. */
export function CompanyPage(): JSX.Element {
  const catalog = useCatalog();
  const hrefFor = useSiteHref();
  const copy = catalog.company;
  useSiteMeta(copy.meta.title, copy.meta.description);

  return (
    <SiteContainer>
      <PageHeader kicker={copy.kicker} title={copy.title} lede={copy.lede} />
      <div className="max-w-[42rem] space-y-6 pb-20 text-[16px] leading-7 text-[#3d4d63]">
        {copy.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <p className="flex flex-wrap gap-6 pt-2 text-[15px]">
          <Link to={hrefFor('/engage')} className="font-medium text-[#1a56db] hover:underline">
            {copy.explore}
          </Link>
          <Link to="/login" className="font-medium text-[#1a56db] hover:underline">
            {copy.login}
          </Link>
        </p>
      </div>
    </SiteContainer>
  );
}
