import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, StopCircle, Globe, Lock, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { attentionText } from '../attentionText';
import type { Tab } from '../engageWorkspace';
import type { ShopState } from '../settingsApi';
import { CONNECTIONS, otherAttention, sentenceOf, stateOf, tileText, type ConnectionId, type Sentence } from '../state/words';
import { PEOPLE_KEY, RECORDS_KEY, useWrittenTo } from '../state/useRecords';
import { useShopState } from '../state/useShopState';
import { useAttention } from '../useAttention';
import { AccountPage } from './AccountPage';
import { CONNECTION_ICON, ConnectionPanel, STATE_ICON } from './ConnectionPanel';
import { LwButton } from './parts';
import { PeopleRows } from './PeopleRows';
import { RecordsRows } from './RecordsRows';
import { RuleRows } from './RuleRows';
import type { RowProps, RuleId } from './RuleRow';
import { SenderRows } from './SenderRows';
import { SendingDialog, type SendingChange } from './SendingDialog';
import './people.css';
import './addCustomers.css';
import './settings.css';

/**
 * Settings of the new look: the state of the shop in one sentence and its four connections (LW-06), the three rules of every
 * email (LW-07), where answers go and who an email is from (LW-08), the button that stops all emails, who works here and what
 * changed (LW-09). What has no row yet is on a page behind this one.
 */
export function SettingsPage({ isAdmin, go }: { isAdmin: boolean; go: (tab: Tab) => void }): JSX.Element {
  const qc = useQueryClient();
  const query = useShopState(true);
  const others = otherAttention(useAttention(isAdmin).data ?? []);
  const [open, setOpen] = useState<ConnectionId | null>(null);
  const [change, setChange] = useState<SendingChange | null>(null);
  const [said, setSaid] = useState('');
  const [rule, setRule] = useState<RuleId | null>(null);
  /** The sentence above sends somebody to a row: its first field is then in sight and ready to type in. */
  const [sentTo, setSentTo] = useState<{ id: RuleId } | null>(null);
  useEffect(() => {
    if (!sentTo) return;
    const field = document.getElementById(`rule-${sentTo.id}`);
    field?.closest('li')?.scrollIntoView({ block: 'center' });
    field?.focus({ preventScroll: true });
  }, [sentTo]);
  const s = query.data;
  const row = { isAdmin, open: rule, setOpen: setRule, onSaved: setSaid };
  const rows = (state: ShopState): RowProps => ({ s: state, ...row });
  const byEmail = useWrittenTo() === 'you';
  const sentence = s && sentenceOf(s, others.filter((o) => o.severity === 'critical').length, new Date(), byEmail);
  /** When one thing could not be read, the others usually could not either. */
  const again = (): void => { void query.refetch(); for (const queryKey of [PEOPLE_KEY, RECORDS_KEY]) void qc.invalidateQueries({ queryKey }); };
  const act = (a: NonNullable<Sentence['action']>): void => {
    if (a.do === 'rules') go('settings-rules');
    else if (a.do === 'limit' || a.do === 'reply' || a.do === 'company') { setRule(a.do); setSentTo({ id: a.do }); }
    else if (a.do === 'let-go' || a.do === 'turn-on') setChange(a.do);
    else setOpen(a.do);
  };
  return (
    <div className="lw-settings">
      {!isAdmin && <p className="lw-lock"><Lock size={19} aria-hidden />Only an admin can change the settings.</p>}
      {s && sentence ? <State s={s} sentence={sentence} isAdmin={isAdmin} act={act} open={setOpen} /> : query.isError ? (
        <section className="lw-state" data-testid="state-failed">
          <div className="lw-state-head"><div><h2>I could not look just now</h2><p>Your emails and pop-ups are not affected by this.</p></div><LwButton onClick={again}>Try again</LwButton></div>
        </section>
      ) : <div className="lw-state lw-state-wait" role="status" aria-label="Looking at your connections" />}
      <p className="sr-only" role="status">{said}</p>

      {others.length > 0 && (
        <Part id="look" title="Needs you" text="What I noticed, and what helps.">
          {others.map((o) => {
            const { title, detail } = attentionText(o);
            return <li key={`${o.code}:${o.subject ?? ''}`} className={o.severity === 'critical' ? 'lw-set-red' : undefined}><div className="lw-set"><span className="lw-set-icon" aria-hidden><SettingIcon critical={o.severity === 'critical'} /></span><span><b>{title}</b><small>{detail}</small></span></div></li>;
          })}
        </Part>
      )}
      {(isAdmin || s) && (
        <Part id="emails" title="Emails" text="These rules hold for every email, whoever makes it.">
          {s ? <><RuleRows {...rows(s)} /><SenderRows {...rows(s)} /></> : !query.isError && <li className="lw-rules-wait" aria-hidden />}
          {isAdmin && <Row icon={SlidersHorizontal} title="More settings" text="Sender name, prices, time zone, and what your Messign contact sets up" onOpen={() => go('settings-rules')} testId="settings-rules" />}
          {isAdmin && s?.sending === 'on' && (
            <li>
              <div className="lw-set">
                <span className="lw-set-icon" aria-hidden><StopCircle size={22} strokeWidth={1.8} /></span>
                <span><b>Stop all emails</b><small>For an emergency. You can let them go again at any time</small></span>
                <LwButton className="lw-btn-red" onClick={() => setChange('stop')} aria-label="Stop all emails" testId="stop-emails">Stop</LwButton>
              </div>
            </li>
          )}
        </Part>
      )}
      {isAdmin && (
        <Part id="website" title="Website" text="Where your pop-ups and notifications appear.">
          <Row icon={Globe} title="Set up your website" text="The address, the code for your pages, and what visitors are asked" onOpen={() => go('site-setup')} testId="settings-website" />
        </Part>
      )}
      <Part id="people" title="People" text="Who works with you here."><PeopleRows {...row} /></Part>
      {isAdmin && <Part id="records" title="Records" text="For the day somebody asks."><RecordsRows /></Part>}
      <Part id="you" title="You" text="Your own account."><li className="lw-set-you"><AccountPage /></li></Part>

      {s && <ConnectionPanel open={open} state={s} isAdmin={isAdmin} onClose={() => setOpen(null)} onSetUp={() => { setOpen(null); go('site-setup'); }} />}
      {s && isAdmin && (
        <SendingDialog change={change} state={s} onClose={() => setChange(null)}
          onChanged={() => { setSaid(change === 'stop' ? 'All emails are stopped.' : 'Emails go out again.'); setChange(null); }} />
      )}
    </div>
  );
}

