import { money } from '../people/words';

/** A group is one sentence: "People who bought twice or more, but not in the last 3 months, and spent any amount" (LW-05). */

export type Rule = { field: string; op: string; value?: unknown } | { all: Rule[] } | { any: Rule[] } | { not: Rule };

export const TIMES = [
  { id: '1', words: 'bought something' }, { id: '2', words: 'bought twice or more' }, { id: '5', words: 'bought five times or more' }, { id: '0', words: 'never bought anything' },
] as const;
/** Days; with a minus: not in those days. */
export const WHEN = [
  { id: 'any', words: 'at any time' },
  { id: '30', words: 'in the last month' }, { id: '90', words: 'in the last 3 months' }, { id: '180', words: 'in the last 6 months' }, { id: '365', words: 'in the last year' },
  { id: '-30', words: 'but not in the last month' }, { id: '-90', words: 'but not in the last 3 months' }, { id: '-180', words: 'but not in the last 6 months' }, { id: '-365', words: 'but not in the last year' },
] as const;
export interface Sentence { times: (typeof TIMES)[number]['id']; when: (typeof WHEN)[number]['id']; spent: number }

export const START: Sentence = { times: '2', when: '-90', spent: 0 };
/** What to offer as an amount: 1,000 TL is a good order in lira, and far too much in euros. */
export const amounts = (currency: string | null, now: number): number[] => {
  const usual = currency && currency !== 'TRY' ? [50, 100, 250, 500] : [1000, 2500, 5000, 10_000];
  return now > 0 && !usual.includes(now) ? [...usual, now].sort((a, b) => a - b) : usual;
};

export function ruleOf({ times, when, spent }: Sentence): Rule {
  if (times === '0') return { field: 'orders.count', op: 'eq', value: 0 };
  const often = (days: string): Rule => ({ field: days === 'any' ? 'orders.count' : `orders.count_${days}d`, op: 'gte', value: Number(times) });
  const parts: Rule[] = when.startsWith('-') ? [often('any'), { field: `orders.count_${when.slice(1)}d`, op: 'eq', value: 0 }] : [often(when)];
  if (spent > 0) parts.push({ field: 'orders.total_spent', op: 'gt', value: spent });
  return parts.length === 1 ? parts[0]! : { all: parts };
}

/** The same text for the same rule: the database gives the names inside it back in another order. */
const flat = (rule: Rule): string => JSON.stringify(rule, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** The sentence that says this rule. Null for a rule that was written another way and says more than a sentence can. */
export function sentenceOf(rule: Rule): Sentence | null {
  const money1 = 'all' in rule ? rule.all.find((r) => 'field' in r && r.field === 'orders.total_spent') : undefined;
  const spent = money1 && 'value' in money1 && typeof money1.value === 'number' ? money1.value : 0;
  const wanted = flat(rule);
  for (const { id: times } of TIMES) for (const { id: when } of WHEN) if (flat(ruleOf({ times, when, spent })) === wanted) return { times, when, spent };
  return null;
}

/** A name for a group whose maker has not written one. */
export function nameOf({ times, when, spent }: Sentence, currency: string | null): string {
  const said = TIMES.find((t) => t.id === times)!.words;
  const rest = times === '0' ? '' : `${when === 'any' ? '' : ` ${WHEN.find((w) => w.id === when)!.words}`}${spent > 0 ? `, spent more than ${money(spent, currency)}` : ''}`;
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}${rest}`;
}
