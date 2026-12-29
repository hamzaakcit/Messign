/**
 * Website request limits counted across server processes (WP-47, ADR-058), and what happens without Redis.
 * The shared half needs a Redis and is skipped without one:
 * ENGAGE_TEST_REDIS_URL=redis://127.0.0.1:6379 npx vitest run src/__tests__/engage/engageWebsiteSharedLimits.test.ts
 */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import IORedis from 'ioredis';
import type { Request, Response } from 'express';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as limits from '../../engage/website/limits.js';
import { clearLimitCounts, limitStoreDeps, takeFromLimit } from '../../engage/website/limitStore.js';

const redisUrl = process.env.ENGAGE_TEST_REDIS_URL?.trim();
const realRedis = limitStoreDeps.redis;
const connections: IORedis[] = [];
const connect = (url: string, options: Record<string, unknown> = {}): IORedis => {
  const connection = new IORedis(url, { maxRetriesPerRequest: null, enableReadyCheck: false, ...options });
  connection.on('error', () => undefined);
  connections.push(connection);
  return connection;
};

/** A second copy of the two modules, with its own memory and its own connection: what another server process has. */
async function otherProcess(redis: IORedis) {
  vi.resetModules();
  const store = await import('../../engage/website/limitStore.js');
  const theirs = await import('../../engage/website/limits.js');
  store.limitStoreDeps.redis = async () => redis as never;
  return { take: store.takeFromLimit, limits: theirs };
}

function visit(address: string, origin: string): { req: Request; res: Response; retryAfter: () => string | undefined } {
  const headers = new Map<string, string>();
  return {
    req: { ip: address, headers: { origin } } as unknown as Request,
    res: { setHeader: (name: string, value: string) => void headers.set(name, value) } as unknown as Response,
    retryAfter: () => headers.get('Retry-After'),
  };
}

async function allowed(times: number, call: () => Promise<boolean | number>): Promise<number> {
  let n = 0;
  for (let i = 0; i < times; i += 1) {
    const answer = await call();
    if (answer === true || answer === 0) n += 1;
  }
  return n;
}

beforeEach(() => { clearLimitCounts(); });
afterEach(() => { limitStoreDeps.redis = realRedis; vi.unstubAllEnvs(); vi.restoreAllMocks(); });
afterAll(() => { for (const connection of connections) connection.disconnect(); });

