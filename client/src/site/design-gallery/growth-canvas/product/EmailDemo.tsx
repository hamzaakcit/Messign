import { useState, type ReactNode } from 'react';
import { Monitor, Send, Smartphone } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { campaignArt } from '../CampaignArt';
import { DemoFrame, Gates, Results } from './DemoParts';
import { emailSteps, emailVersions, stepOwner, type EmailDemoCopy, type EmailOutcomeKey, type EmailStep, type EmailVersion } from './emailCopy';
import { emailAudience, emailOutcome } from './emailExample';
import './emailDemo.css';

const tone: Record<EmailOutcomeKey, 'ok' | 'wait' | 'stop'> = { send: 'ok', quiet: 'wait', suppressed: 'stop', capped: 'stop', missing: 'stop' };

/** An email as a customer would see it. Text is live HTML; the picture is a prepared one. */
export function EmailCard({ brand, image, alt, headline, body, button, footer, greeting = null, mobile = false, mark }: {
  brand: string; image: string; alt: string; headline: string; body: string; button: string; footer: string;
  greeting?: string | null; mobile?: boolean;
  /** Stands in place of the brand's name. */
  mark?: ReactNode;
}) {
  return <div className="gc-mail" data-width={mobile ? 'mobile' : 'desktop'}>
    <p className="gc-mail-brand" lang={mark ? undefined : 'en'}>{mark ?? brand}</p>
    <img src={image} alt={alt} width="960" height="720" loading="lazy" decoding="async" />
    <div className="gc-mail-body">
      {headline.trim() && <p className="gc-mail-headline">{headline}</p>}
      {greeting !== null && <p data-testid="mail-greeting">{greeting}</p>}
      <p>{body}</p>
      <p><span className="gc-mail-button">{button}</span></p>
      <p className="gc-mail-footer">{footer}</p>
    </div>
  </div>;
}

export function EmailPreview({ t, version, greeting, mobile }: {
  t: EmailDemoCopy; version: EmailVersion; greeting: string | null; mobile?: boolean;
}) {
  return <EmailCard brand={t.brand} image={campaignArt.email} alt={t.imageAlt} {...t.versions[version]} footer={t.unsubscribe} greeting={greeting} mobile={mobile} />;
}

/** The bar over an email draft: what it is, and the preview width. */
export function EmailToolbar({ t, badge, mobile, onMobile }: {
  t: EmailDemoCopy['write']; badge: ReactNode; mobile: boolean; onMobile: (mobile: boolean) => void;
}) {
  return <div className="gc-mail-toolbar">
    <p><b lang="en">AI Email Studio</b>{badge}</p>
    <div role="group" aria-label={t.widthLabel}>
      <button type="button" aria-pressed={!mobile} onClick={() => onMobile(false)}><Monitor size={15} aria-hidden />{t.desktop}</button>
      <button type="button" aria-pressed={mobile} onClick={() => onMobile(true)}><Smartphone size={15} aria-hidden />{t.mobile}</button>
    </div>
  </div>;
}

