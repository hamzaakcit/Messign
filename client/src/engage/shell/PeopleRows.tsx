import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, MailQuestion, UserPlus, X } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { changePerson, inviteAgain, removePerson, setAlerts, takeInvitationBack, type InvitationLink, type OpenInvitation, type ShopPeople, type ShopPerson, type TeamRole } from '../settingsApi';
import { invitationText, nameOf, ROLES, teamProblem, until } from '../state/team';
import { askRecordsAgain, PEOPLE_KEY, usePeople } from '../state/useRecords';
import { InviteDialog, RoleChoice } from './InviteDialog';
import { LwButton } from './parts';
import { Face } from './personParts';
import { Frame, Rule, type FormProps, type RowProps } from './RuleRow';

/**
 * Who works in the shop, as rows of Settings: everybody sees them. An admin adds and removes people, gives them their role
 * (LW-10), and chooses who gets an email when something breaks (LW-09); anybody may choose the emails for themselves, so that
 * nobody gets emails they cannot stop.
 */
const hears = (p: ShopPerson): boolean => p.alerts && p.canSignIn;
const roleText = (p: ShopPerson): string => { const r = ROLES.find((x) => x.id === p.role)!; return `${r.name}. ${r.may}`; };
const ADD = 'add-somebody';
const toAdd = (): void => document.querySelector<HTMLElement>(`[data-testid="${ADD}"]`)?.focus();

/** The answer of a change is the whole list, and every change is a new entry of "What changed". */
function put(qc: QueryClient, view: ShopPeople): void {
  qc.setQueryData(PEOPLE_KEY, view);
  void askRecordsAgain(qc);
}

interface Worker extends ShopPerson { manage: boolean; onlyAdmin: boolean }
interface Invitee extends OpenInvitation { writes: boolean }

export function PeopleRows({ isAdmin, ...row }: Omit<RowProps, 's'>): JSX.Element {
  const qc = useQueryClient();
  const query = usePeople();
  const [adding, setAdding] = useState(false);
  const [link, setLink] = useState<InvitationLink | null>(null);
  const view = query.data;
  if (!view) {
    return query.isError
      ? <li><div className="lw-set lw-set-plain"><span><b>I could not look just now</b><small>Everybody can still work here.</small></span><LwButton onClick={() => void query.refetch()} testId="people-again">Try again</LwButton></div></li>
      : <li className="lw-people-wait" aria-hidden />;
  }
  const manage = isAdmin && view.manage === true;
  const nobody = !view.people.some(hears);
  const onlyAdmin = view.people.filter((p) => p.role === 'admin' && p.canSignIn).length < 2;
  return (
    <>
      {view.people.map((p) => (
        <Rule<Worker> key={p.id} {...row} isAdmin={manage || (p.canSignIn && (isAdmin || p.you))} id={`person-${p.id}`} s={{ ...p, manage, onlyAdmin }} mark={<Face id={p.id} name={nameOf(p)} />}
          title={`${nameOf(p)}${p.you ? ' (you)' : ''}`} form={PersonForm}
          text={`${roleText(p)}${!p.canSignIn ? '. Cannot sign in' : hears(p) ? '. Gets an email when something breaks' : ''}`} />
      ))}
      {manage && view.invitations?.map((i) => (
        <Rule<Invitee> key={i.id} {...row} isAdmin id={`invite-${i.id}`} s={{ ...i, writes: view.canWrite }} icon={MailQuestion} title={i.email} text={invitationText(i)} tag="Open" form={InvitationForm} />
      ))}
      {manage && (
        <li>
          <button type="button" className="lw-set" onClick={() => { row.setOpen(null); setAdding(true); }} data-testid={ADD}>
            <span className="lw-set-icon" aria-hidden><UserPlus size={22} strokeWidth={1.8} /></span>
            <span><b>Add somebody</b><small>They get a link, and choose their own password</small></span>
            <ArrowRight size={20} aria-hidden />
          </button>
        </li>
      )}
      <li className="lw-set-words">
        {nobody && <p className="lw-nobody-hears" data-testid="nobody-hears"><AlertCircle size={18} aria-hidden />Nobody gets a message when something breaks. Choose at least one person.</p>}
        {!view.canWrite && <p className="lw-hint" data-testid="no-mail-yet">Emails when something breaks are not switched on yet. Until then I tell you here, in Settings.</p>}
        {isAdmin && view.manage === false && <p className="lw-hint" data-testid="managed-by-messign">Messign adds and removes the people of this workspace.</p>}
      </li>
      {manage && (
        <InviteDialog open={adding} writes={view.canWrite} link={link} backTo={ADD} onClose={() => { setAdding(false); setLink(null); }}
          onInvited={(i) => { put(qc, i.people); setLink(i.link); row.onSaved(`${i.link.email} is invited.`); }} />
      )}
    </>
  );
}

