import { useState } from 'react';
import { Check, RotateCcw, UserRound, X } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import '../product/customerDemo.css';
import { followedId } from '../product/customerExample';
import { demosCopy } from './demosCopy';
import { experienceCopy } from './experienceCopy';
import { ExperiencePage, FactCard, useHref } from './parts';
import { conditionsOf, factsIn, isIn, lastMonth, lifeOf, lives, loyalJars, months, monthsIn, newWithin, passportSegments, quietAfter, type Life, type Passport, type PassportCondition } from './passportExample';
import { useSiteMeta } from '../../../ui';
import './experienceDemos.css';

const startMonth = 5;

/** One customer's year. The slider replays it: the record, the segments and the reasons are worked out for each month. */
export function CustomerPassport() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const t = experienceCopy[lang];
  const p = demosCopy[lang].passport;
  const href = useHref();
  const [life, setLife] = useState<Life>('steady');
  const [year, setYear] = useState<Passport>(lifeOf.steady);
  const [month, setMonth] = useState(startMonth);
  useSiteMeta(p.title, p.lede);

  const monthName = (value: number, style: 'long' | 'narrow' = 'long') => new Intl.DateTimeFormat(locale.tag, { month: style, timeZone: 'UTC' }).format(Date.UTC(2026, value, 15));
  const money = new Intl.NumberFormat(locale.tag, { style: 'currency', currency: p.currency, maximumFractionDigits: 0 });
  const inMonth = (text: string) => text.replace('{month}', monthName(month));
  const facts = factsIn(year, month);
  const ago = (days: number) => (days === 0 ? p.thisMonth : p.ago.replace('{days}', String(days)));
  const condition = (id: PassportCondition) => p.conditions[id].replace('{amount}', money.format(loyalJars * p.jarPrice))
    .replace('{quietAfter}', String(quietAfter)).replace('{newWithin}', String(newWithin));

  const start = (next: Life) => {
    setLife(next);
    setYear(lifeOf[next]);
  };
  const restart = () => {
    start('steady');
    setMonth(startMonth);
  };
  const ordered = year.orders.includes(month);
  const order = () => setYear({ ...year, orders: ordered ? year.orders.filter((value) => value !== month) : [...year.orders, month].sort((a, b) => a - b) });
  const once = (key: 'emailEnded' | 'whatsappGiven') => setYear({ ...year, [key]: year[key] === month ? null : month });

  const history = [
    { at: 0, text: p.marks.emailGive },
    ...year.orders.map((at) => ({ at, text: `${p.marks.order} · ${money.format(p.jarPrice)}` })),
    ...(year.emailEnded === null ? [] : [{ at: year.emailEnded, text: p.marks.emailEnd }]),
    ...(year.whatsappGiven === null ? [] : [{ at: year.whatsappGiven, text: p.marks.whatsappGive }]),
  ].filter(({ at }) => at <= month).sort((a, b) => a.at - b.at).reverse();

  return <ExperiencePage t={t} kicker={`${t.center} · ${p.name}`} headline={p.headline} lede={p.lede} notice={p.notice} back={href('experience')}>
    <section className="gc-pp-section gc-xp-work" data-block="work" aria-label={p.regionLabel}>
      <div className="gc-container gc-demo">
        <div className="gc-demo-stage">
          <p className="gc-demo-owner" data-owner="example">{p.owner}</p>
          <div className="gc-xd-bar">
            <div>
              <p className="gc-demo-label" id="gc-ps-life">{p.lifeLabel}</p>
              <div className="gc-demo-choices" role="group" aria-labelledby="gc-ps-life">
                {lives.map((id) => <button key={id} type="button" aria-pressed={life === id && year === lifeOf[id]} onClick={() => start(id)}>{p.lives[id]}</button>)}
              </div>
            </div>
            <button type="button" className="gc-xp-reset" onClick={restart}><RotateCcw size={15} aria-hidden />{p.reset}</button>
          </div>

          <div className="gc-ps-clock">
            <b aria-hidden="true">{monthName(month)}</b>
            <div>
              <input type="range" min={0} max={lastMonth} step={1} value={month} aria-label={p.monthLabel} aria-valuetext={monthName(month)} onChange={(event) => setMonth(Number(event.target.value))} />
              <ol aria-hidden="true">{months.map((value) => <li key={value} data-now={value === month} data-order={year.orders.includes(value)}>{monthName(value, 'narrow')}</li>)}</ol>
            </div>
          </div>
          <div className="gc-tm-act">
            <p id="gc-ps-act">{inMonth(p.actLabel)}</p>
            <div className="gc-demo-choices" role="group" aria-labelledby="gc-ps-act">
              <button type="button" aria-pressed={ordered} onClick={order}>{p.order}</button>
              <button type="button" aria-pressed={year.emailEnded === month} onClick={() => once('emailEnded')}>{p.emailEnd}</button>
              <button type="button" aria-pressed={year.whatsappGiven === month} onClick={() => once('whatsappGiven')}>{p.whatsappGive}</button>
            </div>
            <p className="gc-demo-hint">{p.actHint}</p>
          </div>

          <div className="gc-ps-both">
            <div className="gc-demo-screen gc-ps-card" role="group" aria-label={inMonth(p.cardLabel)}>
              <p className="gc-cu-id"><span aria-hidden="true"><UserRound size={20} /></span><b>{followedId}</b><small>{p.who}</small></p>
              <dl>
                <div><dt>{p.facts.orders}</dt><dd>{facts.orders}</dd></div>
                <div><dt>{p.facts.spent}</dt><dd>{money.format(facts.orders * p.jarPrice)}</dd></div>
                <div><dt>{p.facts.last}</dt><dd>{facts.daysSince === null ? p.never : ago(facts.daysSince)}</dd></div>
              </dl>
              <ul className="gc-cu-consent">
                <li data-yes={facts.email}>{facts.email ? <Check size={13} aria-hidden /> : <X size={13} aria-hidden />}{p.facts.email}: {facts.email ? p.agreed : p.withdrawn}</li>
                <li data-yes={facts.whatsapp}>{facts.whatsapp ? <Check size={13} aria-hidden /> : <X size={13} aria-hidden />}{p.facts.whatsapp}: {facts.whatsapp ? p.agreed : p.notGiven}</li>
              </ul>
              <p className="gc-demo-label">{inMonth(p.historyLabel)}</p>
              <ol className="gc-cu-history">{history.map(({ at, text }) => <li key={`${at}${text}`}><b>{text}</b><small>{monthName(at)}</small></li>)}</ol>
            </div>
            <div className="gc-demo-screen gc-ps-segments" role="group" aria-label={inMonth(p.segmentsLabel)}>
              <p className="gc-demo-label" aria-hidden="true">{inMonth(p.segmentsLabel)}</p>
              <ul aria-live="polite">{passportSegments.map((id) => {
                const member = isIn(id, facts);
                const past = monthsIn(id, year);
                return <li key={id} data-in={member}>
                  <p><b>{p.segments[id]}</b><span>{member ? p.inIt : p.out}</span></p>
                  <ul>{conditionsOf(id, facts).map((rule) => <li key={rule.id} data-met={rule.met}>
                    {rule.met ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />}{condition(rule.id)}<span className="sr-only"> ({rule.met ? p.met : p.unmet})</span>
                  </li>)}</ul>
                  <div className="gc-ps-band" role="img" aria-label={past.length ? p.band.some.replace('{months}', past.map((value) => monthName(value)).join(', ')) : p.band.never}>
                    {months.map((value) => <i key={value} data-in={past.includes(value)} data-now={value === month} />)}
                  </div>
                </li>;
              })}</ul>
            </div>
          </div>
        </div>
        <FactCard fact={p.fact} />
      </div>
    </section>
  </ExperiencePage>;
}
