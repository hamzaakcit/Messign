import { PageHeader, SiteContainer, useSiteMeta } from './ui';

const BLOCKS = [
  {
    id: 'partnership',
    title: 'How it is offered',
    body: 'Messaging infrastructure is offered through written partnership agreements, with the party that buys it. It is not a self-service checkout.',
  },
  {
    id: 'not-published',
    title: 'What this page does not publish',
    body: 'Coverage, operators, rates, delivery figures and a public submission interface. Those depend on the agreement and are not stated here.',
  },
  {
    id: 'engage',
    title: 'How it relates to Engage',
    body: 'Engage is software that a business uses for its own customers. Infrastructure partnerships are a separate commercial matter.',
  },
];

/** Messaging infrastructure page. It is reachable by address and is not in the primary navigation. */
export function InfrastructurePage(): JSX.Element {
  useSiteMeta(
    'Messaging infrastructure partnerships',
    'Messaging infrastructure is discussed through partnership agreements. This page does not publish coverage, rates or delivery figures.',
  );

  return (
    <div className="bg-[#0c1733] text-white">
      <SiteContainer>
        <PageHeader
          tone="ink"
          kicker="Messaging infrastructure"
          title="Messaging infrastructure is discussed through partnership agreements."
          lede="This page explains how the arrangement works. It does not publish coverage, rates or delivery figures."
        />
        <div className="pb-20">
          {BLOCKS.map((block) => (
            <article key={block.id} id={block.id} tabIndex={-1} className="grid gap-4 border-t border-white/15 py-10 lg:grid-cols-[16rem_1fr]">
              <h2 className="text-[1.5rem] font-medium tracking-[-0.03em]">{block.title}</h2>
              <p className="max-w-[40rem] text-[16px] leading-7 text-[#c9d3e3]">{block.body}</p>
            </article>
          ))}
        </div>
      </SiteContainer>
    </div>
  );
}
