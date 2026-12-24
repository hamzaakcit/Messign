import { useState } from 'react';
import { BadgeCheck, Check, ChevronLeft, ExternalLink, Reply } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { campaignArt } from '../CampaignArt';
import { DemoFrame, Gates, Results } from './DemoParts';
import { whatsappSteps, type WhatsappDemoCopy, type WhatsappStep } from './whatsappCopy';
import { whatsappAudience, whatsappOutcome } from './whatsappExample';
import './whatsappDemo.css';

/** Where the sample conversation stands. */
type Chat = 'sent' | 'store' | 'ordered' | 'stopped';

/** The template as the customer sees it. `name` and `product` are what fills {{1}} and {{2}}. */
export function TemplateBubble({ t, name, product, children }: {
  t: WhatsappDemoCopy; name: string; product: string; children?: React.ReactNode;
}) {
  return <div className="gc-wa-bubble">
    <p className="gc-wa-head">{t.header}</p>
    <p data-testid="wa-body">{t.greetingBefore}<mark>{name}</mark>{t.greetingAfter} {t.bodyBefore}<mark>{product}</mark>{t.bodyAfter}</p>
    {children ?? <>
      <p className="gc-wa-action"><ExternalLink size={15} aria-hidden />{t.cartButton}</p>
      <p className="gc-wa-action"><Reply size={15} aria-hidden />{t.stopButton}</p>
    </>}
  </div>;
}

export function ChatBar({ t }: { t: WhatsappDemoCopy }) {
  return <p className="gc-wa-bar"><ChevronLeft size={16} aria-hidden /><span className="gc-wa-avatar" aria-hidden="true">A</span>
    <b lang="en">{t.brand}</b><BadgeCheck size={14} aria-hidden /><small>{t.account}</small></p>;
}

