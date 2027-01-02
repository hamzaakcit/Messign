import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import type { EngageWorkspace, Tab } from '../engageWorkspace';
import { useShopState } from '../state/useShopState';
import { keyOf, type WorkItem } from '../work/workApi';
import { kindOf, partsOf, said, showMore, summary, type Around } from '../work/words';
import { HoldNotice } from './HoldNotice';
import { LwButton, Notice, PageHead } from './parts';
import { hrefOf } from './places';
import { PlaceLink } from './PlaceLink';
import { useDoors, useFigure, useWork, type Doors } from './useWork';
import { KIND_ICON, tintOf, useSeen, WorkArt } from './WorkArt';
import { deletionOf, DeleteWork, MARK, WorkPanel } from './WorkPanel';
import './work.css';

/**
 * Campaigns in the new frame (LW-11, ADR-070): everything the shop makes on one page, whatever it is made of. First what waits
 * for somebody, then what is running, then what is finished.
 */

/** Cards are for a handful; finished things are looked up now and then. */
const FIRST = { waiting: 4, running: 12, finished: 5 } as const;

/** The screens that hold one kind each, until all of them have their new design (LW-22). */
const MORE: ReadonlyArray<{ tab: Tab; label: string; adminOnly?: boolean }> = [
  { tab: 'journeys', label: 'Automatic messages and discount codes' }, { tab: 'site-popups', label: 'Pop-ups and notifications', adminOnly: true }, { tab: 'templates', label: 'Email designs' },
];

