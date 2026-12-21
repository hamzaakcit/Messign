import { useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Clapperboard, GitBranch, Image, Mail, PanelTop, Pencil, RotateCcw, Share2, X } from 'lucide-react';
import { SectionLink, Tabs } from './controls';
import { tools, type GrowthCopy, type Tool } from './copy';
import type { RefinementCopy } from './refinementCopy';
import { CampaignArt, campaignArt } from './CampaignArt';
import { ArtworkImage } from './ArtworkImage';
import { JourneyPath } from './Engage';
import { channelArt } from './media';
import './experience.css';

const icons = { email: Mail, image: Image, social: Share2, video: Clapperboard, popup: PanelTop, journey: GitBranch };
const storyboard = ['email', 'story', 'reel'] as const;
type ExampleProps = { copy: GrowthCopy; labels: RefinementCopy };

function Example({ format, copy, labels }: ExampleProps & { format: Tool }) {
  const [draft, setDraft] = useState({
    subject: labels.lucy.emailTitle, headline: labels.lucy.emailTitle, body: labels.lucy.claim,
  });
  const [offerTitle, setOfferTitle] = useState(labels.experience.popupTitle);
  const [inbox, setInbox] = useState(false);
  const [frame, setFrame] = useState(0);
  const [treatment, setTreatment] = useState(0);
  const [offer, setOffer] = useState(true);
  const offerAction = useRef<HTMLButtonElement>(null);
  const t = labels.experience;

  switch (format) {
    case 'email':
      return <div className="gc-example-work gc-editable-example">
        <div className="gc-example-email" data-inbox={inbox}>
          <div className="gc-example-envelope"><div><small>{t.emailSubject}</small><strong>{draft.subject}</strong></div>
            <div className="gc-view-switch" role="group" aria-label={copy.experience.tools.email}>
              {t.views.map((label, i) => <button key={label} type="button" aria-pressed={inbox === Boolean(i)} onClick={() => setInbox(Boolean(i))}>{label}</button>)}
            </div>
          </div>
          <CampaignArt format="email" labels={labels.lucy} copy={copy.lucy} emailDraft={draft} />
        </div>
        <details className="gc-editor">
          <summary><Pencil size={15} aria-hidden />{t.editEmail}<ChevronDown size={16} aria-hidden /></summary>
          <div className="gc-example-edit">
            <label>{t.emailSubject}<textarea value={draft.subject} maxLength={58} rows={2} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></label>
            <label>{t.headline}<textarea value={draft.headline} maxLength={48} rows={2} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} /></label>
            <label>{t.body}<textarea value={draft.body} maxLength={120} rows={3} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
          </div>
        </details>
      </div>;
    case 'image':
      return <div className="gc-example-work">
        <div className="gc-example-edit">
          <h3>{t.treatment}</h3>
          <div className="gc-treatment" role="group" aria-label={t.treatment}>
            {t.treatments.map((name, i) => <button key={name} type="button" aria-pressed={treatment === i} onClick={() => setTreatment(i)}>{name}</button>)}
          </div>
        </div>
        <figure className="gc-example-image" key={treatment}>
          <ArtworkImage src={campaignArt[storyboard[treatment]!]} alt={t.treatmentAlt[treatment]} width="960" height="720" />
        </figure>
      </div>;
    case 'social':
      return <div className="gc-example-social">
        <div><img src={channelArt.instagram} width="20" height="20" alt="" /><b>{copy.lucy.brand}</b><small>{copy.lucy.social}</small></div>
        <CampaignArt format="social" labels={labels.lucy} copy={copy.lucy} />
        <p><b>{copy.lucy.brand}</b> {copy.lucy.socialLine}</p>
      </div>;
    case 'video':
      return <figure className="gc-example-video">
        <ArtworkImage key={frame} src={campaignArt[storyboard[frame]!]} alt={t.story[frame]} width="478" height="850" />
        <figcaption><b>{t.storyboard}</b>
          <ol>{t.story.map((name, i) => <li key={name}><button type="button" aria-pressed={frame === i} onClick={() => setFrame(i)}>
            <span>{String(i + 1).padStart(2,'0')}</span>{name}<ArrowRight size={15} aria-hidden />
          </button></li>)}</ol>
        </figcaption>
      </figure>;
    case 'popup':
      return <div className="gc-example-work gc-editable-example">
        <div className="gc-example-popup" data-open={offer}>
          <ArtworkImage src={campaignArt.social} width="640" height="640" alt={t.socialAlt} />
          <div className="gc-sample-offer">
            {offer && <button className="gc-close-offer" type="button" aria-label={t.dismiss} onClick={() => {
              setOffer(false);
              offerAction.current?.focus({ preventScroll: true });
            }}><X size={17} aria-hidden /></button>}
            <small hidden={!offer}>{copy.lucy.brand}</small><strong hidden={!offer}>{offerTitle}</strong>
            <button ref={offerAction} type="button" onClick={() => setOffer((open) => !open)}>
              {offer ? t.add : t.show}<ArrowRight size={15} aria-hidden />
            </button>
          </div>
        </div>
        <details className="gc-editor">
          <summary><Pencil size={15} aria-hidden />{t.editOffer}<ChevronDown size={16} aria-hidden /></summary>
          <div className="gc-example-edit">
            <label>{t.headline}<textarea value={offerTitle} maxLength={64} rows={2} onChange={(event) => {
              setOfferTitle(event.target.value);
              setOffer(true);
            }} /></label>
          </div>
        </details>
      </div>;
    case 'journey':
      return <div className="gc-example-journey"><JourneyPath labels={labels.engage} copy={copy} title={copy.engage.journey} /></div>;
  }
}

