import { useState, type ReactNode } from 'react';
import { PlayCircle, Clock, GitBranch, Mail } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { DemoFrame } from './DemoParts';
import { journeySteps, type JourneyDemoCopy, type JourneyStep } from './journeyCopy';
import { firstPlan, journeyKinds, journeyLog, journeySamples, lastDay, orderRateDifference, waits, type JourneyKind, type JourneyPlan, type RunEntry, type SampleSize } from './journeyExample';
import './journeyDemo.css';

export const days = Array.from({ length: lastDay + 1 }, (_, day) => day);
export const focusOn = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** The journey as a list of steps, which is also how Messign's own editor lays it out. */
export function StepList({ t, kind, wait }: { t: JourneyDemoCopy; kind: JourneyKind; wait: number }) {
  const journey = t.journeys[kind];
  const icons = [PlayCircle, Mail, Clock, GitBranch];
  const lines = [journey.start, journey.first, t.build.waitLine[wait as 1 | 3], journey.second];
  return <ol className="gc-jr-steps">
    {lines.map((line, index) => {
      const Icon = icons[index]!;
      return <li key={index}><Icon size={17} aria-hidden /><small>{t.build.kinds[index]}</small><span>{line}</span></li>;
    })}
  </ol>;
}

/** Choose a journey and its rules, then approve and activate it. Any change makes it a draft again. */
export function JourneyBuilder({ t, plan, onPlan, before, after }: {
  t: JourneyDemoCopy; plan: JourneyPlan; onPlan: (plan: JourneyPlan) => void;
  /** Replaces the title; more controls below the builder's own. */
  before?: ReactNode; after?: ReactNode;
}) {
  const { build } = t;
  const { kind, wait, stopOnOrder, state } = plan;
  const change = (patch: Partial<JourneyPlan>) => onPlan({ ...plan, ...patch, state: 'draft' });
  const review = () => {
    onPlan({ ...plan, state: state === 'draft' ? 'approved' : 'active' });
    // The button goes once the journey is active, so focus moves to the state it changed.
    if (state === 'approved') focusOn('gc-jr-state');
  };

  return <div className="gc-demo-split">
    <div className="gc-demo-controls">
      {before ?? <h3>{build.title}</h3>}
      <p className="gc-demo-label" id="gc-jr-kind">{build.kindLabel}</p>
      <div className="gc-demo-choices" role="group" aria-labelledby="gc-jr-kind">
        {journeyKinds.map((id) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => change({ kind: id })}>{t.journeys[id].name}</button>)}
      </div>
      <p className="gc-demo-label" id="gc-jr-wait">{build.waitLabel}</p>
      <div className="gc-demo-choices" role="group" aria-labelledby="gc-jr-wait">
        {waits.map((value) => <button key={value} type="button" aria-pressed={wait === value} onClick={() => change({ wait: value })}>{build.waits[value]}</button>)}
      </div>
      <label className="gc-demo-check"><input type="checkbox" checked={stopOnOrder} onChange={(event) => change({ stopOnOrder: event.target.checked })} />{build.stopLabel}</label>
      <p className="gc-demo-hint">{build.hint}</p>
      {after}
    </div>
    <div className="gc-demo-screen">
      <p className="gc-jr-head"><b>{t.journeys[kind].name}</b><span id="gc-jr-state" data-state={state} role="status" tabIndex={-1}>{build.states[state]}</span></p>
      <StepList t={t} kind={kind} wait={wait} />
      <p className="gc-jr-rule">{stopOnOrder ? build.stopOn : build.stopOff}</p>
      <div className="gc-jr-review">
        <p>{build.reviewText[state]}</p>
        {state !== 'active' && <button type="button" onClick={review}>{state === 'draft' ? build.approve : build.activate}</button>}
      </div>
    </div>
  </div>;
}

/** What has happened so far, one line a day. */
export function WeekLog({ t, log, text }: { t: JourneyDemoCopy; log: readonly RunEntry[]; text: Partial<Record<RunEntry['id'], string>> }) {
  return <ol className="gc-jr-log">
    {log.map((entry) => <li key={entry.id} data-kind={entry.id}><small>{t.week.day.replace('{day}', String(entry.day))}</small><span>{text[entry.id]}</span></li>)}
  </ol>;
}

/** The words for a journey's log. */
export const logText = (t: JourneyDemoCopy, kind: JourneyKind, whatsapp: boolean) => ({
  start: t.journeys[kind].start, first: t.journeys[kind].first,
  second: whatsapp ? t.week.secondWhatsapp : t.week.secondEmail,
  end: t.week.end, order: t.week.order, stopped: t.week.stopped,
});

