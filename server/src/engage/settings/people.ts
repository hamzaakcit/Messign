import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { staffMailReady } from '../ops/staffMail.js';
import { SettingsInputError, SettingsNotFoundError } from './settings.js';

/**
 * Who works in the shop, and who of them gets an email when something breaks (LW-09). Until somebody chooses, an admin does
 * and a member does not. The names come from a function that knows only the shop of the session (migration 186).
 */

export interface TeamMember { id: string; name: string | null; email: string; role: 'admin' | 'member'; canSignIn: boolean; alerts: boolean }
export interface PeopleView {
  people: Array<TeamMember & { you: boolean }>;
  /** False: this server cannot send such emails yet, so the page must not promise one. */
  canWrite: boolean;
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

export async function getPeople(orgId: string, userId: string): Promise<PeopleView> {
  const team = await withEngageTenant(orgId, (c) => teamOn(c, orgId));
  return { people: team.map((m) => ({ ...m, you: m.id === userId })), canWrite: staffMailReady() };
}

/** What is already so is not written again: the log says what changed, and nothing did. */
export async function setAlerts(orgId: string, byUserId: string, personId: string, on: unknown): Promise<void> {
  if (typeof on !== 'boolean') throw new SettingsInputError('on must be true or false', [{ path: 'on', message: 'must be true or false' }]);
  if (!UUID_RE.test(personId)) throw new SettingsNotFoundError('There is nobody with this id here');
  await withEngageTenant(orgId, async (c) => {
    const person = (await teamOn(c, orgId)).find((m) => m.id === personId.toLowerCase());
    if (!person) throw new SettingsNotFoundError('There is nobody with this id here');
    if (person.alerts === on) return;
    await c.query(
      `INSERT INTO engage.alert_choices (organization_id, user_id, wants) VALUES ($1, $2, $3)
       ON CONFLICT (organization_id, user_id) DO UPDATE SET wants = EXCLUDED.wants, updated_at = now()`, [orgId, person.id, on]);
    logInfo('alert choice changed', { organizationId: orgId, userId: byUserId, on });
  });
}
