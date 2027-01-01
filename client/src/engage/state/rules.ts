import { count, money } from '../people/words';
import type { ShopState } from '../settingsApi';

/**
 * The three rules of every email in plain words (LW-07): the monthly limit, the quiet hours and how often. What is true comes
 * from the server (server/src/engage/settings/state.ts, `rules`); the send gate applies it, nothing here does.
 */

type Rules = ShopState['rules'];
type Limit = NonNullable<Rules['limit']>;
export const WEEK = 168;

/** "1,500 TL" */
export const amount = (minor: number, currency: string): string => money(minor / 100, currency);

/**
 * What somebody typed as money, in minor units: "1500", "1,500", "1.500", "1.500,50", "1 500 TL". A single separator with three
 * digits behind it groups thousands, as in both ways of writing. Null when it is not an amount.
 */
export function parseAmount(typed: string): number | null {
  const t = typed.replace(/\s|TL|TRY|₺/gi, '');
  const m = /^(\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)(?:([.,])(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const [, whole, mark, cents = ''] = m;
  if (mark && whole!.includes(mark)) return null;
  const minor = Number(whole!.replace(/\D/g, '')) * 100 + Number(cents.padEnd(2, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** How many emails that pays for, rounded down so that it never promises too much: 4,387 is "4,300". */
export function emailsFor(minor: number, price: Rules['price'], currency: string): string | null {
  if (!price || price.unitMinor <= 0 || price.currency !== currency) return null;
  const n = Math.floor(Math.max(0, minor) / price.unitMinor);
  const step = n < 100 ? 1 : n < 1000 ? 10 : 100;
  return count(Math.floor(n / step) * step);
}

/** The month the limit counts for, and the day it starts again. The server sends the first day of the next one. */
function months(l: Limit): { now: string; next: string } {
  const [y, m] = l.renewsOn.split('-').map(Number) as [number, number];
  const name = (month: number): string => new Date(y, month - 1, 1).toLocaleDateString('en-GB', { month: 'long' });
  return { now: name(m - 1), next: `1 ${name(m)}` };
}
/** "1 February" */
export const nextMonth = (l: Limit): string => months(l).next;

export const left = (l: Limit): number => Math.max(0, l.capMinor - l.spentMinor);
/** Four fifths and more: time to look, nothing has stopped yet. */
export const almostUsed = (l: Limit | null): l is Limit => l !== null && !l.reached && l.capMinor > 0 && l.spentMinor >= l.capMinor * 0.8;

export function limitText({ limit: l }: Rules): string {
  if (!l) return 'Not set yet. No email goes out without one';
  if (l.reached) return `${amount(l.capMinor, l.currency)} is reached. Emails go out again on ${nextMonth(l)}`;
  return `${amount(l.capMinor, l.currency)}. ${l.spentMinor ? `${amount(l.spentMinor, l.currency)} used in ${months(l).now}` : `Nothing used in ${months(l).now} yet`}`;
}

/** Why an amount cannot be the limit, or null. */
export function limitProblem(minor: number | null, currency: string, { limit: l, price }: Rules): string | null {
  if (minor === null) return 'Enter an amount, for example 1,500.';
  if (minor === 0) return 'Choose more than 0. To stop everything, use “Stop all emails” below.';
  if (l && l.currency === currency && minor <= l.spentMinor) return `You already used ${amount(l.spentMinor, currency)} this month. Choose more than that.`;
  if (price && price.currency === currency && minor < price.unitMinor) return 'That does not pay for a single email. Choose more.';
  return null;
}

/** "Istanbul" of "Europe/Istanbul". */
export const city = (timezone: string): string => timezone.slice(timezone.lastIndexOf('/') + 1).replace(/_/g, ' ');

export const quietText = ({ quiet: q }: Rules): string =>
  (q ? `No campaigns or reminders between ${q.start} and ${q.end}. They go out at ${q.end}` : 'Off. Emails can go out at any hour');

const N = ['', 'one', 'two', 'three', 'four', 'five'];
function windowWords(hours: number): string {
  if (hours === WEEK) return 'a week';
  if (hours === 24) return 'a day';
  if (hours % WEEK === 0) return `in ${hours / WEEK} weeks`;
  return hours % 24 === 0 ? `in ${hours / 24} days` : hours === 1 ? 'an hour' : `in ${hours} hours`;
}
/** "three emails a week", "4 emails in 3 days" */
export const oftenWords = ({ max, windowHours }: Rules['often']): string => `${windowHours === WEEK ? N[max] ?? count(max) : count(max)} email${max === 1 ? '' : 's'} ${windowWords(windowHours)}`;
export const oftenText = ({ often }: Rules): string => `At most ${oftenWords(often)} for each person`;

/** What can be chosen: four of them, and what an admin set by hand before. */
export function oftenChoices(now: Rules['often']): Array<Rules['often']> {
  const usual = [1, 2, 3, 5].map((max) => ({ max, windowHours: WEEK }));
  return usual.some((o) => o.max === now.max && o.windowHours === now.windowHours) ? usual : [...usual, now];
}

/** Every full hour, and the time that is set now when it is another one. */
export function hourChoices(set: string): string[] {
  const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
  return hours.includes(set) ? hours : [...hours, set].sort();
}
