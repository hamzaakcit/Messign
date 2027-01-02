import { dayOf, onDay } from '../people/words';
import type { InvitationLink, OpenInvitation, ShopPerson, TeamRole } from '../settingsApi';

/** The words about who works in the shop (LW-09, LW-10). */
export const ROLES: ReadonlyArray<{ id: TeamRole; name: string; may: string }> = [
  { id: 'member', name: 'Member', may: 'Prepares things, an admin sends them' },
  { id: 'admin', name: 'Admin', may: 'Can send, and change everything' },
];
export const nameOf = (p: Pick<ShopPerson, 'name' | 'email'>): string => p.name ?? p.email;

/** "Member. Invited yesterday, has not joined yet" */
export function invitationText(i: OpenInvitation, now = new Date()): string {
  const role = i.role === 'admin' ? 'Admin' : 'Member';
  return i.over ? `${role}. The link ran out ${onDay(i.expiresAt, now)}` : `${role}. Invited ${onDay(i.invitedAt, now)}, has not joined yet`;
}
/** "until 9 January", "until tomorrow" */
export const until = (at: string, now = new Date()): string => { const d = dayOf(at, now); return `until ${/^\d/.test(d) ? d : d.toLowerCase()}`; };

/** The secret stands behind the #: a browser never sends that part to a server, so no log on the way keeps it. */
export const joinAddress = (token: string, origin = window.location.origin): string => `${origin}/join#${token}`;

/** A ready email in the person's own mail program, for as long as Messign cannot send it. */
export function inviteByHand(link: InvitationLink, now = new Date()): string {
  const body = `Hello,\n\nI would like you to join our shop on Messign. Open this link, and choose a name and a password:\n\n${joinAddress(link.token)}\n\nIt works once, ${until(link.expiresAt, now)}.`;
  return `mailto:${encodeURIComponent(link.email).replace(/%40/g, '@')}?subject=${encodeURIComponent('Join our shop on Messign')}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
}

const REFUSED: Record<string, string> = {
  email_invalid: 'This does not look like an email address.',
  email_of_messign: 'This is an address of Messign itself. Use another one.',
  here_already: 'This person is here already.',
  invited_already: 'This person is invited already. Open their row below if they need a new link.',
  has_account: 'Somebody uses Messign with this address already, and one address works for one shop only. Use another one.',
  too_many: 'Fifty people are invited and have not joined yet. Take a few invitations back first.',
  last_admin: 'Somebody has to be an admin. Make somebody else an admin first.',
  nobody: 'This is not here any more. Somebody else changed it a moment ago.',
  not_admin: 'You are not an admin any more, so nothing has changed.',
  yourself: 'Only another admin can remove you.',
  not_managed_here: 'Messign adds and removes the people of this workspace.',
};
/** What the server refused, in words that say what helps. Null: it did not say why. */
export function teamProblem(err: unknown): string | null {
  const { status, body } = (err ?? {}) as { status?: number; body?: { code?: string } };
  if (status === 429) return 'That was a lot of invitations in a short time. Try again in an hour.';
  return REFUSED[body?.code ?? ''] ?? null;
}
