import { CheckCircle2, Mail, ShoppingBag } from 'lucide-react';
import { useHref } from '../experience/parts';
import { HeroPath, HeroStop } from '../product/DemoParts';
import { MessageView, pictureAlt, type Lang } from './MessageView';
import { playFor, Playbook, SectorSwitch, SeeAlso, SolutionClose, SolutionHero, useSector, useSolutionCopy } from './SolutionParts';
import { goalJourney, playsOf, sectorArt, sectorIdea, type Goal, type Sector } from './sectors';
import type { SolutionCopy } from './solutionTypes';
import { useSiteMeta } from '../../../ui';

const stopIcons = [ShoppingBag, Mail, CheckCircle2];
/** The store before and after the message. */
const scenes = { cartRecovery: ['cart', 'ordered'], retention: ['ordered', 'again'] } as const satisfies Record<Goal, readonly [keyof SolutionCopy['scenes'], keyof SolutionCopy['scenes']]>;

/** The sample store at one moment of the story. A drawing: the product and one line about the order. */
function StoreScene({ t, lang, sector, scene }: { t: SolutionCopy; lang: Lang; sector: Sector; scene: keyof SolutionCopy['scenes'] }) {
  const art = sectorArt(sector);
  return <div className="gc-demo-screen gc-sl-store" data-idea={sectorIdea[sector]}>
    <p className="gc-wa-url" lang="en" dir="ltr">{art.site}</p>
    <img src={art.wide} alt={pictureAlt(t, lang, art.wideAlt)} loading="lazy" decoding="async" />
    <p><b>{t.sectors[sector].product}</b><span>{t.scenes[scene]}</span></p>
  </div>;
}

/** One goal, told with the brand of the chosen industry. */
export function GoalPage({ goal }: { goal: Goal }) {
  const { t, lang } = useSolutionCopy();
  const href = useHref();
  const [sector, setSector] = useSector();
  const words = t.goals[goal];
  const plays = playsOf(goal);
  const machine = href('journeyTimeMachine');
  const [before, after] = scenes[goal];
  useSiteMeta(`${words.title} | Messign`, words.lede);

  const pictures = [
    <StoreScene t={t} lang={lang} sector={sector} scene={before} />,
    <MessageView t={t} lang={lang} sector={sector} message={playFor(t, plays[0]!, sector).message} />,
    <StoreScene t={t} lang={lang} sector={sector} scene={after} />,
  ];

  return <div className="gc-pp gc-sl">
    <SolutionHero back kicker={words.name} headline={words.headline} lede={words.lede}
      visual={<HeroPath label={words.pathLabel} stops={words.path.map(({ label, text }, index) => {
        const Icon = stopIcons[index]!;
        return <HeroStop icon={<Icon size={20} aria-hidden />} label={label}>{text}</HeroStop>;
      })} />}>
      <SectorSwitch sector={sector} onSector={setSector} />
      <p className="gc-sl-about" role="status">{t.sectors[sector].about}</p>
    </SolutionHero>

    <section className="gc-pp-section" data-block="showcase" aria-labelledby="gc-sl-showcase">
      <div className="gc-container">
        <div className="gc-pp-heading"><h2 id="gc-sl-showcase">{words.story.title}</h2><p>{words.story.text}</p></div>
        <ol className="gc-sl-moments">{words.story.moments.map((moment, index) => <li key={moment.title} className="gc-pp-card">
          <h3><span aria-hidden="true">{index + 1}</span>{moment.title}</h3>
          <p>{moment.text}</p>
          {pictures[index]}
        </li>)}</ol>
      </div>
    </section>

    <Playbook {...words.playbook} plays={plays} sector={sector}>
      <SeeAlso links={[{ to: href(sector), label: t.sectors[sector].name }]} />
    </Playbook>

    <SolutionClose close={words.close} to={machine && goalJourney(machine, goal)} />
  </div>;
}
