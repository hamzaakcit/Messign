import { domainToASCII } from 'url';
import { Resolver } from 'node:dns/promises';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import type { Company } from '../messaging/senderDetails.js';
import { SettingsInputError, SettingsNotFoundError } from './settings.js';

/**
 * Where answers go and who an email is from (LW-08): what an admin enters, checked before it is stored. The log line and the
 * audit log say that something was changed, never the address or the number: a sole trader's are personal.
 */

export interface MailResolver {
  resolveMx(name: string): Promise<Array<{ exchange: string }>>;
  resolve4(name: string): Promise<string[]>;
  resolve6(name: string): Promise<string[]>;
}
/** Tests replace the resolver; production uses the system's DNS servers. */
export const senderDetailsDeps: { resolver: MailResolver } = { resolver: new Resolver({ timeout: 3000, tries: 1 }) };

const LOCAL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`|~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`|~-]+)*$/;
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const ONE_LINE = /^[^\r\n<>{}]+$/;

/**
 * Can this domain get email at all? A typo like "gmial" or "shop.con" would send every answer of a customer nowhere, or to a
 * stranger. Only a clear no counts: when DNS does not answer, the address is taken as it is.
 */
async function getsMail(domain: string): Promise<boolean> {
  const look = async <T>(run: () => Promise<T[]>): Promise<T[] | null> => {
    try { return await run(); } catch (err) {
      const code = (err as { code?: unknown } | null)?.code;
      return code === 'ENODATA' || code === 'ENOTFOUND' ? [] : null;
    }
  };
  const { resolver } = senderDetailsDeps;
  const mx = await look(() => resolver.resolveMx(domain));
  if (mx === null) return true;
  // One record with an empty name says: no mail here (RFC 7505). Without any record, mail goes to the address of the domain itself.
  if (mx.length) return mx.some((r) => r.exchange !== '' && r.exchange !== '.');
  const own = await Promise.all([look(() => resolver.resolve4(domain)), look(() => resolver.resolve6(domain))]);
  return own.some((r) => r === null || r.length > 0);
}

const bad = (message: string, path: string, why: string): SettingsInputError => new SettingsInputError(message, [{ path, message: why }]);

/** Sets the address answers go to. Null: they go to the address the email came from. */
export async function setReplyTo(orgId: string, userId: string, raw: unknown): Promise<void> {
  if (raw !== null && typeof raw !== 'string') throw bad('The address is not valid', 'replyTo', 'must be an email address or null');
  let address: string | null = null;
  if (raw !== null && raw.trim() !== '') {
    const typed = raw.trim();
    const at = typed.lastIndexOf('@');
    const [local, domain] = [typed.slice(0, at), domainToASCII(typed.slice(at + 1)).toLowerCase()];
    if (at < 1 || local.length > 64 || !LOCAL_RE.test(local) || domain.length > 189 || !DOMAIN_RE.test(domain)) throw bad('The address is not valid', 'replyTo', 'must be an email address');
    address = `${local}@${domain}`;
    const now = await withEngageTenant(orgId, (c) => c.query<{ reply_to: string | null }>('SELECT reply_to FROM engage.tenant_settings WHERE organization_id = $1', [orgId]));
    if (now.rows[0]?.reply_to !== address && !await getsMail(domain)) throw bad('This address cannot get email', 'replyTo', 'no_mailbox');
  }
  await withEngageTenant(orgId, async (c) => {
    const r = await c.query('UPDATE engage.tenant_settings SET reply_to = $2, updated_at = now() WHERE organization_id = $1', [orgId, address]);
    if (!r.rowCount) throw new SettingsNotFoundError('Tenant settings not found');
  });
  logInfo('engage settings changed', { organizationId: orgId, userId, setting: 'reply_to', value: address !== null });
}

/** Spaces, dots and dashes are how people copy a number from a document. */
const digits = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\s.\-–]/g, '') : '');
const line = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** Sets what stands at the bottom of every email. Null takes it away. */
export async function setCompany(orgId: string, userId: string, raw: unknown): Promise<void> {
  let company: Company | null = null;
  if (raw !== null) {
    const b = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
    const issues: Array<{ path: string; message: string }> = [];
    const [name, number, address] = [line(b.name), digits(b.number), line(b.address)];
    if (b.kind !== 'company' && b.kind !== 'trader') issues.push({ path: 'kind', message: 'must be company or trader' });
    if (name.length < 2 || name.length > 200 || !ONE_LINE.test(name)) issues.push({ path: 'name', message: 'must be 2 to 200 characters, with no < > { or }' });
    if (!(b.kind === 'trader' ? /^\d{10,11}$/ : /^\d{16}$/).test(number)) issues.push({ path: 'number', message: b.kind === 'trader' ? 'must be 10 or 11 digits' : 'must be 16 digits' });
    if (address && (address.length < 5 || address.length > 300 || !ONE_LINE.test(address))) issues.push({ path: 'address', message: 'must be 5 to 300 characters, with no < > { or }' });
    if (issues.length) throw new SettingsInputError('The company details are not valid', issues);
    company = { kind: b.kind as Company['kind'], name, number, address: address || null };
  }
  await withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `UPDATE engage.tenant_settings SET company_kind = $2, company_name = $3, company_number = $4, company_address = $5, updated_at = now() WHERE organization_id = $1`,
      [orgId, company?.kind ?? null, company?.name ?? null, company?.number ?? null, company?.address ?? null]);
    if (!r.rowCount) throw new SettingsNotFoundError('Tenant settings not found');
  });
  logInfo('engage settings changed', { organizationId: orgId, userId, setting: 'company', value: company !== null });
}
