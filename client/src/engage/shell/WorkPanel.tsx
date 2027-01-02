import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Check, Clock, Copy, Eye, Pause, Pencil, Play, Send, X, type LucideIcon } from 'lucide-react';
import { resumeCampaign, stopJourney } from '../builderApi';
import type { Panel } from '../engageWorkspace';
import { failure } from '../people/data';
import { count } from '../people/words';
import { openAsVisitor } from '../popupEditor/visitorPreview';
import {
  activatePopupCampaign, archivePopupCampaign, cancelPushCampaign, createPopupCampaign, deletePushDraft, getPopupCampaign, pausePopupCampaign,
  pausePushCampaign, resumePushCampaign, unschedulePopupCampaign,
} from '../websiteApi';
import { activateAgain, deleteDesign, keyOf, type WorkItem, type WorkNumber } from '../work/workApi';
import { asksFor, holdFor, kindOf, outcomeOf, partOf, peopleWords, said, standing, VERDICT, type Around, type Mark, type Outcome } from '../work/words';
import { LwButton } from './parts';
import { useNumber, useRefreshWork, useResults, type Doors } from './useWork';
import { WorkArt } from './WorkArt';

/** One thing beside the list (LW-11): what it looks like, where it stands, how it did, and what can be done about it now. */

export const MARK: Record<Mark, LucideIcon> = { draft: Pencil, clock: Clock, going: Send, on: Check, off: Pause, hold: AlertCircle, done: Check };

/** Something that cannot be taken back, or that stops people from getting something, is asked about first. */
interface Question { title: string; text: string; yes: string; busy: string; run: () => Promise<unknown> }
const site = (w: WorkItem): string => w.site!.id;

function questionsOf(w: WorkItem): { stop?: Question; rest?: Question } {
  const name = `“${w.name}”`;
  const people = w.kind === 'popup' ? '' : 'The people who got it keep it. ';
  if (w.kind === 'email' && w.state === 'going') return { stop: { title: `Stop ${name}?`, text: `${people}Nobody else gets it, and it cannot be started again.`, yes: 'Stop it', busy: 'Stopping…', run: () => stopJourney(w.journeyId!) } };
  if (w.kind === 'email' && w.state === 'stuck') return { rest: { title: 'Send it to the rest?', text: 'Everybody in the group who has not got it yet gets it now.', yes: 'Send it to the rest', busy: 'Sending…', run: () => resumeCampaign(w.id) } };
  if (w.kind === 'automatic' && w.state === 'on') return { stop: { title: `Turn off ${name}?`, text: 'Nobody new gets it, and the people who are in the middle of it get nothing more. You can turn it on again any time.', yes: 'Turn it off', busy: 'Turning it off…', run: () => stopJourney(w.id) } };
  if (w.kind === 'notification' && w.state === 'later') return { stop: { title: `Do not send ${name}?`, text: 'Nobody gets it. You can use it again as a new one.', yes: 'Do not send it', busy: 'Stopping…', run: () => cancelPushCampaign(site(w), w.id) } };
  if (w.kind === 'notification' && (w.state === 'going' || w.state === 'off')) return { stop: { title: `Stop ${name} for good?`, text: `${people}Nobody else gets it, and it cannot be started again.`, yes: 'Stop it for good', busy: 'Stopping…', run: () => cancelPushCampaign(site(w), w.id) } };
  if (w.kind === 'popup' && w.state === 'off') return { stop: { title: `Finish ${name} for good?`, text: 'It moves to “Finished” and cannot be turned on again. You can use it again as a new one.', yes: 'Finish it', busy: 'Finishing…', run: () => archivePopupCampaign(site(w), w.id) } };
  return {};
}
/** Only what nobody has got or seen can be deleted. */
export function deletionOf(w: WorkItem): (() => Promise<unknown>) | null {
  if (w.kind === 'design' && w.state !== 'making') return () => deleteDesign(w.id);
  if (w.state !== 'draft') return null;
  return w.kind === 'popup' ? () => archivePopupCampaign(site(w), w.id) : w.kind === 'notification' ? () => deletePushDraft(site(w), w.id) : null;
}

/** A finished pop-up as a new one that nobody sees yet: the version visitors last saw, for the same people. */
async function copyPopup(w: WorkItem): Promise<string> {
  const old = await getPopupCampaign(site(w), w.id);
  const { format, designDocument } = old.current ?? old.draft;
  const { trigger, audienceRule, frequencyCaps } = old;
  return (await createPopupCampaign(site(w), { name: old.name, format, designDocument, trigger, audienceRule, frequencyCaps })).id;
}

