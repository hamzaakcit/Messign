import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Braces, Check, ChevronDown, ChevronRight, CircleDot, GitBranch, Layers3, MousePointer2, Send, ShoppingBag, UserRound } from 'lucide-react';
import { SectionLink, Tabs } from './controls';
import type { GrowthCopy } from './copy';
import type { RefinementCopy } from './refinementCopy';
import { channelArt, runner } from './media';
import { OPERATIONS } from '../../developers/examples';
import './engage.css';

const campaignChannels = ['email', 'sms', 'whatsapp', 'push'] as const;
const profileViews = ['profile', 'segment', 'results'] as const;

function ChannelPreview({ channel, copy }: { channel: typeof campaignChannels[number]; copy: GrowthCopy }) {
  const s = copy.stories.recovery;
  if (channel === 'email') return <div className="gc-ch gc-ch-email" data-channel="email">
    <p className="gc-ch-subject"><small>{copy.subject}</small><strong>{s.title}</strong></p>
    <p>{s.message}</p>
    <span className="gc-ch-cta">{s.action}<ArrowRight size={13} aria-hidden /></span>
  </div>;
  if (channel === 'sms') return <div className="gc-ch gc-ch-sms" data-channel="sms">
    <span className="gc-ch-bubble">{s.compact}</span><small>{copy.now}</small>
  </div>;
  if (channel === 'whatsapp') return <div className="gc-ch gc-ch-wa" data-channel="whatsapp">
    <span className="gc-ch-bubble">{s.message}</span><span className="gc-ch-reply">{s.action}</span><small>{copy.now}</small>
  </div>;
  return <div className="gc-ch gc-ch-push" data-channel="push">
    <div className="gc-ch-note"><div className="gc-ch-head"><b>{copy.safari}</b><small>{copy.now}</small></div><strong>{s.title}</strong><p>{s.message}</p></div>
  </div>;
}

export function JourneyPath({ labels, copy, title }: {
  labels: RefinementCopy['engage']; copy: GrowthCopy; title?: string;
}) {
  const [ordered, setOrdered] = useState(false);
  return <div className="gc-path-inner">
    {title && <div className="gc-product-bar"><GitBranch size={17} aria-hidden /><b>{title}</b></div>}
    <div className="gc-path-body">
      <ol className="gc-sequence">
        <li><CircleDot size={16} aria-hidden /><div><b>{labels.cart}</b><small>{copy.engage.trigger}</small></div></li>
        <li><Activity size={16} aria-hidden /><div><b>{labels.wait}</b><small>{copy.engage.branch}</small></div></li>
      </ol>
      <div className="gc-branches" role="group" aria-label={labels.branch}>
        <button type="button" aria-pressed={!ordered} onClick={() => setOrdered(false)}>{labels.waiting}<ChevronRight size={14} aria-hidden /></button>
        <button type="button" aria-pressed={ordered} onClick={() => setOrdered(true)}>{labels.converted}<ChevronRight size={14} aria-hidden /></button>
      </div>
      <div className="gc-branch-result" role="status" data-ordered={ordered}>
        <span className="gc-swap" key={String(ordered)}>
          {ordered ? <Check size={17} aria-hidden /> : <img src={channelArt.email} alt="" width="17" height="17" />}
          <b>{ordered ? labels.stop : labels.next}</b>
        </span>
      </div>
    </div>
  </div>;
}

function Stage({ index, name }: { index: number; name: string | undefined }) {
  return <p className="gc-stage"><Send size={12} aria-hidden />{`0${index} · ${name}`}</p>;
}

