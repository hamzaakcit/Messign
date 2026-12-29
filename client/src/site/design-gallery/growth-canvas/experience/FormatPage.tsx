import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../../i18n/LocaleContext';
import { EmailCard, EmailToolbar } from '../product/EmailDemo';
import { emailCopy } from '../product/emailCopy';
import { JourneyBuilder } from '../product/JourneyDemo';
import { journeyCopy } from '../product/journeyCopy';
import { firstPlan } from '../product/journeyExample';
import { PopupEditor } from '../product/OnSiteDemo';
import { onSiteCopy } from '../product/onSiteCopy';
import { firstPopup, type PopupDraft } from '../product/onSiteExample';
import { hasOwnBrand, noBrand, type Brand } from './brand';
import { brandCopy } from './brandCopy';
import { BrandForm, LogoImage, lookOf, type Look } from './BrandForm';
import { useSample } from './ExperienceCenter';
import { experienceCopy, type ExperienceCopy } from './experienceCopy';
import { Art, ExperiencePage, FactCard, formatIcons, FrameArt, useHref } from './parts';
import { artFor, artSource, formatRoute, formats, placements, sampleArt, sampleIds, shapes, withJourney, withSample, type Format, type Placement, type SampleId, type Shape } from './samples';
import { useSiteMeta } from '../../../ui';

type Words = { subject: string; headline: string; body: string };
/** Everything a visitor can change. It belongs to the open page and is gone with it. */
const first = {
  /** The visitor's words for each idea they have edited. */
  words: {} as Partial<Record<SampleId, Words>>,
  mobile: false,
  shape: 'wide' as Shape,
  overlay: true,
  placement: 'post' as Placement,
  popup: firstPopup as Omit<PopupDraft, 'headline'>,
  plan: firstPlan,
};
type Work = typeof first;
const frameTime = 1600;

type PanelProps = {
  t: ExperienceCopy; lang: 'en' | 'tr'; sample: SampleId; work: Work; set: (patch: Partial<Work>) => void;
  words: Words; write: (patch: Partial<Words>) => void;
  look: Look;
  /** The label of the idea's button, in the chosen tone. */
  button: string;
  /** The idea choice, which every panel but the journey starts with, and the reset that ends each one. */
  ideas: ReactNode; reset: ReactNode;
  /** Goes up with every reset. */
  round: number;
};

function Field({ label, value, max, onChange, rows }: { label: string; value: string; max: number; onChange: (value: string) => void; rows?: number }) {
  return <label className="gc-demo-field">{label}{rows
    ? <textarea value={value} rows={rows} maxLength={max} onChange={(event) => onChange(event.target.value)} />
    : <input value={value} maxLength={max} autoComplete="off" onChange={(event) => onChange(event.target.value)} />}</label>;
}

function Choices<T extends string>({ id, label, items, selected, names, onSelect }: {
  id: string; label: string; items: readonly T[]; selected: T; names: Record<T, string>; onSelect: (item: T) => void;
}) {
  return <>
    <p className="gc-demo-label" id={id}>{label}</p>
    <div className="gc-demo-choices" role="group" aria-labelledby={id}>
      {items.map((item) => <button key={item} type="button" aria-pressed={item === selected} onClick={() => onSelect(item)}>{names[item]}</button>)}
    </div>
  </>;
}

const Split = ({ controls, children }: { controls: ReactNode; children: ReactNode }) =>
  <div className="gc-demo-split"><div className="gc-demo-controls">{controls}</div>{children}</div>;

function EmailPanel({ t, lang, sample, work, set, words, write, look, button, ideas, reset }: PanelProps) {
  const { wide } = sampleArt[sample];
  return <Split controls={<>
    {ideas}
    <Field label={t.work.subject} value={words.subject} max={70} onChange={(subject) => write({ subject })} />
    <Field label={t.work.headline} value={words.headline} max={60} onChange={(headline) => write({ headline })} />
    <Field label={t.work.body} value={words.body} max={180} rows={3} onChange={(body) => write({ body })} />
    {reset}
  </>}>
    <div className="gc-demo-screen">
      <EmailToolbar t={emailCopy[lang].demo.write} badge={<span>{t.work.draft}</span>} mobile={work.mobile} onMobile={(mobile) => set({ mobile })} />
      <p className="gc-demo-label">{t.work.inbox}</p>
      <div className="gc-mail-inbox"><b lang={look.nameLang}>{look.name}</b><small>{t.work.now}</small><strong>{words.subject}</strong></div>
      <EmailCard brand={look.name} mark={look.mark} image={artSource(wide)} alt={t.art[wide]} headline={words.headline} body={words.body}
        button={button} footer={t.work.unsubscribe} mobile={work.mobile} />
    </div>
  </Split>;
}

