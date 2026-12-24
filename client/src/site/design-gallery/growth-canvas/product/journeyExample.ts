/** The sample journeys: a start, one email, a wait, a second message, and an order that can end it early. */
export const journeyKinds = ['cart', 'welcome', 'winback'] as const;
export type JourneyKind = typeof journeyKinds[number];

export const lastDay = 7;
/** Days between the two messages. */
export const waits = [1, 3] as const;

export type Run = {
  wait: number;
  /** Whether an order ends the journey. */
  stopOnOrder: boolean;
  day: number;
  /** The day the sample customer ordered, or null. */
  orderedOn: number | null;
};

export type RunEntry = { id: 'start' | 'first' | 'second' | 'end' | 'order' | 'stopped'; day: number };

/**
 * What has happened by `day`, oldest first. An order counts after that day's message has gone out, so it can only stop
 * a message of a later day.
 */
export function journeyLog({ wait, stopOnOrder, day, orderedOn }: Run): RunEntry[] {
  const stopped = stopOnOrder && orderedOn !== null && orderedOn < wait;
  const log: RunEntry[] = [{ id: 'start', day: 0 }, { id: 'first', day: 0 }];
  if (!stopped && day >= wait) log.push({ id: 'second', day: wait }, { id: 'end', day: wait });
  if (orderedOn !== null) log.push({ id: 'order', day: orderedOn });
  if (stopped) log.push({ id: 'stopped', day: orderedOn! });
  // A stable sort: entries of one day keep the order above.
  return log.sort((a, b) => a.day - b.day);
}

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