export function Engage({ copy, labels, locale, apiLabels }: { copy: GrowthCopy; labels: RefinementCopy['engage']; locale: string; apiLabels: RefinementCopy['global'] }) {
  const event = OPERATIONS.find(({ id }) => id === 'event')!;
  const t = copy.engage;
  const [channel, setChannel] = useState<typeof campaignChannels[number]>('email');
  const [eventMode, setEventMode] = useState(false);
  const [sizeGuide, setSizeGuide] = useState(false);
  const [profile, setProfile] = useState<typeof profileViews[number]>('profile');
  const profileLabels = { profile: labels.profileTab, segment: labels.audienceTab, results: labels.resultsTab };
  const nf = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });

  return <section id="engage" className="gc-engage gc-section" data-block="engage" aria-labelledby="gc-engage-title">
    <div className="gc-container">
      <header className="gc-section-heading">
        <div><p className="gc-kicker"><span className="gc-tick" />{t.label}</p><h2 id="gc-engage-title">{t.title}</h2></div>
        <div><p>{t.description}</p><SectionLink route="engage">{t.link}</SectionLink></div>
      </header>
      <div className="gc-bento" role="region" aria-label={t.title} tabIndex={0}>
        <article className="gc-proof gc-connect">
          <div className="gc-proof-heading"><Stage index={1} name={t.stages[0]} /><h3>{t.connect}</h3><p>{t.connectText}</p></div>
          <div className="gc-product gc-campaign">
            <div className="gc-product-bar"><Layers3 size={16} aria-hidden /><b>{labels.plan}</b><span>{labels.draft}</span></div>
            <div className="gc-campaign-body">
              <div className="gc-campaign-channels" role="group" aria-label={t.campaign}>
                {campaignChannels.map((item) => <button type="button" key={item} aria-pressed={channel === item} onClick={() => setChannel(item)}>
                  <img src={channelArt[item]} alt="" width="19" height="19" /><span>{copy.channels[item]}</span><ChevronRight size={14} aria-hidden />
                </button>)}
              </div>
              <div className="gc-campaign-detail" aria-live="polite">
                <span className="gc-campaign-audience"><UserRound size={14} aria-hidden />{labels.audience}</span>
                <div className="gc-swap" key={channel}><ChannelPreview channel={channel} copy={copy} /></div>
                <div className="gc-review-line"><Check size={14} aria-hidden /><span>{labels.eligible}</span><span>{labels.mapping}</span></div>
              </div>
            </div>
          </div>
  <div className="gc-proof-link"><SectionLink route="email">{t.emailLink}</SectionLink></div>
        </article>
        <article className="gc-proof gc-convert">
          <div className="gc-proof-heading"><Stage index={2} name={t.stages[1]} /><h3>{t.convert}</h3><p>{t.convertText}</p></div>
          <div className="gc-product gc-web-events" data-events={eventMode}>
            <div className="gc-product-bar"><MousePointer2 size={16} aria-hidden /><b>{labels.site}</b>
              <button type="button" aria-pressed={eventMode} onClick={() => setEventMode(!eventMode)}>
                {eventMode ? labels.storefront : labels.events}<ArrowRight size={14} aria-hidden />
              </button></div>
            {eventMode ? <div className="gc-event-stream gc-swap">
              <small>{labels.source}</small>
              <ol>{[labels.visits, ...(sizeGuide ? [t.open, labels.action] : [])].map((label, i) =>
                <li key={label}><span className="gc-event-index" aria-hidden>{i + 1}</span><b>{label}</b>{i === 2 && <Check size={14} aria-hidden />}</li>)}</ol>
            </div> : <div className="gc-web-store gc-swap"><img src={runner} alt="" width="640" height="304" loading="lazy" decoding="async" />
              <div><small>{labels.storefront}</small><b>{labels.product}</b><button type="button" aria-pressed={sizeGuide} onClick={() => setSizeGuide(!sizeGuide)}>{labels.guide}</button>
                {sizeGuide && <small role="status">{labels.action} · EU 42</small>}</div></div>}
          </div>
  <div className="gc-proof-link"><Link className="gc-link" to="#experience" state={{ tool: 'popup' }}>{t.popupLink}<ArrowRight size={17} aria-hidden /></Link></div>
        </article>
        <article className="gc-proof gc-automate">
          <div className="gc-proof-heading"><Stage index={3} name={t.stages[2]} /><h3>{t.automate}</h3><p>{t.automateText}</p></div>
          <div id="workflow" className="gc-product gc-journey-proof"><JourneyPath labels={labels} copy={copy} title={t.journey} /></div>
  <div className="gc-proof-link"><SectionLink route="journeys">{t.journeyLink}</SectionLink></div>
        </article>
        <article className="gc-proof gc-know">
          <div className="gc-proof-heading"><Stage index={4} name={t.stages[3]} /><h3>{t.know}</h3><p>{t.knowText}</p></div>
          <div className="gc-product gc-intelligence">
            <div className="gc-product-bar"><UserRound size={16} aria-hidden /><b>{t.profile}</b><span>{labels.sample}</span></div>
            <Tabs items={profileViews} selected={profile} onSelect={setProfile} label={t.profile} prefix="gc-profile-view">{(id) => profileLabels[id]}</Tabs>
            <div className="gc-profile-panel" id="gc-profile-view-panel" role="tabpanel" data-view={profile} aria-labelledby={`gc-profile-view-${profile}`}>
              <div className="gc-swap" key={profile}>{profile === 'results' ? <>
                <small>{labels.window}</small>
                <ul className="gc-result-bars">
                  {[8, 6].map((converted, i) => <li key={labels.cohorts[i]}>
                    <div><strong>{labels.cohorts[i]}</strong><span>{nf.format(converted)} / {nf.format(60)} · {percent.format(converted / 60)}</span></div>
                    <meter min={0} max={60} value={converted} aria-label={`${labels.cohorts[i]} · ${labels.conversions}`} />
                  </li>)}
                </ul><p>{labels.resultNote}</p>
              </> : <>
                {profile === 'segment' ? <>
                  <strong>{labels.member}</strong>
                  <dl>{[labels.consent, labels.orders, labels.size].map((field, i) => <div key={field}>
                    <dt>{field}</dt><dd>{labels.values[i]}</dd>
                  </div>)}</dl>
                </> : <>
                  <div className="gc-profile-identity"><UserRound size={19} aria-hidden /><strong>{labels.sampleProfile}</strong></div>
                  <div className="gc-profile-recent"><ShoppingBag size={16} aria-hidden /><span>{labels.profileFields[0]}</span><b>{labels.profileValues[0]}</b></div>
                  <dl>{labels.profileFields.slice(1).map((field, i) => <div key={field}><dt>{field}</dt><dd>{labels.profileValues[i + 1]}</dd></div>)}</dl>
                </>}
              </>}</div>
            </div>
          </div>
  <div className="gc-proof-link"><SectionLink route="customerProfiles">{t.profileLink}</SectionLink></div>
        </article>
      </div>
      <p className="gc-proof-note">{copy.demo}</p>
      <details className="gc-engage-api">
        <summary><span className="gc-api-glyph"><Braces size={16} aria-hidden /></span><span><b>{apiLabels.options[1]}</b><small>{apiLabels.apiNote}</small></span><ChevronDown className="gc-api-chevron" size={18} aria-hidden /></summary>
        <div className="gc-protocol">
          <code>{event.method} {event.path}</code><p>{apiLabels.summary}</p>
        </div>
      </details>
    </div>
  </section>;
}
