import { useState } from 'react';
import { CalendarDays, Check, ChevronRight, Clock3, Image, Inbox, Sparkles } from 'lucide-react';
import { SectionLink, Tabs } from './controls';
import { studioViews, type GrowthCopy, type StudioView } from './copy';
import { channelArt } from './media';
import type { RefinementCopy } from './refinementCopy';
import { CampaignArt, campaignArt, type CampaignFormat } from './CampaignArt';
import { CampaignChannel, channelFormats } from './CampaignChannel';
import './lucy.css';

type StudioProps = { copy: GrowthCopy['lucy']; labels: RefinementCopy['lucy'] };
const campaignFormats: CampaignFormat[] = ['email', 'social', 'story', 'reel'];
const scheduled = [
  { day: 0, art: 'social' },
  { day: 2, art: 'story' },
  { day: 4, art: 'reel' },
] as const;

function Create({ copy, labels }: StudioProps) {
  const names = { email: copy.email, social: copy.social, story: labels.story, reel: labels.reel };
  return <div className="gc-create-view">
    <p className="gc-studio-prompt"><Sparkles size={16} aria-hidden />{copy.prompt}</p>
    <div className="gc-creative-wall" role="group" aria-label={labels.formats}>
      {campaignFormats.map((format) => <figure key={format} data-art-format={format}>
        <CampaignArt format={format} labels={labels} copy={copy} />
        <figcaption>{names[format]}</figcaption>
      </figure>)}
    </div>
    <ul className="gc-channel-strip" aria-label={labels.channelsTitle}>
      {channelFormats.map((format) => <li key={format}><CampaignChannel format={format} copy={copy} labels={labels} /></li>)}
    </ul>
  </div>;
}

export function Publish({ labels }: StudioProps) {
  const [selected, setSelected] = useState(0);
  const [queue, setQueue] = useState(false);
  const current = scheduled[selected]!;
  return <div className="gc-studio-workspace gc-publish-view">
    <div className="gc-workspace-header"><CalendarDays size={19} aria-hidden /><div><b>{labels.calendar}</b><small>{labels.month}</small></div>
      <div className="gc-view-switch" role="group" aria-label={labels.calendar}>
        {labels.calendarTabs.map((name, i) => <button key={name} type="button" aria-pressed={queue === Boolean(i)} onClick={() => setQueue(Boolean(i))}>{name}</button>)}
      </div>
    </div>
    <div className="gc-publish-body">
      {queue ? <ol className="gc-publish-queue">{scheduled.map((entry, i) => <li key={entry.art}>
        <button type="button" aria-pressed={i === selected} onClick={() => setSelected(i)}>
          <img src={campaignArt[entry.art]} alt="" width="32" height="35" loading="lazy" />
          <span><b>{labels.items[i]}</b><small>{labels.dayNames[entry.day]} {labels.dates[entry.day]}</small></span><ChevronRight size={15} aria-hidden />
        </button>
      </li>)}</ol> : <>
        <div className="gc-week-headers">{labels.dayNames.map((day, i) => <span key={day}><small>{day}</small><b>{labels.dates[i]}</b></span>)}</div>
        <div className="gc-week-drafts" role="group" aria-label={labels.select}>
          {scheduled.map((entry, i) => <button type="button" style={{ gridColumn: `${entry.day + 1} / span 2` }}
            key={entry.art} aria-pressed={selected === i} onClick={() => setSelected(i)}>
            <img src={channelArt.instagram} alt="" width="15" height="15" /><b>{labels.items[i]}</b>
          </button>)}
        </div>
      </>}
      <div className="gc-publish-detail" aria-live="polite">
        <img src={campaignArt[current.art]} alt="" width="52" height="54" loading="lazy" />
        <div><small>{labels.selected}</small><b>{labels.items[selected]}</b><span>{labels.statuses[selected]}</span></div>
        <span>{labels.approved}</span>
      </div>
    </div>
  </div>;
}

