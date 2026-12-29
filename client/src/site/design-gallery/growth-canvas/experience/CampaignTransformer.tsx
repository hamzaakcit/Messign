import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../../i18n/LocaleContext';
import { channelArt, runner } from '../media';
import { smsCount } from '../product/smsExample';
import { demosCopy } from './demosCopy';
import { experienceCopy } from './experienceCopy';
import { ExperiencePage, FactCard, useHref } from './parts';
import { useSiteMeta } from '../../../ui';
import './experienceDemos.css';

export const transformerChannels = ['email', 'whatsapp', 'sms', 'push'] as const;
export type TransformerChannel = typeof transformerChannels[number];
const offers = [10, 15, 20] as const;

/**
 * Moves the parts two channels share from where they were to where they are, so the eye can follow the campaign. Only a
 * change of channel moves anything; with reduced motion, or without the browser's animation support, the parts just change.
 */
function useMorph(channel: TransformerChannel) {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<{ channel: TransformerChannel; places: Map<string, DOMRect> }>();
  useLayoutEffect(() => {
    const root = box.current!;
    const parts = [...root.querySelectorAll<HTMLElement>('[data-part]')];
    const origin = root.getBoundingClientRect();
    const places = new Map(parts.map((part) => {
      const at = part.getBoundingClientRect();
      return [part.dataset.part!, new DOMRect(at.x - origin.x, at.y - origin.y, at.width, at.height)] as const;
    }));
    const before = last.current;
    last.current = { channel, places };
    if (!before || before.channel === channel || !root.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    for (const part of parts) {
      const to = places.get(part.dataset.part!)!;
      const from = before.places.get(part.dataset.part!);
      part.animate(from
        ? [{ transformOrigin: '0 0', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)${part.dataset.part === 'picture' ? ` scale(${from.width / to.width}, ${from.height / to.height})` : ''}` }, { transformOrigin: '0 0', transform: 'none' }]
        : [{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  });
  return box;
}

/** One offer as four channels would carry it. The words change with the channel; nothing is generated or sent. */
export function CampaignTransformer() {
  const locale = useLocale();
  const lang = locale.id === 'tr' ? 'tr' : 'en';
  // The sample name belongs to the language, so a change of language starts the sample again.
  return <Transformer key={lang} lang={lang} />;
}

function Transformer({ lang }: { lang: 'en' | 'tr' }) {
  const locale = useLocale();
  const t = experienceCopy[lang];
  const c = demosCopy[lang].transformer;
  const href = useHref();
  const [channel, setChannel] = useState<TransformerChannel>('email');
  const [percent, setPercent] = useState<typeof offers[number]>(15);
  const [name, setName] = useState(c.sampleName);
  const box = useMorph(channel);
  useSiteMeta(c.title, c.lede);

  const { from, subject, headline, body, action, foot, changes, owner } = c.channels[channel];
  const who = name.trim();
  // Without a name, a greeting falls back and the other places leave the name out.
  const fill = (text: string) => (who ? text : text.replace(/^(Hi|Merhaba) \{name\}/, c.noName.greeting).replace('{name}, ', ''))
    .replace('{name}', who).replace('{percent}', String(percent)).replace('{code}', `RUN${percent}`);
  const words = fill(body);
  const count = smsCount(words);
  const machine = href('journeyTimeMachine');
  const untouched = channel === 'email' && percent === 15 && name === c.sampleName;
  const reset = () => {
    setChannel('email');
    setPercent(15);
    setName(c.sampleName);
  };

  return <ExperiencePage t={t} kicker={`${t.center} · ${c.name}`} headline={c.headline} lede={c.lede} notice={c.notice} back={href('experience')}>
    <section className="gc-pp-section gc-xp-work" data-block="work" aria-label={c.regionLabel}>
      <div className="gc-container gc-demo">
        <div className="gc-demo-stage">
          <div className="gc-xd-channels" role="group" aria-label={c.channelLabel}>
            {transformerChannels.map((id) => <button key={id} type="button" aria-pressed={channel === id} onClick={() => setChannel(id)}>
              <img src={channelArt[id]} alt="" width="24" height="24" />{c.channels[id].name}
            </button>)}
          </div>
          <div className="gc-demo-split">
            <div className="gc-demo-controls">
              <p className="gc-demo-label" id="gc-ct-offer">{c.offerLabel}</p>
              <div className="gc-demo-choices" role="group" aria-labelledby="gc-ct-offer">
                {offers.map((value) => <button key={value} type="button" aria-pressed={percent === value} onClick={() => setPercent(value)}>{c.offer.replace('{percent}', String(value))}</button>)}
              </div>
              <label className="gc-demo-field">{c.nameLabel}<input value={name} maxLength={24} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
              <button type="button" className="gc-xp-reset" disabled={untouched} onClick={reset}><RotateCcw size={15} aria-hidden />{c.reset}</button>
              <div className="gc-ct-changes" aria-live="polite">
                <h2>{c.changesTitle.replace('{channel}', c.channels[channel].name)}</h2>
                <ul className="gc-pp-checks">{changes.map((line) => <li key={line}><Check size={15} aria-hidden />{line}</li>)}</ul>
              </div>
              <p className="gc-demo-hint">{c.keeps}</p>
            </div>
            <div className="gc-demo-screen gc-ct-stage">
              <p className="gc-demo-owner" data-owner={channel === 'sms' ? 'example' : 'engage'}>{owner}</p>
              <div className="gc-ct-piece" data-channel={channel} ref={box}>
                <p className="gc-ct-brand" data-part="brand"><i aria-hidden="true">S</i><b lang="en">{c.brand}</b><small>{who || channel !== 'email' ? fill(from) : c.noName.from}</small></p>
                <div className="gc-ct-card">
                  {subject && <p className="gc-ct-subject" data-part="subject">{who ? fill(subject) : fill(c.noName.email)}</p>}
                  {(channel === 'email' || channel === 'push') && <img data-part="picture" src={runner} alt={c.alt} width="640" height="304" decoding="async" />}
                  {headline && <p className="gc-ct-headline" data-part="headline">{fill(headline)}</p>}
                  <p className="gc-ct-body" data-part="body" data-testid="ct-body">{words}</p>
                  {action && <span className="gc-ct-action" data-part="action">{action}</span>}
                  {foot && <small className="gc-ct-foot" data-part="foot">{foot}</small>}
                </div>
                {channel === 'sms' && <p className="gc-ct-count" data-part="count">{(count.parts === 1 ? c.count.one : c.count.many)
                  .replace('{length}', new Intl.NumberFormat(locale.tag).format(count.length)).replace('{parts}', String(count.parts))}</p>}
              </div>
            </div>
          </div>
          {machine && <Link className="gc-link gc-xp-on" to={machine}>{c.next}<ArrowRight size={16} aria-hidden /></Link>}
        </div>
        <FactCard fact={c.fact} />
      </div>
    </section>
  </ExperiencePage>;
}