export function Experience({ copy, labels }: ExampleProps) {
  const [format, setFormat] = useState<Tool>('email');
  const [started, setStarted] = useState<Partial<Record<Tool, number>>>({ email: 0 });
  const [resetCount, setResetCount] = useState(0);
  function selectFormat(next: Tool) {
    setStarted((current) => current[next] === undefined ? { ...current, [next]: 0 } : current);
    setFormat(next);
  }

  const t = copy.experience;
  return <section id="experience" className="gc-experience gc-section" data-block="experience" aria-labelledby="gc-experience-title">
    <div className="gc-container">
      <header className="gc-experience-heading">
        <p className="gc-kicker"><span className="gc-tick" />{t.label}</p>
        <h2 id="gc-experience-title">{t.title}</h2><p>{labels.experience.intro}</p>
      </header>
      <div className="gc-example-lab">
        <Tabs items={tools} selected={format} onSelect={selectFormat} label={labels.experience.label}
          prefix="gc-example" panelId={(tool) => `gc-example-panel-${tool}`}>
          {(tool) => { const Icon = icons[tool]; return <><Icon size={17} aria-hidden />{t.tools[tool]}</>; }}
        </Tabs>
        {tools.map((tool) => <div key={tool} role="tabpanel" id={`gc-example-panel-${tool}`}
          aria-labelledby={`gc-example-${tool}`} data-format={tool} hidden={tool !== format}>
          {started[tool] !== undefined && <Example key={started[tool]} format={tool} copy={copy} labels={labels} />}
        </div>)}
        <div className="gc-example-footer">
          <small>{labels.experience.label}</small>
          <button type="button" className="gc-example-reset" hidden={format === 'social'} onClick={() => {
            setStarted((current) => ({ ...current, [format]: (current[format] ?? 0) + 1 }));
            setResetCount((count) => count + 1);
          }}><RotateCcw size={14} aria-hidden />{labels.experience.reset}</button>
          <SectionLink route="experience">{t.link}</SectionLink>
        </div>
        <div className="sr-only" role="status">{resetCount > 0 && <span key={resetCount}>{labels.experience.restored}</span>}</div>
      </div>
    </div>
  </section>;
}
