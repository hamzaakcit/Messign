import { useContext, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Ban, Check, CheckCircle2, Clock, GitBranch, PanelTop, Send, Users, Zap, BarChart3 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLocale } from '../../../i18n/LocaleContext';
import { LinkResolverContext } from '../../../navigation/linkResolver';
import type { PublicRouteId } from '../../../release/registry';
import { useHref } from '../experience/parts';
import { DemoFrame } from '../product/DemoParts';
import { PageClose } from '../product/ProductPage';
import { sharedCopy } from '../product/sharedCopy';
import { MessageView, type Lang } from './MessageView';
import { playOwner, readSector, sectorArt, sectors, withSector, type PlayId, type PlayOwner, type Sector } from './sectors';
import { solutionCopy } from './solutionCopy';
import type { Play, SolutionCopy, StepKind } from './solutionTypes';
import '../product/journeyDemo.css';
import './solutionPages.css';

const stepIcons = {
  start: Zap, audience: Users, wait: Clock, check: GitBranch, send: Send, show: PanelTop, limit: Ban, result: BarChart3, end: CheckCircle2,
} satisfies Record<StepKind, unknown>;
const ownerRoute: Record<PlayOwner, PublicRouteId> = { journey: 'journeys', campaign: 'email', popup: 'onSiteMarketing', push: 'webPush' };

export function useSolutionCopy(): { t: SolutionCopy; lang: Lang } {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  return { t: solutionCopy[lang], lang };
}

/** Changes the industry in the address, so that it survives a reload, a shared link and a change of language. */
export function useSector(): [Sector, (next: Sector) => void] {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return [readSector(search), (next) => navigate(withSector(pathname, next), { replace: true })];
}

/** An automation as one industry would run it: a shared one takes that industry's timing, product and words. */
export function playFor(t: SolutionCopy, id: PlayId, sector: Sector): Play {
  if (id in t.own) return t.own[id as keyof SolutionCopy['own']];
  const { by, ...play } = t.plays[id as keyof SolutionCopy['plays']];
  const { wait = '', then = '', message } = by[sector];
  const fill = (text: string) => text.replace('{wait}', wait).replace('{then}', then).replace('{product}', t.sectors[sector].product);
  return { ...play, steps: play.steps.map(([kind, text]) => [kind, fill(text)] as const), message };
}

/** The compact industry switch: the picture is the brand, the words are the industry. */
function Tile({ t, sector }: { t: SolutionCopy; sector: Sector }) {
  return <><img src={sectorArt(sector).square} alt="" decoding="async" />{t.sectors[sector].name}</>;
}
export function SectorSwitch({ sector, onSector }: { sector: Sector; onSector: (next: Sector) => void }) {
  const { t } = useSolutionCopy();
  return <div className="gc-sl-switch" role="group" aria-label={t.industryLabel}>
    {sectors.map((id) => <button key={id} type="button" aria-pressed={id === sector} onClick={() => onSector(id)}><Tile t={t} sector={id} /></button>)}
  </div>;
}
/** The same switch where each industry is a page of its own. */
export function SectorLinks({ sector }: { sector: Sector }) {
  const { t } = useSolutionCopy();
  const href = useHref();
  return <nav className="gc-sl-switch" aria-label={t.industryLabel}>
    {sectors.map((id) => {
      const target = href(id);
      return target && <Link key={id} to={target} aria-current={id === sector ? 'page' : undefined}><Tile t={t} sector={id} /></Link>;
    })}
  </nav>;
}