function PersonForm({ s: person, done, cancel }: FormProps<Worker>): JSX.Element {
  const qc = useQueryClient();
  const [on, setOn] = useState(person.alerts);
  const [role, setRole] = useState(person.role);
  /** An admin hears when something breaks and a member does not, unless somebody says otherwise: the tick shows it at once. */
  const [chosen, setChosen] = useState(false);
  const pick = (r: TeamRole): void => { setRole(r); if (!chosen) setOn(r === person.role ? person.alerts : r === 'admin'); };
  const [removing, setRemoving] = useState(false);
  const { manage, you, canSignIn } = person;
  const name = nameOf(person);
  const mayChangeRole = manage && canSignIn && !(you && person.onlyAdmin);
  const save = useMutation({
    mutationFn: () => (manage ? changePerson(person.id, { role, ...(canSignIn ? { alerts: on } : {}) }) : setAlerts(person.id, on)),
    onSuccess: (view) => {
      put(qc, view);
      if (you && role !== person.role) {
        // What this page lets its reader do follows at once; the server decided it anyway.
        useAuthStore.getState().updateUser({ role: role === 'admin' ? 'admin' : 'employee' });
        void qc.invalidateQueries({ queryKey: ['engage', 'me'] });
      }
      const now = role === person.role ? '' : `${you ? 'You are' : `${name} is`} ${role === 'admin' ? 'an admin' : 'a member'} now. `;
      done(`${now}${you ? 'You get' : `${name} gets`} ${on ? 'an email when something breaks' : 'no emails when something breaks'}.`);
    },
    onError: () => void qc.invalidateQueries({ queryKey: PEOPLE_KEY }),
  });
  return (
    <>
      <Frame save="Save" problem={save.isError ? teamProblem(save.error) : null} failed={save.isError} busy={save.isPending} cancel={cancel} onSubmit={() => save.mutate()}
        also={manage && !you && <LwButton className="lw-btn-red lw-rule-last" onClick={() => setRemoving(true)} disabled={save.isPending} testId="person-remove">Remove from the team</LwButton>}>
        {mayChangeRole && <RoleChoice name={`role-${person.id}`} role={role} onPick={pick} legend={you ? 'What you may do' : `What ${name} may do`} />}
        {mayChangeRole && you && role === 'member' && <p className="lw-hint lw-rule-doubt" data-testid="role-doubt">After this, only another admin can make you an admin again.</p>}
        {manage && you && person.onlyAdmin && <p className="lw-hint lw-only-admin" data-testid="only-admin">You are the only admin. To change your own role, make somebody else an admin first.</p>}
        {canSignIn ? (
          <>
            <label className="lw-tick lw-rule-tick">
              <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); setChosen(true); }} data-testid="alerts-on" />
              <span><b>Write to {you ? 'me' : 'them'} when something breaks</b><small>For example when a record is missing, or when four fifths of the monthly limit are used.</small></span>
            </label>
            <p className="lw-hint lw-rule-address">The email goes to {person.email}. Once when it breaks, and once more if it is still broken after three days.</p>
          </>
        ) : <p className="lw-hint lw-rule-address">This person has no account that can sign in. To let them in, remove them here and add them again.</p>}
      </Frame>
      {manage && !you && (
        <RemoveDialog open={removing} person={person} onClose={() => setRemoving(false)}
          onRemoved={(view) => { done(`${name} is removed from the team.`); put(qc, view); }} />
      )}
    </>
  );
}

