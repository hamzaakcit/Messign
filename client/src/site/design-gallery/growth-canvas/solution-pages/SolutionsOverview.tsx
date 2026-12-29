import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHref } from '../experience/parts';
import { MessageView, pictureAlt } from './MessageView';
import { playFor, SectorSwitch, SolutionClose, SolutionHero, useSector, useSolutionCopy } from './SolutionParts';
import { goals, industryPlays, sectorArt, sectorExample, withSector } from './sectors';
import { useSiteMeta } from '../../../ui';

const teamPages = ['engagement', 'automation', 'enterprise'] as const;

/** The start of Solutions: one switch that changes the sample brand, its picture, its message and its automations. */
export function SolutionsOverview() {
  const { t, lang } = useSolutionCopy();
  const href = useHref();
  const [sector, setSector] = useSector();
  const { overview } = t;
  const words = t.sectors[sector];
  const art = sectorArt(sector);
  const plays = industryPlays[sector].map((id) => playFor(t, id, sector));
  const page = href(sector);
  const example = href('experienceEmail');
  useSiteMeta(`${overview.title} | Messign`, overview.lede);

  return <div className="gc-pp gc-sl">
    <SolutionHero kicker={overview.kicker} headline={overview.headline} lede={overview.lede}
      visual={<img className="gc-sl-picture" key={sector} src={art.tall} alt={pictureAlt(t, lang, art.tallAlt)} decoding="async" />}>
      <SectorSwitch sector={sector} onSector={setSector} />
      <p className="gc-sl-about" role="status">{words.about}</p>
    </SolutionHero>

    <section className="gc-pp-section" data-block="industry" aria-labelledby="gc-sl-board">
      <div className="gc-container gc-demo-split gc-sl-board">
        <div>
          <h2 id="gc-sl-board">{words.headline}</h2>
          <p className="gc-pp-lede">{words.lede}</p>
          <h3>{overview.automations}</h3>
          <ol className="gc-sl-plays">{plays.map((play) => <li key={play.name}><b>{play.name}</b><span>{play.text}</span></li>)}</ol>
          <div className="gc-actions gc-pp-actions">
            {page && <Link className="gc-primary" to={page}>{words.open}<ArrowRight size={18} aria-hidden /></Link>}
            {example && <Link className="gc-secondary" to={sectorExample(example, sector)}>{overview.example}</Link>}
          </div>
        </div>
        <MessageView key={sector} t={t} lang={lang} sector={sector} message={plays[0]!.message} />
      </div>
    </section>

    <section className="gc-pp-section" data-block="goals" aria-labelledby="gc-sl-goals">
      <div className="gc-container">
        <div className="gc-pp-heading"><h2 id="gc-sl-goals">{overview.goalsTitle}</h2><p>{overview.goalsText}</p></div>
        <ul className="gc-sl-goals">{goals.map((goal) => {
          const target = href(goal);
          return target && <li key={goal} className="gc-pp-card">
            <h3>{t.goals[goal].name}</h3>
            <p>{t.goals[goal].card}</p>
            <Link className="gc-link" to={withSector(target, sector)}>{t.goals[goal].open}<ArrowRight size={16} aria-hidden /></Link>
          </li>;
        })}</ul>
        <nav className="gc-sl-also" aria-label={overview.teamTitle}>
          <p aria-hidden="true">{overview.teamTitle}</p>
          {teamPages.map((id) => {
            const target = href(id);
            return target && <Link key={id} className="gc-link" to={target}>{overview.team[id]}<ArrowRight size={16} aria-hidden /></Link>;
          })}
        </nav>
      </div>
    </section>

    <SolutionClose close={overview.close} to={href('experience')} />
  </div>;
}
