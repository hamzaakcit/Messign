import { useReducer, useState } from 'react';
import { Check, Lock, RotateCcw, X } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { campaignArt } from '../CampaignArt';
import { focusOn } from '../product/JourneyDemo';
import { onSiteCopy } from '../product/onSiteCopy';
import '../product/onSiteDemo.css';
import { demosCopy, type DemosCopy } from './demosCopy';
import { experienceCopy } from './experienceCopy';
import { ExperiencePage, FactCard, useHref } from './parts';
import { firstVisit, matchesAudience, storeAudiences, storePopups, storeProducts, visitStore, type StoreAction, type StoreProduct, type StoreVisit } from './storefrontExample';
import { useSiteMeta } from '../../../ui';
import './experienceDemos.css';

const pictures: Record<StoreProduct, string> = { night: campaignArt.email, body: campaignArt.story, set: campaignArt.social };

/** A small store on one side and what Messign would know of the visit on the other. All of it is local state. */
export function LivingStorefront() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  const t = experienceCopy[lang];
  const s = demosCopy[lang].store;
  const href = useHref();
  const [visit, act] = useReducer(visitStore, firstVisit);
  const [view, setView] = useState<'store' | 'team'>('store');
  useSiteMeta(s.title, s.lede);

  const money = new Intl.NumberFormat(locale.tag, { style: 'currency', currency: s.currency, maximumFractionDigits: 0 });
  // The pressed button often leaves the screen, so focus goes to the heading of what replaced it.
  const go = (action: StoreAction) => {
    act(action);
    focusOn('gc-ls-here');
  };

  return <ExperiencePage t={t} kicker={`${t.center} · ${s.name}`} headline={s.headline} lede={s.lede} notice={s.notice} back={href('experience')}>
    <section className="gc-pp-section gc-xp-work" data-block="work" aria-label={s.regionLabel}>
      <div className="gc-container gc-demo">
        <div className="gc-demo-stage">
          <p className="gc-demo-owner" data-owner="engage">{s.owner}</p>
          <div className="gc-xd-bar">
            <div>
              <p className="gc-demo-label" id="gc-sf-popup">{s.popupLabel}</p>
              <div className="gc-demo-choices" role="group" aria-labelledby="gc-sf-popup">
                {storePopups.map((id) => <button key={id} type="button" aria-pressed={visit.popup === id} onClick={() => act({ do: 'choose', popup: id })}>{s.popups[id]}</button>)}
              </div>
            </div>
            <button type="button" className="gc-xp-reset" onClick={() => { act({ do: 'reset' }); setView('store'); }}><RotateCcw size={15} aria-hidden />{s.reset}</button>
            {/* A phone shows one side at a time; wider screens show both and hide this switch. */}
            <div className="gc-demo-choices gc-site-views" role="group" aria-label={s.viewLabel}>
              {(['store', 'team'] as const).map((id) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{s.views[id]}</button>)}
            </div>
          </div>
          <div className="gc-sf-both" data-view={view}>
            <Store s={s} visit={visit} act={act} go={go} money={(value) => money.format(value)} ask={onSiteCopy[lang].demo.consent} />
            <Team s={s} visit={visit} />
          </div>
        </div>
        <FactCard fact={s.fact} />
      </div>
    </section>
  </ExperiencePage>;
}