export function Messages({ labels }: StudioProps) {
  const [selected, setSelected] = useState(0);
  const [reviewed, setReviewed] = useState<number[]>([]);
  const complete = reviewed.includes(selected);
  return <div className="gc-studio-workspace gc-inbox-view">
    <div className="gc-workspace-header"><Inbox size={19} aria-hidden /><div><b>{labels.inbox}</b><small>{labels.inboxNote}</small></div></div>
    <div className="gc-inbox-layout">
      <div className="gc-inbox-pickers" role="group" aria-label={labels.inbox}>
        {labels.conversations.map((name, i) => <button key={name} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}>
          <img src={channelArt.instagram} alt="" width="20" height="20" /><b>{name}</b><ChevronRight size={14} aria-hidden />
        </button>)}
      </div>
      <div className="gc-inbox-thread">
        <div><small>{labels.conversations[selected]}</small><p>{labels.messages[selected]}</p></div>
        <div><small><Sparkles size={14} aria-hidden />{complete ? labels.reviewed : labels.review}</small><p>{labels.replies[selected]}</p></div>
        <button type="button" aria-pressed={complete} onClick={() => setReviewed((old) => complete ? old.filter((i) => i !== selected) : [...old, selected])}>
          <Check size={15} aria-hidden />{complete ? labels.reviewed : labels.review}
        </button>
      </div>
    </div>
  </div>;
}

export function Analyze({ labels }: StudioProps) {
  const [tags, setTags] = useState(false);
  return <div className="gc-studio-workspace gc-analyze-view">
    <div className="gc-workspace-header"><Image size={19} aria-hidden /><div><b>{labels.insights}</b><small>{labels.insightNote}</small></div></div>
    <div className="gc-insights-layout">
      <div className="gc-view-switch" role="group" aria-label={labels.insights}>
        <button type="button" aria-pressed={!tags} onClick={() => setTags(false)}>{labels.time}</button>
        <button type="button" aria-pressed={tags} onClick={() => setTags(true)}>{labels.hashtags}</button>
      </div>
      <ul aria-live="polite">{(tags ? labels.tags : labels.timing).map((item, i) =>
        <li key={item}><strong>{item}</strong>{tags ? <small>{labels.tagTypes[i]}</small> : <Clock3 size={15} aria-hidden />}</li>)}</ul>
      <p>{tags ? labels.footnote : <>{labels.timingText} {labels.footnote}</>}</p>
    </div>
  </div>;
}

const studioPanels = { create: Create, publish: Publish, inbox: Messages, analyze: Analyze };

export function Lucy({ copy, labels }: { copy: GrowthCopy; labels: RefinementCopy['lucy'] }) {
  const [view, setView] = useState<StudioView>('create');
  const t = copy.lucy;
  const [visited, setVisited] = useState<StudioView[]>(['create']);
  function selectView(next: StudioView) {
    setView(next);
    setVisited((previous) => previous.includes(next) ? previous : [...previous, next]);
  }
  return <section id="lucy" className="gc-lucy gc-section" data-block="lucy" aria-labelledby="gc-lucy-title">
    <div className="gc-container">
      <header className="gc-lucy-heading">
        <div><p className="gc-kicker"><span className="gc-tick" />{t.label}</p><h2 id="gc-lucy-title">{t.title}</h2></div>
        <div><p>{t.description}</p><SectionLink route="lucy">{t.link}</SectionLink></div>
      </header>
      <div className="gc-studio">
        <div className="gc-studio-bar"><span>{labels.work}</span><small>{copy.demo}</small></div>
        <Tabs items={studioViews} selected={view} onSelect={selectView} label={t.workspace} prefix="gc-studio">{(id) => t.views[id]}</Tabs>
        <div role="tabpanel" id="gc-studio-panel" aria-labelledby={`gc-studio-${view}`} data-view={view}>
          {visited.map((id) => {
            const Panel = studioPanels[id];
            return <div className="gc-studio-mode" key={id} hidden={id !== view}><Panel copy={t} labels={labels} /></div>;
          })}
        </div>
      </div>
    </div>
  </section>;
}
