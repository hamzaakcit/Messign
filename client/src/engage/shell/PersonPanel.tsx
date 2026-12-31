import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, ChevronDown, CircleDot, Clock, Download, Mail, MailX, ShoppingBag, ShoppingCart, Trash2, Undo2, UserRound, X, type LucideIcon } from 'lucide-react';
import { eraseCustomer, exportCustomer, getCustomerTrail, isOwnId, stopEmails, type CustomerTrail } from '../customersApi';
import { failure, saveCustomer } from '../people/data';
import { storyOf, whyStatus, type StoryKind } from '../people/story';
import { count, dayOf, exactTime, money, onDay, STATUS_WORDS } from '../people/words';
import { LwButton } from './parts';
import { Face, STATUS_ICON } from './personParts';

/** One person (LW-04): whether they get emails and why, what happened, and the two things an admin can do for them. */

const ICON: Record<StoryKind, LucideIcon> = {
  got: Mail, waiting: Clock, not: MailX, back: Undo2, yes: Check, no: Ban, order: ShoppingBag, cart: ShoppingCart, joined: UserRound, other: CircleDot,
};
/** The newest things say enough; the rest is one click away. */
const FIRST = 7;

export function PersonPanel({ id, isAdmin, onClose }: { id: string | null; isAdmin: boolean; onClose: () => void }): JSX.Element {
  /** The row of the list this person has; the keyboard goes on there after closing. */
  const row = useRef<string | null>(null);
  if (id) row.current = id;
  const goBack = (e: Event): void => {
    e.preventDefault();
    (document.getElementById(`person-${row.current}`) ?? document.querySelector<HTMLElement>('#main-content h1'))?.focus({ preventScroll: true });
  };
  return (
    <Dialog.Root open={id !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-side" aria-describedby={undefined} onCloseAutoFocus={goBack} data-testid="person">
          {id && <Person key={id} id={id} isAdmin={isAdmin} />}
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Person({ id, isAdmin }: { id: string; isAdmin: boolean }): JSX.Element {
  const query = useQuery({ queryKey: ['engage', 'customer-trail', id], queryFn: () => getCustomerTrail(id), retry: (n, err) => (err as { status?: number }).status !== 404 && n < 2 });
  const [view, setView] = useState<'person' | 'stop' | 'delete'>('person');
  if (!query.data) {
    const gone = (query.error as { status?: number } | null)?.status === 404;
    return (
      <div className="lw-side-body">
        <Dialog.Title>{query.isPending ? 'One moment…' : gone ? 'This person is not here' : 'I could not open this person'}</Dialog.Title>
        {gone && <p className="lw-hint">The link may be from another shop.</p>}
        {query.isError && !gone && <><p className="lw-hint">Nothing is lost.</p><div className="lw-side-do"><LwButton onClick={() => void query.refetch()}>Try again</LwButton></div></>}
      </div>
    );
  }
  const t = query.data;
  if (view === 'stop') return <Stop t={t} onDone={() => setView('person')} />;
  if (view === 'delete') return <Delete t={t} onDone={() => setView('person')} />;
  return <Record t={t} isAdmin={isAdmin} onStop={() => setView('stop')} onDelete={() => setView('delete')} />;
}

/** What to call them, and the rest of what is known, without saying anything twice. */
function namesOf(t: CustomerTrail): { title: string; name: string | null; rest: string[]; number: string | null } {
  const { attributes: a, identifiers, externalId } = t.profile;
  const name = [a.first_name, a.last_name].filter((v) => typeof v === 'string' && v.trim()).join(' ') || null;
  const number = isOwnId(externalId) ? null : externalId;
  const known = [name, identifiers.email, identifiers.phone].filter((v): v is string => Boolean(v));
  const title = known[0] ?? (number ? `Customer ${number}` : 'No name');
  return { title, name, rest: known.slice(1), number };
}

/** A step of the panel starts at its title, for the eye and for a screen reader. */
function Title({ children }: { children: ReactNode }): JSX.Element {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); ref.current?.closest('.lw-side')?.scrollTo?.(0, 0); }, []);
  return <Dialog.Title ref={ref} tabIndex={-1}>{children}</Dialog.Title>;
}