function ImagePanel({ t, sample, work, set, words, write, look, ideas, reset }: PanelProps) {
  return <Split controls={<>
    {ideas}
    <Choices id="gc-xp-shape" label={t.work.shapeLabel} items={shapes} selected={work.shape} names={t.work.shapes} onSelect={(shape) => set({ shape })} />
    <label className="gc-demo-check"><input type="checkbox" checked={work.overlay} onChange={(event) => set({ overlay: event.target.checked })} />{t.work.showWords}</label>
    {work.overlay && <Field label={t.work.headline} value={words.headline} max={60} onChange={(headline) => write({ headline })} />}
    {reset}
  </>}>
    <div className="gc-demo-screen gc-xp-stage">
      <Art key={work.shape} sample={sample} shape={work.shape} alt={t.art[artFor(sample, work.shape)]}>
        {look.mark && <span className="gc-xp-mark">{look.mark}</span>}
        {work.overlay && words.headline.trim() && <p>{words.headline}</p>}
      </Art>
    </div>
  </Split>;
}

function VideoPanel({ t, sample, words, write, look, button, ideas, reset, round }: PanelProps) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { frames } = sampleArt[sample];

  // Another idea, or a reset, starts from the first frame.
  useEffect(() => {
    setFrame(0);
    setPlaying(false);
  }, [sample, round]);

  // Plays only after a press, once through, and stops on the last frame.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (frame === 2) setPlaying(false);
      else setFrame(frame + 1);
    }, frameTime);
    return () => window.clearTimeout(timer);
  }, [playing, frame]);

  const toggle = () => {
    if (!playing && frame === 2) setFrame(0);
    setPlaying(!playing);
  };
  // The opening line, the text in the middle, and the call to action over the last frame.
  const lines = [words.headline, words.body, button];

  return <Split controls={<>
    {ideas}
    <Field label={t.work.headline} value={words.headline} max={60} onChange={(headline) => write({ headline })} />
    <Field label={t.work.body} value={words.body} max={180} rows={2} onChange={(body) => write({ body })} />
    {reset}
  </>}>
    <div className="gc-demo-screen gc-xp-film">
      <p className="gc-jr-head"><b>{t.work.storyboard}</b><span>{t.work.frameOf.replace('{n}', String(frame + 1))}</span></p>
      <div className="gc-xp-now" key={frame}>
        <FrameArt frame={frames[frame]!} alt={t.art[frames[frame]!.art]} />
        {look.mark && <span className="gc-xp-mark">{look.mark}</span>}
        {lines[frame]!.trim() && <p>{lines[frame]}</p>}
      </div>
      <button type="button" className="gc-xp-play" onClick={toggle}>{playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}{playing ? t.work.pause : t.work.play}</button>
      <div className="gc-xp-frames" role="group" aria-label={t.work.frameLabel}>
        {frames.map((item, index) => <button key={index} type="button" aria-pressed={index === frame} onClick={() => { setPlaying(false); setFrame(index); }}>
          <FrameArt frame={item} alt="" />{`${index + 1} · ${t.work.frames[index]}`}
        </button>)}
      </div>
    </div>
  </Split>;
}

function SocialPanel({ t, sample, work, set, words, write, look, ideas, reset }: PanelProps) {
  const post = work.placement === 'post';
  const shape = post ? 'square' : 'story';
  return <Split controls={<>
    {ideas}
    <Choices id="gc-xp-placement" label={t.work.placementLabel} items={placements} selected={work.placement} names={t.work.placements} onSelect={(placement) => set({ placement })} />
    <Field label={t.work.headline} value={words.headline} max={60} onChange={(headline) => write({ headline })} />
    <Field label={t.work.caption} value={words.body} max={180} rows={3} onChange={(body) => write({ body })} />
    {reset}
  </>}>
    <div className="gc-demo-screen gc-xp-stage">
      <div className="gc-xp-post" data-placement={work.placement}>
        <p className="gc-xp-account">{look.logo ? <LogoImage logo={look.logo} alt="" /> : <i aria-hidden="true">{[...look.name][0]}</i>}<b lang={look.nameLang}>{look.name}</b><span>{t.work.placements[work.placement]}</span></p>
        <Art key={work.placement} sample={sample} shape={shape} alt={t.art[artFor(sample, shape)]}>{words.headline.trim() && <p>{words.headline}</p>}</Art>
        {words.body.trim() && <p className="gc-xp-caption"><b lang={look.nameLang}>{look.name}</b> {words.body}</p>}
      </div>
    </div>
  </Split>;
}

function PopupPanel({ t, lang, sample, work, set, words, write, look, button, ideas, reset }: PanelProps) {
  const { code, square } = sampleArt[sample];
  const demo = onSiteCopy[lang].demo;
  return <PopupEditor t={demo} draft={{ ...work.popup, headline: words.headline }}
    onChange={({ headline, ...popup }) => { set({ popup }); if (headline !== words.headline) write({ headline }); }}
    image={artSource(square)} site={look.site} mark={look.mark} code={code} name={t.samples[sample].name} body={words.body} button={button}
    before={ideas} after={<><Field label={t.work.body} value={words.body} max={180} rows={2} onChange={(body) => write({ body })} />{reset}</>} />;
}

