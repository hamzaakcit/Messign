import { useState } from 'react';
import { Check, UserRound, X } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { DemoFrame } from './DemoParts';
import { customerSteps, type CustomerDemoCopy, type CustomerStep } from './customerCopy';
import { conditions, decide, followedId, inSegment, moments, quietDays, sampleCustomers, spentJars, type Condition, type Moment, type Reason } from './customerExample';
import './customerDemo.css';

const mostOrders = 3;
const checks: readonly Reason[] = ['suppressed', 'no_consent', 'quiet_hours', 'frequency_cap'];

/** The head of a customer's record: who it is and what they agreed to. */
export function CustomerHead({ t, email }: { t: CustomerDemoCopy; email: boolean }) {
  const { record } = t;
  return <>
    <p className="gc-cu-id"><span aria-hidden="true"><UserRound size={20} /></span><b>{followedId}</b><small>{record.contact}</small></p>
    <ul className="gc-cu-consent" aria-label={record.consentLabel}>
      <li data-yes={email}>{email ? <Check size={13} aria-hidden /> : <X size={13} aria-hidden />}{email ? record.emailYes : record.emailNo}</li>
      <li data-yes={false}><X size={13} aria-hidden />{record.whatsappNo}</li>
    </ul>
  </>;
}

/** One customer's record, the segment it falls in, and what happens to a message, in three steps on local state. */
export function CustomerDemo({ t }: { t: CustomerDemoCopy }) {
  const locale = useLocale();
  const [step, setStep] = useState<CustomerStep>('record');
  const [newOrders, setNewOrders] = useState(0);
  const [email, setEmail] = useState(true);
  const [chosen, setChosen] = useState<readonly Condition[]>(['spent', 'consent']);
  const [combine, setCombine] = useState<'all' | 'any'>('all');
  const [moment, setMoment] = useState<Moment>('day');

  const { record, segment, message } = t;
  const money = new Intl.NumberFormat(locale.tag, { style: 'currency', currency: t.currency, maximumFractionDigits: 0 });
  const spent = (jars: number) => money.format(jars * t.jarPrice);
  const customers = sampleCustomers(newOrders, email);
  const members = customers.filter((customer) => inSegment(customer, chosen, combine));
  const { decision, reasons } = decide(email, moment);

  // The pressed button can switch itself off, so focus goes to the record's newest line.
  const showNewest = () => requestAnimationFrame(() => document.getElementById('gc-cu-newest')?.focus());
  const reset = () => {
    setNewOrders(0);
    setEmail(true);
    showNewest();
  };
  const history = [
    ...(email ? [] : [{ id: 'unsubscribed', name: record.unsubscribed, when: record.today, isNew: true }]),
    ...Array.from({ length: newOrders }, (_, index) => ({ id: `new-${newOrders - index}`, name: 'order_completed', when: record.today, isNew: true })),
    ...record.history.map(([name, when], index) => ({ id: `old-${index}`, name, when, isNew: false })),
  ];
  const conditionText: Record<Condition, string> = {
    spent: segment.conditions.spent.replace('{amount}', spent(spentJars)),
    quiet: segment.conditions.quiet.replace('{days}', String(quietDays)),
    consent: segment.conditions.consent,
  };

  return <DemoFrame prefix="gc-cu-step" steps={customerSteps} step={step} onStep={setStep} label={t.stepsLabel} names={t.steps}
    owner="engage" ownerText={t.owners[step]} next={t.next[step]}>
    {step === 'record' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{record.title}</h3>
        <p className="gc-demo-hint">{record.text}</p>
        <p className="gc-demo-label" id="gc-cu-act">{record.actLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-cu-act">
          <button type="button" disabled={newOrders === mostOrders} onClick={() => { setNewOrders(newOrders + 1); if (newOrders + 1 === mostOrders) showNewest(); }}>{record.order}</button>
          <button type="button" disabled={!email} onClick={() => { setEmail(false); showNewest(); }}>{record.unsubscribe}</button>
          <button type="button" disabled={email && newOrders === 0} onClick={reset}>{record.reset}</button>
        </div>
      </div>
      <div className="gc-demo-screen">
        <CustomerHead t={t} email={email} />
        <p className="gc-demo-label">{record.historyLabel}</p>
        <ol className="gc-cu-history" aria-live="polite">
          {history.map((entry, index) => <li key={entry.id} data-new={entry.isNew} {...(index === 0 && { id: 'gc-cu-newest', tabIndex: -1 })}>
            {/_/.test(entry.name) ? <code lang="en" dir="ltr">{entry.name}</code> : <b>{entry.name}</b>}<small>{entry.when}</small>
          </li>)}
        </ol>
      </div>
    </div>}

    {step === 'segment' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{segment.title}</h3>
        <p className="gc-demo-hint">{segment.text}</p>
        <div className="gc-demo-choices" role="group" aria-label={segment.combineLabel}>
          {(['all', 'any'] as const).map((id) => <button key={id} type="button" aria-pressed={combine === id} onClick={() => setCombine(id)}>{segment.combine[id]}</button>)}
        </div>
        <div role="group" aria-label={segment.conditionsLabel}>
          {conditions.map((id) => <label key={id} className="gc-demo-check"><input type="checkbox" checked={chosen.includes(id)}
            onChange={() => setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id])} />{conditionText[id]}</label>)}
        </div>
      </div>
      <div className="gc-demo-screen">
        <p className="gc-cu-count" role="status">{chosen.length ? segment.count.replace('{count}', String(members.length)).replace('{total}', String(customers.length)) : segment.empty}</p>
        <ul className="gc-cu-list">
          {customers.map((customer) => <li key={customer.id} data-in={members.includes(customer)}>
            <b><span>{customer.id === followedId ? segment.followed.replace('{id}', customer.id) : customer.id}</span>{members.includes(customer) && <span>{segment.inIt}</span>}</b>
            <span>{spent(customer.jars)} · {customer.lastOrderDays ? segment.daysAgo.replace('{days}', String(customer.lastOrderDays)) : segment.orderedToday}</span>
            <span>{customer.email ? record.emailYes : record.emailNo}</span>
          </li>)}
        </ul>
      </div>
    </div>}

    {step === 'message' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{message.title}</h3>
        <p className="gc-demo-hint">{message.text}</p>
        <p className="gc-demo-label" id="gc-cu-when">{message.momentLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-cu-when">
          {moments.map((id) => <button key={id} type="button" aria-pressed={moment === id} onClick={() => setMoment(id)}>{message.moments[id]}</button>)}
        </div>
        <label className="gc-demo-check"><input type="checkbox" checked={email} onChange={(event) => setEmail(event.target.checked)} />{message.agreed}</label>
      </div>
      <div className="gc-demo-screen">
        <CustomerHead t={t} email={email} />
        <div className="gc-cu-decision" data-decision={decision} role="status">
          <p><b>{message.name}</b><b>{message.decisions[decision]}</b></p>
          <ul>{checks.map((id) => {
            const failed = reasons.includes(id);
            return <li key={id} data-failed={failed}>{failed ? <X size={14} aria-hidden /> : <Check size={14} aria-hidden />}{message.checks[id][failed ? 1 : 0]}</li>;
          })}</ul>
        </div>
        <p className="gc-demo-label">{message.note}</p>
      </div>
    </div>}
  </DemoFrame>;
}
