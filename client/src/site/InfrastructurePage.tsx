import { useCatalog } from './i18n/LocaleContext';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/** Messaging infrastructure page. It is reachable by address and is not in the primary navigation. */
export function InfrastructurePage(): JSX.Element {
  const catalog = useCatalog();
  const copy = catalog.infrastructure;
  useSiteMeta(copy.meta.title, copy.meta.description);

  const blocks = [
    { id: 'partnership', ...copy.blocks.partnership },
    { id: 'not-published', ...copy.blocks.notPublished },
    { id: 'engage', ...copy.blocks.engage },
  ];

  return (
    <div className="bg-[#0c1733] text-white">
      <SiteContainer>
        <PageHeader tone="ink" kicker={copy.kicker} title={copy.title} lede={copy.lede} />
        <div className="pb-20">
          {blocks.map((block) => (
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
