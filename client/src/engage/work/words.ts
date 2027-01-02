import type { JourneyResults } from '../builderApi';
import { count, onDay, plural } from '../people/words';
import type { ShopState } from '../settingsApi';
import { holdOf, moment } from '../state/words';
import type { Work, WorkItem, WorkKind, WorkNumber } from './workApi';

/**
 * How everything a shop makes is said (LW-11): which part of the page it is in, one line for where it stands, one number. The
 * server decides what is true (server/src/engage/work/list.ts). Where something is on and still reaches nobody, the line says that
 * and not "on".
 */

export type Part = 'waiting' | 'running' | 'finished';
const PART: Record<WorkItem['state'], Part> = {
  failed: 'waiting', draft: 'waiting', stuck: 'waiting',
  making: 'running', later: 'running', going: 'running', on: 'running', off: 'running',
  sent: 'finished', ended: 'finished', stopped: 'finished', not_sent: 'finished',
};
export const partOf = (w: WorkItem): Part => PART[w.state];

/** What moves comes first, what rests comes last, and the newest first among equals. */
const ORDER: Partial<Record<WorkItem['state'], number>> = { stuck: 0, going: 0, making: 1, later: 2, on: 3, off: 4 };
const byOrder = (a: WorkItem, b: WorkItem): number =>
  (ORDER[a.state] ?? 1) - (ORDER[b.state] ?? 1) || (b.at ?? '').localeCompare(a.at ?? '') || a.name.localeCompare(b.name);
