import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { staffMailReady } from '../ops/staffMail.js';
import type { EngageUserContext } from '../types.js';
import { SettingsInputError, SettingsNotFoundError } from './settings.js';

/**
 * Who works in the shop, and who of them gets an email when something breaks (LW-09). Until somebody chooses, an admin does
 * and a member does not. The names come from a function that knows only the shop of the session (migration 186). Adding and
 * removing people is in team.ts (LW-10).
 */

export interface TeamMember { id: string; name: string | null; email: string; role: 'admin' | 'member'; canSignIn: boolean; alerts: boolean }
/** Somebody who was invited and has not joined yet. */
export interface OpenInvitation { id: string; email: string; role: 'admin' | 'member'; invitedAt: string; expiresAt: string; over: boolean }
export interface PeopleView {
  people: Array<TeamMember & { you: boolean }>;
  /** For an admin; nobody else needs the addresses. */
  invitations: OpenInvitation[];
  /** False: this server cannot send emails to the people of a shop yet, so the page must not promise one. */
  canWrite: boolean;
  /** An admin adds and removes people here. Not in Messign's own workspace, where an account opens far more than this page. */
  manage: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function teamOn(c: PoolClient, orgId: string): Promise<TeamMember[]> {
  const rows = (await c.query<{ user_id: string; full_name: string | null; email: string; role: string; can_sign_in: boolean; wants: boolean | null }>(
    `SELECT t.user_id, t.full_name, t.email, t.role, t.can_sign_in, a.wants
       FROM engage.team_members() t LEFT JOIN engage.alert_choices a ON a.organization_id = $1 AND a.user_id = t.user_id`, [orgId])).rows;
  return rows.map((r) => ({
    id: r.user_id, name: r.full_name?.trim() || null, email: r.email, role: r.role === 'admin' ? 'admin' : 'member', canSignIn: r.can_sign_in,
    alerts: r.wants ?? r.role === 'admin',
  }));
}

export async function getPeople(u: EngageUserContext): Promise<PeopleView> {
  const manage = u.role === 'admin' && u.product === 'engage';
  const { team, open } = await withEngageTenant(u.organizationId, async (c) => ({
    team: await teamOn(c, u.organizationId),
    open: manage ? (await c.query<{ id: string; email: string; role: 'admin' | 'member'; invited_at: Date; expires_at: Date; over: boolean }>(
      `SELECT id, email, role, invited_at, expires_at, expires_at <= now() AS over FROM engage.invitations WHERE organization_id = $1 ORDER BY invited_at, id`, [u.organizationId])).rows : [],
  }));
  return {
    people: team.map((m) => ({ ...m, you: m.id === u.userId })),
    invitations: open.map((i) => ({ id: i.id, email: i.email, role: i.role, invitedAt: i.invited_at.toISOString(), expiresAt: i.expires_at.toISOString(), over: i.over })),
    canWrite: staffMailReady(), manage,
  };
}

/** What is already so is not written again: the log says what changed, and nothing did. */
export async function chooseAlerts(c: PoolClient, orgId: string, personId: string, on: unknown): Promise<void> {
  if (typeof on !== 'boolean') throw new SettingsInputError('on must be true or false', [{ path: 'on', message: 'must be true or false' }]);
  const person = (await teamOn(c, orgId)).find((m) => m.id === personId.toLowerCase());
  if (!person) throw new SettingsNotFoundError('There is nobody with this id here');
  if (person.alerts === on) return;
  await c.query(
    `INSERT INTO engage.alert_choices (organization_id, user_id, wants) VALUES ($1, $2, $3)
     ON CONFLICT (organization_id, user_id) DO UPDATE SET wants = EXCLUDED.wants, updated_at = now()`, [orgId, person.id, on]);
}

export async function setAlerts(u: EngageUserContext, personId: string, on: unknown): Promise<void> {
  if (!UUID_RE.test(personId)) throw new SettingsNotFoundError('There is nobody with this id here');
  await withEngageTenant(u.organizationId, (c) => chooseAlerts(c, u.organizationId, personId, on));
  logInfo('alert choice changed', { organizationId: u.organizationId, userId: u.userId, on });
}
