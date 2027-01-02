import type { PersonStatus } from '../customersApi';

/** Numbers, days and money as the people screens say them. */

export const count = (n: number): string => n.toLocaleString('en-US');
export const plural = (n: number, one: string, many: string): string => `${count(n)} ${n === 1 ? one : many}`;

const DAY = 24 * 3600_000;
const midnight = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Whole calendar days from that moment to now: 0 today, 1 yesterday, -1 tomorrow. */
const daysAgo = (at: string, now: Date): number => Math.round((midnight(now) - midnight(new Date(at))) / DAY);

/** Within half a year of today a day without its year can only be one day. */
const NEAR_DAYS = 180;
/** "Today", "Yesterday", "14 March", and with the year when it is another one and not near. */
export function dayOf(at: string, now = new Date()): string {
  const days = daysAgo(at, now);
  const near = { '-1': 'Tomorrow', 0: 'Today', 1: 'Yesterday' }[String(days)];
  if (near) return near;
  const d = new Date(at);
  const year = d.getFullYear() !== now.getFullYear() && Math.abs(days) > NEAR_DAYS;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(year && { year: 'numeric' }) });
}
/** The same inside a sentence: "today", "yesterday", "on 14 March". */
export function onDay(at: string, now = new Date()): string {
  const day = dayOf(at, now);
  return /^\d/.test(day) ? `on ${day}` : day.toLowerCase();
}
export const exactTime = (at: string): string => new Date(at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' });

export function ago(at: string, now = new Date()): string {
  const d = daysAgo(at, now);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  if (d < 365) return `${Math.round(d / 30.4)} months ago`;
  return d < 730 ? 'over a year ago' : 'over two years ago';
}

export function money(amount: number, currency: string | null): string {
  const n = amount.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 });
  return currency ? `${n} ${currency === 'TRY' ? 'TL' : currency}` : n;
}

export const STATUS_WORDS: Record<PersonStatus, string> = {
  yes: 'Said yes to emails', ask: 'Has not said yes', no: 'Gets no emails', bad: 'Address does not work', none: 'No email address',
};
