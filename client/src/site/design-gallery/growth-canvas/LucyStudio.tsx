import { useContext, useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../i18n/LocaleContext';
import { LinkResolverContext } from '../../navigation/linkResolver';
import { CampaignArt, campaignArt } from './CampaignArt';
import { CampaignChannel } from './CampaignChannel';
import { Tabs } from './controls';
import { growthCopy, type GrowthCopy } from './copy';
import { Analyze, Messages, Publish } from './Lucy';
import { lucyFormats, lucyStages, lucyStudioCopy, type LucyFormat, type LucyStage, type LucyStudioCopy } from './lucyStudioCopy';
import { refinementCopy, type RefinementCopy } from './refinementCopy';
import './lucyStudio.css';

const storyboard = ['email', 'story', 'reel'] as const;

function Preview({ format, copy, labels }: { format: LucyFormat; copy: GrowthCopy['lucy']; labels: RefinementCopy }) {
  switch (format) {
    case 'email':
    case 'social':
    case 'story':
    case 'reel':
      return <CampaignArt format={format} copy={copy} labels={labels.lucy} />;
    case 'video':
      return <ol className="gc-ls-storyboard">{storyboard.map((art, index) => <li key={art}>
        <img src={campaignArt[art]} alt="" loading="lazy" />
        <span>{`0${index + 1} · ${labels.experience.story[index]}`}</span>
      </li>)}</ol>;
    case 'image':
      return <img className="gc-ls-image" src={campaignArt.email} alt={labels.experience.imageAlt} width="960" height="720" loading="lazy" />;
    default:
      return <CampaignChannel format={format} copy={copy} labels={labels.lucy} />;
  }
}

function Formats({ page, copy, labels }: { page: LucyStudioCopy; copy: GrowthCopy['lucy']; labels: RefinementCopy }) {
  const [format, setFormat] = useState<LucyFormat>('email');
  const current = page.create.formats[format];
  return <div className="gc-ls-formats">
    <Tabs items={lucyFormats} selected={format} onSelect={setFormat} label={page.create.formatsLabel} prefix="gc-ls-format">
      {(id) => page.create.formats[id].name}
    </Tabs>
    <div className="gc-ls-stage" role="tabpanel" id="gc-ls-format-panel" aria-labelledby={`gc-ls-format-${format}`} data-format={format}>
      <div className="gc-ls-preview" key={format}><Preview format={format} copy={copy} labels={labels} /></div>
      <p className="gc-ls-note">{current.note}</p>
    </div>
  </div>;
}

function Stage({ id, page, children }: { id: LucyStage; page: LucyStudioCopy; children: React.ReactNode }) {
  const t = page[id];
  return <section id={id} className="gc-ls-section" data-stage={id} aria-labelledby={`gc-ls-${id}-title`}>
    <div className="gc-container gc-ls-split">
      <header>
        <p className="gc-kicker"><span className="gc-tick" />{page.stages[id]}</p>
        <h2 id={`gc-ls-${id}-title`}>{t.title}</h2>
        <p>{t.text}</p>
        <p className="gc-ls-tag">{page.example}</p>
      </header>
      <div className="gc-ls-body">{children}</div>
    </div>
  </section>;
}

/** The public Lucy Studio page: one prepared campaign through Create, Publish, Engage and Analyze. */
export function LucyStudio() {
  const locale = useLocale();
  const resolve = useContext(LinkResolverContext);
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const page = lucyStudioCopy[lang];
  const labels = refinementCopy[lang];
  const copy = growthCopy[lang].lucy;
  const engage = resolve('engage', locale);
  const experience = resolve('experience', locale);
  const contact = resolve('contact', locale);

  useEffect(() => {
    document.title = page.title;
  }, [page.title]);

  const panel = { copy, labels: labels.lucy };

  return <div className="gc-ls">
    <header className="gc-ls-hero">
      <div className="gc-container gc-ls-hero-grid">
        <div>
          <p className="gc-kicker"><span className="gc-tick" />{copy.label}</p>
          <h1>{page.headline}</h1>
          <p className="gc-ls-lede">{page.lede}</p>
          <p className="gc-ls-notice">{page.notice}</p>
          <nav aria-label={page.stagesLabel}>
            <ul className="gc-ls-stages">{lucyStages.map((id) => <li key={id}><Link to={`#${id}`}>{page.stages[id]}</Link></li>)}</ul>
          </nav>
        </div>
        <div className="gc-ls-collage" aria-hidden="true">
          {(['social', 'story', 'reel'] as const).map((format) => <CampaignArt key={format} format={format} copy={copy} labels={labels.lucy} />)}
        </div>
      </div>
    </header>

    <Stage id="create" page={page}>
      <div id="campaign-brief" className="gc-ls-brief">
        <h3>{page.create.briefTitle}</h3>
        <p>{copy.prompt}</p>
        <dl>{page.create.fields.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      </div>
      <Formats page={page} copy={copy} labels={labels} />
    </Stage>

    <Stage id="publish" page={page}>
      <Publish {...panel} />
      <div id="creative-review" className="gc-ls-checks">
        <h3>{page.publish.checkTitle}</h3>
        <ul>{page.publish.checks.map((check) => <li key={check}><Check size={16} aria-hidden />{check}</li>)}</ul>
      </div>
    </Stage>

    <Stage id="engage" page={page}><Messages {...panel} /></Stage>
    <Stage id="analyze" page={page}><Analyze {...panel} /></Stage>

    <section className="gc-ls-section gc-ls-close" aria-labelledby="gc-ls-close-title">
      <div className="gc-container">
        <h2 id="gc-ls-close-title">{page.close.title}</h2>
        <p>{page.close.text}</p>
        <div className="gc-actions">
          {experience && <Link className="gc-primary" to={experience}>{page.close.experience}<ArrowRight size={18} aria-hidden /></Link>}
          {engage && <Link className="gc-secondary" to={engage}>{page.close.engage}<ArrowRight size={18} aria-hidden /></Link>}
          {contact && <Link className="gc-link" to={contact}>{page.close.contact}</Link>}
          <Link className="gc-link" to="/login">{page.close.signIn}</Link>
        </div>
      </div>
    </section>
  </div>;
}