function JourneyPanel({ t, lang, work, set, reset }: PanelProps) {
  const machine = useHref()('journeyTimeMachine');
  return <JourneyBuilder t={journeyCopy[lang].demo} plan={work.plan} onPlan={(plan) => set({ plan })} before={<></>}
    after={<>
      {machine && <Link className="gc-link gc-xp-on" to={withJourney(machine, work.plan)}>{t.work.toMachine}<ArrowRight size={16} aria-hidden /></Link>}
      {reset}
    </>} />;
}

const panels: Record<Format, (props: PanelProps) => JSX.Element> = {
  email: EmailPanel, image: ImagePanel, video: VideoPanel, 'social-post': SocialPanel, 'pop-up': PopupPanel, journey: JourneyPanel,
};

/**
 * One idea in one format, ready to change. The six addresses share this component, so a visitor's words follow them from
 * one format to the next. Everything is local state: nothing is requested, generated, stored or sent.
 */
export function FormatPage({ format }: { format: Format }) {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  const [brand, setBrand] = useState(noBrand);

  // The logo is read from the visitor's own file. Let go of it when it is replaced, removed or left behind.
  const logo = brand.logo?.url;
  useEffect(() => {
    if (logo) return () => URL.revokeObjectURL(logo);
  }, [logo]);

  // The words are in one language, so another language starts from its own samples.
  return <FormatWork key={lang} format={format} lang={lang} brand={brand} onBrand={setBrand} />;
}

function FormatWork({ format, lang, brand, onBrand }: { format: Format; lang: 'en' | 'tr'; brand: Brand; onBrand: (brand: Brand) => void }) {
  const t = experienceCopy[lang];
  const b = brandCopy[lang];
  const href = useHref();
  const [sample, setSample] = useSample();
  const [work, setWork] = useState<Work>(first);
  const [round, setRound] = useState(0);
  const [wasReset, setWasReset] = useState(false);
  const page = t.pages[format];
  const Panel = panels[format];

  useSiteMeta(`${page.title} | Messign`, page.lede);
  useEffect(() => {
    setWasReset(false);
  }, [page.title]);

  /** The idea's own text, in the chosen tone. */
  const prepared = brand.tone === 'idea' ? t.samples[sample] : b.voices[sample][brand.tone];
  const words = work.words[sample] ?? prepared;
  const look = lookOf(brand, sample, b.unnamed);
  const branded = format !== 'journey';
  const set = (patch: Partial<Work>) => {
    setWork((now) => ({ ...now, ...patch }));
    setWasReset(false);
  };
  const write = (patch: Partial<Words>) => {
    setWork((now) => {
      const { subject, headline, body } = now.words[sample] ?? prepared;
      return { ...now, words: { ...now.words, [sample]: { subject, headline, body, ...patch } } };
    });
    setWasReset(false);
  };
  const reset = () => {
    setWork(first);
    setRound(round + 1);
    setWasReset(true);
  };
  const emptyHeadline = !words.headline.trim() && format !== 'journey' && !(format === 'image' && !work.overlay);

  const home = href('experience');
  return <ExperiencePage t={t} kicker={`${t.center} · ${t.formats[format]}`} headline={page.headline} lede={page.lede} notice={t.notice}
    back={home && withSample(home, sample)}>
    <section className="gc-pp-section gc-xp-work" data-block="work" aria-label={t.formats[format]}>
      <div className="gc-container gc-demo">
        <nav aria-label={t.work.formatsLabel}>
          <ul className="gc-xp-formats">
            {formats.map((id) => {
              const target = href(formatRoute[id]);
              const Icon = formatIcons[id];
              return target && <li key={id}><Link to={withSample(target, sample)} aria-current={id === format ? 'page' : undefined}><Icon size={17} aria-hidden />{t.formats[id]}</Link></li>;
            })}
          </ul>
        </nav>
        {branded && <BrandForm t={b} brand={brand} onBrand={(next) => { onBrand(next); setWasReset(false); }} sample={sample} button={prepared.button} ownWords={work.words[sample] !== undefined} />}
        <div className="gc-demo-stage" data-format={format} data-idea={sample} {...look.paint}>
          <p className="gc-demo-owner" data-owner={page.owner.startsWith('Lucy') ? 'lucy' : 'engage'}>{t.work.tag} · {page.owner}</p>
          <Panel t={t} round={round} lang={lang} sample={sample} work={work} set={set} words={words} write={write} look={look} button={prepared.button}
            ideas={<Choices id="gc-xp-idea" label={t.work.ideaLabel} items={sampleIds} selected={sample} onSelect={(next) => { setSample(next); setWasReset(false); }}
              names={{ ritual: t.samples.ritual.name, night: t.samples.night.name, runner: t.samples.runner.name, knit: t.samples.knit.name }} />}
            reset={<button type="button" className="gc-xp-reset" onClick={reset}><RotateCcw size={15} aria-hidden />{t.work.reset}</button>} />
          <p className="gc-xp-status" role="status">{wasReset ? (branded && (hasOwnBrand(brand) || brand.tone !== 'idea') ? b.wasReset : t.work.wasReset) : emptyHeadline ? t.work.empty : format !== 'journey' && t.work.carries}</p>
        </div>
        <FactCard fact={page.fact} />
      </div>
    </section>
  </ExperiencePage>;
}
