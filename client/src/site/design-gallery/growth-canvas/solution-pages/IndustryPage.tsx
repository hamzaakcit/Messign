import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicRouteId } from '../../../release/registry';
import { experienceCopy } from '../experience/experienceCopy';
import { Art, useHref } from '../experience/parts';
import { artFor, withSample } from '../experience/samples';
import { EmailCard } from '../product/EmailDemo';
import { PopupWindow } from '../product/OnSiteDemo';
import { onSiteCopy } from '../product/onSiteCopy';
import { pictureAlt } from './MessageView';
import { Playbook, SectorLinks, SeeAlso, SolutionClose, SolutionHero, useSolutionCopy } from './SolutionParts';
import { goals, industryPlays, sectorArt, sectorExample, sectorIdea, withSector, type Sector } from './sectors';
import { useSiteMeta } from '../../../ui';

/** One industry: its sample brand, one campaign in three places, its playbook and the example to change. */
export function IndustryPage({ sector }: { sector: Sector }) {
  const { t, lang } = useSolutionCopy();
  const href = useHref();
  const words = t.sectors[sector];
  const art = sectorArt(sector);
  const idea = sectorIdea[sector];
  const campaign = experienceCopy[lang].samples[idea];
  const example = href('experienceEmail');
  useSiteMeta(`${words.title} | Messign`, words.lede);

  const pieces: Record<keyof typeof t.pieces, { route: PublicRouteId; picture: ReactNode }> = {
    email: {
      route: 'experienceEmail',
      picture: <EmailCard brand={art.brand} image={art.wide} alt={pictureAlt(t, lang, art.wideAlt)} headline={campaign.headline} body={campaign.body}
        button={campaign.button} footer={experienceCopy[lang].work.unsubscribe} />,
    },
    story: {
      route: 'experienceSocial',
      picture: <Art sample={idea} shape="story" alt={pictureAlt(t, lang, artFor(idea, 'story'))}><p>{campaign.headline}</p></Art>,
    },
    popup: {
      route: 'experiencePopup',
      picture: <PopupWindow t={onSiteCopy[lang].demo} draft={{ format: 'modal', parts: ['image'], headline: campaign.headline }} image={art.square}
        site={art.site} body={campaign.body} button={campaign.button} code={art.code} />,
    },
  };

  return <div className="gc-pp gc-sl">
    <SolutionHero back kicker={words.name} headline={words.headline} lede={words.lede}
      visual={<figure className="gc-sl-figure">
        <img className="gc-sl-picture" src={art.tall} alt={pictureAlt(t, lang, art.tallAlt)} decoding="async" />
        <figcaption>{words.about}</figcaption>
      </figure>}>
      <SectorLinks sector={sector} />
    </SolutionHero>

    <section className="gc-pp-section" data-block="showcase" aria-labelledby="gc-sl-showcase">
      <div className="gc-container">
        <div className="gc-pp-heading"><h2 id="gc-sl-showcase">{words.showcase.title}</h2><p>{words.showcase.text}</p></div>
        <ul className="gc-sl-pieces" data-idea={idea}>
          {(Object.keys(pieces) as Array<keyof typeof pieces>).map((id) => {
            const target = href(pieces[id].route);
            return <li key={id} className="gc-pp-card">
              <div className="gc-sl-piece" data-piece={id}>{pieces[id].picture}</div>
              <p className="gc-pp-owner">{t.pieces[id].owner}</p>
              <h3>{t.pieces[id].name}</h3>
              {target && <Link className="gc-link" to={withSample(target, idea)}>{t.pieces[id].change}<ArrowRight size={16} aria-hidden /></Link>}
            </li>;
          })}
        </ul>
      </div>
    </section>

    <Playbook key={sector} {...words.playbook} plays={industryPlays[sector]} sector={sector}>
      <SeeAlso links={goals.map((goal) => {
        const target = href(goal);
        return { to: target && withSector(target, sector), label: t.goals[goal].name };
      })} />
    </Playbook>

    <SolutionClose close={words.close} to={example && sectorExample(example, sector)} />
  </div>;
}
