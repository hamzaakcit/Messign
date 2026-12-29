/**
 * Where the website request limits are counted (WP-47, ADR-058): in Redis, so that any number of server processes share
 * one count. Fixed windows of a minute, started by the first request.
 *
 * When Redis cannot answer, each process counts for itself, with the same limits: requests are never refused because Redis
 * is down (a shop would lose its consent bar), and never uncounted. N processes then allow up to N times a limit.
 */
import { randomUUID } from 'node:crypto';
import { errorFields, logError, logInfo } from '../log.js';

export interface Count {
  /** What is counted. */
  key: string;
  limit: number;
  /** A second counter over several keys, such as one address on all websites. */
  ceiling?: { key: string; limit: number };
}

interface LimitRedis {
  status: string;
  eval(script: string, keys: number, ...args: Array<string | number>): Promise<unknown>;
  once(event: 'ready', listener: () => void): unknown;
  off(event: 'ready', listener: () => void): unknown;
}

const WINDOW_MS = 60_000;
/** Longer than this and the request is not held back for Redis. */
const WAIT_MS = 250;
/** After a failure Redis is left alone for this long, so that a hung Redis does not slow every request. */
const PAUSE_MS = 5_000;

/**
 * Returns 0 when the request may pass, otherwise the milliseconds until the window that refused it ends. The ceiling is
 * looked at first and counted last: a request refused by its own limit uses up nothing of the ceiling, and an address
 * over the ceiling makes no new keys.
 */
const SCRIPT = `
if KEYS[2] and tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[3]) then
  return math.max(redis.call('PTTL', KEYS[2]), 1)
end
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
if n > tonumber(ARGV[2]) then return math.max(redis.call('PTTL', KEYS[1]), 1) end
if KEYS[2] then
  if redis.call('INCR', KEYS[2]) == 1 then redis.call('PEXPIRE', KEYS[2], ARGV[1]) end
end
return 0
`;

let connection: Promise<LimitRedis> | null = null;
/** The server's one Redis connection, opened at the first request that needs it. */
async function sharedRedis(): Promise<LimitRedis> {
  connection ??= import('../../queue/connection.js').then((m) => m.redisConnection as unknown as LimitRedis);
  return connection;
}

/** Tests put another connection here: a second one to stand for a second process, or one that fails. */
export const limitStoreDeps: { redis: () => Promise<LimitRedis> } = { redis: sharedRedis };

interface Bucket { start: number; count: number }
const buckets = new Map<string, Bucket>();
let namespace = '';
let pausedUntil = 0;
let failing = false;

/** Tests only: forget every count. The counts in Redis are left to expire under their old names. */
export function clearLimitCounts(): void {
  buckets.clear();
  namespace = `${randomUUID()}:`;
  pausedUntil = 0;
  failing = false;
}

/** 0 when the request may pass, otherwise the seconds until it is worth asking again. */
export async function takeFromLimit(count: Count): Promise<number> {
  const ms = await takeShared(count) ?? takeLocal(count);
  return ms > 0 ? Math.ceil(ms / 1000) : 0;
}

/** Null when Redis did not answer. */
async function takeShared(count: Count): Promise<number | null> {
  if (Date.now() < pausedUntil) return null;
  let timer: NodeJS.Timeout | undefined;
  try {
    const redis = await limitStoreDeps.redis();
    const keys = [count.key, ...(count.ceiling ? [count.ceiling.key] : [])].map((key) => `messign:web-limit:${namespace}${key}`);
    const waited = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('redis_timeout')), WAIT_MS); });
    const answer = await Promise.race([
      // A command given to a connection that is down would wait in its queue, so it is given only to one that is ready.
      whenReady(redis).then(() => redis.eval(SCRIPT, keys.length, ...keys, WINDOW_MS, count.limit, count.ceiling?.limit ?? 0)),
      waited,
    ]);
    if (failing) logInfo('website limits: counted in Redis again');
    failing = false;
    return Number(answer) || 0;
  } catch (err) {
    if (!failing) logError('website limits: Redis does not answer, each process counts for itself', errorFields(err));
    failing = true;
    pausedUntil = Date.now() + PAUSE_MS;
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Waits for a connection that is just being opened. One that was lost fails at once. */
function whenReady(redis: LimitRedis): Promise<void> {
  if (redis.status === 'ready') return Promise.resolve();
  if (!['wait', 'connecting', 'connect'].includes(redis.status)) return Promise.reject(new Error('redis_not_ready'));
  return new Promise((resolve, reject) => {
    const ready = (): void => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(() => { redis.off('ready', ready); reject(new Error('redis_not_ready')); }, WAIT_MS);
    redis.once('ready', ready);
  });
}

function takeLocal(count: Count, now = Date.now()): number {
  if (buckets.size > 20_000) {
    for (const [key, bucket] of buckets) if (now - bucket.start >= WINDOW_MS) buckets.delete(key);
  }
  const current = (key: string): Bucket | undefined => {
    const bucket = buckets.get(key);
    return bucket && now - bucket.start < WINDOW_MS ? bucket : undefined;
  };
  const add = (key: string): Bucket => {
    const bucket = current(key) ?? { start: now, count: 0 };
    bucket.count += 1;
    buckets.set(key, bucket);
    return bucket;
  };
  const left = (bucket: Bucket): number => bucket.start + WINDOW_MS - now;
  const over = count.ceiling && current(count.ceiling.key);
  if (over && over.count >= count.ceiling!.limit) return left(over);
  const own = add(count.key);
  if (own.count > count.limit) return left(own);
  if (count.ceiling) add(count.ceiling.key);
  return 0;
}
