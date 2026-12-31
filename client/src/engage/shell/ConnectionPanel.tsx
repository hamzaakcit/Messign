import { useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AtSign, Check, AlertCircle, Clock, Copy, Globe, Hand, Plus, RefreshCw, ShieldCheck, ShoppingBasket, Store, X, type LucideIcon } from 'lucide-react';
import { checkEmailDomain, checkIys, type ConnectionState, type ShopState, type SiteState } from '../settingsApi';
import {
  CONNECTIONS, iysHelp, mainSite, moment, recordLines, recordsNote, site, siteHelp, STORE_NOTE, tileText, type ConnectionId, type RecordLine,
} from '../state/words';
import { STATE_KEY } from '../state/useShopState';
import { ATTENTION_KEY } from '../useAttention';
import { LwButton } from './parts';

/** One connection at the side of Settings (LW-06): whether it works, what it is for, and what to do when it does not. */

export const CONNECTION_ICON: Record<ConnectionId, LucideIcon> = { website: Globe, store: Store, email: AtSign, iys: ShieldCheck };
export const STATE_ICON: Record<ConnectionState, LucideIcon> = { ok: Check, wait: Clock, bad: AlertCircle, none: Plus };

export function ConnectionPanel({ open, state, isAdmin, onClose, onSetUp }: {
  open: ConnectionId | null; state: ShopState; isAdmin: boolean; onClose: () => void; onSetUp: () => void;
}): JSX.Element {
  /** The focus goes back to the tile it came from. */
  const from = useRef<ConnectionId | null>(null);
  if (open) from.current = open;
  const goBack = (e: Event): void => {
    e.preventDefault();
    document.querySelector<HTMLElement>(`[data-testid="connection-${from.current}"]`)?.focus({ preventScroll: true });
  };
  const c = CONNECTIONS.find((x) => x.id === open);
  const Icon = c && CONNECTION_ICON[c.id];
  return (
    <Dialog.Root open={open !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-side" aria-describedby={undefined} onCloseAutoFocus={goBack} data-testid="connection-panel">
          {c && Icon && (
            <>
              <header className="lw-side-head">
                <span className="lw-side-icon" aria-hidden><Icon size={28} strokeWidth={1.8} /></span>
                <div><Dialog.Title>{c.name}</Dialog.Title><p>{under(c.id, state)}</p></div>
              </header>
              <div className="lw-side-body" key={c.id}>
                {c.id === 'website' ? <Website s={state} isAdmin={isAdmin} onSetUp={onSetUp} />
                  : c.id === 'store' ? <StoreBody s={state} isAdmin={isAdmin} />
                    : c.id === 'email' ? <Address s={state} isAdmin={isAdmin} /> : <Iys s={state} isAdmin={isAdmin} />}
                {!isAdmin && <p className="lw-foot">Only an admin of your shop can change this.</p>}
              </div>
            </>
          )}
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function under(id: ConnectionId, s: ShopState): string {
  const { website, email } = s.connections;
  if (id === 'website') return website.sites.length > 1 ? `${website.sites.length} addresses` : website.sites[0] ? site(website.sites[0].origin) : 'Pop-ups and notifications';
  if (id === 'store') return 'Baskets and orders';
  return id === 'email' ? email.domain ?? 'Where your emails come from' : 'Turkey’s register of who agreed';
}

function Answer({ state, title, children }: { state: ConnectionState; title: string; children?: ReactNode }): JSX.Element {
  const Icon = STATE_ICON[state];
  return (
    <div className={`lw-answer lw-answer-${state === 'ok' ? 'yes' : state}`} data-testid="connection-answer">
      <span className="lw-dialog-icon" aria-hidden><Icon size={21} strokeWidth={2} /></span>
      <div><b>{title}</b>{children && <small>{children}</small>}</div>
    </div>
  );
}

/** Copies a ready message for a colleague. When the browser does not allow it, the text is shown to copy by hand. */
function CopyNote({ text, label, testId }: { text: string; label: string; testId: string }): JSX.Element {
  const [done, setDone] = useState<'copied' | 'by-hand' | null>(null);
  const copy = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(text); setDone('copied'); } catch { setDone('by-hand'); }
  };
  return (
    <>
      <LwButton onClick={() => void copy()} testId={testId}><Copy size={18} aria-hidden />{label}</LwButton>
      <p className="lw-hint lw-said" role="status">{done === 'copied' ? 'Copied. Paste it into an email or a chat.' : done && 'Your browser did not let me copy it. Here it is:'}</p>
      {done === 'by-hand' && <textarea className="lw-input lw-note" readOnly rows={8} value={text} aria-label="The message for your colleague" onFocus={(e) => e.target.select()} />}
    </>
  );
}

function Website({ s, isAdmin, onSetUp }: { s: ShopState; isAdmin: boolean; onSetUp: () => void }): JSX.Element {
  const { sites } = s.connections.website;
  const main = mainSite(sites);
  if (!main) {
    return (
      <>
        <Answer state="none" title="Not connected yet">Then your pop-ups can appear, and you see what visitors do.</Answer>
        {isAdmin && <div className="lw-side-do"><LwButton kind="main" onClick={onSetUp} testId="connection-set-up">Connect your website</LwButton></div>}
      </>
    );
  }
  const others = sites.filter((w) => w.id !== main.id);
  return (
    <>
      <Site w={main} s={s} />
      {others.length > 0 && (
        <>
          <h3>Your other addresses</h3>
          <ul className="lw-checks">{others.map((w) => <Line key={w.id} state={w.state} title={site(w.origin)}>{tileText('website', only(s, w))}</Line>)}</ul>
        </>
      )}
      {isAdmin && <div className="lw-side-do"><LwButton kind={main.state === 'ok' ? 'quiet' : 'main'} onClick={onSetUp} testId="connection-set-up">Open the website setup</LwButton></div>}
    </>
  );
}
/** The same words for one address of several. */
const only = (s: ShopState, w: SiteState): ShopState => ({ ...s, connections: { ...s.connections, website: { state: w.state, sites: [w] } } });

function Site({ w, s }: { w: SiteState; s: ShopState }): JSX.Element {
  const help = siteHelp(w);
  return (
    <>
      <Answer state={w.state} title={w.state === 'ok' ? 'It works' : tileText('website', only(s, w))}>{w.lastVisitAt && w.state === 'ok' ? `Last visit ${moment(w.lastVisitAt)}` : undefined}</Answer>
      {help ? <p className="lw-side-text">{help}</p> : <p className="lw-hint">A visit counts here when the visitor agreed to it.</p>}
    </>
  );
}

function Line({ state, title, children }: { state: ConnectionState; title: ReactNode; children?: ReactNode }): JSX.Element {
  const Icon = STATE_ICON[state];
  return <li className={`lw-check-${state}`}><span aria-hidden><Icon size={17} strokeWidth={2.2} /></span><div><b>{title}</b>{children && <small>{children}</small>}</div></li>;
}

function StoreBody({ s, isAdmin }: { s: ShopState; isAdmin: boolean }): JSX.Element {
  const { state, reason, lastOrderAt, lastCartAt } = s.connections.store;
  const none = state === 'none';
  const last = (at: string | null): string => (at ? `Last one ${moment(at)}` : none ? 'I wait for the first one' : 'None in the last three months');
  return (
    <>
      {none ? <Answer state="none" title="Not connected yet">Then I know about full baskets and orders.</Answer>
        : <Answer state={state} title={state === 'ok' ? 'It works' : reason === 'no_order' ? 'Orders do not arrive yet' : 'It has been quiet'}>
          {state === 'ok' ? tileText('store', s) : reason === 'no_order' ? 'Baskets do. Without the orders a reminder could reach somebody who already bought.' : 'If your store had orders since then, something is broken there.'}
        </Answer>}
      <h3>What your store tells me</h3>
      <ul className="lw-checks lw-checks-plain">
        <li><span aria-hidden><ShoppingBasket size={17} strokeWidth={2} /></span><div><b>Somebody changed a basket</b><small>{last(lastCartAt)}</small></div></li>
        <li><span aria-hidden><Check size={17} strokeWidth={2.2} /></span><div><b>Somebody ordered</b><small>{last(lastOrderAt)}</small></div></li>
      </ul>
      <p className="lw-hint">With the second one I know when to stop a reminder. Orders from a customer file do not count here.</p>
      {isAdmin && state !== 'ok' && (
        <>
          <p className="lw-side-text">{none ? 'This is a job for the person who looks after your store. Send them this message:' : 'Ask the person who looks after your store. This message says what I need:'}</p>
          <div className="lw-side-do"><CopyNote text={STORE_NOTE} label="Copy a message for them" testId="store-note" /></div>
        </>
      )}
    </>
  );
}

const status = (err: unknown): number | undefined => (err as { status?: number }).status;

/** Both checks look now, and what they find is on the page at once. */
function useCheck<T>(run: () => Promise<T>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: STATE_KEY });
      void qc.invalidateQueries({ queryKey: ATTENTION_KEY });
      void qc.invalidateQueries({ queryKey: ['engage', 'email-domain'] });
    },
  });
}