/** Back to what opened the panel: the button of the row or card. */
const focusOn = (key: string | null): void => {
  (document.getElementById(`work-${key}`) ?? document.querySelector<HTMLElement>('#main-content h1'))?.focus({ preventScroll: true });
};

export function WorkPanel({ panel, items, looking, around, isAdmin, doors, onClose }: {
  panel: Panel; items: WorkItem[]; /** The list is being asked for, so something new may not be in it yet. */ looking: boolean;
  around: Around; isAdmin: boolean; doors: Doors; onClose: () => void;
}): JSX.Element {
  const of = panel?.kind === 'work' ? panel.of : null;
  const key = of && keyOf(of);
  const last = useRef<string | null>(null);
  if (key) last.current = key;
  const work = items.find((w) => keyOf(w) === key);
  return (
    <Dialog.Root open={of !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-side lw-work-side" aria-describedby={undefined} data-testid="work-panel"
          onCloseAutoFocus={(e) => { e.preventDefault(); focusOn(last.current); }}>
          {work ? <One key={key} w={work} around={around} isAdmin={isAdmin} doors={doors} />
            : <div className="lw-side-body"><Dialog.Title>{looking ? 'One moment…' : 'This is not here any more'}</Dialog.Title></div>}
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function One({ w, around, isAdmin, doors }: { w: WorkItem; around: Around; isAdmin: boolean; doors: Doors }): JSX.Element {
  const [asked, setAsked] = useState<Question | null>(null);
  const refresh = useRefreshWork();
  const act = useMutation({ mutationFn: (run: () => Promise<unknown>) => run(), onSuccess: async () => { await refresh(); setAsked(null); } });
  const ask = (q: Question | null): void => { act.reset(); setAsked(q); };
  const title = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // A question starts at its title, and so does coming back from it; the panel itself is opened by the dialog.
  useEffect(() => { if (first.current) first.current = false; else title.current?.focus({ preventScroll: true }); }, [asked]);

  if (asked) {
    return (
      <div className="lw-side-body" data-testid="work-question">
        <Dialog.Title ref={title} tabIndex={-1}>{asked.title}</Dialog.Title>
        <p className="lw-hint">{asked.text}</p>
        {act.isError && <p role="alert" className="lw-problem">{failure(act.error)}</p>}
        <div className="lw-side-do">
          <LwButton kind="main" onClick={() => act.mutate(asked.run)} disabled={act.isPending} testId="work-yes">{act.isPending ? asked.busy : asked.yes}</LwButton>
          <LwButton onClick={() => ask(null)} disabled={act.isPending}>Go back</LwButton>
        </div>
      </div>
    );
  }

  const hold = holdFor(w, around);
  const line = said(w, around);
  const Icon = MARK[line.mark];
  const { stop, rest } = questionsOf(w);
  const busy = act.isPending;
  const does = (label: string, icon: LucideIcon | null, run: () => Promise<unknown>, main = false, testId?: string): JSX.Element => {
    const I = icon;
    return <LwButton key={label} kind={main ? 'main' : 'quiet'} disabled={busy} onClick={() => act.mutate(run)} testId={testId}>{I && <I size={18} aria-hidden />}{label}</LwButton>;
  };
  const opens = (label: string, icon: LucideIcon | null, run: () => void, main = false, testId?: string): JSX.Element => {
    const I = icon;
    return <LwButton key={label} kind={main ? 'main' : 'quiet'} disabled={busy} onClick={run} testId={testId}>{I && <I size={18} aria-hidden />}{label}</LwButton>;
  };

  const buttons: Array<JSX.Element | false | null | undefined> = !isAdmin ? [] : [
    hold?.where && opens(hold.where === 'settings' ? 'Open Settings' : 'Open your website', null, () => doors.goTo(hold.where!), true, 'work-hold'),
    ...actionsOf(),
    stop && opens(stop.yes, null, () => ask(stop), false, 'work-stop'),
  ];
  function actionsOf(): Array<JSX.Element | false | null | undefined> {
    const main = !hold;
    if (partOf(w) === 'waiting') {
      if (rest) return [opens(rest.yes, Send, () => ask(rest), true, 'work-rest')];
      const next = doors.next(w);
      return [opens(next.label, null, next.run, true, 'work-next')];
    }
    switch (w.kind) {
      case 'design': return [opens('Open it', null, () => doors.studio(w.id), main)];
      case 'popup': return [
        w.state === 'off' && does('Turn it on again', Play, () => activatePopupCampaign(site(w), w.id), true, 'work-on'),
        ...(partOf(w) === 'finished' ? [does('Use it again', Copy, async () => { const id = await copyPopup(w); doors.openSite({ area: 'popups', installationId: site(w), id }); }, true, 'work-again')] : [
          opens(w.changed ? 'Go on with your changes' : 'Change it', Pencil, () => doors.popup(w), main && w.state !== 'off', 'work-change'),
          w.changed && opens('Put the changes live', null, () => doors.popup(w, true)),
          does('See it as a visitor', Eye, () => openAsVisitor(site(w), w.id), false, 'work-visit'),
        ]),
        w.state === 'on' && does('Pause it', Pause, () => pausePopupCampaign(site(w), w.id), false, 'work-pause'),
        w.state === 'later' && does('Take back the date', null, () => unschedulePopupCampaign(site(w), w.id), false, 'work-unplan'),
      ];
      case 'automatic': return [
        w.state === 'off' && !w.changed && does('Turn it on again', Play, () => activateAgain(w.id), true, 'work-on'),
        w.changed && opens('Look at the new version', null, () => doors.open({ kind: 'journey', id: w.id }), main, 'work-new-version'),
        // The two ready notifications are one form on the page of the website.
        opens('Change it', Pencil, () => (w.ready && w.site ? doors.openSite({ area: 'push', installationId: w.site.id, ready: w.ready }) : doors.open({ kind: 'journey-version', id: w.id, from: 0 })), main && w.state === 'on' && !w.changed, 'work-change'),
      ];
      case 'notification': return [
        w.state === 'off' && does('Go on sending', Play, () => resumePushCampaign(site(w), w.id), true, 'work-on'),
        w.state === 'going' && does('Pause it', Pause, () => pausePushCampaign(site(w), w.id), false, 'work-pause'),
        partOf(w) === 'finished' && opens('Use it again', Copy, () => doors.push(w, true), true, 'work-again'),
      ];
      default: return [partOf(w) === 'finished' && w.templateId !== null && opens('Use it again', Copy, () => doors.send(w), true, 'work-again')];
    }
  }
  const shown = buttons.filter((b): b is JSX.Element => Boolean(b));
  const all = allOf(w, isAdmin, doors);

  return (
    <>
      <WorkArt work={w} size="side" />
      <div className="lw-side-body">
        <p className={`lw-work-tag ${line.mark === 'hold' ? 'lw-work-red' : ''}`}><Icon size={17} strokeWidth={2.2} aria-hidden />{standing(w, around)}<span>{kindOf(w)}{w.site && `, ${w.site.origin.replace(/^https?:\/\//, '')}`}</span></p>
        <Dialog.Title ref={title} tabIndex={-1}>{w.name}</Dialog.Title>
        <How w={w} line={line.text} />
        {w.changed && <p className="lw-work-changed">{w.kind === 'automatic' ? 'There is a newer version that is not turned on.' : 'You have changes that are not live yet.'}</p>}
        {act.isError && <p role="alert" className="lw-problem">{act.error instanceof Error && /blocked the new tab/.test(act.error.message) ? act.error.message : failure(act.error)}</p>}
        {shown.length > 0 && <div className="lw-side-do">{shown}</div>}
        {all && <button type="button" className="lw-link" onClick={all.run} data-testid="work-all">{all.label}</button>}
        {!isAdmin && <p className="lw-foot">Only an admin of your shop can change this.</p>}
      </div>
    </>
  );
}

/** The screen with every detail, for who wants to look closer. */
function allOf(w: WorkItem, isAdmin: boolean, doors: Doors): { label: string; run: () => void } | null {
  const label = partOf(w) === 'waiting' ? 'See the details' : 'See all the numbers';
  if (w.kind === 'email') return { label, run: () => doors.open({ kind: 'campaign', id: w.id }) };
  if (w.kind === 'automatic') return w.state === 'draft' && isAdmin ? null : { label, run: () => doors.open({ kind: 'journey', id: w.id }) };
  if (!isAdmin || partOf(w) === 'waiting') return null;
  if (w.kind === 'popup') return { label, run: () => doors.popup(w, true) };
  return w.kind === 'notification' ? { label, run: () => doors.push(w) } : null;
}

/** The sentence, and how it did: a comparison where there is one, the plain numbers where there is none. */
function How({ w, line }: { w: WorkItem; line: string }): JSX.Element {
  const counts = partOf(w) !== 'waiting' && w.kind !== 'design' && w.state !== 'later' && w.state !== 'not_sent';
  const number = useNumber(w, counts);
  const ask = asksFor(w);
  const results = useResults(w, ask === 'results').data;
  const sent = w.kind === 'email' && (w.state === 'sent' || w.state === 'stopped');
  const outcome = results && outcomeOf(results);
  return (
    <>
      <p className="lw-hint">{line}{sent && number && number.people > 0 && number.waiting === 0 ? `${w.state === 'stopped' ? '. Until then it went' : ''} to ${peopleWords(number.people)}` : ''}.</p>
      {sent && w.compared ? <Compared outcome={outcome} early={ask === null} /> : number && <Facts w={w} n={number} />}
      {sent && !w.compared && number && number.people > 0 && <p className="lw-hint">Everybody in the group got it, so there is nobody to compare them with. To see whether an email helps, leave a few people out next time.</p>}
    </>
  );
}

function Compared({ outcome, early }: { outcome: Outcome | undefined; early: boolean }): JSX.Element | null {
  if (!early && !outcome) return <p className="lw-hint" aria-busy="true">Counting the orders…</p>;
  if (early || outcome!.verdict === 'early') return <><h3>{VERDICT.early}</h3><p className="lw-hint">Orders are counted for three days after somebody got it. Then I can compare them with the people who were left out.</p></>;
  const { verdict, got, without, base, leftOut } = outcome!;
  const most = Math.max(got, without, 1);
  const bar = (label: string, n: number, out = false): JSX.Element => (
    <div className={out ? 'lw-bar-out' : undefined}><dt>{label}</dt><dd><i style={{ width: `${(n / most) * 100}%` }} aria-hidden="true" /><b>{count(n)} of {count(base)} ordered</b></dd></div>
  );
  return (
    <div data-testid="work-outcome">
      <h3>{VERDICT[verdict]}</h3>
      <dl className="lw-bars">{bar('Got the email', got)}{bar('Left out on purpose', without, true)}</dl>
      <p className="lw-hint">{peopleWords(leftOut)} {leftOut === 1 ? 'was' : 'were'} left out, so you can see the difference. {verdict === 'close' ? 'It is too small to be sure that it is not chance. ' : ''}Orders are counted for three days.</p>
    </div>
  );
}

function Facts({ w, n }: { w: WorkItem; n: WorkNumber }): JSX.Element | null {
  const facts: Array<[string, number]> = w.kind === 'popup'
    ? [[w.state === 'on' ? 'saw it this week' : '', n.week], ['saw it in all', n.people], ...(w.asks ? [['signed up', n.acted] as [string, number]] : [])]
    : w.kind === 'automatic' ? [['got it this week', n.week], ['got it in all', n.people], ...(w.channel === 'push' ? [['pressed it', n.acted] as [string, number]] : [])]
      : [['got it', n.people], ...(n.waiting ? [['still to get it', n.waiting] as [string, number]] : []), ...(w.channel === 'push' ? [['pressed it', n.acted] as [string, number]] : [])];
  const shown = facts.filter(([label]) => label);
  if (!shown.some(([, v]) => v > 0)) return null;
  return <dl className="lw-facts" data-testid="work-facts">{shown.map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{count(v)}</dd></div>)}</dl>;
}

/** Asked before something nobody has got yet is deleted. */
export function DeleteWork({ w, onClose }: { w: WorkItem | null; onClose: () => void }): JSX.Element {
  const refresh = useRefreshWork();
  const last = useRef<string | null>(null);
  if (w) last.current = keyOf(w);
  const remove = useMutation({ mutationFn: (it: WorkItem) => deletionOf(it)!(), onSuccess: async () => { await refresh(); onClose(); } });
  const close = (): void => { remove.reset(); onClose(); };
  let body: ReactNode = null;
  if (w) {
    body = (
      <Dialog.Content className="lw-dialog" data-testid="work-delete" onCloseAutoFocus={(e) => { e.preventDefault(); focusOn(last.current); }}>
        <Dialog.Title>Delete “{w.name}”?</Dialog.Title>
        <Dialog.Description className="lw-hint">Nobody has got or seen it yet. It cannot be brought back.</Dialog.Description>
        {remove.isError && <p role="alert" className="lw-problem">{failure(remove.error)}</p>}
        <div className="lw-side-do">
          <LwButton kind="main" onClick={() => remove.mutate(w)} disabled={remove.isPending} testId="work-delete-yes">{remove.isPending ? 'Deleting…' : 'Delete it'}</LwButton>
          <LwButton onClick={close} disabled={remove.isPending}>Keep it</LwButton>
        </div>
        <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
      </Dialog.Content>
    );
  }
  return (
    <Dialog.Root open={w !== null} onOpenChange={(o) => { if (!o) close(); }}>
      <Dialog.Portal><Dialog.Overlay className="lw-shade" />{body}</Dialog.Portal>
    </Dialog.Root>
  );
}
