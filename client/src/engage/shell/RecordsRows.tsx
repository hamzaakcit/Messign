import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle, AppWindow, ArrowRight, Bell, FileSignature, Globe, History, KeyRound, List, LogIn, Mail, PenLine, Plug, SlidersHorizontal, Store, User, Users, Wallet, Workflow, X, type LucideIcon,
} from 'lucide-react';
import { exactTime } from '../people/words';
import type { RecordKind } from '../settingsApi';
import { byDay, clock, lastWords, recordWords, whoWords, type RecordIcon } from '../state/records';
import { useRecords } from '../state/useRecords';
import { LwButton } from './parts';

/** "Records" of Settings (LW-09), for an admin: what changed and who did it, and the agreement about the customers' data. */
const ICON: Record<RecordIcon, LucideIcon> = {
  emails: Mail, rules: SlidersHorizontal, money: Wallet, people: Users, popup: AppWindow, website: Globe, bell: Bell, automation: Workflow,
  connection: Plug, key: KeyRound, text: PenLine, list: List, person: User, start: Store, signin: LogIn, warn: AlertTriangle,
};

export function RecordsRows(): JSX.Element {
  const [open, setOpen] = useState(false);
  const query = useRecords('changes', true);
  const first = query.data?.pages[0];
  const last = first?.records[0];
  const agreement = first?.first?.agreement;
  const broken = first?.first?.intact === false;
  return (
    <>
      <li className={broken ? 'lw-set-red' : undefined}>
        <button type="button" className="lw-set" onClick={() => setOpen(true)} data-testid="records-open">
          <span className="lw-set-icon" aria-hidden><History size={22} strokeWidth={1.8} /></span>
          <span><b>What changed, and who did it</b><small data-testid="records-last">{broken ? 'This list is not whole any more. Tell your Messign contact' : last ? lastWords(last) : query.isError ? 'I could not look just now' : first ? 'Nothing yet' : ' '}</small></span>
          <ArrowRight size={20} aria-hidden />
        </button>
      </li>
      <li>
        <div className="lw-set">
          <span className="lw-set-icon" aria-hidden><FileSignature size={22} strokeWidth={1.8} /></span>
          <span><b>Agreement about your customers’ data</b><small data-testid="agreement">{agreement ? `Noted here on ${new Date(agreement).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : first ? 'Not signed yet. Your Messign contact sends it to you' : query.isError ? 'I could not look just now' : ' '}</small></span>
        </div>
      </li>
      <RecordsPanel open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const KINDS: Array<[RecordKind, string]> = [['changes', 'Changes'], ['signins', 'Signing in']];

function RecordsPanel({ open, onClose }: { open: boolean; onClose: () => void }): JSX.Element {
  const [kind, setKind] = useState<RecordKind>('changes');
  const query = useRecords(kind, open);
  const pages = query.data?.pages;
  const records = pages?.flatMap((p) => p.records) ?? [];
  /** Only the first page knows whether the whole list, with both kinds, is as it was written. */
  const broken = pages?.[0]?.first?.intact === false;
  const goBack = (): void => { document.querySelector<HTMLElement>('[data-testid="records-open"]')?.focus({ preventScroll: true }); setKind('changes'); };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-side" aria-describedby={undefined} onCloseAutoFocus={goBack} data-testid="records-panel">
          <header className="lw-side-head">
            <span className="lw-side-icon" aria-hidden><History size={28} strokeWidth={1.8} /></span>
            <div><Dialog.Title>What changed</Dialog.Title><p>Nobody can edit this list, not even an admin.</p></div>
          </header>
          <div className="lw-side-body lw-records" aria-busy={query.isFetching}>
            <div className="lw-views" role="group" aria-label="What to show">
              {KINDS.map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} data-testid={`records-${k}`}>{label}</button>)}
            </div>
            {broken && <p role="alert" className="lw-problem" data-testid="records-broken">An entry was changed or taken out after it was written. Tell your Messign contact today.</p>}
            {!pages ? (query.isError ? <Again onClick={() => void query.refetch()} /> : <div className="lw-records-wait" role="status" aria-label="Looking at the list" />) : records.length === 0 ? (
              <p className="lw-side-text">{kind === 'changes' ? 'Nothing yet. From now on I write down who changed what, and when.' : 'Nobody has signed in since I started to write it down.'}</p>
            ) : byDay(records).map((d) => (
              <section key={d.day} aria-label={d.day}>
                <h3>{d.day}</h3>
                <ol className="lw-story">
                  {d.records.map((r) => {
                    const { title, more, icon } = recordWords(r);
                    const Icon = ICON[icon];
                    return (
                      <li key={r.seq} className={icon === 'warn' ? 'lw-story-back' : undefined}>
                        <span aria-hidden><Icon size={17} strokeWidth={2} /></span>
                        <div><b>{title}</b>{more.map((m) => <small key={m}>{m}</small>)}<small>{whoWords(r.who)}</small></div>
                        <time dateTime={r.at} title={exactTime(r.at)}>{clock(r.at)}</time>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
            {query.hasNextPage && (
              <div className="lw-side-do">
                {query.isFetchNextPageError && <p role="alert" className="lw-problem">I could not look just now. Try again.</p>}
                <LwButton onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage} testId="records-older">{query.isFetchingNextPage ? 'Looking…' : 'Show older'}</LwButton>
              </div>
            )}
          </div>
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const Again = ({ onClick }: { onClick: () => void }): JSX.Element => (
  <div className="lw-side-do"><p role="alert" className="lw-problem">I could not look just now. Nothing is lost.</p><LwButton onClick={onClick}>Try again</LwButton></div>
);