describe.skipIf(!redisUrl)('counted in Redis, by any number of server processes', () => {
  it('two processes together allow the limit once, not twice', async () => {
    const first = await otherProcess(connect(redisUrl!));
    const second = await otherProcess(connect(redisUrl!));
    const count = { key: `test:site:${randomUUID()}`, limit: 10 };
    let passed = 0;
    for (let i = 0; i < 12; i += 1) {
      if (await first.take(count) === 0) passed += 1;
      if (await second.take(count) === 0) passed += 1;
    }
    expect(passed).toBe(10);
    const wait = await first.take(count);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(60);
  });

  it('two real server processes, asking at the same time, share one count', async () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const script = `
      const { takeFromLimit } = await import(${JSON.stringify(path.resolve(here, '../../engage/website/limitStore.ts'))});
      const count = { key: ${JSON.stringify(`test:processes:${randomUUID()}`)}, limit: 40 };
      const answers = await Promise.all(Array.from({ length: 30 }, () => takeFromLimit(count)));
      process.stdout.write('passed=' + answers.filter((a) => a === 0).length);
      process.exit(0);
    `;
    const run = () => promisify(execFile)(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
      cwd: path.resolve(here, '../../..'), env: { ...process.env, REDIS_URL: redisUrl! }, timeout: 30_000,
    });
    const outputs = await Promise.all([run(), run()]);
    const passed = outputs.map((o) => Number(/passed=(\d+)/.exec(o.stdout)?.[1]));
    expect(passed[0]! + passed[1]!).toBe(40);
  }, 60_000);

  it('gives each website its own count, however busy another one is', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_EVENTS_PER_INSTALL_MIN', '5');
    const redis = connect(redisUrl!);
    limitStoreDeps.redis = async () => redis as never;
    const [busy, quiet] = [randomUUID(), randomUUID()];
    expect(await allowed(20, () => limits.allowEventsWriteInstall(busy))).toBe(5);
    expect(await allowed(5, () => limits.allowEventsWriteInstall(quiet))).toBe(5);
  });

  it('gives an address its own count on each website, and caps it over all of them', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_POPUP_LEAD_PER_IP', '3');
    const redis = connect(redisUrl!);
    limitStoreDeps.redis = async () => redis as never;
    const address = `198.51.100.${Math.floor(Math.random() * 200)}`;
    const ask = (origin: string) => { const v = visit(address, origin); return limits.allowPopupLeadIp(v.req, v.res); };
    // A busy shop behind a shared mobile address: refused, and the refusals use up nothing of the others'.
    expect(await allowed(30, () => ask('https://busy.example'))).toBe(3);
    for (const n of [1, 2, 3, 4]) expect(await allowed(3, () => ask(`https://shop${n}.example`)), `shop ${n}`).toBe(3);
    // Five websites' worth from one address: a caller making up origins stops here.
    const refused = visit(address, 'https://made-up.example');
    expect(await limits.allowPopupLeadIp(refused.req, refused.res)).toBe(false);
    expect(Number(refused.retryAfter())).toBeGreaterThan(0);
  });

  it('opens again when the window ends', async () => {
    const redis = connect(redisUrl!);
    limitStoreDeps.redis = async () => redis as never;
    const count = { key: `test:window:${randomUUID()}`, limit: 1 };
    expect(await takeFromLimit(count)).toBe(0);
    expect(await takeFromLimit(count)).toBeGreaterThan(0);
    const [key] = await redis.keys(`messign:web-limit:*${count.key}`);
    const ttl = await redis.pttl(key!);
    expect(ttl).toBeGreaterThan(55_000);
    expect(ttl).toBeLessThanOrEqual(60_000);
    await redis.pexpire(key!, 1);
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(await takeFromLimit(count)).toBe(0);
  });
});

describe('when Redis does not answer', () => {
  const count = () => ({ key: `test:down:${randomUUID()}`, limit: 3 });

  it('each process counts for itself, with the same limit', async () => {
    const down = connect('redis://127.0.0.1:1', { retryStrategy: () => 50 });
    limitStoreDeps.redis = async () => down as never;
    const second = await otherProcess(down);
    const one = count();
    expect(await allowed(10, () => takeFromLimit(one))).toBe(3);
    expect(await allowed(10, () => second.take(one))).toBe(3);
    expect(await takeFromLimit(one)).toBeLessThanOrEqual(60);
  });

  it('counts an admin\'s actions apart from another organization\'s, whoever\'s website id is given', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_PUSH_TEST_SEND_PER_INSTALL_MIN', '2');
    limitStoreDeps.redis = async () => { throw new Error('no redis'); };
    const website = randomUUID();
    expect(await allowed(9, () => limits.allowPushTestSendInstall('another-shop', website))).toBe(2);
    expect(await allowed(2, () => limits.allowPushTestSendInstall('its-own-shop', website))).toBe(2);
  });

  it('keeps each website and each address apart, and keeps the ceiling', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_POPUP_LEAD_PER_IP', '2');
    limitStoreDeps.redis = async () => { throw new Error('no redis'); };
    const ask = (origin: string) => { const v = visit('203.0.113.9', origin); return limits.allowPopupLeadIp(v.req, v.res); };
    expect(await allowed(9, () => ask('https://busy.example'))).toBe(2);
    for (const n of [1, 2, 3, 4]) expect(await allowed(2, () => ask(`https://shop${n}.example`))).toBe(2);
    expect(await ask('https://shop5.example')).toBe(false);
  });

  it('does not hold a request back for a Redis that hangs, and leaves it alone for a while', async () => {
    let asked = 0;
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    let answering = false;
    limitStoreDeps.redis = async () => ({
      status: 'ready', once: () => undefined, off: () => undefined,
      eval: () => { asked += 1; return answering ? Promise.resolve(0) : new Promise(() => undefined); },
    });
    const one = count();
    const started = performance.now();
    expect(await takeFromLimit(one)).toBe(0);
    expect(performance.now() - started).toBeLessThan(2000);
    for (let i = 0; i < 5; i += 1) await takeFromLimit(one);
    expect(asked).toBe(1);
    expect(await takeFromLimit(one)).toBeGreaterThan(0); // still counted while it is left alone
    now += 6000;
    answering = true;
    expect(await takeFromLimit(one)).toBe(0); // asked again, and Redis answers
    expect(asked).toBe(2);
  });
});

