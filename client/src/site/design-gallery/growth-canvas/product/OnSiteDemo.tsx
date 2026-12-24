import { useState, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { campaignArt } from '../CampaignArt';
import { DemoFrame } from './DemoParts';
import { onSiteSteps, type OnSiteDemoCopy, type OnSiteStep } from './onSiteCopy';
import { firstPopup, popupFormats, popupParts, shopEvents, shopPages, visitEvent, type Consent, type PopupDraft, type PopupPart, type ShopPage, type VisitEvent } from './onSiteExample';
import './onSiteDemo.css';

const places = ['bottom', 'top'] as const;
const looks = ['light', 'dark'] as const;
const focusOn = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

function Address({ site }: { site: string }) {
  return <p className="gc-site-url"><Lock size={12} aria-hidden /><span lang="en" dir="ltr">{site}</span></p>;
}

function Product({ t }: { t: OnSiteDemoCopy }) {
  return <>
    <img src={campaignArt.email} alt={t.imageAlt} width="960" height="720" decoding="async" />
    <p><b lang="en">{t.brand}</b><span>{t.product}</span></p>
  </>;
}

/** A pop-up laid out on a sample store: its format, heading and parts on one side, the result on the other. */
export function PopupEditor({ t, draft, onChange, image, site, name, body, button, code, mark, before, after }: {
  t: OnSiteDemoCopy; draft: PopupDraft; onChange: (draft: PopupDraft) => void;
  image: string; site: string; name: string; body: string; button: string; code: string; mark?: ReactNode;
  /** More controls, above and below the editor's own. */
  before?: ReactNode; after?: ReactNode;
}) {
  const { popup } = t;
  const { format, parts, headline } = draft;
  const has = (part: PopupPart) => parts.includes(part);
  const toggle = (part: PopupPart) => onChange({ ...draft, parts: has(part) ? parts.filter((item) => item !== part) : [...parts, part] });

  return <div className="gc-demo-split">
    <div className="gc-demo-controls">
      {before ?? <>
        <h3>{popup.title}</h3>
        <p className="gc-demo-hint">{popup.text}</p>
      </>}
      <p className="gc-demo-label" id="gc-site-format">{popup.formatLabel}</p>
      <div className="gc-demo-choices" role="group" aria-labelledby="gc-site-format">
        {popupFormats.map((id) => <button key={id} type="button" aria-pressed={format === id} onClick={() => onChange({ ...draft, format: id })}>{popup.formats[id]}</button>)}
      </div>
      <label className="gc-demo-field">{popup.headlineLabel}<input value={headline} maxLength={60} autoComplete="off" onChange={(event) => onChange({ ...draft, headline: event.target.value })} /></label>
      <p className="gc-demo-label" id="gc-site-parts">{popup.partsLabel}</p>
      <div role="group" aria-labelledby="gc-site-parts">
        {popupParts.map((id) => <label key={id} className="gc-demo-check"><input type="checkbox" checked={has(id)} onChange={() => toggle(id)} />{popup.parts[id]}</label>)}
      </div>
      {after}
    </div>
    <div className="gc-demo-screen">
      <p className="gc-site-draft"><span>{name}</span><b>{popup.draft}</b></p>
      <PopupWindow t={t} draft={draft} image={image} site={site} body={body} button={button} code={code} mark={mark} />
      <p className="gc-demo-label">{popup.note}</p>
    </div>
  </div>;
}

/** The pop-up over the sample store. */
export function PopupWindow({ t, draft: { format, parts, headline }, image, site, body, button, code, mark }: {
  t: OnSiteDemoCopy; draft: PopupDraft; image: string; site: string; body: string; button: string; code: string;
  /** The brand's name or logo, over the text. */
  mark?: ReactNode;
}) {
  return <div className="gc-site-window">
    <Address site={site} />
    <div className="gc-site-canvas">
      <img src={image} alt="" width="960" height="720" decoding="async" />
      <div className="gc-site-popup" data-format={format} role="group" aria-label={t.popup.previewLabel}>
        {parts.includes('image') && <img src={image} alt="" width="960" height="720" decoding="async" />}
        {mark && format !== 'bar' && <div className="gc-site-mark">{mark}</div>}
        {headline.trim() && <p><strong>{headline}</strong></p>}
        {format !== 'bar' && <p>{body}</p>}
        {parts.includes('coupon') && <code lang="en" dir="ltr">{code}</code>}
        {parts.includes('consent') && <small><i aria-hidden="true" />{t.popup.agree}</small>}
        {format !== 'bar' && <span className="gc-site-cta">{button}</span>}
      </div>
    </div>
  </div>;
}

/**
 * One visit to a sample store, seen by the visitor and by the team, in three steps. The store, the consent question and
 * the pop-up are drawings: the visitor of this page is never tracked, and nothing is stored or requested.
 */
export function OnSiteDemo({ t }: { t: OnSiteDemoCopy }) {
  const [step, setStep] = useState<OnSiteStep>('consent');
  const [consent, setConsent] = useState<Consent>('none');
  const [place, setPlace] = useState<typeof places[number]>('bottom');
  const [look, setLook] = useState<typeof looks[number]>('light');
  const [visit, setVisit] = useState<VisitEvent[]>([]);
  const [view, setView] = useState<'store' | 'log'>('store');
  const [popup, setPopup] = useState<PopupDraft>({ ...firstPopup, headline: t.popup.headline });

  const { consent: ask, store } = t;
  const page: ShopPage = visit[visit.length - 1]?.page ?? 'home';
  // Opening the store is the visit's first event. It takes the answer given before the visitor moves on.
  const events = visit.length ? visit : [visitEvent('home', consent)];

  const answer = (next: Consent) => {
    setConsent(next);
    focusOn(next === 'none' ? 'gc-site-accept' : 'gc-site-saved');
  };
  const go = (next: ShopPage) => {
    setVisit([...events, visitEvent(next, consent)]);
    focusOn(next === 'ordered' ? 'gc-site-done' : 'gc-site-next');
  };
  const restart = () => {
    setVisit([]);
    setView('store');
    focusOn('gc-site-next');
  };

  return <DemoFrame prefix="gc-site-step" steps={onSiteSteps} step={step} onStep={setStep} label={t.stepsLabel} names={t.steps}
    owner="engage" ownerText={t.owners[step]} next={t.next[step]}>
    {step === 'consent' && <div className="gc-demo-split">
      <div className="gc-demo-controls">
        <h3>{ask.title}</h3>
        <p className="gc-demo-hint">{ask.text}</p>
        <p className="gc-demo-label" id="gc-site-place">{ask.placeLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-site-place">
          {places.map((id) => <button key={id} type="button" aria-pressed={place === id} onClick={() => setPlace(id)}>{ask.places[id]}</button>)}
        </div>
        <p className="gc-demo-label" id="gc-site-look">{ask.lookLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-site-look">
          {looks.map((id) => <button key={id} type="button" aria-pressed={look === id} onClick={() => setLook(id)}>{ask.looks[id]}</button>)}
        </div>
      </div>
      <div className="gc-site-window" role="group" aria-label={t.windowLabel}>
        <Address site={t.site} />
        <div className="gc-site-stack" data-place={place}>
          <div className="gc-site-page"><Product t={t} /></div>
          <div className="gc-site-consent" data-look={look}>
            {consent === 'none' ? <>
              <p>{ask.question}</p>
              <div>
                <button type="button" onClick={() => answer('essential')}>{ask.reject}</button>
                <button type="button" id="gc-site-accept" data-main onClick={() => answer('all')}>{ask.accept}</button>
              </div>
            </> : <>
              <p className="gc-site-saved" id="gc-site-saved" tabIndex={-1} role="status">{ask.saved[consent]}</p>
              <div><button type="button" onClick={() => answer('none')}>{ask.change}</button></div>
            </>}
          </div>
        </div>
      </div>
    </div>}

    {step === 'store' && <>
      <div className="gc-demo-controls">
        <h3>{store.title}</h3>
        <p className="gc-demo-hint">{store.text}</p>
        <p className="gc-demo-label" id="gc-site-answer">{store.answerLabel}</p>
        <div className="gc-demo-choices" role="group" aria-labelledby="gc-site-answer">
          <button type="button" aria-pressed={consent === 'all'} onClick={() => setConsent('all')}>{store.answers.all}</button>
          <button type="button" aria-pressed={consent !== 'all'} onClick={() => setConsent('essential')}>{store.answers.essential}</button>
          <button type="button" disabled={visit.length === 0} onClick={restart}>{store.reset}</button>
        </div>
        {/* A phone shows one side at a time; wider screens show both and hide this switch. */}
        <div className="gc-demo-choices gc-site-views" role="group" aria-label={store.viewLabel}>
          {(['store', 'log'] as const).map((id) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{store.views[id]}</button>)}
        </div>
      </div>
      <div className="gc-site-both" data-view={view}>
        <div className="gc-site-window" role="group" aria-label={store.views.store}>
          <Address site={t.site} />
          <div className="gc-site-page">
            <Product t={t} />
            {page === 'ordered'
              ? <p className="gc-site-done" id="gc-site-done" tabIndex={-1}>{store.done}</p>
              : <button type="button" id="gc-site-next" className="gc-site-buy" onClick={() => go(shopPages[shopPages.indexOf(page) + 1]!)}>{store.actions[page]}</button>}
          </div>
        </div>
        <div className="gc-demo-screen gc-site-log" role="group" aria-label={store.views.log}>
          <p className="gc-demo-label">{store.logTitle}</p>
          <ol aria-live="polite">
            {events.map((event) => <li key={event.page} data-recorded={event.recorded}>
              <code lang="en" dir="ltr">{shopEvents[event.page]}</code><span>{event.recorded ? store.recorded : store.dropped}</span>
            </li>)}
          </ol>
          <p>{store.logNote}</p>
        </div>
      </div>
    </>}

    {step === 'popup' && <PopupEditor t={t} draft={popup} onChange={setPopup} image={campaignArt.email} site={t.site} body={t.popup.body} button={t.popup.button} name={t.popup.name} code="NIGHT10" />}
  </DemoFrame>;
}