/** From a filled template to an order, in three steps. All state is local: nothing is requested or sent. */
export function WhatsappDemo({ t }: { t: WhatsappDemoCopy }) {
  const locale = useLocale();
  const [step, setStep] = useState<WhatsappStep>('template');
  const [name, setName] = useState(t.template.sampleName);
  const [useFallback, setUseFallback] = useState(true);
  const [filledView, setFilledView] = useState(true);
  const [chat, setChat] = useState<Chat>('sent');

  const number = (value: number) => new Intl.NumberFormat(locale.tag).format(value);
  const count = (template: string, value: number) => template.replace('{count}', number(value));

  const { template, chat: talk, results } = t;
  const filled = name.trim() || (useFallback ? template.fallback : '');
  const blocked = filled === '';

  /* The next button and the chat's own buttons move the conversation; focus follows to what replaced the pressed one. */
  const move = (next: Chat, focus: string) => {
    setChat(next);
    requestAnimationFrame(() => document.getElementById(focus)?.focus());
  };

  const done = { sent: 2, store: 2, ordered: 5, stopped: 2 }[chat];
  const rows = [
    { id: 'sent', label: results.sent, value: whatsappOutcome.sent },
    { id: 'failed', label: results.failed, value: whatsappOutcome.failed },
    { id: 'blocked', label: results.blocked, value: whatsappOutcome.suppressed + whatsappOutcome.capped, detail: [count(results.suppressed, whatsappOutcome.suppressed), count(results.capped, whatsappOutcome.capped)] },
    { id: 'waiting', label: results.waiting, value: whatsappOutcome.waiting },
    { id: 'heldOut', label: results.heldOut, value: whatsappOutcome.heldOut },
  ];

  return <DemoFrame prefix="gc-wa-step" steps={whatsappSteps} step={step} onStep={setStep} label={t.stepsLabel} names={t.steps}
    owner="engage" ownerText={t.owners[step]} next={t.next[step]}>
    {step === 'template' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{template.title}</h3>
        <p className="gc-demo-hint">{template.text}</p>
        <label className="gc-demo-field">{template.nameLabel}<input value={name} maxLength={24} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
        <label className="gc-demo-check"><input type="checkbox" checked={useFallback} onChange={(event) => setUseFallback(event.target.checked)} />{template.useFallback}</label>
      </div>
      <div className="gc-demo-screen">
        <div className="gc-wa-toolbar">
          <p><code dir="ltr">cart_reminder</code><span><Check size={12} aria-hidden />{template.approved}</span></p>
          <div role="group" aria-label={template.viewLabel}>
            <button type="button" aria-pressed={!filledView} onClick={() => setFilledView(false)}>{template.written}</button>
            <button type="button" aria-pressed={filledView} onClick={() => setFilledView(true)}>{template.filled}</button>
          </div>
        </div>
        <div className="gc-wa-wall">
          {filledView && blocked
            ? <p className="gc-wa-blocked" role="status">{template.blocked}</p>
            : <TemplateBubble t={t} name={filledView ? filled : '{{1}}'} product={filledView ? t.product : '{{2}}'} />}
        </div>
        <p className="gc-demo-label">{template.valuesLabel}</p>
        <dl className="gc-wa-values">{template.values.map(([slot, source]) => <div key={slot}><dt>{slot}</dt><dd>{source}</dd></div>)}</dl>
      </div>
    </div>}

    {step === 'chat' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{talk.title}</h3>
        <p className="gc-demo-hint">{talk.text}</p>
        <p className="gc-demo-label">{talk.traceLabel}</p>
        <ol className="gc-wa-trace" aria-live="polite">
          {talk.trace.map((line, index) => <li key={line} data-done={!blocked && index < done}>{line}</li>)}
        </ol>
        {chat === 'stopped' && <p className="gc-wa-optout" role="status">{talk.optedOut}</p>}
        <div className="gc-demo-choices">
          <button type="button" disabled={chat === 'sent'} onClick={() => move('sent', 'gc-wa-cart')}>{talk.reset}</button>
        </div>
      </div>
      <div className="gc-wa-phone" role="group" aria-label={talk.phoneLabel} data-view={chat}>
        {chat === 'store' ? <div className="gc-wa-store">
          <p className="gc-wa-url" lang="en" dir="ltr">{talk.storeBar}</p>
          <img src={campaignArt.email} alt={t.imageAlt} width="960" height="720" decoding="async" />
          <p><b>{t.product}</b><span>{talk.inCart}</span></p>
          <button type="button" id="gc-wa-order" className="gc-wa-buy" onClick={() => move('ordered', 'gc-wa-thanks')}>{talk.order}</button>
          <button type="button" className="gc-wa-back" onClick={() => move('sent', 'gc-wa-cart')}>{talk.back}</button>
        </div> : <>
          <ChatBar t={t} />
          <div className="gc-wa-wall">
            <p className="gc-wa-day">{talk.today}</p>
            {blocked ? <p className="gc-wa-blocked">{talk.blocked}</p> : <>
              <TemplateBubble t={t} name={filled} product={t.product}>
                <button type="button" id="gc-wa-cart" className="gc-wa-action" disabled={chat !== 'sent'} onClick={() => move('store', 'gc-wa-order')}><ExternalLink size={15} aria-hidden />{t.cartButton}</button>
                <button type="button" className="gc-wa-action" disabled={chat !== 'sent'} onClick={() => move('stopped', 'gc-wa-reply')}><Reply size={15} aria-hidden />{t.stopButton}</button>
              </TemplateBubble>
              {chat === 'stopped' && <p className="gc-wa-reply" id="gc-wa-reply" tabIndex={-1}>{t.stopButton}</p>}
              {chat === 'ordered' && <div className="gc-wa-bubble" id="gc-wa-thanks" tabIndex={-1}><p>{talk.confirmation.replace('{name}', filled)}</p></div>}
            </>}
          </div>
        </>}
      </div>
    </div>}

    {step === 'results' && <div className="gc-demo-split gc-wa-results">
      <div className="gc-demo-controls">
        <p className="gc-demo-label">{results.checksTitle}</p>
        <Gates items={results.checks} />
      </div>
      <Results title={results.title} sample={results.sample} total={count(results.total, whatsappAudience)} max={whatsappAudience} rows={rows} />
    </div>}
  </DemoFrame>;
}
