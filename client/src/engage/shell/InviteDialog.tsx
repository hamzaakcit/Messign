import { useRef, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation } from '@tanstack/react-query';
import { Check, Copy, Mail, X } from 'lucide-react';
import { invitePerson, type InvitationLink, type Invited, type TeamRole } from '../settingsApi';
import { inviteByHand, joinAddress, ROLES, teamProblem, until } from '../state/team';
import { LwButton } from './parts';

/**
 * Inviting somebody (LW-10): their address and what they may do, and then the link. Nobody gets a password from somebody else.
 * The link is shown this one time, because Messign keeps only a fingerprint of it.
 */
export function InviteDialog({ open, writes, link, onInvited, onClose, backTo }: {
  open: boolean;
  /** Whether the invitation leaves as an email from Messign. If not, the admin sends the link. */
  writes: boolean;
  link: InvitationLink | null; onInvited: (i: Invited) => void; onClose: () => void;
  /** What gets the focus afterwards. */
  backTo: string;
}): JSX.Element {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="lw-shade" />
        <Dialog.Content className="lw-dialog" aria-describedby={undefined} data-testid="invite-dialog"
          onCloseAutoFocus={(e) => { e.preventDefault(); document.querySelector<HTMLElement>(`[data-testid="${backTo}"]`)?.focus(); }}
          // A click beside it must not throw the link away: it is shown only once.
          onInteractOutside={(e) => { if (link) e.preventDefault(); }}>
          {link ? <TheLink link={link} onClose={onClose} /> : <Ask writes={writes} onInvited={onInvited} />}
          <Dialog.Close className="lw-dialog-close" aria-label="Close"><X size={20} aria-hidden /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function RoleChoice({ name, role, onPick, legend }: { name: string; role: TeamRole; onPick: (r: TeamRole) => void; legend: string }): JSX.Element {
  return (
    <fieldset className="lw-choices lw-roles">
      <legend className="lw-rule-label">{legend}</legend>
      {ROLES.map((r) => (
        <label key={r.id}>
          <input type="radio" name={name} checked={role === r.id} onChange={() => onPick(r.id)} data-testid={`role-${r.id}`} />
          <span>{r.name}<small>{r.may}</small></span>
        </label>
      ))}
    </fieldset>
  );
}

function Ask({ writes, onInvited }: { writes: boolean; onInvited: (i: Invited) => void }): JSX.Element {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('member');
  const [wrong, setWrong] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const send = useMutation({ mutationFn: () => invitePerson(email.trim(), role), onSuccess: onInvited, onError: () => field.current?.focus() });
  const problem = wrong ? 'Enter their email address.' : send.isError ? teamProblem(send.error) ?? 'That did not work, so nobody was invited. Try again.' : null;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (send.isPending) return;
    const missing = !/^\S+@\S+$/.test(email.trim());
    setWrong(missing);
    if (missing) field.current?.focus(); else send.mutate();
  };
  return (
    <form onSubmit={submit} noValidate>
      <Dialog.Title>Add somebody</Dialog.Title>
      <p className="lw-hint">{writes ? 'I write to them with a link. They choose their own name and password.' : 'You get a link to send to them. They choose their own name and password.'}</p>
      <label className="lw-label" htmlFor="invite-email">Their email address</label>
      <input ref={field} id="invite-email" className="lw-input lw-rule-field" type="email" value={email} maxLength={254} autoComplete="off" spellCheck={false} placeholder="name@yourshop.com"
        aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'invite-problem' : undefined}
        onChange={(e) => { setEmail(e.target.value); setWrong(false); send.reset(); }} data-testid="invite-email" />
      {problem && <p role="alert" id="invite-problem" className="lw-rule-wrong" data-testid="invite-problem">{problem}</p>}
      <RoleChoice name="invite-role" role={role} onPick={setRole} legend="What they may do" />
      <div className="lw-side-do">
        <LwButton type="submit" kind="main" disabled={send.isPending} testId="invite-send">{send.isPending ? 'One moment…' : writes ? 'Send the invitation' : 'Make the link'}</LwButton>
      </div>
    </form>
  );
}

function TheLink({ link, onClose }: { link: InvitationLink; onClose: () => void }): JSX.Element {
  const [done, setDone] = useState<'copied' | 'by-hand' | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const address = joinAddress(link.token);
  const copy = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(address); setDone('copied'); } catch { setDone('by-hand'); field.current?.select(); }
  };
  return (
    <>
      <Dialog.Title>{link.mailed ? 'The invitation is on its way' : 'Send them this link'}</Dialog.Title>
      <p className="lw-hint lw-rule-address">
        {link.mailed ? <>I wrote to <b className="lw-in-line">{link.email}</b>. If nothing arrives, send them this link yourself.</> : <>It is for <b className="lw-in-line">{link.email}</b>. Whoever opens it can join, so send it only to them.</>}
      </p>
      <label className="lw-label" htmlFor="invite-link">The link</label>
      <input ref={field} id="invite-link" className="lw-input lw-rule-field lw-the-link" readOnly value={address} onFocus={(e) => e.target.select()} data-testid="invite-link" />
      <p className="lw-hint">It works once, {until(link.expiresAt)}. I show it only now. If it gets lost, make a new one.</p>
      <div className="lw-side-do">
        <LwButton kind={link.mailed ? 'quiet' : 'main'} onClick={() => void copy()} testId="invite-copy">{done === 'copied' ? <><Check size={18} aria-hidden />Copied</> : <><Copy size={18} aria-hidden />Copy the link</>}</LwButton>
        {!link.mailed && <a className="lw-btn" href={inviteByHand(link)} data-testid="invite-write"><Mail size={18} aria-hidden />Write the email</a>}
        <LwButton kind={link.mailed ? 'main' : 'quiet'} onClick={onClose} testId="invite-done">Done</LwButton>
      </div>
      <p className="lw-hint lw-said" role="status">{done === 'copied' ? 'Copied. Paste it into an email or a chat.' : done && 'Your browser did not let me copy it. The link is marked, so copy it by hand.'}</p>
    </>
  );
}
