import { useRef, useState } from 'react';
import { Gauge, Moon, Repeat } from 'lucide-react';
import { setBudgetCap, updateGateSettings } from '../settingsApi';
import {
  amount, city, emailsFor, hourChoices, left, limitProblem, limitText, nextMonth, oftenChoices, oftenText, oftenWords, parseAmount, quietText,
} from '../state/rules';
import { useWrittenTo } from '../state/useRecords';
import { Frame, Rule, useRuleSave, Wrong, type FormProps, type RowProps } from './RuleRow';

/** The three rules of every email as rows of Settings (LW-07). The server checks every value again, and the send gate applies it. */
export function RuleRows(p: RowProps): JSX.Element {
  const { rules } = p.s;
  return (
    <>
      <Rule {...p} id="limit" icon={Gauge} title="Monthly limit" text={limitText(rules)} tag={rules.limit ? 'Change' : 'Set it'} red={rules.limit?.reached} form={LimitForm} />
      <Rule {...p} id="quiet" icon={Moon} title="Quiet at night" text={quietText(rules)} form={QuietForm} />
      <Rule {...p} id="often" icon={Repeat} title="How often" text={oftenText(rules)} form={OftenForm} />
    </>
  );
}

function LimitForm({ s, done, cancel }: FormProps): JSX.Element {
  const { limit, price } = s.rules;
  /** The price decides, because a limit in another currency would stop every email. */
  const currency = price?.currency ?? limit?.currency ?? 'TRY';
  const unit = currency === 'TRY' ? 'TL' : currency;
  const [typed, setTyped] = useState(limit && limit.currency === currency ? amount(limit.capMinor, currency).replace(` ${unit}`, '') : '');
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const minor = parseAmount(typed);
  const save = useRuleSave((m: number) => setBudgetCap('email', m, currency), () => done('Your monthly limit is saved.'));
  const emails = minor === null ? null : emailsFor(minor, price, currency);
  const rest = limit ? left(limit) : 0;
  const writtenTo = useWrittenTo();
  const restEmails = limit ? emailsFor(rest, price, limit.currency) : null;
  return (
    <Frame save="Save the limit" failed={save.isError && !problem} busy={save.isPending} cancel={cancel}
      onSubmit={() => {
        const wrong = limitProblem(minor, currency, s.rules);
        setProblem(wrong);
        if (wrong) field.current?.focus();
        else save.mutate(minor!);
      }}>
      {limit && (
        <div className="lw-meter-block">
          <div className={`lw-meter ${limit.reached ? 'lw-meter-full' : ''}`} role="img" aria-label={`${amount(limit.spentMinor, limit.currency)} of ${amount(limit.capMinor, limit.currency)} used this month`}>
            <i style={{ width: `${limit.capMinor ? Math.min(100, (limit.spentMinor / limit.capMinor) * 100) : 100}%` }} />
          </div>
          <p className="lw-hint" data-testid="limit-left">{limit.reached ? `Nothing left until ${nextMonth(limit)}.` : `${amount(rest, limit.currency)} left this month.${restEmails ? ` That is about ${restEmails} emails.` : ''}`}</p>
        </div>
      )}
      <label htmlFor="rule-limit" className="lw-rule-label">The most you want to spend on emails in a month</label>
      <div className="lw-amount">
        <input ref={field} id="rule-limit" className="lw-input" inputMode="decimal" autoComplete="off" placeholder="1,500" value={typed} maxLength={16}
          aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'rule-problem rule-limit-is' : 'rule-limit-is'}
          onChange={(e) => { setTyped(e.target.value); setProblem(null); }} />
        <span aria-hidden>{unit}</span>
      </div>
      {problem && <Wrong>{problem}</Wrong>}
      <p className="lw-hint lw-rule-is" id="rule-limit-is" aria-live="polite" data-testid="limit-is">
        {minor ? `${amount(minor, currency)} a month.${emails ? ` That is about ${emails} emails.` : ''}` : ' '}
      </p>
      <p className="lw-hint">{writtenTo && `When four fifths are used, I write to ${writtenTo === 'you' ? 'you' : 'the people you chose below'}. `}At the limit no more emails go out until the next month. What was due by then is not sent later.{price ? '' : ' The price of an email is not set yet, so I cannot say how many emails that is.'}</p>
    </Frame>
  );
}