/** One journey from draft to result, in three steps. The clock is this page's own: nothing is scheduled or sent. */
export function JourneyDemo({ t }: { t: JourneyDemoCopy }) {
  const locale = useLocale();
  const [step, setStep] = useState<JourneyStep>('build');
  const [plan, setPlan] = useState<JourneyPlan>(firstPlan);
  const [day, setDay] = useState(0);
  const [orderedOn, setOrderedOn] = useState<number | null>(null);
  const [whatsapp, setWhatsapp] = useState(true);
  const [size, setSize] = useState<SampleSize>('small');

  const { week, results } = t;
  const { kind, wait, stopOnOrder } = plan;
  const log = journeyLog({ wait, stopOnOrder, day, orderedOn });
  const over = log.some((entry) => entry.id === 'end' || entry.id === 'stopped');

  const restart = () => {
    setDay(0);
    setOrderedOn(null);
  };
  // Both buttons can switch themselves off, so focus goes to the line that says what happened.
  const nextDay = () => {
    setDay(day + 1);
    if (day + 1 === lastDay) focusOn('gc-jr-status');
  };
  const order = () => {
    setOrderedOn(day);
    focusOn('gc-jr-status');
  };

  const sample = journeySamples[size];
  const outcome = orderRateDifference(sample);
  const percent = new Intl.NumberFormat(locale.tag, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const number = new Intl.NumberFormat(locale.tag);
  const points = new Intl.NumberFormat(locale.tag, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  const pts = (value: number) => points.format(value * 100);

  return <DemoFrame prefix="gc-jr-step" steps={journeySteps} step={step} onStep={setStep} label={t.stepsLabel} names={t.steps}
    owner={step === 'week' ? 'example' : 'engage'} ownerText={t.owners[step]} next={t.next[step]}>
    {step === 'build' && <JourneyBuilder t={t} plan={plan} onPlan={(next) => { setPlan(next); if (next.state === 'draft') restart(); }} />}

    {step === 'week' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{week.title}</h3>
        <p className="gc-demo-hint">{week.text}</p>
        <p className="gc-demo-label" id="gc-jr-agreed">{week.agreedLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-jr-agreed">
          <button type="button" aria-pressed={!whatsapp} onClick={() => setWhatsapp(false)}>{week.agreed.email}</button>
          <button type="button" aria-pressed={whatsapp} onClick={() => setWhatsapp(true)}>{week.agreed.both}</button>
        </div>
        <p className="gc-demo-label" id="gc-jr-act">{week.actLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-jr-act">
          <button type="button" id="gc-jr-next-day" disabled={day === lastDay} onClick={nextDay}>{week.nextDay}</button>
          <button type="button" disabled={orderedOn !== null} onClick={order}>{week.orderButton}</button>
          <button type="button" disabled={day === 0 && orderedOn === null} onClick={() => { restart(); focusOn('gc-jr-next-day'); }}>{week.reset}</button>
        </div>
      </div>
      <div className="gc-demo-screen">
        <p className="gc-jr-head"><b>{t.journeys[kind].name}</b></p>
        <ol className="gc-jr-days" aria-label={week.daysLabel}>
          {days.map((value) => <li key={value} data-past={value < day} aria-current={value === day ? 'step' : undefined}>{value}</li>)}
        </ol>
        <p className="gc-jr-status" id="gc-jr-status" role="status" tabIndex={-1}>
          {week.day.replace('{day}', String(day))} · {over ? week.over : week.waiting}
        </p>
        <WeekLog t={t} log={log} text={logText(t, kind, whatsapp)} />
      </div>
    </div>}

    {step === 'results' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{results.title}</h3>
        <p className="gc-demo-hint">{results.text}</p>
        <p className="gc-demo-label" id="gc-jr-size">{results.sizeLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-jr-size">
          {(['small', 'large'] as const).map((id) => <button key={id} type="button" aria-pressed={size === id} onClick={() => setSize(id)}>{number.format(journeySamples[id].journey.customers + journeySamples[id].holdout.customers)}</button>)}
        </div>
      </div>
      <div className="gc-demo-results gc-jr-groups">
        <p className="gc-demo-hint">{results.sample}</p>
        <dl>{(['journey', 'holdout'] as const).map((group) => <div key={group}>
          <dt>{results.groups[group]}</dt>
          <dd>
            <b>{percent.format(outcome[group])}</b>
            {/* The bars share a scale that ends at 15%, so two small rates can be told apart. */}
            <i aria-hidden="true"><i style={{ inlineSize: `${(outcome[group] / 0.15) * 100}%` }} /></i>
            <span>{results.ordered.replace('{ordered}', number.format(sample[group].ordered)).replace('{customers}', number.format(sample[group].customers))}</span>
          </dd>
        </div>)}</dl>
        <p className="gc-jr-verdict" role="status" data-clear={outcome.clear}>
          <b>{outcome.clear ? results.clear : results.unclear}</b>
          {results.interval.replace('{difference}', pts(outcome.difference)).replace('{low}', pts(outcome.low)).replace('{high}', pts(outcome.high))}
        </p>
      </div>
    </div>}
  </DemoFrame>;
}