function RemoveDialog({ open, person, onClose, onRemoved }: { open: boolean; person: ShopPerson; onClose: () => void; onRemoved: (view: ShopPeople) => void }): JSX.Element {
  const removed = useRef(false);
  const name = nameOf(person);
  const remove = useMutation({ mutationFn: () => removePerson(person.id), onSuccess: (view) => { removed.current = true; onRemoved(view); } });
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o && !remove.isPending) { remove.reset(); onClose(); } }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-dialog" aria-describedby={undefined} data-testid="remove-dialog"
          onCloseAutoFocus={(e) => { e.preventDefault(); if (removed.current) toAdd(); else document.querySelector<HTMLElement>('[data-testid="person-remove"]')?.focus(); }}>
          <Dialog.Title className="lw-rule-address">Remove {name}?</Dialog.Title>
          <ul className="lw-what">
            <li>They are signed out at once and cannot sign in any more.</li>
            <li>What they made stays: campaigns, pop-ups and groups.</li>
            <li>Their account is deleted. Their name stays in “What changed” for two years.</li>
            {person.role === 'admin' && <li>Invitations they sent that nobody has used yet stop working.</li>}
          </ul>
          <p className="lw-hint">If they come back, invite them again.</p>
          {remove.isError && <p role="alert" className="lw-problem" data-testid="remove-problem">{teamProblem(remove.error) ?? 'That did not work, so they are still here. Try again.'}</p>}
          <div className="lw-side-do lw-side-row">
            <LwButton kind="main" className="lw-btn-delete" onClick={() => remove.mutate()} disabled={remove.isPending} testId="remove-yes">{remove.isPending ? 'Removing…' : 'Remove them'}</LwButton>
            <LwButton onClick={onClose} disabled={remove.isPending} testId="remove-no">Keep them</LwButton>
          </div>
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function InvitationForm({ s: invitation, done, cancel }: FormProps<Invitee>): JSX.Element {
  const qc = useQueryClient();
  const [link, setLink] = useState<InvitationLink | null>(null);
  const again = useMutation({ mutationFn: () => inviteAgain(invitation.id), onSuccess: (i) => { put(qc, i.people); setLink(i.link); } });
  const back = useMutation({
    mutationFn: () => takeInvitationBack(invitation.id),
    onSuccess: (view) => { done(`The invitation of ${invitation.email} is taken back.`); put(qc, view); toAdd(); },
  });
  const busy = again.isPending || back.isPending;
  const failed = again.error ?? back.error;
  return (
    <>
      <p className="lw-hint">
        {invitation.over ? 'The link does not work any more. With a new one they can still join.' : `The link works ${until(invitation.expiresAt)}. If it got lost, make a new one. The one before then stops working.`}
      </p>
      {failed && <p role="alert" className="lw-problem" data-testid="invitation-problem">{teamProblem(failed) ?? 'That did not work, so nothing has changed. Try again.'}</p>}
      <div className="lw-rule-do">
        <LwButton kind="main" onClick={() => { back.reset(); again.mutate(); }} disabled={busy} testId="invitation-again">{again.isPending ? 'One moment…' : invitation.writes ? 'Send a new link' : 'Make a new link'}</LwButton>
        <LwButton onClick={cancel} disabled={busy} testId="invitation-close">Close</LwButton>
        <LwButton className="lw-btn-red lw-rule-last" onClick={() => { again.reset(); back.mutate(); }} disabled={busy} testId="invitation-back">{back.isPending ? 'One moment…' : 'Take it back'}</LwButton>
      </div>
      <InviteDialog open={link !== null} writes={invitation.writes} link={link} backTo="invitation-again" onInvited={() => undefined} onClose={() => setLink(null)} />
    </>
  );
}
