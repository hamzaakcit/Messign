import { Link, useParams } from 'react-router-dom';
import { SOLUTION_RELATED, isSolutionSlug, type SolutionSlug } from './content';
import { useCatalog } from './i18n/LocaleContext';
import { useSiteHref } from './i18n/hooks';
import { SiteNotFound } from './NotFoundPage';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/** One page per solution slug. An unknown slug renders the public not-found page instead. */
export function SolutionPage(): JSX.Element {
  const { slug } = useParams();
  return isSolutionSlug(slug) ? <SolutionContent slug={slug} /> : <SiteNotFound />;
}

export function SolutionContent({ slug }: { slug: SolutionSlug }): JSX.Element {
  const catalog = useCatalog();
  const hrefFor = useSiteHref();
  const page = catalog.solutions.pages[slug];
  useSiteMeta(`${page.title}: Messign`, page.description);

  return (
    <SiteContainer>
      <PageHeader kicker={catalog.solutions.kicker} title={page.title} lede={page.lede} />
      <div className="space-y-10 pb-8">
        {page.sections.map((section) => (
          <article key={section.heading} className="max-w-[42rem] border-t border-[#101828]/10 pt-8">
            <h2 className="text-[1.5rem] font-medium tracking-[-0.03em]">{section.heading}</h2>
            <p className="mt-3 text-[16px] leading-7 text-[#3d4d63]">{section.body}</p>
          </article>
        ))}
      </div>
      <ul className="mb-20 flex flex-wrap gap-4 border-t border-[#101828]/10 pt-8">
        {SOLUTION_RELATED[slug].map((link) => {
          const copy = (page.related as Record<string, { label: string }>)[link.key];
          if (!copy) throw new Error(`No related-link copy for ${slug}.${link.key}.`);
          return (
            <li key={link.href}>
              <Link to={hrefFor(link.href)} className="text-[15px] font-medium text-[#1a56db] hover:underline">
                {copy.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </SiteContainer>
  );
}
