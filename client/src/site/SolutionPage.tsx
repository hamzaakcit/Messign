import { Link, useParams } from 'react-router-dom';
import { SOLUTIONS, SOLUTION_SLUGS, type SolutionPageContent, type SolutionSlug } from './content';
import { SiteNotFound } from './NotFoundPage';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

function isSolutionSlug(value: string | undefined): value is SolutionSlug {
  return SOLUTION_SLUGS.some((slug) => slug === value);
}

/** One page per solution slug. An unknown slug renders the public not-found page instead. */
export function SolutionPage(): JSX.Element {
  const { slug } = useParams();
  return isSolutionSlug(slug) ? <SolutionContent content={SOLUTIONS[slug]} /> : <SiteNotFound />;
}

function SolutionContent({ content }: { content: SolutionPageContent }): JSX.Element {
  useSiteMeta(`${content.title}: Messign`, content.description);

  return (
    <SiteContainer>
      <PageHeader kicker={content.kicker} title={content.title} lede={content.lede} />
      <div className="space-y-10 pb-8">
        {content.sections.map((section) => (
          <article key={section.heading} className="max-w-[42rem] border-t border-[#101828]/10 pt-8">
            <h2 className="text-[1.5rem] font-medium tracking-[-0.03em]">{section.heading}</h2>
            <p className="mt-3 text-[16px] leading-7 text-[#3d4d63]">{section.body}</p>
          </article>
        ))}
      </div>
      <ul className="mb-20 flex flex-wrap gap-4 border-t border-[#101828]/10 pt-8">
        {content.related.map((link) => (
          <li key={link.href}>
            <Link to={link.href} className="text-[15px] font-medium text-[#1a56db] hover:underline">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </SiteContainer>
  );
}
