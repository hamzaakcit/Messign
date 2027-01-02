import { useEffect, useState, type CSSProperties } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, Search } from 'lucide-react';
import type { Tab } from '../engageWorkspace';
import { countPeople, isOwnId, listCustomers, type CustomerListItem, type PeopleCounts, type PeoplePart } from '../customersApi';
import { ago, count, STATUS_WORDS } from '../people/words';
import { peopleIn, useGroups } from './GroupsPage';
import { AddOnePerson } from './AddOnePerson';
import { AddPeople } from './AddPeople';
import { ListProgress } from './ListProgress';
import { LwButton } from './parts';
import { hrefOf } from './places';
import { PersonPanel } from './PersonPanel';
import { Face, FACES, STATUS_ICON } from './personParts';
import './people.css';

/** Everybody the shop knows (LW-04): how many of them get its emails, finding somebody, and opening one person. */

export const usePeopleCounts = (enabled: boolean): UseQueryResult<PeopleCounts> => useQuery({ queryKey: ['engage', 'customers', 'counts'], queryFn: () => countPeople(), enabled });

interface Part { id: PeoplePart; label: string; labelOne: string; hint: string; one: string; many: string }
const PARTS: readonly Part[] = [
  { id: 'yes', label: 'said yes', labelOne: 'said yes', hint: 'They can stop at any time', one: 'who said yes to emails', many: 'who said yes to emails' },
  { id: 'ask', label: 'have not said yes', labelOne: 'has not said yes', hint: 'A sign-up pop-up can ask them', one: 'who has not said yes', many: 'who have not said yes' },
  { id: 'no', label: 'get no emails', labelOne: 'gets no emails', hint: 'They said no, or the address does not work', one: 'who gets no emails', many: 'who get no emails' },
  { id: 'none', label: 'have no email address', labelOne: 'has no email address', hint: 'You know only their phone or customer number', one: 'without an email address', many: 'without an email address' },
];

/** The address holds the group and the open person, so Back leaves them, and a reload or a copied link opens them again. */
function usePlace(): { group: string | null; leaveGroup: () => void; id: string | null; open: (id: string) => void; close: () => void } {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const group = params.get('group') || null;
  const list = group ? peopleIn(group) : hrefOf('customers');
  return {
    group,
    leaveGroup: () => void navigate(hrefOf('customers')),
    id: params.get('person'),
    open: (id) => void navigate(`${list}&person=${encodeURIComponent(id)}`, { state: { fromList: true } }),
    close: () => void ((state as { fromList?: boolean } | null)?.fromList ? navigate(-1) : navigate(list, { replace: true })),
  };
}

/** One group of people: how many of them get emails, and what the shop calls it. */
function useGroup(ref: string | null): { counts: UseQueryResult<PeopleCounts>; name: string; gone: boolean } {
  const counts = useQuery({ queryKey: ['engage', 'customers', 'counts', ref], queryFn: () => countPeople(ref), enabled: ref !== null });
  const name = useGroups(ref !== null).data?.groups.find((g) => g.ref === ref)?.name ?? 'this group';
  return { counts, name, gone: (counts.error as { status?: number } | null)?.status === 404 };
}

