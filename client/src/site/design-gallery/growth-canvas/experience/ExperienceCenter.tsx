import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLocale } from '../../../i18n/LocaleContext';
import { EmailCard } from '../product/EmailDemo';
import { PopupWindow } from '../product/OnSiteDemo';
import { onSiteCopy } from '../product/onSiteCopy';
import { firstPopup } from '../product/onSiteExample';
import { brandCopy } from './brandCopy';
import { brandAnchor } from './BrandForm';
import { experienceCopy, type ExperienceCopy } from './experienceCopy';
import { Art, ExperiencePage, formatIcons, FrameArt, useHref } from './parts';
import { artSource, formatRoute, formats, readSample, sampleArt, sampleIds, withSample, type Format, type SampleId } from './samples';

const gallery = [
  { sample: 'ritual', format: 'email' }, { sample: 'night', format: 'social-post' }, { sample: 'runner', format: 'image' },
  { sample: 'night', format: 'pop-up' }, { sample: 'ritual', format: 'video' }, { sample: 'runner', format: 'email' },
] as const satisfies ReadonlyArray<{ sample: SampleId; format: Format }>;

/** Changes the idea in the address, so that it survives a reload, a shared link and a change of language. */
export function useSample(): [SampleId, (next: SampleId) => void] {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return [readSample(search), (next) => navigate(withSample(pathname, next), { replace: true })];
}

/** A finished piece, drawn small from the same parts its format page uses. Decorative: its card says what it is. */
function Piece({ t, sample, format, lang }: { t: ExperienceCopy; sample: SampleId; format: typeof gallery[number]['format']; lang: 'en' | 'tr' }) {
  const words = t.samples[sample];
  const { brand, site, code, frames } = sampleArt[sample];
  switch (format) {
    case 'email':
      return <EmailCard brand={brand} image={artSource(sampleArt[sample].wide)} alt="" headline={words.headline} body={words.body} button={words.button} footer={t.work.unsubscribe} />;
    case 'pop-up':
      return <PopupWindow t={onSiteCopy[lang].demo} draft={{ ...firstPopup, parts: ['coupon'], headline: words.headline }} image={artSource(sampleArt[sample].square)}
        site={site} body={words.body} button={words.button} code={code} />;
    case 'video':
      return <div className="gc-xp-strip">{frames.map((frame) => <FrameArt key={frame.art} frame={frame} alt="" />)}</div>;
    case 'image':
      return <Art sample={sample} shape="wide" alt="" />;
    case 'social-post':
      return <Art sample={sample} shape="square" alt=""><p>{words.headline}</p></Art>;
  }
}

/** The Experience Center: an idea, six formats to open it in, finished pieces, and the longer simulations. */
export function ExperienceCenter() {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  const t = experienceCopy[lang];
  const href = useHref();
  const [sample, setSample] = useSample();
  const { hub } = t;

  useEffect(() => {
    document.title = hub.title;
  }, [hub.title]);

  const open = (format: Format, idea: SampleId) => {
    const target = href(formatRoute[format]);
    return target && withSample(target, idea);
  };

  const ownBrand = open('email', sample);

  return <ExperiencePage t={t} kicker={`${t.center} · ${hub.motto}`} headline={hub.headline} lede={hub.lede} notice={t.notice} back={null}>
    <section className="gc-xp-start" data-block="start" aria-label={hub.ideaLabel}>
      <div className="gc-container">
        <div className="gc-xp-composer">
          <div className="gc-xp-ideas">
            <h2 id="gc-xp-ideas">{hub.ideaLabel}</h2>
            <div role="group" aria-labelledby="gc-xp-ideas">
              {sampleIds.map((id) => <button key={id} type="button" aria-pressed={id === sample} onClick={() => setSample(id)}>
                <img src={artSource(sampleArt[id].square)} alt="" decoding="async" />
                <span><b>{t.samples[id].name}</b><small>{t.samples[id].sector}</small></span>
              </button>)}
            </div>
          </div>
          <div className="gc-xp-open">
            <p className="gc-demo-label">{hub.briefLabel}</p>
            <p className="gc-xp-brief" role="status">{t.samples[sample].brief}</p>
            <h2 id="gc-xp-formats">{hub.formatLabel}</h2>
            <ul aria-labelledby="gc-xp-formats">
              {formats.map((format) => {
                const target = open(format, sample);
                const Icon = formatIcons[format];
                return target && <li key={format}><Link to={target}><Icon size={20} aria-hidden />{t.formats[format]}</Link></li>;
              })}
            </ul>
            {ownBrand && <Link className="gc-link gc-xp-on" to={`${ownBrand}#${brandAnchor}`}>{brandCopy[lang].start}<ArrowRight size={16} aria-hidden /></Link>}
          </div>
        </div>
      </div>
    </section>

    <section className="gc-pp-section" data-block="gallery" aria-labelledby="gc-xp-gallery">
      <div className="gc-container">
        <div className="gc-pp-heading"><h2 id="gc-xp-gallery">{hub.galleryTitle}</h2><p>{hub.galleryText}</p></div>
        <ul className="gc-xp-gallery">
          {gallery.map(({ sample: idea, format }) => {
            const target = open(format, idea);
            const name = `${t.formats[format]}: ${t.samples[idea].name}`;
            return target && <li key={`${idea}-${format}`} className="gc-pp-card" data-idea={idea}>
              <div className="gc-xp-piece" data-format={format} aria-hidden="true"><Piece t={t} sample={idea} format={format} lang={lang} /></div>
              <h3>{t.samples[idea].name}</h3>
              <p>{t.formats[format]} · <span lang="en">{sampleArt[idea].brand}</span></p>
              <Link className="gc-link" to={target} aria-label={`${hub.remix}. ${name}`}>{hub.remix}<ArrowRight size={16} aria-hidden /></Link>
            </li>;
          })}
        </ul>
      </div>
    </section>

    <section className="gc-pp-section" data-block="demos" aria-labelledby="gc-xp-demos">
      <div className="gc-container">
        <div className="gc-pp-heading"><h2 id="gc-xp-demos">{hub.demosTitle}</h2><p>{hub.demosText}</p></div>
        <ul className="gc-pp-related">
          {t.demos.map((demo) => {
            const target = href(demo.route, demo.anchor);
            return target && <li key={demo.route} className="gc-pp-card">
              <h3>{demo.title}</h3><p>{demo.text}</p>
              <Link className="gc-link" to={target}>{demo.link}<ArrowRight size={16} aria-hidden /></Link>
            </li>;
          })}
        </ul>
      </div>
    </section>
  </ExperiencePage>;
}
