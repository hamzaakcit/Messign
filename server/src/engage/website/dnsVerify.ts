import { Resolver } from 'node:dns/promises';
import { sameSecret } from './tokens.js';

/** TXT answers are a list of records, each a list of strings that belong together. */
export function joinTxt(records: string[][]): string[] {
  return records.map((parts) => parts.join('').trim());
}

export type DnsMatch = 'match' | 'absent' | 'ambiguous' | 'mismatch';

/** The TXT value for a challenge token, as the admin screen shows it. */
export function verificationDnsValue(token: string): string {
  return `messign-site-verify=${token}`;
}

/** Exactly one TXT record at the dedicated name, equal to `messign-site-verify=<token>`. */
export function matchVerificationTxt(records: string[][], token: string): DnsMatch {
  const found = joinTxt(records).filter((r) => r.startsWith('messign-site-verify='));
  if (found.length === 0) return 'absent';
  if (found.length > 1) return 'ambiguous';
  const value = found[0]!.slice('messign-site-verify='.length);
  return sameSecret(value, token) ? 'match' : 'mismatch';
}

export interface TxtResolver {
  resolveTxt(name: string): Promise<string[][]>;
}

export function systemTxtResolver(): TxtResolver {
  const r = new Resolver({ timeout: 3000, tries: 1 });
  return { resolveTxt: (n) => r.resolveTxt(n) };
}

export function verificationDnsName(hostname: string): string {
  return `_messign-site.${hostname}`;
}
