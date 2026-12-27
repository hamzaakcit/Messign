import { FairPermits } from '../messaging/dispatcher.js';

/**
 * How a journey tick shares its time (WP-45, ADR-051; the same idea as messaging/dispatcher.ts).
 *
 *   lanes    one for each shop and each kind of work: its new events, its customers whose turn it is, its scheduled audiences.
 *   turns    at most `concurrency` pieces of work at once, in all lanes together. A free turn goes to the lane that has the
 *            fewest, so a shop with one customer waits for one piece of work to end, never for another shop's campaign, and
 *            events and waiting customers of the same shop cannot keep each other waiting.
 *   looking  while lanes are at work it looks every second for shops that have something new to do.
 *
 * It knows nothing about journeys: a piece of work that must not happen twice is guarded in the database (engine.ts).
 */

/** Also the most database connections a tick uses at a time, besides one for looking (the pool is in db.ts). */
export const TICK_CONCURRENCY = 4;
const LOOK_AGAIN_MS = 1000;

const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });

export interface Lane {
  shop: string;
  /** Does one piece of work when it is this lane's turn. */
  turn: <T>(fn: () => Promise<T>) => Promise<T>;
  /** Taken by another server, or failed: not again in this tick. */
  tried: Set<string>;
  /** Says that something was done, so there may be new work for a lane that found none. */
  did: () => void;
}
export interface LaneKind {
  name: string;
  /** The shops that have this kind of work now. */
  shops: () => Promise<string[]>;
  /** Works for one shop until it finds nothing more or `stopped`. */
  work: (lane: Lane) => Promise<void>;
}
export interface LaneOptions {
  concurrency: number;
  /** Time is up, or the server shuts down: what has begun is finished, nothing new is begun. */
  stopped: () => boolean;
  /** One lane, or the look for one kind of work, broke off. The others go on. */
  failed: (kind: string, shop: string | null, err: unknown) => void;
}

/** Works until no lane has anything to do, or until `stopped`; what has begun is finished before it returns. */
export async function workInLanes(kinds: readonly LaneKind[], o: LaneOptions): Promise<void> {
  const permits = new FairPermits(o.concurrency);
  const lanes = new Map<string, { lane: Lane; seen: number }>();
  const working = new Map<string, Promise<void>>();
  let done = 0;
  while (!o.stopped()) {
    for (const kind of kinds) {
      let shops: string[] = [];
      try { shops = await kind.shops(); } catch (err) { o.failed(kind.name, null, err); }
      for (const shop of new Set(shops)) {
        const key = `${kind.name} ${shop}`;
        if (working.has(key) || o.stopped()) continue;
        const known = lanes.get(key) ?? { seen: -1, lane: { shop, tried: new Set<string>(), turn: (fn) => permits.run(key, fn), did: () => { done++; } } };
        lanes.set(key, known);
        if (known.seen === done) continue; // it has looked, and nothing has happened since
        known.seen = done;
        working.set(key, kind.work(known.lane)
          .catch((err: unknown) => { o.failed(kind.name, shop, err); })
          .finally(() => { working.delete(key); }));
      }
    }
    if (working.size === 0) return;
    await Promise.race([Promise.all(working.values()), sleep(LOOK_AGAIN_MS)]);
  }
  await Promise.all(working.values());
}

/**
 * Does what `take` finds, several at a time and in that order, and takes more as soon as the last one is in somebody's hands,
 * so a new and more urgent customer is behind one handful at most. `take` is told what to leave out.
 */
export async function drain(lane: Lane, o: { concurrency: number; stopped: () => boolean; take: (except: string[]) => Promise<string[]>; one: (id: string) => Promise<void> }): Promise<void> {
  const inHand = new Set<string>();
  let queue: string[] = [];
  let filling: Promise<void> | null = null;
  let empty = false;
  const fill = async (): Promise<void> => {
    queue = await lane.turn(() => o.take([...inHand, ...lane.tried]));
    for (const id of queue) inHand.add(id);
    empty = queue.length === 0;
  };
  const worker = async (): Promise<void> => {
    while (!o.stopped()) {
      if (queue.length === 0) {
        if (empty) return;
        filling ??= fill().finally(() => { filling = null; });
        await filling;
        continue;
      }
      const id = queue.shift()!;
      await lane.turn(async () => { if (!o.stopped()) await o.one(id); });
      inHand.delete(id);
    }
  };
  // All of them, also when one breaks off: nothing may be left at work after the tick.
  const ends = await Promise.allSettled(Array.from({ length: o.concurrency }, worker));
  for (const e of ends) if (e.status === 'rejected') throw e.reason;
}
