import { useState } from 'react';
import { Bell, Check, Lock } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { campaignArt } from '../CampaignArt';
import { DemoFrame, Results } from './DemoParts';
import { pushSteps, type PushDemoCopy, type PushStep } from './pushCopy';
import { pushOutcome, pushQueued } from './pushExample';
import './pushDemo.css';

type Permission = 'idle' | 'asking' | 'allowed' | 'blocked';

/** A browser notification, drawn in HTML. `action` is its button. */
export function Notification({ t, title, body, action, image = campaignArt.email, initial = 'A' }: {
  t: Pick<PushDemoCopy, 'site'>; title: string; body: string; action: React.ReactNode; image?: string; initial?: string;
}) {
  return <div className="gc-push-note">
    <span className="gc-push-icon" aria-hidden="true">{initial}</span>
    <p><b>{title}</b><span>{body}</span><small lang="en" dir="ltr">{t.site}</small></p>
    <img src={image} alt="" width="960" height="720" loading="lazy" decoding="async" />
    {action}
  </div>;
}

/**
 * One notification from permission to click, in three steps. The permission question is a drawing: the browser's
 * Notification and push APIs are never touched, and nothing is requested or sent.
 */
export function PushDemo({ t }: { t: PushDemoCopy }) {
  const locale = useLocale();
  const [step, setStep] = useState<PushStep>('ask');
  const [permission, setPermission] = useState<Permission>('idle');
  const [title, setTitle] = useState(t.compose.titleText);
  const [body, setBody] = useState(t.compose.bodyText);
  const [audience, setAudience] = useState(0);
  const [time, setTime] = useState(0);
  const [opened, setOpened] = useState(false);

  const number = (value: number) => new Intl.NumberFormat(locale.tag).format(value);
  const { ask, compose, results } = t;

  /* The pressed button leaves the screen, so focus moves to what took its place. */
  const answer = (next: Permission, focus: string) => {
    setPermission(next);
    requestAnimationFrame(() => document.getElementById(focus)?.focus());
  };

  const rows = [
    { id: 'accepted', label: results.accepted, value: pushOutcome.accepted },
    { id: 'clicked', label: results.clicked, value: pushOutcome.clicked },
    { id: 'failed', label: results.failed, value: pushOutcome.failed },
  ];

  return <DemoFrame prefix="gc-push-step" steps={pushSteps} step={step} onStep={setStep} label={t.stepsLabel} names={t.steps}
    owner="engage" ownerText={t.owners[step]} next={t.next[step]}>
    {step === 'ask' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{ask.title}</h3>
        <p className="gc-demo-hint">{ask.text}</p>
        <div className="gc-demo-choices">
          <button type="button" disabled={permission === 'idle'} onClick={() => answer('idle', 'gc-push-subscribe')}>{ask.reset}</button>
        </div>
      </div>
      <div className="gc-push-window" role="group" aria-label={ask.screenLabel}>
        <p className="gc-push-url"><Lock size={12} aria-hidden /><span lang="en" dir="ltr">{t.page}</span></p>
        <div className="gc-push-page">
          <img src={campaignArt.email} alt={t.imageAlt} width="960" height="720" decoding="async" />
          <p><b lang="en">{t.brand}</b><span>{t.product}</span></p>
          {(permission === 'idle' || permission === 'asking')
            ? <button type="button" id="gc-push-subscribe" className="gc-push-buy" disabled={permission === 'asking'} onClick={() => answer('asking', 'gc-push-allow')}><Bell size={15} aria-hidden />{ask.button}</button>
            : <p className="gc-push-status" id="gc-push-status" tabIndex={-1} role="status" data-state={permission}>{permission === 'allowed' && <Check size={15} aria-hidden />}{permission === 'allowed' ? ask.allowed : ask.blocked}</p>}
        </div>
        {permission === 'asking' && <div className="gc-push-prompt" role="group" aria-labelledby="gc-push-question">
          <small>{ask.simulated}</small>
          <p id="gc-push-question">{ask.question}</p>
          <div>
            <button type="button" onClick={() => answer('blocked', 'gc-push-status')}>{ask.block}</button>
            <button type="button" id="gc-push-allow" onClick={() => answer('allowed', 'gc-push-status')}>{ask.allow}</button>
          </div>
        </div>}
      </div>
    </div>}

    {step === 'compose' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{compose.title}</h3>
        <label className="gc-demo-field">{compose.titleLabel}<input value={title} maxLength={60} autoComplete="off" onChange={(event) => setTitle(event.target.value)} /></label>
        <label className="gc-demo-field">{compose.bodyLabel}<input value={body} maxLength={120} autoComplete="off" onChange={(event) => setBody(event.target.value)} /></label>
        <p className="gc-demo-label" id="gc-push-audience">{compose.audienceLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-push-audience">
          {compose.audiences.map((label, index) => <button key={label} type="button" aria-pressed={audience === index} onClick={() => setAudience(index)}>{label}</button>)}
        </div>
        <p className="gc-demo-label" id="gc-push-when">{compose.whenLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-push-when">
          {compose.times.map((label, index) => <button key={label} type="button" aria-pressed={time === index} onClick={() => setTime(index)}>{label}</button>)}
        </div>
      </div>
      <div className="gc-demo-screen gc-push-desktop">
        <p className="gc-demo-label">{compose.previewLabel}</p>
        {title.trim()
          ? <Notification t={t} title={title} body={body} action={<button type="button" className="gc-push-action" onClick={() => setOpened(true)}>{compose.button}</button>} />
          : <p className="gc-push-empty">{compose.empty}</p>}
        <p className="gc-push-opened" role="status">{opened && title.trim() ? compose.opened.replace('{page}', t.page) : compose.hint}</p>
        <p className="gc-push-summary">{compose.summary.replace('{audience}', compose.audiences[audience]!).replace('{when}', compose.times[time]!)}</p>
      </div>
    </div>}

    {step === 'results' && <Results title={results.title} sample={results.sample} total={results.total.replace('{count}', number(pushQueued))}
      max={pushQueued} rows={rows} footnote={results.footnote} />}
  </DemoFrame>;
}
