import { useState } from 'react';
import { ArrowRight, Check, Monitor, Send, Smartphone } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { campaignArt } from '../CampaignArt';
import { Tabs } from '../controls';
import { emailSteps, emailVersions, stepOwner, type EmailDemoCopy, type EmailOutcomeKey, type EmailStep, type EmailVersion } from './emailCopy';
import { emailAudience, emailOutcome } from './emailExample';
import './emailDemo.css';

/** The email as a customer would see it. Text is live HTML; the picture is the prepared campaign picture. */
export function EmailPreview({ t, version, greeting, mobile = false }: {
  t: EmailDemoCopy; version: EmailVersion; greeting: string | null; mobile?: boolean;
}) {
  const content = t.versions[version];
  return <div className="gc-mail" data-width={mobile ? 'mobile' : 'desktop'}>
    <p className="gc-mail-brand" lang="en">{t.brand}</p>
    <img src={campaignArt.email} alt={t.imageAlt} width="960" height="720" loading="lazy" decoding="async" />
    <div className="gc-mail-body">
      <p className="gc-mail-headline">{content.headline}</p>
      {greeting !== null && <p data-testid="mail-greeting">{greeting}</p>}
      <p>{content.body}</p>
      <p><span className="gc-mail-button">{content.button}</span></p>
      <p className="gc-mail-footer">{t.unsubscribe}</p>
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

  const next = emailSteps[(emailSteps.indexOf(step) + 1) % emailSteps.length]!;
  const advance = () => {
    setStep(next);
    // The new step's tab takes focus, which also brings the top of the step into view and names it to a screen reader.
    document.getElementById(`gc-mail-step-${next}`)?.focus();
  };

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

  return <div className="gc-mail-demo">
    <Tabs items={emailSteps} selected={step} onSelect={setStep} label={t.stepsLabel} prefix="gc-mail-step">
      {(id) => <><span aria-hidden="true">{emailSteps.indexOf(id) + 1}</span>{t.steps[id]}</>}
    </Tabs>

    <div className="gc-mail-stage" role="tabpanel" id="gc-mail-step-panel" aria-labelledby={`gc-mail-step-${step}`} data-step={step}>
      <p className="gc-mail-owner" data-owner={stepOwner[step]}>{t.owners[stepOwner[step]]}</p>

      {step === 'write' && <div className="gc-mail-split">
        <div className="gc-mail-controls">
          <h3>{write.title}</h3>
          <p className="gc-mail-label">{write.briefLabel}</p>
          <p className="gc-mail-brief">{write.brief}</p>
          <p className="gc-mail-label" id="gc-mail-change">{write.changeLabel}</p>
          <div className="gc-mail-choices" role="group" aria-labelledby="gc-mail-change">
            {emailVersions.map((id) => <button key={id} type="button" aria-pressed={id === version} onClick={() => setVersion(id)}>{t.versions[id].name}</button>)}
          </div>
          <p className="gc-mail-hint">{write.prepared}</p>
        </div>
        {/* Laid out as the editor: its name and version, the subject, then the email. */}
        <div className="gc-mail-screen">
          <div className="gc-mail-toolbar">
            <p><b lang="en">AI Email Studio</b><span lang="en">v{emailVersions.indexOf(version) + 1}</span></p>
            <div role="group" aria-label={write.widthLabel}>
              <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={15} aria-hidden />{write.desktop}</button>
              <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={15} aria-hidden />{write.mobile}</button>
            </div>
          </div>
          <label className="gc-mail-field">{write.subjectLabel}<input value={subject} maxLength={70} onChange={(event) => setSubject(event.target.value)} /></label>
          <EmailPreview t={t} version={version} greeting={greeting} mobile={mobile} />
        </div>
      </div>}

      {step === 'personalize' && <div className="gc-mail-split">
        <div className="gc-mail-controls">
          <h3>{personalize.title}</h3>
          <p className="gc-mail-hint">{personalize.text}</p>
          <label className="gc-mail-field">{personalize.nameLabel}<input value={name} maxLength={24} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
          <label className="gc-mail-check"><input type="checkbox" checked={useFallback} onChange={(event) => setUseFallback(event.target.checked)} />{personalize.useFallback}</label>
          <p className="gc-mail-hint">{personalize.other}</p>
        </div>
        <div className="gc-mail-screen gc-mail-merge">
          <p className="gc-mail-label">{personalize.templateLabel}</p>
          <p className="gc-mail-code"><code dir="ltr">{`${personalize.greetingBefore}${placeholder}${personalize.greetingAfter}`}</code></p>
          <p className="gc-mail-label">{personalize.readsLabel}</p>
          <p className="gc-mail-reads" data-blocked={greeting === null} role="status">{greeting ?? personalize.blocked}</p>
          <p className="gc-mail-label">{personalize.sameSend}</p>
          <ul className="gc-mail-others">
            <li><b>{deliver.samples[0]}</b><span>{greet(deliver.samples[0]!)}</span></li>
            <li><b>{deliver.unnamed}</b><span>{useFallback ? greet(personalize.fallback) : deliver.outcomes.missing}</span></li>
          </ul>
        </div>
      </div>}

      {step === 'deliver' && <div className="gc-mail-split">
        <div className="gc-mail-controls">
          <h3>{deliver.title}</h3>
          <dl className="gc-mail-audience">
            <dt>{deliver.segmentLabel}</dt>
            <dd><strong>{deliver.segmentName}</strong><span>{count(deliver.inSegment, emailAudience.inSegment)}</span><span>{count(deliver.consented, emailAudience.consented)}</span></dd>
          </dl>
          <label className="gc-mail-check"><input type="checkbox" checked={holdout} onChange={(event) => setHoldout(event.target.checked)} />{deliver.holdout}</label>
          <p className="gc-mail-label">{deliver.checksTitle}</p>
          <ul className="gc-mail-gates">{deliver.checks.map((check) => <li key={check}><Check size={14} aria-hidden />{check}</li>)}</ul>
        </div>
        <div className="gc-mail-screen">
          <p className="gc-mail-label">{deliver.samplesTitle}</p>
          <ul className="gc-mail-samples">{samples.map((sample, index) => <li key={index} data-outcome={sample.outcome}>
            <b>{sample.name}</b><span>{deliver.outcomes[sample.outcome]}</span>
          </li>)}</ul>
          <p className="gc-mail-label">{deliver.inboxTitle}</p>
          {greeting === null
            ? <p className="gc-mail-inbox" data-empty="true">{deliver.inboxEmpty}</p>
            : <div className="gc-mail-inbox"><b lang="en"><Send size={14} aria-hidden />{t.brand}</b><small>{deliver.now}</small><strong>{subject}</strong><span>{greeting}</span></div>}
        </div>
      </div>}

      {step === 'results' && <div className="gc-mail-results">
        <h3>{results.title}</h3>
        <p className="gc-mail-hint">{results.sample}</p>
        <p className="gc-mail-total">{count(results.total, emailAudience.consented)}</p>
        <dl>{rows.map((row) => <div key={row.id} data-row={row.id}>
          <dt>{row.label}</dt>
          <dd>
            <b>{number(row.value)}</b>
            <i aria-hidden="true"><i style={{ inlineSize: `${(row.value / emailAudience.consented) * 100}%` }} /></i>
            {row.detail.map((line) => <span key={line}>{line}</span>)}
          </dd>
        </div>)}</dl>
        {holdout && <p className="gc-mail-hint">{results.compare}</p>}
      </div>}
    </div>

    <div className="gc-mail-next">
      <button type="button" className="gc-primary" onClick={advance}>{t.next[step]}<ArrowRight size={18} aria-hidden /></button>
    </div>
  </div>;
}