/** From idea to inbox in four steps. All state is local: nothing is requested, generated or sent. */
export function EmailDemo({ t }: { t: EmailDemoCopy }) {
  const locale = useLocale();
  const [step, setStep] = useState<EmailStep>('write');
  const [version, setVersion] = useState<EmailVersion>('first');
  const [subject, setSubject] = useState(t.subject);
  const [mobile, setMobile] = useState(false);
  const [name, setName] = useState(t.personalize.sampleName);
  const [useFallback, setUseFallback] = useState(true);
  const [holdout, setHoldout] = useState(true);

  const number = (value: number) => new Intl.NumberFormat(locale.tag).format(value);
  const count = (template: string, value: number) => template.replace('{count}', number(value));

  const { personalize, deliver, results, write } = t;
  const filled = name.trim() || (useFallback ? personalize.fallback : '');
  const greet = (value: string) => `${personalize.greetingBefore}${value}${personalize.greetingAfter}`;
  const greeting = filled ? greet(filled) : null;
  const placeholder = useFallback ? `{{first_name | default: "${personalize.fallback}"}}` : '{{first_name}}';

  const outcome = emailOutcome(holdout);
  const samples: { name: string; outcome: EmailOutcomeKey }[] = [
    { name: name.trim() || deliver.unnamed, outcome: greeting === null ? 'missing' : 'send' },
    { name: deliver.samples[0]!, outcome: 'suppressed' },
    { name: deliver.samples[1]!, outcome: 'capped' },
    { name: deliver.samples[2]!, outcome: 'quiet' },
  ];
  const rows = [
    { id: 'sent', label: results.sent, value: outcome.sent, detail: [] as string[] },
    { id: 'blocked', label: results.blocked, value: outcome.suppressed + outcome.capped, detail: [count(results.suppressed, outcome.suppressed), count(results.capped, outcome.capped)] },
    { id: 'bounced', label: results.bounced, value: outcome.bounced, detail: [] },
    { id: 'heldOut', label: results.heldOut, value: outcome.heldOut, detail: [] },
  ];

  return <DemoFrame prefix="gc-mail-step" steps={emailSteps} step={step} onStep={setStep} label={t.stepsLabel} names={t.steps}
    owner={stepOwner[step]} ownerText={t.owners[stepOwner[step]]} next={t.next[step]}>
      {step === 'write' && <div className="gc-demo-split">
        <div className="gc-demo-controls">
          <h3>{write.title}</h3>
          <p className="gc-demo-label">{write.briefLabel}</p>
          <p className="gc-demo-lead">{write.brief}</p>
          <p className="gc-demo-label" id="gc-mail-change">{write.changeLabel}</p>
          <div className="gc-demo-choices" role="group" aria-labelledby="gc-mail-change">
            {emailVersions.map((id) => <button key={id} type="button" aria-pressed={id === version} onClick={() => setVersion(id)}>{t.versions[id].name}</button>)}
          </div>
          <p className="gc-demo-hint">{write.prepared}</p>
        </div>
        {/* Laid out as the editor: its name and version, the subject, then the email. */}
        <div className="gc-demo-screen">
          <EmailToolbar t={write} badge={<span lang="en">v{emailVersions.indexOf(version) + 1}</span>} mobile={mobile} onMobile={setMobile} />
          <label className="gc-demo-field">{write.subjectLabel}<input value={subject} maxLength={70} onChange={(event) => setSubject(event.target.value)} /></label>
          <EmailPreview t={t} version={version} greeting={greeting} mobile={mobile} />
        </div>
      </div>}

      {step === 'personalize' && <div className="gc-demo-split">
        <div className="gc-demo-controls">
          <h3>{personalize.title}</h3>
          <p className="gc-demo-hint">{personalize.text}</p>
          <label className="gc-demo-field">{personalize.nameLabel}<input value={name} maxLength={24} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
          <label className="gc-demo-check"><input type="checkbox" checked={useFallback} onChange={(event) => setUseFallback(event.target.checked)} />{personalize.useFallback}</label>
          <p className="gc-demo-hint">{personalize.other}</p>
        </div>
        <div className="gc-demo-screen gc-mail-merge">
          <p className="gc-demo-label">{personalize.templateLabel}</p>
          <p className="gc-mail-code"><code dir="ltr">{`${personalize.greetingBefore}${placeholder}${personalize.greetingAfter}`}</code></p>
          <p className="gc-demo-label">{personalize.readsLabel}</p>
          <p className="gc-mail-reads" data-blocked={greeting === null} role="status">{greeting ?? personalize.blocked}</p>
          <p className="gc-demo-label">{personalize.sameSend}</p>
          <ul className="gc-mail-others">
            <li><b>{deliver.samples[0]}</b><span>{greet(deliver.samples[0]!)}</span></li>
            <li><b>{deliver.unnamed}</b><span>{useFallback ? greet(personalize.fallback) : deliver.outcomes.missing}</span></li>
          </ul>
        </div>
      </div>}

      {step === 'deliver' && <div className="gc-demo-split">
        <div className="gc-demo-controls">
          <h3>{deliver.title}</h3>
          <dl className="gc-mail-audience">
            <dt>{deliver.segmentLabel}</dt>
            <dd><strong>{deliver.segmentName}</strong><span>{count(deliver.inSegment, emailAudience.inSegment)}</span><span>{count(deliver.consented, emailAudience.consented)}</span></dd>
          </dl>
          <label className="gc-demo-check"><input type="checkbox" checked={holdout} onChange={(event) => setHoldout(event.target.checked)} />{deliver.holdout}</label>
          <p className="gc-demo-label">{deliver.checksTitle}</p>
          <Gates items={deliver.checks} />
        </div>
        <div className="gc-demo-screen">
          <p className="gc-demo-label">{deliver.samplesTitle}</p>
          <ul className="gc-demo-samples">{samples.map((sample, index) => <li key={index} data-outcome={sample.outcome} data-tone={tone[sample.outcome]}>
            <b>{sample.name}</b><span>{deliver.outcomes[sample.outcome]}</span>
          </li>)}</ul>
          <p className="gc-demo-label">{deliver.inboxTitle}</p>
          {greeting === null
            ? <p className="gc-mail-inbox" data-empty="true">{deliver.inboxEmpty}</p>
            : <div className="gc-mail-inbox"><b lang="en"><Send size={14} aria-hidden />{t.brand}</b><small>{deliver.now}</small><strong>{subject}</strong><span>{greeting}</span></div>}
        </div>
      </div>}

      {step === 'results' && <Results title={results.title} sample={results.sample} total={count(results.total, emailAudience.consented)}
        max={emailAudience.consented} rows={rows} footnote={holdout && results.compare} />}
  </DemoFrame>;
}