export function partsOf(items: WorkItem[]): Record<Part, WorkItem[]> {
  const sorted = [...items].sort(byOrder);
  const of = (p: Part): WorkItem[] => sorted.filter((w) => partOf(w) === p);
  // Of the finished ones only the day counts, however they ended.
  return { waiting: of('waiting'), running: of('running'), finished: of('finished').sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')) };
}

const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const small = (n: number): string => SMALL[n] ?? count(n);
const Cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The sentence under the title. */
export function summary({ waiting, running }: { waiting: number; running: number }, isAdmin: boolean): string {
  if (!isAdmin) return running === 0 ? 'Nothing is running.' : `${Cap(small(running))} ${running === 1 ? 'thing is' : 'things are'} running.`;
  const going = running === 0 ? 'nothing is running' : `${small(running)} ${running === 1 ? 'is' : 'are'} running`;
  return waiting === 0 ? `Nothing waits for you, ${running === 0 ? 'and ' : ''}${going}.` : `${Cap(small(waiting))} ${waiting === 1 ? 'thing waits' : 'things wait'} for you, ${going}.`;
}

export const KIND: Record<WorkKind, string> = { design: 'Email', email: 'Email', automatic: 'Runs by itself', popup: 'Pop-up', notification: 'Notification' };
/** An automatic message needs the channel too: "Runs by itself" alone does not say what people get. */
export const kindOf = (w: WorkItem): string => (w.kind === 'email' && w.channel === 'whatsapp' ? 'WhatsApp' : KIND[w.kind]);

/** What the lines need to know besides the item itself. */
export interface Around { shop: ShopState | undefined; pushHold: Work['pushHold']; now?: Date }
/** Why it reaches nobody although it is on, and where somebody can change that. */
export interface Hold { text: string; where: 'settings' | 'site-setup' | null }

const WEBSITE_HOLD: Record<NonNullable<WorkItem['hidden']>, string> = {
  website_off: 'Your website is turned off here', website_unverified: 'Your website has to be confirmed again', website_test_mode: 'Your website is still in test mode',
};
const ALIVE = ['going', 'on', 'later'];

export function holdFor(w: WorkItem, { shop, pushHold, now }: Around): Hold | null {
  if (!ALIVE.includes(w.state)) return null;
  if (w.hidden) return { text: WEBSITE_HOLD[w.hidden], where: 'site-setup' };
  if (w.kind === 'popup') return null;
  if (w.channel === 'push') {
    return pushHold === 'tenant_send_disabled' ? { text: 'Sending is off for your shop', where: 'settings' }
      : pushHold ? { text: 'Messign has not turned on sending here', where: null } : null;
  }
  if (!shop) return null;
  if (shop.sending === 'never') return { text: 'Your emails are not turned on yet', where: 'settings' };
  const hold = holdOf(shop, now);
  // The records, the price and the limit are about emails; a stop is about everything.
  if (hold && (w.channel !== 'whatsapp' || shop.sending === 'stopped')) return { text: hold.title, where: 'settings' };
  if (shop.sendMode === 'off') return { text: 'Messign has not turned on sending here', where: null };
  return null;
}

export type Mark = 'draft' | 'clock' | 'going' | 'on' | 'off' | 'hold' | 'done';
export interface Said { mark: Mark; text: string }

/** Where it stands, in one line. */
export function said(w: WorkItem, around: Around): Said {
  const now = around.now ?? new Date();
  const hold = holdFor(w, around);
  const day = w.at ? onDay(w.at, now) : '';
  const popup = w.kind === 'popup';
  if (hold) return { mark: 'hold', text: `${popup ? 'Nobody sees it' : 'On hold'}. ${hold.text}` };
  switch (w.state) {
    case 'making': return { mark: 'clock', text: 'Lucy is working on it. This takes a minute or two' };
    case 'failed': return { mark: 'draft', text: 'Lucy could not finish this one' };
    case 'stuck': return { mark: 'clock', text: 'It stopped on the way, and some people have not got it yet' };
    case 'draft': return {
      mark: 'draft',
      text: w.kind === 'design' ? (w.templateId ? 'The design is ready. Nobody has got it yet' : 'Not finished yet')
        : w.kind === 'automatic' ? 'Not turned on yet' : popup ? 'Not on your website yet' : 'Not sent yet',
    };
    case 'later': return { mark: 'clock', text: `${popup ? 'Goes live' : 'Goes out'} ${w.at ? moment(w.at, now) : 'later'}` };
    case 'going': return { mark: 'going', text: 'On its way' };
    case 'on':
      if (popup) return { mark: 'on', text: w.endsAt ? `Live on your website until ${moment(w.endsAt, now).replace(/^on /, '')}` : `Live on your website${w.at ? ` since ${day.replace(/^on /, '')}` : ''}` };
      return { mark: 'on', text: w.at ? `On since ${day.replace(/^on /, '')}` : 'On' };
    case 'off': return { mark: 'off', text: w.kind === 'automatic' ? 'Turned off. Nobody gets it' : popup ? 'Paused. Nobody sees it' : 'Paused. Nobody else gets it' };
    case 'sent': return { mark: 'done', text: `Sent ${day}` };
    case 'ended': return { mark: 'done', text: `Ended ${day}` };
    case 'stopped': return { mark: 'done', text: `Stopped ${day}` };
    case 'not_sent': return { mark: 'done', text: 'Not sent. Nobody could get it' };
  }
}

/** The word above the title beside the list. */
export function standing(w: WorkItem, around: Around): string {
  const hold = holdFor(w, around);
  if (hold) return w.kind === 'popup' ? 'Nobody sees it' : 'On hold';
  return {
    making: 'Being made', failed: 'Not finished', draft: 'Not finished', stuck: 'Waits for you', later: 'Planned', going: 'On its way', on: w.kind === 'popup' ? 'Live' : 'On',
    off: w.kind === 'automatic' ? 'Turned off' : 'Paused', sent: 'Finished', ended: 'Finished', stopped: 'Stopped', not_sent: 'Not sent',
  }[w.state];
}

// --- the one number --------------------------------------------------------------------------------------------------------------

export interface Figure { big: string; small?: string; /** Words, not a number. */ words?: boolean; good?: boolean }

/** Orders are counted for three days after somebody got it, so before that there is no fair answer. */
export const RESULT_HOURS = 72;
const tooEarly = (w: WorkItem, now: Date): boolean => w.at !== null && now.getTime() - Date.parse(w.at) < RESULT_HOURS * 3600_000;
const EARLY: Figure = { big: 'Too early to say', small: 'A fair answer takes three days', words: true };

/** What the row asks for when it is about to be seen. */
export function asksFor(w: WorkItem, now = new Date()): 'results' | 'number' | null {
  if (w.kind === 'email' && (w.state === 'sent' || w.state === 'stopped')) return !w.compared ? 'number' : tooEarly(w, now) ? null : 'results';
  if (w.kind === 'design' || w.state === 'later' || w.state === 'not_sent' || partOf(w) === 'waiting' || (w.kind === 'email' && w.state === 'going')) return null;
  return 'number';
}

export interface Outcome { verdict: 'helped' | 'hurt' | 'close' | 'early'; base: number; got: number; without: number; leftOut: number }
/** Whether it helped. Both sides are said out of the same round number, so they can be compared by eye. */
export function outcomeOf({ conversion: { treatment, holdout, uplift } }: Pick<JourneyResults, 'conversion'>): Outcome {
  const base = Math.min(treatment.n, holdout.n) >= 500 ? 1000 : 100;
  const of = (g: { n: number; converted: number }): number => (g.n ? Math.round((g.converted / g.n) * base) : 0);
  const verdict = !treatment.n || !holdout.n ? 'early' : !uplift.significant ? 'close' : (uplift.difference ?? 0) > 0 ? 'helped' : 'hurt';
  return { verdict, base, got: of(treatment), without: of(holdout), leftOut: holdout.n };
}
export const VERDICT: Record<Outcome['verdict'], string> = { helped: 'It helped', hurt: 'It did not help', close: 'Too close to say', early: 'Too early to say' };

const weekly = (week: number, all: number, one: string, many: string, nobody: string): Figure =>
  (week ? { big: count(week), small: `${week === 1 ? one : many} this week` } : all ? { big: count(all), small: `${all === 1 ? one : many}, none this week` } : { big: nobody, words: true });

/** Null while there is nothing to say, or not yet. */
export function figureOf(w: WorkItem, { number, results, now = new Date() }: { number?: WorkNumber; results?: JourneyResults; now?: Date }): Figure | null {
  const people = (n: number): string => (n === 1 ? 'person' : 'people');
  if (w.kind === 'email' && w.state === 'going') return w.audience ? { big: count(w.audience), small: `${people(w.audience)} on the list` } : null;
  if (w.kind === 'email' && w.compared && (w.state === 'sent' || w.state === 'stopped')) {
    if (tooEarly(w, now)) return EARLY;
    if (!results) return null;
    const o = outcomeOf(results);
    if (o.verdict === 'early') return EARLY;
    return { big: VERDICT[o.verdict], small: `${count(o.got)} of ${count(o.base)} ordered, ${count(o.without)} without it`, words: true, good: o.verdict === 'helped' };
  }
  if (!number) return null;
  if (w.kind === 'popup') {
    const { acted, actedWeek, people: saw, week } = number;
    if (w.state === 'on') return w.asks ? weekly(actedWeek, acted, 'new sign-up', 'new sign-ups', 'No sign-ups yet') : weekly(week, saw, 'person saw it', 'people saw it', 'Nobody has seen it yet');
    return w.asks ? { big: count(acted), small: acted === 1 ? 'sign-up' : 'sign-ups' } : { big: count(saw), small: `${people(saw)} saw it` };
  }
  if (w.kind === 'automatic' && w.state === 'on') return weekly(number.week, number.people, 'person got it', 'people got it', 'Nobody has got it yet');
  const pressed = w.channel === 'push' && number.acted ? `, ${count(number.acted)} pressed it` : '';
  return number.people ? { big: count(number.people), small: `${people(number.people)} got it${pressed}` } : { big: w.state === 'going' ? 'Just started' : 'Nobody got it', words: true };
}

/** "See everything that waits" and its like: how many more there are. */
export const showMore = (n: number, what: 'more' | 'older'): string => (what === 'older' ? `Show ${small(n)} older ${n === 1 ? 'one' : 'ones'}` : `Show ${small(n)} more`);
export const peopleWords = (n: number): string => plural(n, 'person', 'people');
