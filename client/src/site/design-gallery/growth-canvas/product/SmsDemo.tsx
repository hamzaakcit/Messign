import { useState } from 'react';
import { useLocale } from '../../../i18n/LocaleContext';
import { DemoFrame, type DemoOwner } from './DemoParts';
import { smsSteps, smsVersions, type SmsDemoCopy, type SmsStep, type SmsVersion } from './smsCopy';
import { plainTurkish, SENDER_NAME, smsCount } from './smsExample';
import './smsDemo.css';

const stepOwner: Record<SmsStep, DemoOwner> = { write: 'lucy', length: 'example', phone: 'example' };

/** A text as it sits on a phone, under its sender's name. */
export function SmsPhone({ sender, time, text }: { sender: string; time: string; text: string }) {
  return <div className="gc-sms-phone">
    <p className="gc-sms-from"><span aria-hidden="true">{sender.slice(0, 1)}</span><b lang="en" dir="ltr">{sender}</b><small>{time}</small></p>
    <p className="gc-sms-bubble">{text}</p>
  </div>;
}

/** One text from brief to phone, in three steps. All state is local: nothing is requested or sent. */
export function SmsDemo({ t }: { t: SmsDemoCopy }) {
  const locale = useLocale();
  const turkish = locale.id === 'tr';
  const [step, setStep] = useState<SmsStep>('write');
  const [version, setVersion] = useState<SmsVersion>('first');
  const [draft, setDraft] = useState(t.versions.first.text);
  const [name, setName] = useState(t.length.sampleName);
  const [useName, setUseName] = useState(false);
  // Turkish starts as people write it; English starts without the emoji.
  const [special, setSpecial] = useState(turkish);
  const [sender, setSender] = useState(t.sender);
  const [optOut, setOptOut] = useState(true);

  const number = (value: number) => new Intl.NumberFormat(locale.tag).format(value);
  const { write, length, phone } = t;

  const choose = (id: SmsVersion) => { setVersion(id); setDraft(t.versions[id].text); };
  // The name goes after the brand, which the brief asks to come first.
  const greeting = useName && name.trim() ? length.greeting.replace('{name}', name.trim()) : '';
  const prefix = draft.startsWith(`${t.brand}: `) ? `${t.brand}: ` : '';
  const written = `${prefix}${greeting}${draft.slice(prefix.length)}`;
  const styled = turkish ? (special ? written : plainTurkish(written)) : (special ? `${written} ✨` : written);
  const count = smsCount(styled);
  const stopLine = turkish && !special ? plainTurkish(phone.optOutText) : phone.optOutText;
  const final = optOut ? `${styled} ${stopLine}` : styled;
  const finalCount = smsCount(final);
  const senderValid = SENDER_NAME.test(sender);
  const parts = (value: number) => (value === 1 ? length.part : length.parts.replace('{count}', number(value)));

  return <DemoFrame prefix="gc-sms-step" steps={smsSteps} step={step} onStep={setStep} label={t.stepsLabel} names={t.steps}
    owner={stepOwner[step]} ownerText={t.owners[step]} next={t.next[step]}>
    {step === 'write' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{write.title}</h3>
        <p className="gc-demo-label">{write.briefLabel}</p>
        <p className="gc-demo-lead">{write.brief}</p>
        <p className="gc-demo-label" id="gc-sms-change">{write.changeLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-sms-change">
          {smsVersions.map((id) => <button key={id} type="button" aria-pressed={id === version && draft === t.versions[id].text} onClick={() => choose(id)}>{t.versions[id].name}</button>)}
        </div>
        <p className="gc-demo-hint">{write.prepared}</p>
      </div>
      <div className="gc-demo-screen">
        <label className="gc-demo-field gc-sms-editor">{write.fieldLabel}
          <textarea value={draft} rows={4} maxLength={320} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <p className="gc-sms-counter">{write.counter.replace('{count}', number(draft.length))}</p>
        <SmsPhone sender={t.sender} time={phone.now} text={draft} />
      </div>
    </div>}

    {step === 'length' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{length.title}</h3>
        <p className="gc-demo-hint">{length.text}</p>
        <label className="gc-demo-field">{length.nameLabel}<input value={name} maxLength={24} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
        <label className="gc-demo-check"><input type="checkbox" checked={useName} onChange={(event) => setUseName(event.target.checked)} />{length.useName}</label>
        <div className="gc-demo-choices" role="group" aria-label={length.variantLabel}>
          <button type="button" aria-pressed={special} onClick={() => setSpecial(true)}>{length.special}</button>
          <button type="button" aria-pressed={!special} onClick={() => setSpecial(false)}>{length.plain}</button>
        </div>
      </div>
      <div className="gc-demo-screen">
        <div className="gc-sms-meter" role="status">
          <p className="gc-sms-parts">{parts(count.parts)}</p>
          <p>{length.used.replace('{count}', number(count.length)).replace('{limit}', number(count.limit))}</p>
          <p className="gc-sms-encoding">{count.unicode ? length.unicode.replace('{characters}', count.outside.join(' ')) : length.basic}</p>
        </div>
        <div className="gc-sms-blocks" aria-hidden="true">
          {Array.from({ length: count.parts }, (_, index) => <i key={index}>
            <i style={{ inlineSize: `${Math.min(1, (count.length - index * count.limit) / count.limit) * 100}%` }} />
          </i>)}
        </div>
        <p className="gc-demo-label">{length.previewLabel}</p>
        <p className="gc-sms-whole">{styled}</p>
      </div>
    </div>}

    {step === 'phone' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{phone.title}</h3>
        <label className="gc-demo-field">{phone.senderLabel}
          <input value={sender} maxLength={11} autoComplete="off" dir="ltr" aria-invalid={!senderValid} aria-describedby="gc-sms-sender-rule" onChange={(event) => setSender(event.target.value)} />
        </label>
        <p className={senderValid ? 'gc-demo-hint' : 'gc-sms-warning'} id="gc-sms-sender-rule">{phone.senderRule}</p>
        <label className="gc-demo-check"><input type="checkbox" checked={optOut} onChange={(event) => setOptOut(event.target.checked)} />{phone.optOut}</label>
        {!optOut && <p className="gc-sms-warning" role="status">{phone.optOutMissing}</p>}
      </div>
      <div className="gc-demo-screen">
        <p className="gc-demo-label">{phone.screenLabel}</p>
        <SmsPhone sender={senderValid ? sender : '—'} time={phone.now} text={final} />
        <p className="gc-sms-counter">{parts(finalCount.parts)}</p>
        <p className="gc-demo-label">{phone.listLabel}</p>
        <ul className="gc-demo-samples">{phone.people.map(([person, state, tone]) => <li key={person} data-tone={tone}><b>{person}</b><span>{state}</span></li>)}</ul>
      </div>
    </div>}
  </DemoFrame>;
}
