import { issuesOf, type Company, type ShopState } from '../settingsApi';

/**
 * Where answers go and who an email is from, in plain words (LW-08). The server writes both into every email
 * (server/src/engage/messaging/senderDetails.ts) and checks what is entered; this helps to enter it right.
 */

type Kind = Company['kind'];

export function replyText(s: Pick<ShopState, 'sender' | 'connections'>): string {
  const { from } = s.connections.email;
  return s.sender.replyTo ?? (from ? `Not chosen yet. They go to ${from}, where your emails come from` : 'Not chosen yet');
}
export const companyText = (s: Pick<ShopState, 'sender'>): string => s.sender.company?.name ?? 'Not there yet. Add your company';

const domainOf = (address: string): string => address.slice(address.lastIndexOf('@') + 1).toLowerCase();
export const isAddress = (typed: string): boolean => /^[^\s@<>"(),;:\\{}]+@[^\s@<>"(),;:\\{}]+\.[^\s@<>"(),;:\\{}.]{2,}$/.test(typed.trim());
export const NOT_AN_ADDRESS = 'Write a full email address, like hello@yourshop.com.';
/** What the server has against an address, or null when it failed for another reason. `no_mailbox`: it asked DNS, and no email can arrive there. */
export function addressProblem(err: unknown, typed: string): string | null {
  const issue = issuesOf(err).find((i) => i.startsWith('replyTo: '));
  if (!issue) return null;
  return issue === 'replyTo: no_mailbox' ? `No email can arrive at ${domainOf(typed.trim())}. Check how it is written.` : NOT_AN_ADDRESS;
}
/** An address elsewhere is allowed, many small shops use one. It is also what a typo looks like, so it is said. */
export function elsewhere(typed: string, shop: string | null): string | null {
  if (!shop || !isAddress(typed)) return null;
  const d = domainOf(typed.trim());
  return d === shop || shop.endsWith(`.${d}`) || d.endsWith(`.${shop}`) ? null : d;
}

// ---------------------------------------------------------------------------------------------------- the number

export const plainNumber = (typed: string): string => typed.replace(/[\s.\-–]/g, '');
export const NUMBER: Record<Kind, { label: string; hint: string; wrong: string; ok: RegExp }> = {
  company: {
    label: 'MERSİS number', hint: '16 digits. You find it in your trade registry record or in e-Devlet.',
    wrong: 'A MERSİS number has 16 digits.', ok: /^\d{16}$/,
  },
  trader: {
    label: 'Tax number, or T.C. identity number', hint: 'Everybody who gets an email from you can read it. If you have a tax number, take that one.',
    wrong: 'A tax number has 10 digits, a T.C. identity number 11.', ok: /^\d{10,11}$/,
  },
};

/** The last digit of a tax number follows from the others. */
function taxNumberFits(n: string): boolean {
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const t = (Number(n[i]) + 9 - i) % 10;
    const v = (t * 2 ** (9 - i)) % 9;
    sum += t !== 0 && v === 0 ? 9 : v;
  }
  return (10 - (sum % 10)) % 10 === Number(n[9]);
}
/** And so do the last two of an identity number. */
function identityNumberFits(n: string): boolean {
  const d = Array.from(n, Number) as [number, number, number, number, number, number, number, number, number, number, number];
  const tenth = ((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10;
  return d[0] !== 0 && (tenth + 10) % 10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}
/**
 * A number of the right length that cannot be right, which is how a typo looks. A MERSIS number starts with a zero and the tax
 * number of the company, or with the identity number of the trader. Only said, never refused: this may not know every case.
 */
export function numberLooksWrong(kind: Kind, typed: string): boolean {
  const n = plainNumber(typed);
  if (!NUMBER[kind].ok.test(n)) return false;
  if (kind === 'company') return !(n.startsWith('0') ? taxNumberFits(n.slice(1, 11)) : identityNumberFits(n.slice(0, 11)));
  return !(n.length === 10 ? taxNumberFits(n) : identityNumberFits(n));
}

/** What people see at the bottom, as the server writes it. Parts that are not typed yet are left out. */
export function bottomLines(kind: Kind, name: string, number: string, address: string, replyTo: string | null): string[] {
  const n = plainNumber(number);
  const label = kind === 'company' ? 'MERSİS No' : n.length === 11 ? 'T.C. Kimlik No' : 'Vergi No';
  const tidy = (t: string): string => t.replace(/\s+/g, ' ').trim();
  return [tidy(name), n && `${label}: ${n}`, tidy(address), replyTo ?? ''].filter(Boolean);
}
