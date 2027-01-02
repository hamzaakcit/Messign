import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { PoolClient } from 'pg';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { appOrigin, staffMail, type StaffMail } from '../ops/staffMail.js';
import type { EngageUserContext } from '../types.js';
import { invitationEmail } from './invitationText.js';
import { passwordIsGood } from './passwordRules.js';
import { chooseAlerts, teamOn, type TeamMember } from './people.js';

/**
 * An admin adds people to the shop, changes their role and removes them (LW-10, ADR-069). Nobody gets a password from somebody
 * else: an invitation is a link that works once, and whoever opens it chooses their own. Users and accounts are out of reach
 * for the engage role, so what changes them are the functions of migration 187, which know only the shop of the session and
 * keep the rules that must always hold.
 */

export type TeamRole = 'admin' | 'member';
export type TeamRefusal =
  | 'not_managed_here' | 'not_admin' | 'nobody' | 'last_admin' | 'yourself'
  | 'email_invalid' | 'email_of_messign' | 'role_invalid' | 'here_already' | 'invited_already' | 'has_account' | 'too_many'
  | 'link_gone' | 'name_invalid' | 'too_simple';
const REFUSALS: Record<TeamRefusal, [status: number, message: string]> = {
  not_managed_here: [409, 'The people of this organization are not managed here'],
  not_admin: [403, 'Admin role required'],
  nobody: [404, 'There is nobody with this id here'],
  last_admin: [409, 'Somebody has to be an admin'],
  yourself: [409, 'Another admin has to remove you'],
  email_invalid: [400, 'email must be an email address'],
  email_of_messign: [400, 'An address of Messign cannot be invited'],
  role_invalid: [400, 'role must be admin or member'],
  here_already: [409, 'This person is here already'],
  invited_already: [409, 'This person is invited already'],
  has_account: [409, 'This address has a Messign account already'],
  too_many: [409, 'Too many open invitations'],
  link_gone: [404, 'This invitation is not valid any more'],
  name_invalid: [400, 'name must be 2-80 characters, without links or addresses'],
  too_simple: [400, 'The password does not meet the rules'],
};
export class TeamError extends Error {
  readonly status: number;
  constructor(readonly code: TeamRefusal) {
    super(REFUSALS[code][1]);
    this.status = REFUSALS[code][0];
  }
}

export interface InvitationLink {
  id: string; email: string;
  /** The secret part of the link. It is in this one answer and nowhere else: only its hash is stored. */
  token: string;
  expiresAt: string;
  /** True when the email with the link has left. */
  mailed: boolean;
}
export interface TeamDeps { mail?: StaffMail | null; origin?: string | null }

