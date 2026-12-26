import { performance } from 'perf_hooks';
import { withEngageScheduler, withEngageTenant } from '../db.js';
import { errorFields, logError } from '../log.js';
import { DISPATCHABLE_COLS, currentSendMode, deliverMessage, judgeMessage, usualRate, type DispatchableMessage, type DispatchOptions, type DispatchOutcome } from './dispatch.js';
import { accountRate, reserveSlots } from './pace.js';

/**
 * The scheduled dispatcher (WP-42, ADR-044): works for most of each minute instead of on a fixed number of messages.
 *
 *   lanes     one per shop and account. A lane judges its messages one after the other (the gate counts budget and frequency under a
 *             lock anyway) and hands the allowed ones over side by side.
 *   permits   at most CONCURRENCY messages are being worked on at once, in all lanes together. A free permit goes to the shop that has
 *             the fewest, so a shop with one message waits for one message to finish, never for another shop's campaign.
 *   order     within a lane: transactional, then messages for one customer, then campaigns (messages.send_priority). A lane takes a
 *             small handful at a time and looks again, so a new reminder overtakes the campaign that is running.
 *   pace      a lane waits for its account's own speed limit (pace.ts) without holding a permit.
 *
 * What does not change: every message goes through the gate and engage.claim_message, SEND_MODE is read for every message, and a
 * message is claimed once however many dispatchers run. A run tries each message at most once.
 */

/** Also the most database connections it uses at a time, of the pool's ten: the rest stay free for the API. */
export const CONCURRENCY = 6;
/** Just under the minute between two scheduled runs. */
const BUDGET_MS = 50_000;
/** How often a running dispatcher looks for shops that have something new to send. */
const LOOK_AGAIN_MS = 1000;
/** The most a lane takes at a time: what a new, more urgent message of the same shop can be behind. */
const HANDFUL = 25;
/** With no place free in the account's line this soon, the lane ends and is looked at again later. */
const MAX_SLOT_WAIT_MS = 5000;
const MAX_ERRORS_IN_A_ROW = 10;

const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });

/** A counting semaphore that gives a free permit to the waiting shop holding the fewest, the longest waiting first. */
export class FairPermits {
  private readonly held = new Map<string, number>();
  private readonly waiting: Array<{ shop: string; go: () => void }> = [];
  constructor(private free: number) {}

  acquire(shop: string): Promise<void> {
    return new Promise((go) => { this.waiting.push({ shop, go }); this.hand(); });
  }
  release(shop: string): void {
    const left = (this.held.get(shop) ?? 1) - 1;
    if (left > 0) this.held.set(shop, left); else this.held.delete(shop);
    this.free++;
    this.hand();
  }
  async run<T>(shop: string, fn: () => Promise<T>): Promise<T> {
    await this.acquire(shop);
    try { return await fn(); } finally { this.release(shop); }
  }
  private hand(): void {
    while (this.free > 0 && this.waiting.length > 0) {
      let best = 0;
      for (let i = 1; i < this.waiting.length; i++) if ((this.held.get(this.waiting[i]!.shop) ?? 0) < (this.held.get(this.waiting[best]!.shop) ?? 0)) best = i;
      const [next] = this.waiting.splice(best, 1);
      this.free--;
      this.held.set(next!.shop, (this.held.get(next!.shop) ?? 0) + 1);
      next!.go();
    }
  }
}

export interface DispatcherOptions extends DispatchOptions {
  budgetMs?: number;
  concurrency?: number;
  /** Narrows a run to some shops (tests running in parallel, an operator script); the database does the narrowing. */
  onlyOrganizations?: string[];
}

let running = 0;
let stopping = false;
/** Is a dispatcher at work in this process? It finds new messages by itself. */
export const dispatcherRunning = (): boolean => running > 0;
/** The server is shutting down: messages being handed over finish and are recorded, no new one is started. */
export function stopDispatching(): void { stopping = true; }
/** Also asked by the push campaigns' own dispatcher (website/pushDispatch.ts). */
export const dispatchingStopped = (): boolean => stopping;
/** Test hook. */
export function allowDispatching(): void { stopping = false; }

interface Lane { org: string; account: string; /** Tried in this run and still waiting: left for the next run. */ tried: Set<string>; restUntil: number }
interface Run { opts: DispatcherOptions; permits: FairPermits; stopped: () => boolean; count: (key: string) => void }

async function nextMessages(lane: Lane, limit: number, except: string[]): Promise<{ rate: number; messages: DispatchableMessage[] }> {
  return withEngageTenant(lane.org, async (c) => {
    const a = (await c.query<{ provider: string; config: Record<string, unknown> }>(
      'SELECT provider, config FROM engage.channel_accounts WHERE organization_id = $1 AND id = $2', [lane.org, lane.account])).rows[0];
    const messages = (await c.query<DispatchableMessage>(
      `SELECT ${DISPATCHABLE_COLS} FROM generate_series(0, 2) AS p(n) CROSS JOIN LATERAL (
         SELECT * FROM engage.messages
          WHERE organization_id = $1 AND channel_account_id = $2 AND status = 'queued' AND send_priority = p.n AND next_attempt_at <= now() AND id <> ALL ($4::uuid[])
          ORDER BY next_attempt_at LIMIT $3) m
        ORDER BY p.n, m.next_attempt_at LIMIT $3`, [lane.org, lane.account, limit, except])).rows;
    return { rate: accountRate(usualRate(a?.provider ?? ''), a?.config), messages };
  });
}

