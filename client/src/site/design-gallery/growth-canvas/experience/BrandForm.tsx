import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown, ImagePlus, Palette, RotateCcw, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { colourKeys, hasOwnBrand, inkOn, isLight, logoProblem, logoTypes, noBrand, readColour, sampleColours, siteOf, tones, type Brand, type ColourKey, type Logo, type LogoProblem } from './brand';
import type { BrandCopy } from './brandCopy';
import { sampleArt, type SampleId } from './samples';
import './brandForm.css';

export const brandAnchor = 'your-brand';

export const LogoImage = ({ logo, alt }: { logo: Logo; alt: string }) =>
  <img className="gc-xb-logo" data-light={logo.light} src={logo.url} alt={alt} />;

/** Opens a picture in the page. Null when it is not one. */
async function openLogo(url: string): Promise<{ light: boolean } | null> {
  const image = new Image();
  const opens = await new Promise<boolean>((done) => {
    image.onload = () => done(true);
    image.onerror = () => done(false);
    image.src = url;
  });
  if (!opens) return null;
  try {
    const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
    const brush = canvas.getContext('2d')!;
    brush.drawImage(image, 0, 0, 32, 32);
    return { light: isLight(brush.getImageData(0, 0, 32, 32).data) };
  } catch {
    // Some browsers do not let a page look at a drawn SVG. Most logos are dark, so it is treated as one.
    return { light: false };
  }
}

/** What the samples need to know about the brand on show: the visitor's where they gave one, else the sample's own. */
export function lookOf(brand: Brand, sample: SampleId, unnamed: string) {
  const own = brand.name.trim();
  // The sample's name does not belong next to the visitor's logo.
  const name = own || (brand.logo ? unnamed : sampleArt[sample].brand);
  const [main, second] = [readColour(brand.main), readColour(brand.second)];
  /** The logo, or the visitor's name. Null while the sample's own name is on show. */
  const mark: ReactNode = brand.logo ? <LogoImage logo={brand.logo} alt={name} /> : own || null;
  return {
    name, mark,
    logo: brand.logo,
    nameLang: own || brand.logo ? undefined : 'en',
    site: own || brand.logo ? siteOf(own) : sampleArt[sample].site,
    /** Goes on the element around the samples; brandForm.css colours them from it. */
    paint: {
      'data-main': main !== null, 'data-second': second !== null,
      style: {
        ...(main && { '--xb-main': main, '--xb-main-ink': inkOn(main) }),
        ...(second && { '--xb-second': second, '--xb-second-ink': inkOn(second) }),
      } as CSSProperties,
    },
  };
}
export type Look = ReturnType<typeof lookOf>;

function Colour({ t, id, value, fallback, onChange }: { t: BrandCopy; id: ColourKey; value: string; fallback: string; onChange: (value: string) => void }) {
  const wrong = value.trim() !== '' && readColour(value) === null;
  const hint = `gc-xb-${id}-hint`;
  return <div className="gc-xb-colour">
    <label className="gc-demo-label" htmlFor={`gc-xb-${id}`}>{t.colours[id]}</label>
    <div>
      <input id={`gc-xb-${id}`} type="color" value={readColour(value) ?? fallback} onChange={(event) => onChange(event.target.value)} aria-describedby={hint} />
      <input type="text" value={value} maxLength={9} autoComplete="off" spellCheck={false} placeholder="#1747CC" dir="ltr"
        aria-label={t.code.replace('{colour}', t.colours[id])} aria-invalid={wrong} aria-describedby={hint} onChange={(event) => onChange(event.target.value)} />
    </div>
    <p id={hint} data-wrong={wrong}>{wrong ? t.codeProblem : t.colourHints[id]}</p>
  </div>;
}

/**
 * The visitor's own name, colours, tone and logo on the prepared samples. It runs in the page alone: the logo is shown
 * straight from the visitor's file and is never uploaded or stored.
 */