export const INVITATION_DAYS = 7;
export const MAX_OPEN_INVITATIONS = 50;
const EMAIL_RE = /^[^\s@"<>(),;:\\]+@[^\s@"<>(),;:\\]+\.[^\s@"<>(),;:\\.]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');
/** Null: this cannot be a link of ours, so nothing needs to be looked up. */
export const invitationHash = (token: unknown): string | null => (typeof token === 'string' && TOKEN_RE.test(token) ? hashOf(token) : null);

function roleOf(v: unknown): TeamRole {
  if (v !== 'admin' && v !== 'member') throw new TeamError('role_invalid');
  return v;
}
function idOf(v: string): string {
  if (!UUID_RE.test(v)) throw new TeamError('nobody');
  return v.toLowerCase();
}
/** Messign's own workspace opens far more than a shop, so nobody gets in there by a link. The database refuses it too. */
function onlyShops(u: EngageUserContext): void {
  if (u.product !== 'engage') throw new TeamError('not_managed_here');
}
const note = (c: PoolClient, u: EngageUserContext, action: string, id: string, details: Record<string, unknown> = {}): Promise<unknown> =>
  c.query(`SELECT engage.audit_append($1, engage.audit_actor($2), $3, 'user', $4, $5::jsonb)`, [u.organizationId, u.userId, action, id, JSON.stringify(details)]);

/**
 * Waits for a removal or a change of roles that is under way (the lock of migration 187), and then asks again whether whoever
 * invites is still an admin. Otherwise somebody who is being removed could leave a link behind that nobody took back.
 */
async function stillAdmin(c: PoolClient, u: EngageUserContext): Promise<TeamMember[]> {
  await c.query(`SELECT pg_advisory_xact_lock(hashtextextended('engage.team:' || $1::text, 0))`, [u.organizationId]);
  const team = await teamOn(c, u.organizationId);
  if (!team.some((m) => m.id === u.userId && m.role === 'admin')) throw new TeamError('not_admin');
  return team;
}

/** Sends the link when this server can, after everything is stored. A failed email is no failed invitation: the page has the link. */
async function send(u: EngageUserContext, link: { id: string; email: string; role: TeamRole; expiresAt: Date }, token: string, deps: TeamDeps): Promise<InvitationLink> {
  const mail = deps.mail === undefined ? staffMail() : deps.mail;
  const origin = deps.origin === undefined ? appOrigin() : deps.origin;
  let mailed = false;
  if (mail && origin) {
    const from = await withEngageTenant(u.organizationId, async (c) => (await c.query<{ shop: string | null; by: string | null }>(
      `SELECT COALESCE((SELECT sender_name FROM engage.tenant_settings WHERE organization_id = $1), engage.organization_name()) AS shop,
              (SELECT t.full_name FROM engage.team_members() t WHERE t.user_id = $2) AS by`, [u.organizationId, u.userId])).rows[0]!);
    mailed = await mail(link.email, invitationEmail({ ...from, role: link.role, email: link.email, href: `${origin}/join#${token}` }), `invitation:${link.id}:${hashOf(token).slice(0, 16)}`);
  }
  return { id: link.id, email: link.email, token, expiresAt: link.expiresAt.toISOString(), mailed };
}

export async function invite(u: EngageUserContext, input: { email?: unknown; role?: unknown }, deps: TeamDeps = {}): Promise<InvitationLink> {
  onlyShops(u);
  const role = roleOf(input.role);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL_RE.test(email)) throw new TeamError('email_invalid');
  // These sign in through the door of Messign's own people (routes/auth.ts).
  if (email.endsWith('@messign.com')) throw new TeamError('email_of_messign');
  const token = randomBytes(32).toString('base64url');
  const row = await withEngageTenant(u.organizationId, async (c) => {
    if ((await stillAdmin(c, u)).some((m) => m.email.trim().toLowerCase() === email)) throw new TeamError('here_already');
    const open = (await c.query<{ n: number; same: boolean }>(
      `SELECT count(*)::int AS n, coalesce(bool_or(email = $2), false) AS same FROM engage.invitations WHERE organization_id = $1`, [u.organizationId, email])).rows[0]!;
    if (open.same) throw new TeamError('invited_already');
    if (open.n >= MAX_OPEN_INVITATIONS) throw new TeamError('too_many');
    if ((await c.query<{ taken: boolean }>('SELECT engage.account_exists($1) AS taken', [email])).rows[0]!.taken) throw new TeamError('has_account');
    const made = (await c.query<{ id: string; expires_at: Date }>(
      `INSERT INTO engage.invitations (organization_id, email, role, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6)) ON CONFLICT (organization_id, email) DO NOTHING RETURNING id, expires_at`,
      [u.organizationId, email, role, hashOf(token), u.userId, INVITATION_DAYS])).rows[0];
    if (!made) throw new TeamError('invited_already'); // somebody else did, a moment ago
    await note(c, u, 'team.invited', made.id, { role });
    return made;
  });
  logInfo('person invited', { organizationId: u.organizationId, userId: u.userId, role });
  return send(u, { id: row.id, email, role, expiresAt: row.expires_at }, token, deps);
}

/** A new link for the same person. The one before stops working. */
export async function inviteAgain(u: EngageUserContext, invitationId: string, deps: TeamDeps = {}): Promise<InvitationLink> {
  onlyShops(u);
  const token = randomBytes(32).toString('base64url');
  const row = await withEngageTenant(u.organizationId, async (c) => {
    await stillAdmin(c, u);
    const r = (await c.query<{ id: string; email: string; role: TeamRole; expires_at: Date }>(
      `UPDATE engage.invitations SET token_hash = $3, invited_by = $4, invited_at = now(), expires_at = now() + make_interval(days => $5)
        WHERE organization_id = $1 AND id = $2 RETURNING id, email, role, expires_at`,
      [u.organizationId, idOf(invitationId), hashOf(token), u.userId, INVITATION_DAYS])).rows[0];
    if (!r) throw new TeamError('nobody');
    await note(c, u, 'team.invited_again', r.id);
    return r;
  });
  return send(u, { id: row.id, email: row.email, role: row.role, expiresAt: row.expires_at }, token, deps);
}