describe('a shop with its own numbers', () => {
  const large = '0b5c1f1e-3a2d-4c57-9d0a-6f1f1d9a2b10';
  const other = 'd6a0a3c4-9a1b-4f0e-8a7e-2b8b7c5d4e3f';

  it('has all its limits raised by its page views, and nobody else\'s', () => {
    vi.stubEnv('ENGAGE_WEBSITE_SITE_PAGE_VIEWS', ` ${large.toUpperCase()} = 2400 , `);
    expect(limits.forSite(large, 600)).toBe(2400);
    expect(limits.forSite(large, 1200)).toBe(4800);
    expect(limits.forSite(large, 200_000)).toBe(800_000);
    expect(limits.forSite(other, 600)).toBe(600);
  });

  it('keeps the standard numbers for an entry that is not understood', () => {
    vi.stubEnv('ENGAGE_WEBSITE_SITE_PAGE_VIEWS', `${large}:2400,${other}=0,shop=900`);
    expect(limits.forSite(large, 600)).toBe(600);
    expect(limits.forSite(other, 600)).toBe(600);
  });

  it('can ask that much in a minute', async () => {
    vi.stubEnv('ENGAGE_WEBSITE_POPUP_FETCH_PER_INSTALL_MIN', '6');
    vi.stubEnv('ENGAGE_WEBSITE_SITE_PAGE_VIEWS', `${large}=1800`);
    limitStoreDeps.redis = async () => { throw new Error('no redis'); };
    expect(await allowed(40, () => limits.allowPopupFetchInstall(large))).toBe(18);
    expect(await allowed(40, () => limits.allowPopupFetchInstall(other))).toBe(6);
  });
});

describe('the numbers in production', () => {
  it('leave room for 600 page views a minute on one website, and for a shared address', () => {
    vi.stubEnv('NODE_ENV', 'production');
    // Per website: what each of a page view's requests needs, and a new visitor's consent.
    expect(limits.resolveInstallMinuteLimit()).toBeGreaterThanOrEqual(600);
    expect(limits.consentReadInstallMinuteLimit()).toBeGreaterThanOrEqual(2 * 600);
    expect(limits.popupFetchInstallMinuteLimit()).toBeGreaterThanOrEqual(600);
    expect(limits.eventsWriteInstallMinuteLimit()).toBeGreaterThanOrEqual(2 * 600);
    expect(limits.consentWriteInstallMinuteLimit()).toBeGreaterThanOrEqual(600 / 2);
    expect(limits.resolveInstallDayLimit()).toBeGreaterThanOrEqual(200_000);
    // Per address: a view costs the same there, so events have the room that pop-ups have.
    expect(limits.eventsWriteIpLimit()).toBeGreaterThanOrEqual(limits.popupFetchIpLimit());
    expect(limits.resolveIpLimit()).toBeGreaterThanOrEqual(300);
  });
});
