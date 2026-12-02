import { Link } from 'react-router-dom';
import { ApprovalPreview } from './ApprovalPreview';
import { CodeStage } from './compositions';
import { useCatalog } from './i18n/LocaleContext';
import { LocaleNotice } from './i18n/LocaleNotice';
import { useSiteHref } from './i18n/hooks';
import { EngageCinema } from './story/EngageCinema';
import { Kicker, PrimaryLink, SecondaryLink, SiteContainer, useSiteMeta } from './ui';

/** The workflow, in the order a team uses it. Each step opens its section of the Engage page. */
const WORKFLOW_IDS = ['profiles', 'consent', 'segments', 'templates', 'journeys', 'approval', 'send-decisions'] as const;

/**
 * Public homepage. One story, shown on one surface: the approval desk. A customer profile leads to a journey, the
 * journey waits for approval, and each marketing send receives a decision that states its reason.
 */
export function HomePage(): JSX.Element {
  const catalog = useCatalog();
  const hrefFor = useSiteHref();
  const copy = catalog.home;
  useSiteMeta(copy.meta.title, copy.meta.description);

  const principles = [copy.principles.items.prepare, copy.principles.items.approve, copy.principles.items.explain];

  return (
    <div data-testid="site-home">
      <EngageCinema />
      <LocaleNotice />
      <section className="bg-[#f3f5f8]">
        <SiteContainer className="grid gap-12 pb-20 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-16 lg:pb-28 lg:pt-24">
          <div>
            <Kicker>{copy.hero.kicker}</Kicker>
            <h1 className="mt-5 max-w-[15ch] text-[clamp(2.25rem,4.2vw,3.5rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[#101828]">
              {copy.hero.title}
            </h1>
            <p className="mt-6 max-w-[34rem] text-[17px] leading-8 text-[#3d4d63]">{copy.hero.lede}</p>
            <div className="mt-9 flex flex-wrap items-center gap-2">
              <PrimaryLink href="/engage">{copy.hero.explore}</PrimaryLink>
              <SecondaryLink href="/#workflow">{copy.hero.howItWorks}</SecondaryLink>
            </div>
          </div>
          <div className="flex justify-start lg:justify-end">
            <ApprovalPreview />
          </div>
        </SiteContainer>
      </section>

      <section id="workflow" className="border-t border-[#101828]/10 bg-[#e7edf5]">
        <SiteContainer className="py-20 lg:py-24">
          <div className="max-w-[38rem]">
            <Kicker>{copy.workflow.kicker}</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              {copy.workflow.title}
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#3d4d63]">{copy.workflow.lede}</p>
          </div>
          <ol className="ms-track mt-14">
            {WORKFLOW_IDS.map((id, index) => {
              const step = copy.workflow.steps[id];
              return (
                <li key={id} className="ms-track__item">
                  <Link to={hrefFor(`/engage#${id}`)} className="ms-track__link">
                    <span className="ms-track__node" aria-hidden>
                      {index + 1}
                    </span>
                    <span className="ms-track__title">{step.title}</span>
                    <span className="ms-track__text">{step.text}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </SiteContainer>
      </section>

      <section id="principles" className="bg-[#f3f5f8]">
        <SiteContainer className="py-20 lg:py-24">
          <div className="max-w-[38rem]">
            <Kicker>{copy.principles.kicker}</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              {copy.principles.title}
            </h2>
          </div>
          <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {principles.map((principle, index) => (
              <article key={principle.title} className="ms-principle">
                <p className="ms-principle__index">0{index + 1}</p>
                <h3 className="ms-principle__title">{principle.title}</h3>
                <p className="ms-principle__text">{principle.text}</p>
              </article>
            ))}
          </div>
          <p className="mt-14 max-w-[44rem] border-t border-[#d5deea] pt-8 text-[16px] leading-7 text-[#3d4d63]">{copy.principles.sender}</p>
        </SiteContainer>
      </section>

      <section id="developers" className="border-t border-[#101828]/10 bg-[#e7edf5]">
        <SiteContainer className="grid items-center gap-12 py-20 lg:grid-cols-2 lg:py-24">
          <div>
            <Kicker>{copy.developers.kicker}</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              {copy.developers.title}
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#3d4d63]">{copy.developers.text}</p>
            <Link to={hrefFor('/developers')} className="mt-6 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
              {copy.developers.link}
            </Link>
          </div>
          <CodeStage />
        </SiteContainer>
      </section>

      <section id="enterprise" className="border-t border-[#101828]/10 bg-[#f3f5f8]">
        <SiteContainer className="py-20 lg:py-24">
          <div className="max-w-[38rem]">
            <Kicker>{copy.controls.kicker}</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              {copy.controls.title}
            </h2>
          </div>
          <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {copy.controls.items.map((item, index) => (
              <li key={item.title} className="ms-principle">
                <p className="ms-principle__index">0{index + 1}</p>
                <h3 className="ms-principle__title">{item.title}</h3>
                <p className="ms-principle__text">{item.text}</p>
              </li>
            ))}
          </ol>
          <Link to={hrefFor('/solutions/enterprise')} className="mt-12 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
            {copy.controls.link}
          </Link>
        </SiteContainer>
      </section>

      <section id="start" className="bg-[#0c1733] text-white">
        <SiteContainer className="flex flex-col gap-8 py-20 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[34rem]">
            <h2 className="text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em]">{copy.start.title}</h2>
            <p className="mt-4 text-[16px] leading-7 text-[#c9d3e3]">{copy.start.text}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to={hrefFor('/engage')} className="rounded-full bg-white px-5 py-3 text-[15px] font-medium text-[#0c1733]">
              {copy.start.explore}
            </Link>
            <Link to={hrefFor('/developers')} className="rounded-full border border-[#4a5d80] px-5 py-3 text-[15px] font-medium text-white">
              {copy.start.developer}
            </Link>
            <Link to="/login" className="rounded-full px-5 py-3 text-[15px] font-medium text-[#c9d3e3] hover:text-white">
              {copy.start.login}
            </Link>
          </div>
        </SiteContainer>
      </section>
    </div>
  );
}
