import { AdapterError } from '../messaging/adapter.js';
import { createSesAdapter, SES_PROVIDER } from '../messaging/sesAdapter.js';
import { logError } from '../log.js';

/**
 * Emails from Messign to the people who work in a shop: something broke (LW-09, ADR-068), or an admin invites somebody to join
 * them (LW-10, ADR-069). They are not messages of the shop to its customers. They leave from Messign's own address with
 * Messign's own key, never through a shop's account, and the send gate, which asks for a customer's consent, has nothing to say
 * about them. What keeps them safe: the address comes from the shop's own team (people.ts) or is one an admin typed in by hand,
 * a few an hour, with a text that is ours (team.ts); and nothing leaves until all the values below are set.
 */

export interface StaffEmail { subject: string; html: string; text: string }
/** True when the provider took it. Never throws. */
export type StaffMail = (to: string, email: StaffEmail, key: string) => Promise<boolean>;

const EMAIL_RE = /^[^@\s"<>]+@[^@\s"<>]+\.[^@\s"<>]+$/;
const value = (env: NodeJS.ProcessEnv, name: string): string => env[`ENGAGE_STAFF_MAIL_${name}`]?.trim() ?? '';

/** Where the web app is, for the button of an email. */
export function appOrigin(env: NodeJS.ProcessEnv = process.env): string | null {
  try {
    const u = new URL(env.ENGAGE_PUBLIC_APP_URL?.trim() ?? '');
    return u.protocol === 'https:' ? u.origin : null;
  } catch { return null; }
}

export function staffMailReady(env: NodeJS.ProcessEnv = process.env): boolean {
  return ['REGION', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY'].every((n) => value(env, n) !== '') && EMAIL_RE.test(value(env, 'FROM')) && appOrigin(env) !== null;
}

/** Null until it is set up. */
export function staffMail(env: NodeJS.ProcessEnv = process.env, deps: { fetch?: typeof fetch } = {}): StaffMail | null {
  if (!staffMailReady(env)) return null;
  const adapter = createSesAdapter(deps);
  const account = {
    id: 'staff-mail', channel: 'email' as const, provider: SES_PROVIDER, mode: 'live' as const,
    config: { region: value(env, 'REGION'), from_address: value(env, 'FROM'), from_name: 'Messign' },
    secrets: { access_key_id: value(env, 'ACCESS_KEY_ID'), secret_access_key: value(env, 'SECRET_ACCESS_KEY') },
  };
  const replyTo = value(env, 'REPLY_TO');
  return async (to, email, key) => {
    if (!EMAIL_RE.test(to)) return false;
    try {
      await adapter.send({ idempotencyKey: key, channel: 'email', to, content: { ...email, ...(replyTo ? { reply_to: replyTo } : {}) } }, account);
      return true;
    } catch (err) {
      logError('email to a shop\'s own people failed', { code: err instanceof AdapterError ? err.code : 'unknown' }); // never the address
      return false;
    }
  };
}