export function PeoplePage({ isAdmin, counts: everyone, adding, setAdding, sentList, go }: {
  isAdmin: boolean; counts: UseQueryResult<PeopleCounts>; adding: boolean; setAdding: (open: boolean) => void; sentList: string | null; go: (tab: Tab) => void;
}): JSX.Element {
  const place = usePlace();
  const { group } = place;
  const chosen = useGroup(group);
  const counts = group ? chosen.counts : everyone;
  const [one, setOne] = useState(false);
  const [part, setPart] = useState<PeoplePart | null>(null);
  useEffect(() => setPart(null), [group]);
  const nobody = everyone.data?.all === 0;
  return (
    <div className="lw-people">
      {isAdmin && <ListProgress added={sentList} />}
      {nobody ? <Nobody isAdmin={isAdmin} go={go} onOne={() => setOne(true)} />
        : group && (chosen.gone || counts.data?.all === 0) ? (
          <div className="lw-notice" data-testid="group-empty">
            <p>{chosen.gone ? <><b>This group is not there any more.</b> Somebody deleted it. The people are still in your list.</> : <><b>Nobody is in “{chosen.name}” right now.</b> The group fills by itself.</>}</p>
            <LwButton onClick={place.leaveGroup}>Show everyone</LwButton>
          </div>
        ) : (
          <>
            {counts.data ? <Reach counts={counts.data} group={group && chosen.name} part={part} onPart={setPart} /> : counts.isPending && <div className="lw-reach lw-reach-wait" aria-hidden />}
            <List key={group} part={part} group={group} groupName={chosen.name} total={part ? counts.data?.[part] : group ? counts.data?.all : undefined}
              onEveryone={() => { setPart(null); if (group) place.leaveGroup(); }} onOpen={place.open} />
          </>
        )}
      {isAdmin && (
        <>
          <AddPeople open={adding} onClose={() => setAdding(false)} onFile={() => go('customers-add')} onOne={() => setOne(true)} onWebsite={() => go('site-popups')} />
          <AddOnePerson open={one} onClose={() => setOne(false)} onAdded={(id) => { setOne(false); place.open(id); }} />
        </>
      )}
      <PersonPanel id={place.id} isAdmin={isAdmin} onClose={place.close} />
    </div>
  );
}

function Nobody({ isAdmin, go, onOne }: { isAdmin: boolean; go: (tab: Tab) => void; onOne: () => void }): JSX.Element {
  return (
    <section className="lw-nobody" data-testid="nobody-yet">
      <div>
        <h2>Nobody here yet</h2>
        <p>{isAdmin ? 'Bring the customers you already have, or let visitors sign up on your website.' : 'An admin of your shop can add your customers.'}</p>
        {isAdmin && (
          <div className="lw-row">
            <LwButton kind="main" onClick={() => go('customers-add')} testId="add-your-customers">Add your customers</LwButton>
            <LwButton onClick={() => go('site-popups')}>Make a sign-up pop-up</LwButton>
            <button type="button" className="lw-link" onClick={onOne}>Add one person</button>
          </div>
        )}
      </div>
      <div className="lw-nobody-fan" aria-hidden>{FACES.slice(0, 3).map((c) => <div key={c}><i style={{ background: c }} /><span><u /><u /></span><Check size={18} /></div>)}</div>
    </section>
  );
}