function Address({ s, isAdmin }: { s: ShopState; isAdmin: boolean }): JSX.Element {
  const e = s.connections.email;
  const names = e.records?.dkim.map((d) => d.selector) ?? [];
  const [typed, setTyped] = useState(names.join(', '));
  const [wrong, setWrong] = useState(false);
  const list = typed.split(/[\s,;]+/).filter(Boolean);
  const check = useCheck(() => checkEmailDomain(list));
  if (e.reason === 'no_account' || !e.domain) {
    return (
      <>
        <Answer state="none" title="Not connected yet">Then your emails arrive in your own name.</Answer>
        <p className="lw-side-text">Your emails come from your own address, for example hello@mail.yourshop.com. Your Messign contact connects it with you. You never type a password here.</p>
      </>
    );
  }
  if (e.reason === 'several_accounts') return <Answer state="bad" title="Two addresses are active">Only one can send. Your Messign contact turns the other one off.</Answer>;

  const lines = e.records && recordLines(e.domain, e.records);
  const bad = lines?.filter((l) => !l.ok) ?? [];
  const waits = s.sending === 'on' && s.sendMode === 'live' && e.state !== 'ok';
  const title = e.state === 'ok' ? 'It works' : e.reason === 'not_checked' ? 'Not checked yet' : e.reason === 'check_old' ? 'It has to be checked again' : tileText('email', s);
  const submit = (): void => { const no = list.length === 0; setWrong(no); if (no) document.getElementById('dkim-names')?.focus(); else check.mutate(); };
  const field = (
    <>
      <label className="lw-label" htmlFor="dkim-names">Names of the signature records<small>Your Messign contact gives you these, for example s1, s2</small></label>
      <input id="dkim-names" className="lw-input" value={typed} onChange={(ev) => { setTyped(ev.target.value); setWrong(false); }} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={wrong || undefined} aria-describedby={wrong ? 'dkim-wrong' : undefined} data-testid="dkim-names" />
      {wrong && <p id="dkim-wrong" role="alert" className="lw-problem">Enter at least one name. Without it I cannot find the signature.</p>}
    </>
  );
  return (
    <>
      <Answer state={e.state} title={title}>{e.checkedAt ? `Checked ${moment(e.checkedAt)}.` : 'I look whether inboxes can trust this address.'}{waits && ' Your emails wait until this is solved.'}</Answer>
      <dl className="lw-pairs"><div><dt>Emails come from</dt><dd>{e.senderName && <>{e.senderName}<br /></>}{e.from}</dd></div></dl>
      {lines && (
        <>
          <h3>What inboxes look for</h3>
          <ul className="lw-checks" data-testid="records">{lines.map((l) => <RecordItem key={l.id} l={l} />)}</ul>
        </>
      )}
      {bad.some((l) => l.add.length) && <p className="lw-hint">Add them where your website address is managed. It can take up to a day until I see them.</p>}
      {isAdmin && (
        <>
          {names.length === 0 ? field : <details className="lw-their-data"><summary>Change the names of the signature records<Plus size={18} aria-hidden /></summary>{field}</details>}
          <div className="lw-side-do">
            {check.isError && <p role="alert" className="lw-problem">{status(check.error) === 429 ? 'I looked a moment ago. Wait ten seconds and try again.' : status(check.error) === 400 ? 'One of the names is not right. They have letters, digits and dots only.' : status(check.error) === 409 ? (check.error as Error).message : 'I could not look just now. Try again.'}</p>}
            <LwButton kind={e.state === 'ok' ? 'quiet' : 'main'} onClick={submit} disabled={check.isPending} testId="check-address"><RefreshCw size={18} aria-hidden />{check.isPending ? 'Looking…' : 'Check it now'}</LwButton>
            <p className="lw-hint lw-said" role="status">{check.isSuccess && !check.isPending && (e.state === 'ok' ? 'I looked just now. Everything is there.' : bad.length ? `I looked just now. ${bad.length === 1 ? 'One thing is' : `${bad.length} things are`} still missing.` : '')}</p>
            {bad.length > 0 && <CopyNote text={recordsNote(e.domain, lines!)} label="Copy a message for a colleague" testId="records-note" />}
          </div>
        </>
      )}
    </>
  );
}