export function BrandForm({ t, brand, onBrand, sample, button, ownWords }: {
  t: BrandCopy; brand: Brand; onBrand: (brand: Brand) => void; sample: SampleId;
  /** The label of the sample's button. */
  button: string;
  /** The visitor rewrote this idea, so a tone does not touch it. */
  ownWords: boolean;
}) {
  const { hash } = useLocation();
  const asked = hash === `#${brandAnchor}`;
  const [open, setOpen] = useState(asked);
  const [problem, setProblem] = useState<LogoProblem | null>(null);
  const [cleared, setCleared] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const look = lookOf(brand, sample, t.unnamed);

  useEffect(() => { if (asked) setOpen(true); }, [asked]);

  const change = (patch: Partial<Brand>) => {
    onBrand({ ...brand, ...patch });
    setCleared(false);
  };
  const take = async (file: File | undefined) => {
    if (!file) return;
    const wrong = logoProblem(file);
    if (wrong) { setProblem(wrong); return; }
    const url = URL.createObjectURL(file);
    // A file can carry the right name and still not be a picture.
    const opened = await openLogo(url);
    if (!opened) { URL.revokeObjectURL(url); setProblem('broken'); return; }
    setProblem(null);
    latest.current({ logo: { url, file: file.name, ...opened } });
  };
  // Opening a file takes a moment, in which the visitor may have typed on.
  const latest = useRef(change);
  latest.current = change;

  return <section className="gc-xb" id={brandAnchor} aria-label={t.open} data-open={open}>
    <button type="button" className="gc-xb-toggle" aria-expanded={open} aria-controls="gc-xb-form" onClick={() => setOpen(!open)}>
      <Palette size={18} aria-hidden /><b>{t.open}</b>
      <span>{t.showing.replace('{brand}', hasOwnBrand(brand) ? brand.name.trim() || t.yours : sampleArt[sample].brand)}</span>
      <ChevronDown size={18} aria-hidden />
    </button>
    <div id="gc-xb-form" className="gc-xb-form" hidden={!open}>
      <p className="gc-demo-hint gc-xb-text">{t.text}</p>
      <div className="gc-xb-fields">
        <label className="gc-demo-field gc-xb-name">{t.name}<input value={brand.name} maxLength={30} autoComplete="off" placeholder={sampleArt[sample].brand} onChange={(event) => change({ name: event.target.value })} /></label>
        {colourKeys.map((id) => <Colour key={id} t={t} id={id} value={brand[id]} fallback={sampleColours[sample][id]} onChange={(value) => change({ [id]: value })} />)}
        <div className="gc-xb-tone">
          <p className="gc-demo-label" id="gc-xb-tone">{t.tone}</p>
          <div className="gc-demo-choices" role="group" aria-labelledby="gc-xb-tone">
            {tones.map((tone) => <button key={tone} type="button" aria-pressed={brand.tone === tone} onClick={() => change({ tone })}>{t.tones[tone]}</button>)}
          </div>
          <p role="status">{ownWords ? t.toneKept : t.toneHint}</p>
        </div>
        <div className="gc-xb-file">
          <p className="gc-demo-label" id="gc-xb-logo">{t.logo}</p>
          <div role="group" aria-labelledby="gc-xb-logo" className="gc-demo-choices">
            <button type="button" ref={chooser} aria-describedby="gc-xb-logo-hint" onClick={() => picker.current?.click()}><ImagePlus size={16} aria-hidden />{brand.logo ? t.replace : t.choose}</button>
            {brand.logo && <button type="button" onClick={() => { change({ logo: null }); setProblem(null); chooser.current?.focus(); }}><X size={16} aria-hidden />{t.remove}</button>}
          </div>
          <input ref={picker} type="file" hidden accept={logoTypes.join(',')} data-testid="logo-file"
            onChange={(event) => { void take(event.target.files?.[0]); event.target.value = ''; }} />
          <p id="gc-xb-logo-hint" role="status" data-wrong={problem !== null}>{problem ? t.problems[problem] : brand.logo?.file ?? t.logoHint}</p>
        </div>
        {/* On a phone the samples are further down, so the form shows its own effect as well. */}
        <div className="gc-xb-sample" role="img" aria-label={t.preview} {...look.paint}>
          <p className="gc-mail-brand" lang={look.nameLang}>{look.mark ?? look.name}</p>
          <span className="gc-mail-button">{button}</span>
        </div>
      </div>
      <div className="gc-xb-end">
        <button type="button" className="gc-xp-reset" onClick={() => { onBrand(noBrand); setProblem(null); setCleared(true); }}><RotateCcw size={15} aria-hidden />{t.clear}</button>
        <p role="status">{cleared && t.cleared}</p>
      </div>
    </div>
  </section>;
}