function State({ s, sentence, isAdmin, act, open }: {
  s: ShopState; sentence: Sentence; isAdmin: boolean; act: (a: NonNullable<Sentence['action']>) => void; open: (id: ConnectionId) => void;
}): JSX.Element {
  const { tone, title, text, list, action } = sentence;
  /** A member may look at a connection, but not change what goes out. */
  const may = action && (isAdmin || CONNECTIONS.some((c) => c.id === action.do));
  return (
    <section className={`lw-state lw-state-${tone}`} aria-label="Whether everything works" data-testid="state">
      <div className="lw-state-head">
        <div>
          <h2 id="state-title" tabIndex={-1}>{title}</h2>
          <p>{text}</p>
          {list && <ul>{list.map((l) => <li key={l}>{l}</li>)}</ul>}
        </div>
        {may && <LwButton kind="main" onClick={() => act(action)} testId="state-action">{action.label}</LwButton>}
      </div>
      <ul className="lw-tiles">
        {CONNECTIONS.map(({ id, name }) => {
          const st = stateOf(id, s);
          const [Icon, Sign] = [CONNECTION_ICON[id], STATE_ICON[st]];
          return (
            <li key={id}>
              <button type="button" className={`lw-conn lw-conn-${st}`} onClick={() => open(id)} data-testid={`connection-${id}`}>
                <span className="lw-set-icon" aria-hidden><Icon size={23} strokeWidth={1.8} /></span>
                <span><b>{name}</b><small><Sign size={16} strokeWidth={2.2} aria-hidden /><span>{tileText(id, s)}</span></small></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SettingIcon({ critical }: { critical: boolean }): JSX.Element {
  const Icon = STATE_ICON[critical ? 'bad' : 'wait'];
  return <Icon size={22} strokeWidth={1.8} />;
}

function Part({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }): JSX.Element {
  return (
    <section className="lw-part" id={`settings-${id}`} aria-labelledby={`settings-${id}-title`}>
      <div><h2 id={`settings-${id}-title`} tabIndex={-1}>{title}</h2><p>{text}</p></div>
      <ul>{children}</ul>
    </section>
  );
}

function Row({ icon: Icon, title, text, onOpen, testId }: { icon: LucideIcon; title: string; text: string; onOpen: () => void; testId: string }): JSX.Element {
  return (
    <li>
      <button type="button" className="lw-set" onClick={onOpen} data-testid={testId}>
        <span className="lw-set-icon" aria-hidden><Icon size={22} strokeWidth={1.8} /></span>
        <span><b>{title}</b><small>{text}</small></span>
        <ArrowRight size={20} aria-hidden />
      </button>
    </li>
  );
}