function Record({ t, isAdmin, onStop, onDelete }: { t: CustomerTrail; isAdmin: boolean; onStop: () => void; onDelete: () => void }): JSX.Element {
  const [all, setAll] = useState(false);
  const p = t.profile;
  if (p.erasedAt) {
    return (
      <div className="lw-side-body" data-testid="person-deleted">
        <Title>Deleted customer</Title>
        <p className="lw-hint">Everything about this person was deleted {onDay(p.erasedAt)}. Only records without anything that says who it was are kept.</p>
      </div>
    );
  }
  const { title, name, rest, number } = namesOf(t);
  const story = storyOf(t);
  const Icon = STATUS_ICON[t.status];
  const others = (['whatsapp', 'sms'] as const).filter((c) => p.consents[c]);
  return (
    <>
      <header className="lw-side-head">
        <Face id={p.id} name={name ?? p.identifiers.email} />
        <div>
          <Title>{title}</Title>
          {rest.map((r) => <p key={r}>{r}</p>)}
          {number && title !== `Customer ${number}` && <p>Customer number {number}</p>}
        </div>
      </header>
      <div className="lw-side-body">
        <div className={`lw-answer lw-answer-${t.status}`} data-testid="person-status">
          <span className="lw-dialog-icon" aria-hidden><Icon size={21} strokeWidth={2} /></span>
          <div><b>{STATUS_WORDS[t.status]}</b><small>{whyStatus(t)}</small></div>
        </div>
        {others.length > 0 && <p className="lw-hint">{others.map((c) => `${c === 'sms' ? 'Text messages' : 'WhatsApp'}: they said ${p.consents[c] === 'granted' ? 'yes' : 'no'}.`).join(' ')}</p>}
        {t.orders.count > 0 && (
          <dl className="lw-facts">
            <div><dt>{t.orders.count === 1 ? 'order' : 'orders'}</dt><dd>{count(t.orders.count)}</dd></div>
            {t.orders.totals.map((o) => <div key={o.currency ?? ''}><dt>in total</dt><dd>{money(o.amount, o.currency)}</dd></div>)}
          </dl>
        )}
        <h3>What happened</h3>
        <ol className="lw-story" data-testid="story">
          {(all ? story : story.slice(0, FIRST)).map((s) => {
            const At = ICON[s.kind];
            return (
              <li key={s.id} className={`lw-story-${s.kind}`}>
                <span aria-hidden><At size={17} strokeWidth={2} /></span>
                <div><b>{s.title}</b>{s.detail && <small>{s.detail}</small>}</div>
                <time dateTime={s.at} title={exactTime(s.at)}>{dayOf(s.at)}</time>
              </li>
            );
          })}
        </ol>
        {!all && story.length > FIRST && <button type="button" className="lw-link" onClick={() => setAll(true)}>Show {count(story.length - FIRST)} more</button>}
        {(all || story.length <= FIRST) && t.completeFrom && <p className="lw-hint">Older things are not shown here.</p>}
        {!isAdmin ? <p className="lw-foot">Only an admin of your shop can stop emails to a person or delete their data.</p> : (
          <>
            {t.status === 'yes' && <div className="lw-side-do"><LwButton onClick={onStop} testId="person-stop"><Ban size={18} aria-hidden />Stop emailing them</LwButton></div>}
            <TheirData t={t} onDelete={onDelete} />
          </>
        )}
      </div>
    </>
  );
}

function TheirData({ t, onDelete }: { t: CustomerTrail; onDelete: () => void }): JSX.Element {
  const download = useMutation({ mutationFn: () => exportCustomer(t.profile.id), onSuccess: (doc) => saveCustomer(t.profile.externalId, doc) });
  return (
    <details className="lw-their-data">
      <summary>They asked about their data<ChevronDown size={18} aria-hidden /></summary>
      <p>Give them a copy of what is stored about them here, or delete it.</p>
      <div className="lw-side-do">
        <LwButton onClick={() => download.mutate()} disabled={download.isPending} testId="person-download"><Download size={18} aria-hidden />{download.isPending ? 'Preparing…' : 'Download their data'}</LwButton>
        <LwButton onClick={onDelete} className="lw-btn-red" testId="person-delete"><Trash2 size={18} aria-hidden />Delete their data</LwButton>
      </div>
      {download.isError && <p role="alert" className="lw-problem">{failure(download.error)}</p>}
      {download.data && (
        <p role="status">{download.data.incomplete.length ? `Downloaded, but not complete: there is too much of ${download.data.incomplete.join(', ')} for one file.` : 'Downloaded. The file is about a real person: delete it once you have passed it on.'}</p>
      )}
    </details>
  );
}

