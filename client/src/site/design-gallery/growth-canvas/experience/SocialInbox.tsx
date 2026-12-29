import { useState } from 'react';
import { ChevronRight, RotateCcw, UserRound } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { campaignArt } from '../CampaignArt';
import { channelArt } from '../media';
import { focusOn } from '../product/JourneyDemo';
import { demosCopy } from './demosCopy';
import { experienceCopy } from './experienceCopy';
import { conversationIds, conversations, inboxFilters, inFilter, tones, type ConversationId, type InboxFilter, type Status } from './inboxExample';
import { ExperiencePage, FactCard, useHref } from './parts';
import { useSiteMeta } from '../../../ui';
import './experienceDemos.css';

/** Comments and messages in one list. An illustration: Messign has no such inbox, and nothing here is posted. */
export function SocialInbox() {
  const lang = useLocale().id === 'tr' ? 'tr' : 'en';
  // The prepared answers belong to the language, so a change of language starts the sample again.
  return <Inbox key={lang} lang={lang} />;
}

function Inbox({ lang }: { lang: 'en' | 'tr' }) {
  const t = experienceCopy[lang];
  const x = demosCopy[lang].inbox;
  const href = useHref();
  const prepared = () => Object.fromEntries(conversationIds.map((id) => [id, x.conversations[id].short ?? ''])) as Record<ConversationId, string>;
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [open, setOpen] = useState<ConversationId>('texture');
  const [status, setStatus] = useState<Partial<Record<ConversationId, Status>>>({});
  const [replies, setReplies] = useState(prepared);
  useSiteMeta(x.title, x.lede);

  const statusOf = (id: ConversationId): Status => status[id] ?? 'waiting';
  const shown = conversationIds.filter((id) => inFilter(id, filter, statusOf(id)));
  const waiting = conversationIds.filter((id) => statusOf(id) === 'waiting').length;
  const { channel, kind, person } = conversations[open];
  const talk = x.conversations[open];
  const now = statusOf(open);
  const settle = (next: Status) => {
    setStatus({ ...status, [open]: next });
    focusOn('gc-si-state');
  };
  const restart = () => {
    setFilter('all');
    setOpen('texture');
    setStatus({});
    setReplies(prepared());
  };

  return <ExperiencePage t={t} kicker={`${t.center} · ${x.name}`} headline={x.headline} lede={x.lede} notice={x.notice} back={href('experience')}>
    <section className="gc-pp-section gc-xp-work" data-block="work" aria-label={x.regionLabel}>
      <div className="gc-container gc-demo">
        <div className="gc-demo-stage">
          <p className="gc-demo-owner" data-owner="example">{x.owner}</p>
          <div className="gc-xd-bar">
            <div className="gc-demo-choices" role="group" aria-label={x.filterLabel}>
              {inboxFilters.map((id) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{x.filters[id]}{id === 'waiting' && ` (${waiting})`}</button>)}
            </div>
            <button type="button" className="gc-xp-reset" onClick={restart}><RotateCcw size={15} aria-hidden />{x.reset}</button>
          </div>
          <div className="gc-demo-screen gc-si">
            <div className="gc-si-list" role="group" aria-label={x.listLabel}>
              {shown.map((id) => {
                const item = conversations[id];
                return <button key={id} type="button" aria-pressed={open === id} onClick={() => setOpen(id)}>
                  <img src={channelArt[item.channel]} alt={x.channels[item.channel]} width="24" height="24" />
                  <span><b>{x.conversations[id].who}</b><small>{x.kinds[item.kind]}</small><em>{x.conversations[id].text}</em></span>
                  <i data-status={statusOf(id)}>{x.statuses[statusOf(id)]}</i><ChevronRight size={15} aria-hidden />
                </button>;
              })}
              {!shown.length && <p>{x.none}</p>}
            </div>
            <div className="gc-si-talk" data-open={open}>
              <div className="gc-si-about">
                <p><b>{talk.who}</b><span>{x.channels[channel]} · {x.kinds[kind]}</span></p>
                {kind === 'comment' && <p className="gc-si-post"><img src={campaignArt.social} alt={x.alt} width="640" height="640" decoding="async" /><span><small>{x.under}</small>{x.post}</span></p>}
              </div>
              <p className="gc-si-text">{talk.text}</p>
              <p className="gc-si-state" id="gc-si-state" tabIndex={-1} role="status" data-status={now}>{now === 'waiting' ? x.statuses.waiting : x.result[now]}</p>
              {now !== 'person' && (person
                ? <p className="gc-si-why"><UserRound size={17} aria-hidden />{talk.why}</p>
                : <>
                  <div className="gc-si-tones" role="group" aria-label={x.toneLabel}>
                    <span aria-hidden="true">{x.toneLabel}</span>
                    {tones.map((id) => <button key={id} type="button" disabled={now === 'ready'} aria-pressed={replies[open] === talk[id]} onClick={() => setReplies({ ...replies, [open]: talk[id]! })}>{x.tones[id]}</button>)}
                  </div>
                  <label className="gc-si-reply">{x.replyLabel}<textarea rows={3} maxLength={300} readOnly={now === 'ready'} value={replies[open]} onChange={(event) => setReplies({ ...replies, [open]: event.target.value })} /></label>
                  {!replies[open].trim() && <p className="gc-si-empty" role="status">{x.empty}</p>}
                </>)}
              <div className="gc-si-actions">
                {now === 'waiting' ? <>
                  {!person && <button type="button" data-main disabled={!replies[open].trim()} onClick={() => settle('ready')}>{x.ready}</button>}
                  <button type="button" data-main={person || undefined} onClick={() => settle('person')}>{x.pass}</button>
                </> : <button type="button" onClick={() => settle('waiting')}>{x.reopen}</button>}
              </div>
            </div>
          </div>
        </div>
        <FactCard fact={x.fact} />
      </div>
    </section>
  </ExperiencePage>;
}