export function WorkPage({ workspace, go }: { workspace: EngageWorkspace; go: (tab: Tab) => void }): JSX.Element {
  const { isAdmin } = workspace;
  const list = useWork();
  const shop = useShopState().data;
  const doors = useDoors(workspace);
  const [deleting, setDeleting] = useState<WorkItem | null>(null);
  const [all, setAll] = useState({ waiting: false, running: false, finished: false });

  // The screens that open over the page change things too, and do not know this list.
  const over = workspace.panel !== null && workspace.panel.kind !== 'work';
  const wasOver = useRef(over);
  const { refetch } = list;
  useEffect(() => { if (wasOver.current && !over) void refetch(); wasOver.current = over; }, [over, refetch]);

  const items = list.data?.items ?? [];
  const around: Around = { shop, pushHold: list.data?.pushHold ?? null };
  const { waiting, running, finished } = partsOf(items);
  const makeNew = <LwButton kind={waiting.length ? 'quiet' : 'main'} onClick={() => go('lucy')} testId="work-new"><Plus size={19} aria-hidden />Make something new</LwButton>;
  const cut = (part: keyof typeof FIRST, of: WorkItem[]): WorkItem[] => (all[part] ? of : of.slice(0, FIRST[part]));
  const rest = (part: keyof typeof FIRST, of: WorkItem[]): ReactNode => (!all[part] && of.length > FIRST[part] && (
    <LwButton className="lw-rows-more" onClick={() => setAll((a) => ({ ...a, [part]: true }))} testId={`work-more-${part}`}>{showMore(of.length - FIRST[part], part === 'finished' ? 'older' : 'more')}</LwButton>
  ));
  const rows = (part: 'waiting' | 'running' | 'finished', title: string, of: WorkItem[]): ReactNode => of.length > 0 && (
    <section aria-labelledby={`work-${part}`}>
      <h2 id={`work-${part}`}>{title}</h2>
      <ul className="lw-works">{cut(part, of).map((w) => <Row key={keyOf(w)} w={w} around={around} onOpen={() => doors.side(w)} />)}</ul>
      {rest(part, of)}
    </section>
  );

  return (
    <>
      <PageHead title="Campaigns" text={!list.data ? undefined : items.length ? summary({ waiting: waiting.length, running: running.length }, isAdmin) : 'Everything you make, and how it is doing.'}
        action={isAdmin && items.length > 0 && makeNew} />
      <div className="lw-work" data-testid="work" aria-busy={list.isPending}>
        <HoldNotice isAdmin={isAdmin} go={go} quiet />
        {list.isPending && <div className="lw-work-wait" />}
        {list.isError && !list.data && (
          <Notice testId="work-error" action={<LwButton onClick={() => void refetch()}>Try again</LwButton>}>I could not open the list. Nothing is lost.</Notice>
        )}
        {list.data && !items.length && <Nothing isAdmin={isAdmin} onMake={() => go('lucy')} />}

        {waiting.length > 0 && (!isAdmin ? rows('waiting', 'Not finished yet', waiting) : (
          <section aria-labelledby="work-waiting">
            <h2 id="work-waiting">Waiting for you</h2>
            <ul className={waiting.length === 1 ? 'lw-cards lw-cards-one' : 'lw-cards'}>
              {cut('waiting', waiting).map((w) => <Card key={keyOf(w)} w={w} around={around} doors={doors} onDelete={() => setDeleting(w)} />)}
            </ul>
            {rest('waiting', waiting)}
          </section>
        ))}
        {rows('running', 'Running', running)}
        {rows('finished', 'Finished', finished)}
        {list.data?.more && (all.finished || finished.length <= FIRST.finished) && <p className="lw-foot">This page holds the newest ones. Older ones are on the pages below.</p>}

        {list.data && (
          <nav className="lw-work-more" aria-label="More of Campaigns">
            {MORE.filter((m) => isAdmin || !m.adminOnly).map((m) => <PlaceLink key={m.tab} to={hrefOf(m.tab)} onGo={() => go(m.tab)} className="lw-link" testId={`view-${m.tab}`}>{m.label}</PlaceLink>)}
          </nav>
        )}
      </div>
      <WorkPanel panel={workspace.panel} items={items} looking={list.isFetching} around={around} isAdmin={isAdmin} doors={doors} onClose={workspace.close} />
      <DeleteWork w={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

/** Something that waits: what it is, what is missing, and the one button that goes on with it. */
function Card({ w, around, doors, onDelete }: { w: WorkItem; around: Around; doors: Doors; onDelete: () => void }): JSX.Element {
  const [ref, seen] = useSeen<HTMLLIElement>();
  const next = doors.next(w);
  const other = doors.other(w);
  const canDelete = deletionOf(w) !== null;
  const Icon = KIND_ICON[w.kind];
  return (
    <li ref={ref} className={`lw-card ${tintOf(w)}`} data-testid={`work-card-${keyOf(w)}`}>
      <div className="lw-card-say">
        <p className="lw-card-tag"><Icon size={18} strokeWidth={2} aria-hidden />{kindOf(w)}</p>
        <h3>{w.name}</h3>
        <p>{said(w, around).text}.</p>
        <div className="lw-card-do">
          <LwButton kind="main" id={`work-${keyOf(w)}`} onClick={next.run} aria-label={`${next.label}: ${w.name}`}>{next.label}<ArrowRight size={18} aria-hidden /></LwButton>
          {(other || canDelete) && (
            <span>
              {other && <LwButton onClick={other.run} aria-label={`${other.label}: ${w.name}`}>{other.label}</LwButton>}
              {canDelete && <button type="button" className="lw-card-delete" onClick={onDelete} aria-label={`Delete ${w.name}`} title="Delete"><Trash2 size={19} aria-hidden /></button>}
            </span>
          )}
        </div>
      </div>
      <WorkArt work={w} size="card" show={seen} />
    </li>
  );
}

function Row({ w, around, onOpen }: { w: WorkItem; around: Around; onOpen: () => void }): JSX.Element {
  const [ref, seen] = useSeen<HTMLLIElement>();
  const figure = useFigure(w, seen);
  const line = said(w, around);
  const Icon = MARK[line.mark];
  return (
    <li ref={ref}>
      <button type="button" id={`work-${keyOf(w)}`} onClick={onOpen} className={w.state === 'off' || w.state === 'stopped' ? 'lw-work-rest' : undefined} data-testid={`work-row-${keyOf(w)}`}>
        <WorkArt work={w} size="tile" show={seen} />
        <span className="lw-work-name">
          <b>{w.name}</b>
          <small className={`lw-mark-${line.mark}`}><Icon size={16} strokeWidth={2.2} aria-hidden /><span>{line.text}{w.changed && '. Changes are not live yet'}</span></small>
        </span>
        <span className={`lw-work-figure ${figure?.words ? 'lw-work-words' : ''} ${figure?.good ? 'lw-work-good' : ''}`}>{figure && <><b>{figure.big}</b>{figure.small && <small>{figure.small}</small>}</>}</span>
        <ArrowRight size={20} aria-hidden />
      </button>
    </li>
  );
}

function Nothing({ isAdmin, onMake }: { isAdmin: boolean; onMake: () => void }): JSX.Element {
  return (
    <section className="lw-nobody lw-work-none" data-testid="work-nothing">
      <div>
        <h2>Nothing here yet</h2>
        <p>What you make shows up here. First what waits for you, then what is running, then what is finished.</p>
        {isAdmin && <LwButton kind="main" onClick={onMake} testId="work-first">Make your first one<ArrowRight size={18} aria-hidden /></LwButton>}
      </div>
      <div className="lw-work-fan" aria-hidden="true">
        <div><u /><u /><i /></div>
        <div><i /><u /><u /><em /></div>
      </div>
    </section>
  );
}