function QuietForm({ s, done, cancel }: FormProps): JSX.Element {
  const { quiet, timezone } = s.rules;
  const [on, setOn] = useState(quiet !== null);
  const [start, setStart] = useState(quiet?.start ?? '21:00');
  const [end, setEnd] = useState(quiet?.end ?? '09:00');
  const [problem, setProblem] = useState<string | null>(null);
  const save = useRuleSave((q: { start: string; end: string } | null) => updateGateSettings({ quietHours: q }), () => done(on ? 'Your quiet hours are saved.' : 'Quiet hours are off.'));
  const pick = (id: string, label: string, value: string, set: (v: string) => void, first: string | undefined): JSX.Element => (
    <div>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => { set(e.target.value); setProblem(null); }}>{hourChoices(first ?? value).map((h) => <option key={h}>{h}</option>)}</select>
    </div>
  );
  return (
    <Frame save="Save" problem={problem} failed={save.isError} busy={save.isPending} cancel={cancel}
      onSubmit={() => {
        if (on && start === end) { setProblem('Choose two different times.'); return; }
        save.mutate(on ? { start, end } : null);
      }}>
      <label className="lw-tick lw-rule-tick">
        <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); setProblem(null); }} data-testid="quiet-on" />
        <span><b>Send no campaigns and reminders at night</b><small>What falls into these hours goes out when they end.</small></span>
      </label>
      {on && <div className="lw-hours">{pick('rule-from', 'From', start, setStart, quiet?.start)}{pick('rule-until', 'Until', end, setEnd, quiet?.end)}</div>}
      <p className="lw-hint lw-rule-is" aria-live="polite" data-testid="quiet-is">
        {!on ? 'Emails can go out at any hour.' : start === end ? ' ' : `Campaigns and reminders go out between ${end} and ${start}, ${city(timezone)} time.`}
      </p>
      {quiet?.now && <p className="lw-hint" data-testid="quiet-waits">It is quiet now. What already waits goes out at {quiet.end} at the earliest, even if you change this.</p>}
      <p className="lw-hint">
        What somebody waits for, like the confirmation of an order, goes out at any hour. {s.whatsapp ? 'The same hours hold for WhatsApp. ' : ''}
        The notifications of your website have their own hours, where you set up your website.
      </p>
    </Frame>
  );
}

function OftenForm({ s, done, cancel }: FormProps): JSX.Element {
  const now = s.rules.often;
  const choices = oftenChoices(now);
  const [picked, setPicked] = useState(() => choices.findIndex((c) => c.max === now.max && c.windowHours === now.windowHours));
  const save = useRuleSave((often: typeof now) => updateGateSettings({ frequencyCap: often }), () => done('How often is saved.'));
  return (
    <Frame save="Save" failed={save.isError} busy={save.isPending} cancel={cancel} onSubmit={() => save.mutate(choices[picked]!)}>
      <fieldset className="lw-choices">
        <legend className="lw-rule-label">The most one person gets from you</legend>
        {choices.map((c, i) => {
          const words = oftenWords(c);
          return <label key={`${c.max}-${c.windowHours}`}><input type="radio" name="rule-often" checked={picked === i} onChange={() => setPicked(i)} /><span>{words.charAt(0).toUpperCase() + words.slice(1)}</span></label>;
        })}
      </fieldset>
      <p className="lw-hint">Reminders and welcome emails count too. Somebody who already got enough does not get the next one, also not later.{s.whatsapp ? ' WhatsApp messages are counted on their own.' : ''}</p>
    </Frame>
  );
}