export async function takeBack(u: EngageUserContext, invitationId: string): Promise<void> {
  onlyShops(u);
  await withEngageTenant(u.organizationId, async (c) => {
    const gone = await c.query('DELETE FROM engage.invitations WHERE organization_id = $1 AND id = $2', [u.organizationId, idOf(invitationId)]);
    if (!gone.rowCount) throw new TeamError('nobody');
    await note(c, u, 'team.invitation_taken_back', idOf(invitationId));
  });
}

/** What the function of the database said. */
async function ask(c: PoolClient, sql: string, values: unknown[]): Promise<void> {
  const said = (await c.query<{ said: string }>(sql, values)).rows[0]!.said;
  if (said !== 'ok') throw new TeamError(said as TeamRefusal);
}

/** The role, and with it who hears when something breaks: both or neither. */
export async function changePerson(u: EngageUserContext, personId: string, input: { role?: unknown; alerts?: unknown }): Promise<void> {
  onlyShops(u);
  const role = roleOf(input.role);
  const id = idOf(personId);
  await withEngageTenant(u.organizationId, async (c) => {
    await ask(c, 'SELECT engage.set_person_role($1, $2, $3) AS said', [u.userId, id, role]);
    if (input.alerts !== undefined) await chooseAlerts(c, u.organizationId, id, input.alerts);
  });
  logInfo('person changed', { organizationId: u.organizationId, userId: u.userId, role });
}

/** Their account and sessions are gone with the same commit, so the next request they make is refused. */
export async function removePerson(u: EngageUserContext, personId: string): Promise<void> {
  onlyShops(u);
  const id = idOf(personId);
  await withEngageTenant(u.organizationId, (c) => ask(c, 'SELECT engage.remove_person($1, $2) AS said', [u.userId, id]));
  logInfo('person removed', { organizationId: u.organizationId, userId: u.userId });
}

// ---------------------------------------------------------------------------- the page behind the link, for somebody without an account

export interface InvitationView { shop: string | null; email: string; role: TeamRole; invitedBy: string | null }

export async function invitationOf(tokenHash: string): Promise<InvitationView> {
  const r = (await withEngageScheduler((c) => c.query<{ shop: string | null; email: string; role: TeamRole; invited_by: string | null }>(
    'SELECT shop, email, role, invited_by FROM engage.invitation_of($1)', [tokenHash]))).rows[0];
  if (!r) throw new TeamError('link_gone');
  return { shop: r.shop, email: r.email, role: r.role, invitedBy: r.invited_by };
}

/** The name is shown to colleagues and stands in emails to them, so it cannot carry a link, an address or an invisible character. */
export function parsePersonName(v: unknown): string {
  const name = typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  if (name.length < 2 || name.length > 80 || !/\p{L}/u.test(name) || /[<>@/\\\p{C}]|www\./iu.test(name)) throw new TeamError('name_invalid');
  return name;
}

export async function join(tokenHash: string, input: { name?: unknown; password?: unknown }): Promise<{ email: string }> {
  const name = parsePersonName(input.name);
  // Signing in compares the password without the spaces around it (services/authService.ts), so it is stored that way.
  const password = typeof input.password === 'string' ? input.password.trim() : '';
  if (!passwordIsGood(password)) throw new TeamError('too_simple');
  await invitationOf(tokenHash); // before the slow part: a made-up link costs nobody a hash
  const hash = await bcrypt.hash(password, 12);
  const r = (await withEngageScheduler((c) => c.query<{ outcome: 'ok' | 'gone' | 'taken'; sign_in_with: string | null }>(
    'SELECT outcome, sign_in_with FROM engage.join_shop($1, $2, $3)', [tokenHash, name, hash]))).rows[0]!;
  if (r.outcome === 'taken') throw new TeamError('has_account');
  if (r.outcome !== 'ok' || !r.sign_in_with) throw new TeamError('link_gone');
  logInfo('person joined', {});
  return { email: r.sign_in_with };
}
