import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listImports, type ImportRecord } from '../addCustomers/importsApi';
import { count, plural } from './AddCustomersPage';

/** How the last list of customers is doing, on the Customers page (LW-03). It goes on when the person leaves or reloads. */

const working = (i: ImportRecord): boolean => i.status === 'queued' || i.status === 'running';
const DAY = 24 * 3600_000;

export function doneText({ added, known, emailable }: { added: number; known: number; emailable: number }): string {
  const total = added + known;
  const who = added === 0 ? `${plural(known, 'person is', 'people are')} up to date.`
    : known === 0 ? `${plural(added, 'person is', 'people are')} in.`
      : `${plural(added, 'new person is', 'new people are')} in, and ${plural(known, 'person', 'people')} you already had ${known === 1 ? 'is' : 'are'} up to date.`;
  const mail = emailable === 0 ? 'Nobody in this list gets your emails yet.'
    : total === 1 ? 'They get your emails.' : emailable === total ? 'All of them get your emails.' : `${count(emailable)} of them ${emailable === 1 ? 'gets' : 'get'} your emails.`;
  return `${who} ${mail}`;
}

export function ListProgress({ added }: { added: string | null }): JSX.Element | null {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['engage', 'imports'], queryFn: listImports, staleTime: 0,
    refetchInterval: (query) => (query.state.data?.some((i) => !i.dryRun && working(i)) ? 1000 : query.state.error ? 5000 : false),
  });
  const sent = q.data?.find((i) => i.id === added);
  /** The list that was just sent, even when somebody else sent one after it; else the latest one. */
  const last = sent ?? q.data?.find((i) => !i.dryRun && i.kind === 'profiles');
  /** Lists whose end this person is waiting for: just sent from here, or seen at work. */
  const awaited = useRef(new Set<string>(added ? [added] : []));
  if (last && working(last)) awaited.current.add(last.id);

  const done = last && !working(last) && awaited.current.has(last.id) ? last.id : null;
  const written = last && awaited.current.has(last.id) ? last.rowsProcessed : 0;
  useEffect(() => {
    if (!done && !written) return;
    void qc.invalidateQueries({ queryKey: ['engage', 'customers'] }); // the people show up while the list is still going in
    if (done) void qc.invalidateQueries({ queryKey: ['engage', 'segments'] });
  }, [done, written, qc]);

  if (added && !sent && !q.isError && (q.isFetching || !q.data)) return <Bar />; // what is known is from before it was sent
  if (!last) return null;
  if (working(last)) return <Bar done={last.rowsProcessed} of={last.rowsTotal} />;
  if (last.status === 'failed') {
    if (!awaited.current.has(last.id) && Date.now() - Date.parse(last.finishedAt ?? last.createdAt) > DAY) return null;
    return <div className="lw-notice lw-notice-bad" role="alert" data-testid="list-failed"><p><b>Your list is not completely in.</b> Add the same file again: nobody is added twice.</p></div>;
  }
  return done && last.counts.people ? <div className="lw-notice lw-notice-good" role="status" data-testid="list-done"><p>{doneText(last.counts.people)}</p></div> : null;
}

function Bar({ done = 0, of = null }: { done?: number; of?: number | null }): JSX.Element {
  return (
    <div className="lw-notice" role="status" data-testid="list-working">
      <p><b>Adding your customers{of ? `: ${count(done)} of ${count(of)}` : '…'}</b><br />You can leave this page. It goes on.</p>
      <progress max={of ?? undefined} value={of ? done : undefined} aria-label="Adding your customers" />
    </div>
  );
}