/** Works one lane until it has nothing due, its shop is switched off, its account must wait, or the run ends. */
async function runLane(run: Run, lane: Lane): Promise<void> {
  const { permits, stopped } = run;
  const handing = new Map<string, Promise<void>>();
  let slots: number[] = [];
  let rate = HANDFUL; // until the first look has read the account's
  let errors = 0;
  let over = false;
  const rest = (): void => { over = true; lane.restUntil = performance.now() + LOOK_AGAIN_MS; };
  const failed = (messageId: string, err: unknown): void => {
    lane.tried.add(messageId);
    run.count('error');
    logError('dispatch error', { organizationId: lane.org, messageId, ...errorFields(err) });
    if (++errors >= MAX_ERRORS_IN_A_ROW) rest();
  };
  const settled = (messageId: string, o: DispatchOutcome): void => {
    run.count(o.outcome);
    errors = 0;
    if (o.outcome === 'skipped' || o.outcome === 'retry_scheduled' || o.outcome === 'deferred') lane.tried.add(messageId);
    if (o.outcome === 'retry_scheduled') slots = []; // the account may have been paused: ask for a new place
    if (o.outcome === 'held') { lane.tried.add(messageId); rest(); } // a switch is off: nothing of this shop goes now
  };

  while (!over && !stopped()) {
    const handful = Math.min(HANDFUL, Math.max(1, Math.ceil(rate * 2)));
    const next = await permits.run(lane.org, () => nextMessages(lane, handful, [...lane.tried, ...handing.keys()]));
    rate = next.rate;
    if (next.messages.length === 0) {
      if (handing.size === 0) { rest(); break; }
      await Promise.race(handing.values()); // something new may have come in meanwhile
      continue;
    }
    for (const m of next.messages.slice(0, Math.max(1, Math.ceil(rate * 2)))) {
      if (slots.length === 0) {
        const n = Math.min(20, Math.max(1, Math.floor(rate / 5)));
        const wait = await permits.run(lane.org, () => reserveSlots(lane.org, lane.account, rate, n, MAX_SLOT_WAIT_MS));
        if (wait === null) { rest(); break; }
        const first = performance.now() + wait;
        slots = Array.from({ length: n }, (_, i) => first + (i * 1000) / rate);
      }
      const early = slots[0]! - performance.now();
      if (early > 0) await sleep(early);

      await permits.acquire(lane.org);
      let handedOver = false;
      try {
        if (over || stopped()) break;
        const judged = await judgeMessage(lane.org, m.id);
        if ('outcome' in judged) { settled(m.id, judged.outcome); continue; } // its place in the line stays for the next one
        slots.shift();
        handedOver = true;
        handing.set(m.id, deliverMessage(lane.org, m, judged.allowed, run.opts)
          .then((o) => settled(m.id, o), (err: unknown) => failed(m.id, err))
          .finally(() => { handing.delete(m.id); permits.release(lane.org); }));
      } catch (err) {
        failed(m.id, err);
      } finally {
        if (!handedOver) permits.release(lane.org);
      }
      if (over || stopped()) break;
    }
  }
  await Promise.all(handing.values());
}

/**
 * Sends what is due, for every shop, until nothing is due or the time is up. Returns how many messages had each outcome. With
 * SEND_MODE off it reads nothing at all; a shop whose own switch is off is not even listed.
 */
export async function dispatchDueAcrossTenants(opts: DispatcherOptions = {}): Promise<Record<string, number>> {
  const tally: Record<string, number> = {};
  const until = performance.now() + (opts.budgetMs ?? BUDGET_MS);
  const run: Run = {
    opts,
    permits: new FairPermits(opts.concurrency ?? CONCURRENCY),
    stopped: () => stopping || currentSendMode() === 'off' || performance.now() >= until,
    count: (key) => { tally[key] = (tally[key] ?? 0) + 1; },
  };
  const lanes = new Map<string, Lane>();
  const working = new Map<string, Promise<void>>();
  running++;
  try {
    while (!run.stopped()) {
      const due = (await withEngageScheduler((c) => c.query<{ organization_id: string; channel_account_id: string }>(
        'SELECT organization_id, channel_account_id FROM engage.due_message_lanes($1::uuid[])', [opts.onlyOrganizations ?? null]))).rows;
      for (const d of due) {
        const key = d.channel_account_id;
        const lane = lanes.get(key) ?? { org: d.organization_id, account: d.channel_account_id, tried: new Set<string>(), restUntil: 0 };
        lanes.set(key, lane);
        if (working.has(key) || performance.now() < lane.restUntil) continue;
        working.set(key, runLane(run, lane)
          .catch((err: unknown) => { lane.restUntil = performance.now() + LOOK_AGAIN_MS; run.count('error'); logError('dispatch lane error', { organizationId: lane.org, ...errorFields(err) }); })
          .finally(() => { working.delete(key); }));
      }
      if (working.size === 0) break;
      await Promise.race([Promise.all(working.values()), sleep(LOOK_AGAIN_MS)]);
    }
  } finally {
    await Promise.all(working.values());
    running--;
  }
  return tally;
}