export function SolutionHero({ kicker, headline, lede, back, visual, children }: {
  kicker: string; headline: string; lede: string; back?: boolean; visual: ReactNode; children: ReactNode;
}) {
  const { t } = useSolutionCopy();
  const locale = useLocale();
  const contact = useContext(LinkResolverContext)('contact', locale);
  const overview = useHref()('solutions');
  return <header className="gc-pp-hero gc-sl-hero" data-block="hero">
    <div className="gc-container gc-pp-hero-grid">
      <div>
        {back && overview && <Link className="gc-link gc-sl-back" to={overview}><ArrowLeft size={16} aria-hidden />{t.back}</Link>}
        <p className="gc-kicker"><span className="gc-tick" />{kicker}</p>
        <h1>{headline}</h1>
        <p className="gc-pp-lede">{lede}</p>
        {children}
        {back && <div className="gc-actions gc-pp-actions">
          <Link className="gc-primary" to="#playbook">{t.see}<ArrowRight size={18} aria-hidden /></Link>
          {contact && <Link className="gc-secondary" to={contact}>{t.access}</Link>}
        </div>}
        <p className="gc-pp-notice">{t.notice}</p>
      </div>
      {visual}
    </div>
  </header>;
}

/** Three or four automations, one at a time: its steps, what it needs, and the message it leads to. */
export function Playbook({ title, text, plays, sector, children }: {
  title: string; text: string; plays: readonly PlayId[]; sector: Sector; children?: ReactNode;
}) {
  const { t, lang } = useSolutionCopy();
  const href = useHref();
  const [open, setOpen] = useState<PlayId>(plays[0]!);
  const play = playFor(t, open, sector);
  const owner = playOwner[open];
  const product = href(ownerRoute[owner]);
  const following = plays[plays.indexOf(open) + 1];
  const names = Object.fromEntries(plays.map((id) => [id, playFor(t, id, sector).name])) as Record<PlayId, string>;

  return <section id="playbook" className="gc-pp-section" data-block="playbook" aria-labelledby="gc-sl-playbook">
    <div className="gc-container">
      <div className="gc-pp-heading"><h2 id="gc-sl-playbook">{title}</h2><p>{text}</p></div>
      <DemoFrame prefix="gc-sl-play" steps={plays} step={open} onStep={setOpen} label={t.playbookSteps} names={names}
        owner="engage" ownerText={t.owners[owner]} next={following ? t.next.replace('{name}', names[following]) : t.again}>
        <div className="gc-demo-split gc-sl-play">
          <div className="gc-demo-controls">
            <h3>{play.title}</h3>
            <p className="gc-demo-hint">{play.text}</p>
            <div className="gc-demo-screen gc-sl-steps">
              <ol className="gc-jr-steps">{play.steps.map(([kind, line], index) => {
                const Icon = stepIcons[kind];
                return <li key={index}><Icon size={18} aria-hidden /><small>{t.kinds[kind]}</small><span>{line}</span></li>;
              })}</ol>
            </div>
            <div className="gc-sl-needs">
              <h4>{t.needs}</h4>
              <ul className="gc-pp-checks">{play.needs.map((item) => <li key={item}><Check size={15} aria-hidden />{item}</li>)}</ul>
            </div>
            {product && <Link className="gc-link" to={product}>{t.explore[owner]}<ArrowRight size={16} aria-hidden /></Link>}
          </div>
          <MessageView t={t} lang={lang} sector={sector} message={play.message} />
        </div>
      </DemoFrame>
      {children}
    </div>
  </section>;
}

/** Links to pages about the same thing. One that this build does not have is left out. */
export function SeeAlso({ links }: { links: ReadonlyArray<{ to: string | null; label: string }> }) {
  const { t } = useSolutionCopy();
  const offered = links.filter((link) => link.to);
  if (!offered.length) return null;
  return <nav className="gc-sl-also" aria-label={t.seeAlso}>
    <p aria-hidden="true">{t.seeAlso}</p>
    {offered.map(({ to, label }) => <Link key={to} className="gc-link" to={to!}>{label}<ArrowRight size={16} aria-hidden /></Link>)}
  </nav>;
}

export function SolutionClose({ close, to }: { close: { title: string; text: string; experience: string }; to: string | null }) {
  const { lang } = useSolutionCopy();
  const { access, signIn } = sharedCopy[lang].close;
  return <section className="gc-pp-section gc-sl-close" data-block="close"><div className="gc-container">
    <PageClose close={{ ...close, access, signIn }} to={to} />
  </div></section>;
}
