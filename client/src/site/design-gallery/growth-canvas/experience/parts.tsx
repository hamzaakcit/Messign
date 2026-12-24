import { useContext, useEffect, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Clapperboard, GitBranch, Image, Mail, PanelTop, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../../i18n/LocaleContext';
import { LinkResolverContext } from '../../../navigation/linkResolver';
import type { PublicRouteId } from '../../../release/registry';
import { PageClose } from '../product/ProductPage';
import type { ExperienceCopy, Fact } from './experienceCopy';
import { artFor, artSource, sampleArt, type Format, type Frame, type SampleId, type Shape } from './samples';
import './experienceCenter.css';

export const formatIcons = { email: Mail, image: Image, video: Clapperboard, 'social-post': Share2, 'pop-up': PanelTop, journey: GitBranch } satisfies Record<Format, unknown>;

/** Addresses in the page's language, or null when this build has no such page. */
export function useHref() {
  const locale = useLocale();
  const resolve = useContext(LinkResolverContext);
  return (route: PublicRouteId, anchor?: string) => resolve(route, locale, anchor);
}

/** The browser tab's title while a page is open. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** The frame of the pages under the Experience Center: the way back, what the page is for, its work and its end. */
export function ExperiencePage({ t, kicker, headline, lede, notice, back, close, children }: {
  t: ExperienceCopy; kicker: string; headline: string; lede: string; notice: string; back: string | null;
  close?: string; children: ReactNode;
}) {
  return <div className="gc-pp gc-xp">
    <header className="gc-xp-head" data-block="hero" data-compact={back !== null}>
      <div className="gc-container">
        {back && <Link className="gc-link gc-xp-back" to={back}><ArrowLeft size={16} aria-hidden />{t.work.back}</Link>}
        <p className="gc-kicker"><span className="gc-tick" />{kicker}</p>
        <h1>{headline}</h1>
        <p className="gc-pp-lede">{lede}</p>
        <p className="gc-pp-notice">{notice}</p>
      </div>
    </header>
    {children}
    <section className="gc-pp-section" data-block="close"><div className="gc-container">
      <PageClose close={{ ...t.close, ...(close && { experience: close }) }} />
    </div></section>
  </div>;
}

export function FactCard({ fact }: { fact: Fact }) {
  const href = useHref();
  const target = fact.link && href(fact.link.route);
  return <section className="gc-pp-card gc-xp-fact" aria-labelledby="gc-xp-fact">
    <h2 id="gc-xp-fact">{fact.title}</h2>
    <ul className="gc-pp-checks">{fact.items.map((item) => <li key={item}><Check size={15} aria-hidden />{item}</li>)}</ul>
    {fact.note && <p>{fact.note}</p>}
    {target && <Link className="gc-link" to={target}>{fact.link!.label}<ArrowRight size={16} aria-hidden /></Link>}
  </section>;
}

/** A prepared picture in one of the four shapes, with live text over it if any. */
export function Art({ sample, shape, alt, children }: { sample: SampleId; shape: Shape; alt: string; children?: ReactNode }) {
  return <div className="gc-xp-art" data-shape={shape} data-whole={Boolean(sampleArt[sample].whole && shape !== 'wide')}>
    <img src={artSource(artFor(sample, shape))} alt={alt} decoding="async" />
    {children}
  </div>;
}

export function FrameArt({ frame, alt }: { frame: Frame; alt: string }) {
  return <span className="gc-xp-frame">
    <img src={artSource(frame.art)} alt={alt} decoding="async" style={{ objectPosition: frame.at, ...(frame.zoom && { transform: `scale(${frame.zoom})`, transformOrigin: frame.at }) }} />
  </span>;
}