/** A change to a person shows everywhere they are counted. */
function useChange(t: CustomerTrail, change: () => Promise<unknown>, onDone: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['engage', 'customer-trail', t.profile.id] });
      void qc.invalidateQueries({ queryKey: ['engage', 'customers'] });
      void qc.invalidateQueries({ queryKey: ['engage', 'segments'] });
      onDone();
    },
  });
}

function Stop({ t, onDone }: { t: CustomerTrail; onDone: () => void }): JSX.Element {
  const stop = useChange(t, () => stopEmails(t.profile.id), onDone);
  return (
    <div className="lw-side-body" data-testid="person-stop-check">
      <Title>Stop emailing {namesOf(t).title}?</Title>
      <ul className="lw-what">
        <li>They get no emails from here any more, not even one about an order.</li>
        <li>This cannot be undone. A yes in a later customer file does not change it.</li>
        <li>Your store can still send its own emails.</li>
        {t.profile.consents.whatsapp === 'granted' && <li>WhatsApp messages go on.</li>}
      </ul>
      {stop.isError && <p role="alert" className="lw-problem">{failure(stop.error)}</p>}
      <div className="lw-side-do">
        <LwButton kind="main" onClick={() => stop.mutate()} disabled={stop.isPending} testId="person-stop-yes">{stop.isPending ? 'Stopping…' : 'Stop emailing them'}</LwButton>
        <LwButton onClick={onDone} disabled={stop.isPending}>Keep emailing them</LwButton>
      </div>
    </div>
  );
}

function Delete({ t, onDone }: { t: CustomerTrail; onDone: () => void }): JSX.Element {
  const { externalId, identifiers } = t.profile;
  const { title, number } = namesOf(t);
  /** What the admin types, so nobody deletes the wrong person with one click. */
  const [word, wordName] = identifiers.email ? [identifiers.email, 'email address'] : number ? [number, 'customer number'] : ['DELETE', 'word DELETE'];
  const [typed, setTyped] = useState('');
  const right = typed.trim().toLowerCase() === word.toLowerCase();
  const erase = useChange(t, () => eraseCustomer(t.profile.id, externalId), onDone);
  return (
    <form className="lw-side-body" data-testid="person-delete-check" onSubmit={(e) => { e.preventDefault(); if (right && !erase.isPending) erase.mutate(); }}>
      <Title>Delete everything about {title}?</Title>
      <p className="lw-hint">This cannot be undone.</p>
      <ul className="lw-what">
        <li>Their name, addresses, orders, answers and what they were sent are deleted here.</li>
        <li>They never get a message from here again, not even one about an order, and not if they come back.</li>
        <li>{number ? 'Their customer number cannot be used again. If your store sends it, it is refused.' : 'If a file lists them again, they are left out.'}</li>
        <li>That they said yes or no, and that something was sent, stays on record without anything that says who it was.</li>
        <li>Your store and your email provider keep their own copy. Delete it there too.</li>
      </ul>
      <label className="lw-label" htmlFor="lw-delete-word">Type their {wordName} to confirm<small>{word}</small></label>
      <input id="lw-delete-word" className="lw-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} data-testid="person-delete-word" />
      {erase.isError && <p role="alert" className="lw-problem">{failure(erase.error)}</p>}
      <div className="lw-side-do">
        <LwButton type="submit" kind="main" className="lw-btn-delete" disabled={!right || erase.isPending} testId="person-delete-yes">{erase.isPending ? 'Deleting…' : 'Delete for good'}</LwButton>
        <LwButton onClick={onDone} disabled={erase.isPending}>Keep them</LwButton>
      </div>
    </form>
  );
}
