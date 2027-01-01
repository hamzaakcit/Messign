import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, Gauge, Moon, Repeat, type LucideIcon } from 'lucide-react';
import { setBudgetCap, updateGateSettings, type ShopState, type TenantSettings } from '../settingsApi';
import {
  amount, city, emailsFor, hourChoices, left, limitProblem, limitText, nextMonth, oftenChoices, oftenText, oftenWords, parseAmount, quietText,
} from '../state/rules';
import { STATE_KEY } from '../state/useShopState';
import { LwButton } from './parts';

/**
 * The three rules of every email as rows of Settings (LW-07). A row says the rule in one line; an admin opens it, changes it and
 * is back at the same row. One is open at a time. The server checks every value again, and the send gate applies it.
 */
export type RuleId = 'limit' | 'quiet' | 'often';

interface RowProps { s: ShopState; isAdmin: boolean; open: RuleId | null; setOpen: (id: RuleId | null) => void; onSaved: (said: string) => void }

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

interface FormProps { s: ShopState; done: (said: string) => void; cancel: () => void }

function Rule({ s, isAdmin, open, setOpen, onSaved, id, icon: Icon, title, text, tag = 'Change', red = false, form: Form }: RowProps & {
  id: RuleId; icon: LucideIcon; title: string; text: string; tag?: string; red?: boolean; form: (p: FormProps) => JSX.Element;
}): JSX.Element {
  const button = useRef<HTMLButtonElement>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return undefined;
    const t = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(t);
  }, [saved]);
  const isOpen = isAdmin && open === id;
  /** Back at the row, where the new rule can be read. */
  const back = (): void => { setOpen(null); button.current?.focus(); };
  const line = (
    <>
      <span className="lw-set-icon" aria-hidden><Icon size={22} strokeWidth={1.8} /></span>
      <span><b>{title}</b><small>{text}</small></span>
    </>
  );
  return (
    <li className={red ? 'lw-set-red' : undefined} data-testid={`rule-${id}`}>
      {isAdmin ? (
        <button ref={button} type="button" className="lw-set lw-rule" aria-expanded={isOpen} aria-controls={isOpen ? `rule-${id}-form` : undefined}
          onClick={() => { setSaved(false); setOpen(isOpen ? null : id); }} data-testid={`rule-${id}-open`}>
          {line}
          <span className={`lw-rule-tag ${saved ? 'lw-rule-saved' : ''}`}>{saved ? <><Check size={17} strokeWidth={2.4} aria-hidden />Saved</> : isOpen ? '' : tag}<ChevronDown size={20} aria-hidden /></span>
        </button>
      ) : <div className="lw-set">{line}</div>}
      {isOpen && (
        <div id={`rule-${id}-form`} className="lw-rule-form">
          <Form s={s} cancel={back} done={(said) => { setSaved(true); back(); onSaved(said); }} />
        </div>
      )}
    </li>
  );
}

/** Saves, waits until the page shows the new rule, and then closes the row. */
function useRuleSave<A>(run: (input: A) => Promise<TenantSettings>, done: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (settings) => {
      qc.setQueryData(['engage', 'settings'], settings);
      await qc.invalidateQueries({ queryKey: STATE_KEY });
      done();
    },
  });
}

function Frame({ children, problem, failed, busy, save, cancel, onSubmit }: {
  children: ReactNode; problem?: string | null; failed: boolean; busy: boolean; save: string; cancel: () => void; onSubmit: () => void;
}): JSX.Element {
  const submit = (e: FormEvent): void => { e.preventDefault(); if (!busy) onSubmit(); };
  return (
    <form onSubmit={submit} noValidate>
      {children}
      {(problem || failed) && <p role="alert" id="rule-problem" className="lw-problem" data-testid="rule-problem">{problem ?? 'That did not work, so nothing has changed. Try again.'}</p>}
      <div className="lw-rule-do">
        <LwButton kind="main" type="submit" disabled={busy} testId="rule-save">{busy ? 'Saving…' : save}</LwButton>
        <LwButton onClick={cancel} disabled={busy} testId="rule-cancel">Cancel</LwButton>
      </div>
    </form>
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
  const restEmails = limit ? emailsFor(rest, price, limit.currency) : null;
  return (
    <Frame save="Save the limit" problem={problem} failed={save.isError} busy={save.isPending} cancel={cancel}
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
      <p className="lw-hint lw-rule-is" id="rule-limit-is" aria-live="polite" data-testid="limit-is">
        {minor ? `${amount(minor, currency)} a month.${emails ? ` That is about ${emails} emails.` : ''}` : ' '}
      </p>
      <p className="lw-hint">At the limit no more emails go out until the next month. What was due by then is not sent later.{price ? '' : ' The price of an email is not set yet, so I cannot say how many emails that is.'}</p>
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
