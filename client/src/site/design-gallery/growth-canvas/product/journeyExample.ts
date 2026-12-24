/** The sample journeys: a start, one email, a wait, a second message, and an order that can end it early. */
export const journeyKinds = ['cart', 'welcome', 'winback'] as const;
export type JourneyKind = typeof journeyKinds[number];

export const lastDay = 7;
/** Days between the two messages. */
export const waits = [1, 3] as const;

/** A journey as the visitor has set it up. */
export type JourneyPlan = {
  kind: JourneyKind;
  wait: number;
  /** Whether an order ends the journey. */
  stopOnOrder: boolean;
  state: 'draft' | 'approved' | 'active';
};
export const firstPlan: JourneyPlan = { kind: 'cart', wait: 3, stopOnOrder: true, state: 'draft' };

export type Run = {
  wait: number;
  /** Whether an order ends the journey. */
  stopOnOrder: boolean;
  day: number;
  /** The day the sample customer ordered, or null. */
  orderedOn: number | null;
  /** The day the sample customer unsubscribed from email, or null. */
  unsubscribedOn?: number | null;
  /** Whether the second message can go by WhatsApp. Without it the message is an email. */
  whatsapp?: boolean;
};

export type RunEntry = { id: 'start' | 'first' | 'second' | 'blocked' | 'end' | 'order' | 'unsubscribed' | 'stopped'; day: number };

/**
 * What has happened by `day`, oldest first. What the customer does counts after that day's message has gone out, so it can
 * only stop a message of a later day. An order can end the journey; unsubscribing does not, but it stops the next email.
 */
export function journeyLog({ wait, stopOnOrder, day, orderedOn, unsubscribedOn = null, whatsapp = true }: Run): RunEntry[] {
  const stopped = stopOnOrder && orderedOn !== null && orderedOn < wait;
  const log: RunEntry[] = [{ id: 'start', day: 0 }, { id: 'first', day: 0 }];
  const blocked = !whatsapp && unsubscribedOn !== null && unsubscribedOn < wait;
  if (!stopped && day >= wait) log.push({ id: blocked ? 'blocked' : 'second', day: wait }, { id: 'end', day: wait });
  if (unsubscribedOn !== null && day >= unsubscribedOn) log.push({ id: 'unsubscribed', day: unsubscribedOn });
  if (orderedOn !== null && day >= orderedOn) log.push({ id: 'order', day: orderedOn });
  if (stopped && day >= orderedOn!) log.push({ id: 'stopped', day: orderedOn! });
  // A stable sort: entries of one day keep the order above.
  return log.sort((a, b) => a.day - b.day);
}

export const messagesIn = (log: readonly RunEntry[]) => log.filter(({ id }) => id === 'first' || id === 'second').length;

/** Two invented results with the same rates and a different number of customers. Holdout is a tenth in both. */
export const journeySamples = {
  small: { journey: { customers: 900, ordered: 99 }, holdout: { customers: 100, ordered: 8 } },
  large: { journey: { customers: 9000, ordered: 990 }, holdout: { customers: 1000, ordered: 80 } },
};
export type SampleSize = keyof typeof journeySamples;

/** The difference in order rate with its 95% interval, by the method the product's journey results use. */
export function orderRateDifference({ journey, holdout }: typeof journeySamples[SampleSize]) {
  const a = journey.ordered / journey.customers;
  const b = holdout.ordered / holdout.customers;
  const margin = 1.96 * Math.sqrt((a * (1 - a)) / journey.customers + (b * (1 - b)) / holdout.customers);
  const difference = a - b;
  return { journey: a, holdout: b, difference, low: difference - margin, high: difference + margin, clear: difference - margin > 0 || difference + margin < 0 };
}