/** One bar for everybody, and under it what each part means. A part is also the filter of the list. */
function Reach({ counts, group, part, onPart }: { counts: PeopleCounts; group: string | null; part: PeoplePart | null; onPart: (part: PeoplePart | null) => void }): JSX.Element {
  const shown = PARTS.filter((p) => p.id !== 'none' || counts.none > 0);
  const share = (id: PeoplePart): number => Math.round((counts[id] / counts.all) * 100);
  return (
    <section className="lw-reach" aria-label="Who gets your emails" data-testid="reach">
      <p className="lw-reach-sum"><b>{count(counts.yes)}</b> <span>of {count(counts.all)} {counts.all === 1 ? 'person' : 'people'}{group && ` in “${group}”`} can get your emails</span></p>
      <div className="lw-reach-bar" role="img" aria-label={shown.map((p) => `${share(p.id)}% ${p.label}`).join(', ')}>
        {shown.filter((p) => counts[p.id] > 0).map((p) => <i key={p.id} className={`lw-part-${p.id}`} style={{ flexGrow: counts[p.id] }}>{share(p.id) >= 8 ? `${share(p.id)}%` : ''}</i>)}
      </div>
      <div className="lw-reach-parts" style={{ '--lw-parts': shown.length } as CSSProperties}>
        {shown.map((p) => (
          <button key={p.id} type="button" aria-pressed={part === p.id} onClick={() => onPart(part === p.id ? null : p.id)} data-testid={`part-${p.id}`}>
            <i className={`lw-part-${p.id}`} aria-hidden /><b>{count(counts[p.id])}</b> <span>{counts[p.id] === 1 ? p.labelOne : p.label}</span><small>{p.hint}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function List({ part, group, groupName, total, onEveryone, onOpen }: {
  part: PeoplePart | null; group: string | null; groupName: string; total: number | undefined; onEveryone: () => void; onOpen: (id: string) => void;
}): JSX.Element {
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQ(input.trim()), 250);
    return () => window.clearTimeout(t);
  }, [input]);
  const query = useInfiniteQuery({
    queryKey: ['engage', 'customers', 'people', group, part, q],
    queryFn: ({ pageParam }) => listCustomers({ q, who: part ?? 'all', group, cursor: pageParam, limit: 50 }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
  });
  const rows = query.data?.pages.flatMap((p) => p.profiles) ?? [];
  /** The rows of the question before stay until the answer is here; nothing may say they answer the new one. */
  const looking = query.isPlaceholderData;
  const words = PARTS.find((p) => p.id === part);
  /** The whole number is known for a group and for a part of the list. A search counts what it found so far. */
  const n = q || total === undefined ? rows.length : total;
  const more = Boolean(q) && query.hasNextPage;
  const single = n === 1 && !more;
  const who = `${count(n)}${more ? '+' : ''} ${single ? 'person' : 'people'}${group ? ` in “${groupName}”` : ''}${words ? ` ${single ? words.one : words.many}` : ''}${q ? ` ${single ? 'matches' : 'match'} “${q}”` : ''}`;
  return (
    <section aria-labelledby="lw-people-title">
      <div className="lw-people-head">
        <h2 id="lw-people-title">People</h2>
        <label className="lw-search">
          <Search size={19} aria-hidden />
          <input type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Name, email or phone" aria-label="Look for a person" autoComplete="off" spellCheck={false} />
        </label>
      </div>
      {(part || q || group) && query.data && (
        <div className="lw-filter">
          <span role="status" data-testid="people-found">{looking ? 'Looking…' : who}</span>
          <button type="button" className="lw-link" onClick={() => { setInput(''); setQ(''); onEveryone(); }}>Show everyone</button>
        </div>
      )}
      {query.isPending && <p className="lw-quiet" role="status">Loading…</p>}
      {query.isError && (
        <div className="lw-notice lw-notice-bad" role="alert"><p><b>I could not load your customers.</b> Nothing is lost.</p><LwButton onClick={() => void query.refetch()}>Try again</LwButton></div>
      )}
      {query.data && !looking && rows.length === 0 && <p className="lw-quiet">Nobody here.{q ? ' Try a part of the name, the email address or the phone number.' : ''}</p>}
      {rows.length > 0 && <ul className={looking ? 'lw-rows lw-rows-busy' : 'lw-rows'} data-testid="people">{rows.map((c) => <Row key={c.id} c={c} onOpen={onOpen} />)}</ul>}
      {query.hasNextPage && (
        <LwButton className="lw-rows-more" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? 'Loading…' : 'Show more people'}</LwButton>
      )}
    </section>
  );
}

const lastThing = (c: CustomerListItem): string => (c.lastOrderAt ? `Ordered ${ago(c.lastOrderAt)}` : `${c.externalId.startsWith('popup_lead_') ? 'Signed up' : 'Added'} ${ago(c.createdAt)}`);

function Row({ c, onOpen }: { c: CustomerListItem; onOpen: (id: string) => void }): JSX.Element {
  const Icon = STATUS_ICON[c.status];
  const number = isOwnId(c.externalId) ? null : c.externalId;
  const [title, ...rest] = [c.name, c.email, c.phone, number].filter((v): v is string => Boolean(v));
  return (
    <li>
      <button type="button" id={`person-${c.id}`} onClick={() => onOpen(c.id)}>
        <Face id={c.id} name={c.name ?? c.email} />
        <span className="lw-row-who"><b>{title ?? 'No name'}</b>{rest[0] && <small>{rest[0]}</small>}</span>
        <span className={`lw-status lw-status-${c.status}`}><Icon size={16} strokeWidth={2.2} aria-hidden />{STATUS_WORDS[c.status]}</span>
        <span className="lw-row-last">{lastThing(c)}</span>
        <ChevronRight size={20} aria-hidden />
      </button>
    </li>
  );
}