function Store({ s, visit, act, go, money, ask }: {
  s: DemosCopy['store']; visit: StoreVisit; act: (action: StoreAction) => void; go: (action: StoreAction) => void; money: (value: number) => string;
  ask: { question: string; reject: string; accept: string };
}) {
  const { place, cart, popup, popupOpen, consent } = visit;
  const message = popup === 'none' ? null : s.popup[popup];
  const product = place === 'night' || place === 'body' || place === 'set' ? place : null;

  return <div className="gc-site-window gc-sf-store" role="group" aria-label={s.views.store}>
    <p className="gc-site-url"><Lock size={12} aria-hidden /><span lang="en" dir="ltr">{s.site}</span></p>
    <div className="gc-sf-page">
      <div className="gc-sf-nav">
        <b lang="en">Auréa Skin</b>
        <div role="group" aria-label={s.navLabel}>
          <button type="button" aria-pressed={place === 'home'} onClick={() => act({ do: 'visit', place: 'home' })}>{s.shop}</button>
          <button type="button" aria-pressed={place === 'cart'} onClick={() => act({ do: 'visit', place: 'cart' })}>{s.cart.replace('{count}', String(cart.length))}</button>
        </div>
      </div>

      <div className="gc-sf-view" data-place={product ? 'product' : place}>
        {place === 'home' && <>
          <h2 id="gc-ls-here" tabIndex={-1} className="sr-only">{s.shop}</h2>
          <ul className="gc-sf-shelf">
            {storeProducts.map((id) => <li key={id}><button type="button" onClick={() => go({ do: 'visit', place: id })}>
              <img src={pictures[id]} alt="" decoding="async" /><b>{s.products[id].name}</b><span>{money(s.products[id].price)}</span>
            </button></li>)}
          </ul>
        </>}
        {product && <>
          <img src={pictures[product]} alt={s.products[product].alt} decoding="async" />
          <h2 id="gc-ls-here" tabIndex={-1}>{s.products[product].name}</h2>
          <p>{money(s.products[product].price)}</p>
          {cart.includes(product)
            ? <button type="button" id="gc-sf-cart" className="gc-site-buy" onClick={() => go({ do: 'visit', place: 'cart' })}><Check size={15} aria-hidden />{s.added} · {s.cart.replace('{count}', String(cart.length))}</button>
            : <button type="button" className="gc-site-buy" onClick={() => { act({ do: 'add', product }); focusOn('gc-sf-cart'); }}>{s.add}</button>}
          <button type="button" className="gc-sf-quiet" onClick={() => go({ do: 'visit', place: 'home' })}>{s.back}</button>
        </>}
        {place === 'cart' && <>
          <h2 id="gc-ls-here" tabIndex={-1}>{s.cartTitle}</h2>
          {cart.length ? <>
            <ul className="gc-sf-cart">{cart.map((id) => <li key={id}><img src={pictures[id]} alt="" decoding="async" /><b>{s.products[id].name}</b><span>{money(s.products[id].price)}</span></li>)}</ul>
            <button type="button" className="gc-site-buy" onClick={() => go({ do: 'order' })}>{s.order}</button>
          </> : <p>{s.cartEmpty}</p>}
          <button type="button" className="gc-sf-quiet" onClick={() => go({ do: 'visit', place: 'home' })}>{s.back}</button>
        </>}
        {place === 'ordered' && <>
          <h2 id="gc-ls-here" tabIndex={-1}>{s.ordered}</h2>
          <button type="button" className="gc-sf-quiet" onClick={() => go({ do: 'visit', place: 'home' })}>{s.back}</button>
        </>}

        {message && popupOpen && <div className="gc-sf-popup" role="group" aria-label={s.popup.label}>
          <button type="button" className="gc-sf-x" aria-label={s.popup.close} onClick={() => go({ do: 'dismiss' })}><X size={16} aria-hidden /></button>
          <strong id="gc-sf-popup-title" tabIndex={-1}>{message.headline}</strong>
          <p>{message.body}</p>
          {message.code && <code lang="en" dir="ltr">{message.code}</code>}
          <button type="button" className="gc-site-buy" onClick={() => go({ do: 'click' })}>{message.button}</button>
        </div>}
      </div>

      {consent === 'none'
        ? <div className="gc-site-consent">
          <p>{ask.question}</p>
          <div>
            {(['essential', 'all'] as const).map((id) => <button key={id} type="button" data-main={id === 'all' || undefined}
              onClick={() => { act({ do: 'answer', consent: id }); focusOn(message && !visit.popupSeen ? 'gc-sf-popup-title' : 'gc-ls-here'); }}>{id === 'all' ? ask.accept : ask.reject}</button>)}
          </div>
        </div>
        : <button type="button" className="gc-sf-quiet gc-sf-later" onClick={() => go({ do: 'return' })}>{s.later}</button>}
    </div>
  </div>;
}

/** The same visit in three layers, each built on the one above it. */
function Team({ s, visit }: { s: DemosCopy['store']; visit: StoreVisit }) {
  const { popup, popupOpen, consent, events } = visit;
  const showing = popup === 'none' ? s.showing.none : consent === 'none' ? s.showing.waiting
    : popupOpen ? s.showing.open.replace('{name}', s.popups[popup]) : s.showing.closed;
  const about = (event: StoreVisit['events'][number]) =>
    !event.about ? '' : event.about in s.about ? s.about[event.about as keyof typeof s.about] : s.products[event.about as StoreProduct].name;

  return <div className="gc-demo-screen gc-sf-team" role="group" aria-label={s.views.team}>
    <section aria-labelledby="gc-sf-layer-1"><h2 id="gc-sf-layer-1">{s.layers[0]}</h2><p className="gc-sf-showing" role="status">{showing}</p></section>
    <section aria-labelledby="gc-sf-layer-2">
      <h2 id="gc-sf-layer-2">{s.layers[1]}</h2>
      {/* Newest first, so the latest step is in view without scrolling. */}
      <ol className="gc-sf-events" tabIndex={0} aria-label={s.layers[1]} aria-live="polite">
        {events.map((event, index) => <li key={index} data-recorded={event.recorded}>
          <code lang="en" dir="ltr">{event.name}</code><small>{[about(event), s.visit.replace('{n}', String(event.visit))].filter(Boolean).join(' · ')}</small>
          <span>{event.recorded ? s.recorded : s.dropped}</span>
        </li>).reverse()}
      </ol>
      <p className="gc-sf-note">{s.dropNote}</p>
    </section>
    <section aria-labelledby="gc-sf-layer-3">
      <h2 id="gc-sf-layer-3">{s.layers[2]}</h2>
      <ul className="gc-sf-audiences">{storeAudiences.map((id) => {
        const match = matchesAudience(id, visit);
        return <li key={id} data-match={match}><b>{s.audiences[id][0]}</b><small>{s.audiences[id][1]}</small><span>{match && <Check size={13} aria-hidden />}{match ? s.match : s.noMatch}</span></li>;
      })}</ul>
      <p className="gc-sf-note" role="status">{matchesAudience('left', visit) && s.opportunity}</p>
    </section>
  </div>;
}
