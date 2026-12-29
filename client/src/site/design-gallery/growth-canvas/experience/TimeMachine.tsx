import { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useLocale } from '../../../i18n/LocaleContext';
import { days, logText, WeekLog } from '../product/JourneyDemo';
import { journeyCopy } from '../product/journeyCopy';
import { journeyKinds, journeyLog, lastDay, messagesIn, waits } from '../product/journeyExample';
import { experienceCopy } from './experienceCopy';
import { ExperiencePage, FactCard, useHref } from './parts';
import { readJourney, withJourney } from './samples';
import { useSiteMeta } from '../../../ui';

const dayTime = 900;
const nothing = { orderedOn: null, unsubscribedOn: null };

/** One sample customer, seven days, and the same week without what the customer did. The clock is this page's own. */
export function TimeMachine() {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  const { search } = useLocation();
  // The journey can come set up from the journey page; its three choices are in the address.
  return <Machine key={lang + search} lang={lang} search={search} />;
}

function Machine({ lang, search }: { lang: 'en' | 'tr'; search: string }) {
  const t = experienceCopy[lang];
  const { machine: m } = t;
  const j = journeyCopy[lang].demo;
  const href = useHref();
  const [rules, setRules] = useState(() => readJourney(search));
  const [whatsapp, setWhatsapp] = useState(false);
  const [day, setDay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [acts, setActs] = useState<{ orderedOn: number | null; unsubscribedOn: number | null }>(nothing);

  useSiteMeta(m.title, m.lede);

  // Runs only after a press, and stops at the end of the week.
  useEffect(() => {
    if (!playing) return;
    if (day === lastDay) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setDay(day + 1), dayTime);
    return () => window.clearTimeout(timer);
  }, [playing, day]);

  const run = { ...rules, day, whatsapp };
  const chosen = journeyLog({ ...run, ...acts });
  const plain = journeyLog({ ...run, ...nothing });
  const text = { ...logText(j, rules.kind, whatsapp), unsubscribed: m.unsubscribed, blocked: m.blocked };
  const sent = messagesIn(chosen);
  const acted = [acts.orderedOn, acts.unsubscribedOn].filter((value): value is number => value !== null);
  const verdict = sent < messagesIn(plain) ? (chosen.some(({ id }) => id === 'blocked') ? 'unsubscribe' : 'order')
    : acted.some((value) => value <= day) ? 'noChange' : acted.length ? 'planned' : 'same';

  const toggle = () => {
    if (!playing && day === lastDay) setDay(0);
    setPlaying(!playing);
  };
  const act = (key: keyof typeof acts) => setActs({ ...acts, [key]: acts[key] === day ? null : day });
  const restart = () => {
    setPlaying(false);
    setDay(0);
    setActs(nothing);
  };
  const journey = href('experienceJourney');
  const dayName = (value: number) => j.week.day.replace('{day}', String(value));

  return <ExperiencePage t={t} kicker={`${t.center} · ${m.name}`} headline={m.headline} lede={m.lede} notice={m.notice} back={href('experience')}>
    <section className="gc-pp-section gc-xp-work" data-block="work" aria-label={m.regionLabel}>
      <div className="gc-container gc-demo">
        <div className="gc-demo-stage gc-tm">
          <p className="gc-demo-owner" data-owner="example">{m.owner}</p>
          <div className="gc-tm-setup">
            <div>
              <p className="gc-demo-label" id="gc-tm-kind">{m.setupTitle}</p>
              <div className="gc-demo-choices" role="group" aria-labelledby="gc-tm-kind">
                {journeyKinds.map((kind) => <button key={kind} type="button" aria-pressed={kind === rules.kind} onClick={() => setRules({ ...rules, kind })}>{j.journeys[kind].name}</button>)}
              </div>
            </div>
            <div>
              <p className="gc-demo-label" id="gc-tm-wait">{j.build.waitLabel}</p>
              <div className="gc-demo-choices" role="group" aria-labelledby="gc-tm-wait">
                {waits.map((wait) => <button key={wait} type="button" aria-pressed={wait === rules.wait} onClick={() => setRules({ ...rules, wait })}>{j.build.waits[wait]}</button>)}
              </div>
            </div>
            <div>
              <p className="gc-demo-label" id="gc-tm-agreed">{j.week.agreedLabel}</p>
              <div className="gc-demo-choices" role="group" aria-labelledby="gc-tm-agreed">
                <button type="button" aria-pressed={!whatsapp} onClick={() => setWhatsapp(false)}>{j.week.agreed.email}</button>
                <button type="button" aria-pressed={whatsapp} onClick={() => setWhatsapp(true)}>{j.week.agreed.both}</button>
              </div>
            </div>
            <label className="gc-demo-check"><input type="checkbox" checked={rules.stopOnOrder} onChange={(event) => setRules({ ...rules, stopOnOrder: event.target.checked })} />{j.build.stopLabel}</label>
          </div>

          <div className="gc-tm-clock">
            <button type="button" className="gc-xp-play" onClick={toggle}>{playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}{playing ? m.pause : m.play}</button>
            <div className="gc-tm-track">
              <input type="range" min={0} max={lastDay} step={1} value={day} aria-label={m.dayLabel} aria-valuetext={dayName(day)}
                onChange={(event) => { setPlaying(false); setDay(Number(event.target.value)); }} />
              <ol aria-hidden="true">
                {days.map((value) => <li key={value} data-now={value === day}>
                  {value}
                  {acts.orderedOn === value && <small data-mark="order">{m.marks.order}</small>}
                  {acts.unsubscribedOn === value && <small data-mark="unsubscribe">{m.marks.unsubscribe}</small>}
                </li>)}
              </ol>
            </div>
          </div>

          <div className="gc-tm-act">
            <p id="gc-tm-act">{m.actLabel.replace('{day}', String(day))}</p>
            <div className="gc-demo-choices" role="group" aria-labelledby="gc-tm-act">
              <button type="button" aria-pressed={acts.orderedOn === day} onClick={() => act('orderedOn')}>{m.orders}</button>
              <button type="button" aria-pressed={acts.unsubscribedOn === day} onClick={() => act('unsubscribedOn')}>{m.unsubscribes}</button>
            </div>
            <button type="button" className="gc-xp-reset" onClick={restart}><RotateCcw size={15} aria-hidden />{m.reset}</button>
            <p className="gc-demo-hint">{m.actHint}</p>
          </div>

          <p className="gc-tm-verdict" role="status" data-verdict={verdict}><b>{dayName(day)}</b> {m.verdict[verdict]}</p>
          <div className="gc-tm-lanes">
            {([['chosen', chosen], ['nothing', plain]] as const).map(([lane, log]) => <div key={lane} className="gc-demo-screen" data-lane={lane}>
              <p className="gc-jr-head"><b>{m.lanes[lane]}</b><span>{m.sent[messagesIn(log)]}</span></p>
              <WeekLog t={j} log={log} text={text} />
            </div>)}
          </div>
          {journey && <Link className="gc-link gc-xp-on" to={withJourney(journey, rules)}>{m.edit}<ArrowRight size={16} aria-hidden /></Link>}
        </div>
        <FactCard fact={m.fact} />
      </div>
    </section>
  </ExperiencePage>;
}