function RecordItem({ l }: { l: RecordLine }): JSX.Element {
  return (
    <Line state={l.ok ? 'ok' : 'bad'} title={<>{l.plain} <em>{l.tech}</em></>}>
      {l.problem}
      {l.add.map((a) => (
        <span className="lw-record" key={a.name}>
          <span>Type</span><code>{a.type}</code><span>Name</span><code>{a.name}</code><span>Value</span>{a.value.startsWith('v=') ? <code>{a.value}</code> : <i>{a.value}</i>}
        </span>
      ))}
    </Line>
  );
}

const IYS_SAYS: Record<string, string> = {
  ok: 'İYS answered, and it knows your brand.', unreachable: 'I could not reach İYS just now. Try again in a few minutes.',
  brand_not_found: 'İYS answered, but it does not know your brand number. Tell your Messign contact.',
};

function Iys({ s, isAdmin }: { s: ShopState; isAdmin: boolean }): JSX.Element {
  const { state, lastPullAt, data } = s.connections.iys;
  const check = useCheck(checkIys);
  const none = state === 'none';
  const help = iysHelp(data);
  return (
    <>
      {none ? <Answer state="none" title="Not connected yet">Your Messign contact adds it with you. You never type the password here.</Answer>
        : <Answer state={state} title={state === 'ok' ? 'It works' : tileText('iys', s)}>{lastPullAt ? `Last answer ${moment(lastPullAt)}` : undefined}</Answer>}
      {help.map((h) => <p className="lw-side-text" key={h}>{h}</p>)}
      <p className="lw-side-text">İYS is Turkey’s register of who agreed to commercial messages.</p>
      <h3>{none ? 'What it will do' : 'What it does'}</h3>
      <ul className="lw-checks lw-checks-plain">
        <li><span aria-hidden><Hand size={17} strokeWidth={2} /></span><div><b>Somebody says no in İYS</b><small>I ask İYS every ten minutes. From then on they get no more campaigns from you.</small></div></li>
        <li><span aria-hidden><RefreshCw size={17} strokeWidth={2} /></span><div><b>Somebody unsubscribes from your emails</b><small>I tell İYS.</small></div></li>
      </ul>
      {isAdmin && !none && (
        <div className="lw-side-do">
          {check.isError && <p role="alert" className="lw-problem">{status(check.error) === 429 ? 'I asked a moment ago. Wait a little and try again.' : 'I could not ask İYS just now. Try again.'}</p>}
          <LwButton onClick={() => check.mutate()} disabled={check.isPending} testId="check-iys"><RefreshCw size={18} aria-hidden />{check.isPending ? 'Asking İYS…' : 'Check it now'}</LwButton>
          <p className="lw-hint lw-said" role="status">{check.isSuccess && !check.isPending && (IYS_SAYS[check.data.ok ? 'ok' : check.data.code ?? ''] ?? 'İYS did not accept the connection. Tell your Messign contact.')}</p>
        </div>
      )}
    </>
  );
}
