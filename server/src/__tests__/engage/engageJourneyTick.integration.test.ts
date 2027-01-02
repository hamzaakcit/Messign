/**
 * The journey tick (WP-45, ADR-052) on real Postgres: several customers at once, a fair share for every shop, single customers
 * before a campaign, no step twice whatever happens in the middle, and events and waiting customers beside each other.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageJourneyTick
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { drain, TICK_CONCURRENCY, workInLanes, type Lane } from '../../engage/journeys/tickLanes.js';

const sleep = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

/** What happens inside a message step, in the step's transaction: before the message is made, and after. `enroll`: an event is about to enroll somebody, in its transaction. */
const hook = vi.hoisted(() => ({
  before: null as null | ((org: string, profileId: string) => Promise<void> | void),
  after: null as null | ((org: string, profileId: string) => Promise<void> | void),
  enroll: null as null | (() => Promise<void>),
}));
vi.mock('../../engage/templates/templates.js', async (load) => {
  const real = await load<typeof import('../../engage/templates/templates.js')>();
  return { ...real, createTemplatedMessageOn: (async (c, org, input) => {
    await hook.before?.(org, input.profileId);
    const out = await real.createTemplatedMessageOn(c, org, input);
    await hook.after?.(org, input.profileId);
    return out;
  }) as typeof real.createTemplatedMessageOn };
});
vi.mock('../../engage/journeys/enroll.js', async (load) => {
  const real = await load<typeof import('../../engage/journeys/enroll.js')>();
  return { ...real, enroll: (async (...a) => { await hook.enroll?.(); return real.enroll(...a); }) as typeof real.enroll };
});

describe('lanes', () => {
  it('one kind of work, or one shop, that breaks off does not stop the others, and the tick ends', async () => {
    const did: string[] = []; const failed: string[] = [];
    const todo = new Map([['a', 3], ['b', 2]]);
    await workInLanes([
      { name: 'broken list', shops: async () => { throw new Error('no list'); }, work: async () => undefined },
      { name: 'x', shops: async () => ['bad', ...[...todo].filter(([, n]) => n > 0).map(([s]) => s)], work: async (lane) => {
        if (lane.shop === 'bad') throw new Error('bad shop');
        todo.set(lane.shop, todo.get(lane.shop)! - 1); did.push(lane.shop); lane.did();
      } },
    ], { concurrency: 2, stopped: () => false, failed: (kind, shop) => { failed.push(`${kind}:${shop}`); } });
    expect(did.sort()).toEqual(['a', 'a', 'a', 'b', 'b']);
    expect(new Set(failed)).toEqual(new Set(['broken list:null', 'x:bad']));
  });

  it('drain leaves nothing at work behind when the list breaks off', async () => {
    let open = 0; let takes = 0;
    const lane: Lane = { shop: 's', tried: new Set(), did: () => undefined, turn: (fn) => fn() };
    await expect(drain(lane, {
      concurrency: 3, stopped: () => false,
      take: async () => { if (++takes > 1) throw new Error('gone'); return ['1', '2', '3', '4']; },
      one: async () => { open++; await sleep(10); open--; },
    })).rejects.toThrow('gone');
    expect(open).toBe(0);
  });
});

describe.skipIf(!adminUrl)('journey tick (real Postgres, non-bypass role)', () => {
  let f: TenancyFixture;
  let E: typeof import('../../engage/journeys/engine.js');
  let J: typeof import('../../engage/journeys/journeys.js');
  let N: typeof import('../../engage/journeys/enroll.js');
  let I: typeof import('../../engage/ingest.js');
  let T: typeof import('../../engage/templates/templates.js');
  let D: typeof import('../../engage/messaging/dispatcher.js');
  let S: typeof import('../../engage/segments/segments.js');
  let R: typeof import('../../engage/segments/runs.js');
  let X: typeof import('../../engage/journeys/dateTrigger.js');
  let creds: typeof import('../../engage/credentials.js');
  const MIN = 60_000;
  const u = () => Math.random().toString(36).slice(2, 10);
  const base = Date.now() - 3 * 3600_000;
  const at = (minutes: number) => new Date(base + minutes * MIN);
  const now = () => at(61);
  const sql = (org: string, text: string, params: unknown[] = []) => f.engage.withEngageTenant(org, (c) => c.query(text, params));

  interface Shop { org: string; userId: string; cart: string; campaign: string }
  const mail = (id: string) => ({ id, type: 'message', channel: 'email', template: 'news', purpose: 'marketing' });
  async function journey(s: { org: string; userId: string }, definition: unknown): Promise<string> {
    const { journey: j } = await J.createJourney(s.org, s.userId, { key: `j-${u()}`, name: 'J', definition });
    await J.approveJourneyVersion(s.org, s.userId, j.id, 1);
    await J.activateJourneyVersion(s.org, s.userId, j.id, 1);
    return j.id;
  }
  /** A shop with a mail account, a cart journey (one hour, then the reminder; an order ends it) and the journey of a campaign. */
  async function shop(name: string): Promise<Shop> {
    const t = await f.provisionTenant(`${name}-${u()}`);
    const s = { org: t.organization.id, userId: t.admin.userId };
    await creds.createAccount(s.org, s.userId, { channel: 'email', provider: 'mock', mode: 'test', label: 'mock', config: {}, secrets: { webhook_secret: 'whsec' } });
    await T.createTemplate(s.org, s.userId, { key: 'news', name: 'News', subject: 'Hello', html: '<p>Hello</p><a href="{{unsubscribe_url}}">out</a>' });
    return { ...s,
      cart: await journey(s, { trigger: { type: 'event', event: 'cart_updated' }, exit_when: [{ event: 'order_completed' }], re_entry: 'after_exit', holdout_percent: 0, steps: [{ id: 'wait', type: 'delay', minutes: 60 }, mail('remind')] }),
      campaign: await journey(s, { trigger: { type: 'api' }, holdout_percent: 0, steps: [mail('send')] }) };
  }
  const people = async (s: Shop, n: number, attributes = {}): Promise<Array<{ id: string; ext: string }>> => (await sql(s.org,
    `INSERT INTO engage.profiles (organization_id, external_id, attributes) SELECT $1, $2 || g, $4::jsonb FROM generate_series(1, $3::int) g RETURNING id, external_id AS ext`,
    [s.org, `p-${u()}-`, n, JSON.stringify(attributes)])).rows;
  /** A campaign's whole audience, due since `minutes`. */
  async function campaign(s: Shop, n: number, minutes = 0): Promise<string[]> {
    const ids = (await people(s, n)).map((p) => p.id).sort();
    const v = (await sql(s.org, `SELECT id, definition FROM engage.journey_versions WHERE journey_id = $1`, [s.campaign])).rows[0];
    expect(await f.engage.withEngageTenant(s.org, (c) => N.enrollMany(c, s.org, {
      journeyId: s.campaign, versionId: v.id, kind: 'api', requestHash: null, payload: {}, enteredAt: at(minutes), now: at(minutes), bulk: true, definition: v.definition,
    }, ids, (id) => `campaign:${id}`))).toBe(n);
    return ids;
  }
  const event = async (s: Shop, who: Array<{ ext: string }>, name: 'cart_updated' | 'order_completed' | 'product_viewed', minutes: number) => {
    const props = { cart_updated: { cart_id: 'c1', items: [{ sku: 'x', qty: 1 }] }, order_completed: { order_id: `o-${u()}` }, product_viewed: { product_id: 'p1' } }[name];
    for (let i = 0; i < who.length; i += 100) {
      const r = await I.trackEvents(s.org, who.slice(i, i + 100).map((p) => ({ client_event_id: `ev-${u()}-${u()}`, external_id: p.ext, name, occurred_at: at(minutes).toISOString(), properties: props })));
      expect(r.every((x) => x.status === 'accepted')).toBe(true);
    }
  };
  /** Customers inside the cart journey; their hour is over at minute 60. */
  async function carts(s: Shop, n: number): Promise<Array<{ id: string; ext: string }>> {
    const who = await people(s, n);
    await event(s, who, 'cart_updated', 0);
    await E.runTenantTick(s.org, at(1));
    return who;
  }
  /** Their hour is over from now on: before, the test put it off. */
  const waitUntil = (s: Shop, ids: string[], minutes: number) => sql(s.org, `UPDATE engage.enrollments SET next_run_at = $2 WHERE status = 'active' AND profile_id = ANY($1::uuid[])`, [ids, at(minutes)]);
  const only = (...s: Shop[]) => ({ now, onlyOrganizations: s.map((x) => x.org) });
  /** Everybody whose message step ran, in that order; each step takes `ms`. While `onStep` works, the steps after it wait: a slow machine changes nothing. */
  function watch(ms = 10, onStep?: (n: number, profileId: string) => Promise<void> | void): { seen: string[] } {
    const seen: string[] = []; let busy: Promise<void> | void;
    hook.before = async (_org, id) => {
      seen.push(id);
      await busy; busy = onStep?.(seen.length, id) ?? busy; await busy; await sleep(ms);
    };
    return { seen };
  }
  /**
   * Whoever is in a message step, or is about to be enrolled by an event, stays there until the tick has come to a standstill:
   * no database connection is at work besides theirs, so nobody else is on the way. Then they go on together. So as many meet
   * as the tick handles at once, no fewer and no more, and how fast the machine is changes nothing.
   */
  function meet(): { most: () => number } {
    const pool = f.engage.getEngagePool();
    let inside = 0; let most = 0; let still: Promise<void> | null = null;
    const standstill = async () => { do await sleep(1); while (pool.totalCount - pool.idleCount + pool.waitingCount > inside); };
    hook.before = hook.enroll = async () => {
      most = Math.max(most, ++inside);
      await (still ??= standstill());
      inside--; still = null;
    };
    return { most: () => most };
  }
  const states = async (s: Shop) => Object.fromEntries((await sql(s.org, `SELECT COALESCE(end_reason, status) AS k, count(*)::int AS n FROM engage.enrollments GROUP BY 1`)).rows.map((r) => [r.k, r.n])) as Record<string, number>;
  /** How many messages each customer has. */
  const messages = async (s: Shop) => new Map((await sql(s.org, `SELECT profile_id, count(*)::int AS n FROM engage.messages GROUP BY 1`)).rows.map((r) => [r.profile_id as string, r.n as number]));
  const onceEach = async (s: Shop, ids: string[]) => {
    const m = await messages(s);
    expect([...m.keys()].sort()).toEqual([...ids].sort());
    expect([...m.values()].every((n) => n === 1)).toBe(true);
  };

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    process.env.ENGAGE_PUBLIC_APP_URL = 'https://app.example.com';
    process.env.ENGAGE_PUBLIC_API_URL = 'https://api.example.com';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
    E = await import('../../engage/journeys/engine.js');
    J = await import('../../engage/journeys/journeys.js');
    N = await import('../../engage/journeys/enroll.js');
    I = await import('../../engage/ingest.js');
    T = await import('../../engage/templates/templates.js');
    D = await import('../../engage/messaging/dispatcher.js');
    S = await import('../../engage/segments/segments.js');
    R = await import('../../engage/segments/runs.js');
    X = await import('../../engage/journeys/dateTrigger.js');
    creds = await import('../../engage/credentials.js');
  }, 90_000);
  afterEach(() => { hook.before = null; hook.after = null; hook.enroll = null; D.allowDispatching(); });
  afterAll(async () => { vi.restoreAllMocks(); await f?.teardown(); });

  describe('a fair share', () => {
    it('several customers at once, never more than allowed, and everybody gets one message', async () => {
      const a = await shop('a'); const b = await shop('b');
      const ids = await campaign(a, 60); const others = await campaign(b, 60);
      const m = meet();
      expect(await E.runJourneyTick(only(a, b))).toMatchObject({ runs: 120, errors: 0 });
      expect(m.most()).toBe(TICK_CONCURRENCY); // for all shops together
      await onceEach(a, ids); await onceEach(b, others);
    }, 60_000);

    it('another shop\'s cart reminder does not wait for a campaign that was there first', async () => {
      const big = await shop('big'); const small = await shop('small');
      await campaign(big, 150);
      const [c] = await carts(small, 1);
      const w = watch();
      expect(await E.runJourneyTick(only(big, small))).toMatchObject({ runs: 151, errors: 0 });
      expect(w.seen.indexOf(c!.id)).toBeLessThan(3 * TICK_CONCURRENCY);
    }, 60_000);

    it('a cart reminder of another shop that becomes due while the campaign runs is handled in the same tick', async () => {
      const big = await shop('big'); const small = await shop('small');
      await campaign(big, 400);
      const [c] = await carts(small, 1);
      await waitUntil(small, [c!.id], 500);
      const w = watch(20, async (n) => { if (n === 20) await waitUntil(small, [c!.id], 60); });
      expect(await E.runJourneyTick(only(big, small))).toMatchObject({ runs: 401, errors: 0 });
      expect(w.seen.indexOf(c!.id)).toBeGreaterThan(18);
      expect(w.seen.indexOf(c!.id)).toBeLessThan(330); // found within a second, long before the campaign was through
    }, 60_000);

    it('in one shop, a cart reminder that becomes due during its own campaign overtakes it', async () => {
      const a = await shop('a');
      const [c] = await carts(a, 1);
      await campaign(a, 150);
      await waitUntil(a, [c!.id], 500);
      const w = watch(10, async (n) => { if (n === 30) await waitUntil(a, [c!.id], 60); });
      expect(await E.runJourneyTick(only(a))).toMatchObject({ runs: 151, errors: 0 });
      expect(w.seen.indexOf(c!.id)).toBeGreaterThan(28);
      expect(w.seen.indexOf(c!.id)).toBeLessThan(30 + 25 + 2 * TICK_CONCURRENCY); // behind one handful at most
    }, 60_000);

    it('three shops with campaigns get about a third each', async () => {
      const shops = [await shop('s1'), await shop('s2'), await shop('s3')];
      const who = new Map<string, number>();
      for (const [i, s] of shops.entries()) for (const id of await campaign(s, 40, i)) who.set(id, i); // the first one's are the oldest
      const w = watch();
      await E.runJourneyTick(only(...shops));
      expect(w.seen).toHaveLength(120);
      for (const i of [0, 1, 2]) expect(w.seen.slice(0, 60).filter((id) => who.get(id) === i).length).toBeGreaterThanOrEqual(13);
    }, 60_000);
  });

  describe('events and waiting customers beside each other', () => {
    it('a flood of new events of one shop does not hold up another shop\'s: the list takes turns, and so does the work', async () => {
      const big = await shop('big'); const small = await shop('small');
      await event(big, await people(big, 300), 'cart_updated', 0);
      await event(small, await people(small, 1), 'cart_updated', 0); // the newest of all
      const listed = await f.engage.withEngageScheduler(async (c) => (await c.query<{ organization_id: string }>('SELECT organization_id FROM engage.pending_trigger_work(3, $1::uuid[])', [[big.org, small.org]])).rows);
      expect(listed.map((r) => r.organization_id)).toEqual([big.org, small.org, big.org]);
      expect(await E.runJourneyTick({ ...only(big, small), now: () => at(1) })).toMatchObject({ triggers: 301, enrolled: 301, errors: 0 });
      const before = (await f.admin.query(
        `SELECT count(*)::int AS n FROM engage.trigger_outbox b WHERE b.organization_id = $1 AND b.processed_at < (SELECT processed_at FROM engage.trigger_outbox WHERE organization_id = $2)`, [big.org, small.org])).rows[0].n;
      expect(before).toBeLessThan(60);
    }, 60_000);

    it('a cart event that comes in during a campaign enrolls the customer in the same tick', async () => {
      const a = await shop('a');
      await campaign(a, 300);
      const who = await people(a, 1);
      watch(20, async (n) => { if (n === 20) await event(a, who, 'cart_updated', 0); });
      expect(await E.runJourneyTick({ ...only(a) })).toMatchObject({ triggers: 1, enrolled: 1, runs: 301 }); // and its hour is over too
      expect((await messages(a)).get(who[0]!.id)).toBe(1);
    }, 60_000);

    it('a campaign leaves turns for its own shop\'s events, and the events leave turns for the campaign', async () => {
      const a = await shop('a');
      await campaign(a, 100);
      await event(a, await people(a, 100), 'cart_updated', 0);
      meet();
      expect(await E.runJourneyTick({ ...only(a), now: () => at(1) })).toMatchObject({ triggers: 100, enrolled: 100, errors: 0 });
      // When fifty of the one kind were through, how many of the other were? About as many: each has two of the four turns. With one turn in four it would be 24.
      const through = (await sql(a.org,
        `WITH ev AS (SELECT processed_at AS t FROM engage.trigger_outbox), cu AS (SELECT updated_at AS t FROM engage.enrollments WHERE is_bulk)
         SELECT (SELECT count(*)::int FROM ev WHERE t < (SELECT t FROM cu ORDER BY t OFFSET 49 LIMIT 1)) AS events,
                (SELECT count(*)::int FROM cu WHERE t < (SELECT t FROM ev ORDER BY t OFFSET 49 LIMIT 1)) AS customers`)).rows[0];
      expect(through.events).toBeGreaterThan(30);
      expect(through.customers).toBeGreaterThan(30);
    }, 60_000);

    it('the events of one customer are handled one after the other, in the order they came in', async () => {
      const a = await shop('a');
      const who = await people(a, 2);
      for (const minute of [0, 1, 2]) await event(a, [who[0]!], 'cart_updated', minute);
      await event(a, [who[1]!], 'cart_updated', 2);
      // Somebody else is just enrolling the first customer: whoever handles one of their events waits here.
      const key = `engage-enroll:${a.org}:${a.cart}:${who[0]!.id}`;
      const other = await f.admin.connect();
      let tick: ReturnType<typeof E.runJourneyTick>;
      try {
        await other.query('BEGIN');
        await other.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
        tick = E.runJourneyTick({ ...only(a), now: () => at(3) });
        const count = async (text: string, p: string) => (await other.query(text, [p])).rows[0].n as number;
        const waiting = () => count(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND ((classid::bigint << 32) | objid::bigint) = hashtextextended($1, 0)`, key);
        await vi.waitFor(async () => { expect(await waiting()).toBeGreaterThan(0); }, 5000);
        // The other customer does not wait for them.
        await vi.waitFor(async () => { expect(await count('SELECT count(*)::int AS n FROM engage.enrollments WHERE profile_id = $1', who[1]!.id)).toBe(1); }, 5000);
        expect(await waiting()).toBe(1);
      } finally { await other.query('ROLLBACK'); other.release(); }
      expect(await tick).toMatchObject({ triggers: 4, enrolled: 2, errors: 0 });
      expect((await sql(a.org, 'SELECT entered_at FROM engage.enrollments WHERE profile_id = $1', [who[0]!.id])).rows).toEqual([{ entered_at: at(0) }]); // the first cart counts
    }, 60_000);
  });

  describe('never twice', () => {
    it('two ticks at once on the same shops: each event, step and message once', async () => {
      const a = await shop('a'); const b = await shop('b');
      const ids = await campaign(a, 120);
      const waiting = await carts(b, 30);
      const newcomers = await people(b, 30);
      await event(b, newcomers, 'cart_updated', 0);
      const w = watch(3);
      const two = await Promise.all([E.runJourneyTick(only(a, b)), E.runJourneyTick(only(a, b))]);
      await E.runJourneyTick(only(a, b)); // what the two left to each other
      expect(two.map((s) => s.errors)).toEqual([0, 0]);
      expect(w.seen).toHaveLength(180);
      expect(new Set(w.seen).size).toBe(180);
      await onceEach(a, ids);
      await onceEach(b, [...waiting, ...newcomers].map((p) => p.id));
      expect((await sql(b.org, `SELECT count(*)::int AS n, count(DISTINCT (enrollment_id, step_id))::int AS d FROM engage.enrollment_steps`)).rows[0]).toEqual({ n: 120, d: 120 });
      expect(await states(b)).toEqual({ end: 60 });
    }, 60_000);

    it('one failure among many: the others get theirs, and the one is tried again later, once', async () => {
      const a = await shop('a'); const b = await shop('b');
      const ids = await campaign(a, 40); const others = await campaign(b, 40);
      const unlucky = ids[7]!;
      // It breaks off after the message was made: the message must go with it.
      hook.after = (_org, id) => { if (id === unlucky) throw new Error('broke off'); };
      expect(await E.runJourneyTick(only(a, b))).toMatchObject({ runs: 79, errors: 1 });
      await onceEach(a, ids.filter((id) => id !== unlucky));
      await onceEach(b, others);
      const left = (await sql(a.org, `SELECT e.next_run_at, (SELECT count(*)::int FROM engage.enrollment_steps s WHERE s.enrollment_id = e.id) AS steps FROM engage.enrollments e WHERE status = 'active'`)).rows;
      expect(left).toEqual([{ next_run_at: at(66), steps: 0 }]);
      hook.after = null;
      expect(await E.runJourneyTick(only(a, b))).toMatchObject({ runs: 0 });
      expect(await E.runJourneyTick({ ...only(a, b), now: () => at(66) })).toMatchObject({ runs: 1, errors: 0 });
      await onceEach(a, ids);
    }, 60_000);

    it('a shop where every customer fails holds up neither another shop nor its own later customers', async () => {
      const bad = await shop('bad'); const good = await shop('good');
      const broken = new Set(await campaign(bad, 40)); const fine = await campaign(bad, 3, 5);
      const ids = await campaign(good, 40);
      hook.before = (_org, id) => { if (broken.has(id)) throw new Error('broken'); };
      expect(await E.runJourneyTick(only(bad, good))).toMatchObject({ runs: 43, errors: 40 });
      await onceEach(good, ids);
      await onceEach(bad, fine);
    }, 60_000);
  });

  describe('in the middle of a campaign', () => {
    it('a server that shuts down finishes what it has begun and begins nothing new; the next one does the rest', async () => {
      const a = await shop('a');
      const ids = await campaign(a, 60);
      await event(a, await people(a, 1), 'product_viewed', 0);
      const w = watch(20, (n) => { if (n === 10) D.stopDispatching(); });
      const s = await E.runJourneyTick(only(a));
      expect(w.seen.length).toBeLessThan(10 + TICK_CONCURRENCY);
      expect(s).toMatchObject({ runs: w.seen.length, errors: 0 });
      await onceEach(a, w.seen);
      expect(await states(a)).toEqual({ end: w.seen.length, active: 60 - w.seen.length });
      expect((await sql(a.org, `SELECT count(*)::int AS n FROM engage.enrollment_steps WHERE status <> 'done'`)).rows[0].n).toBe(0);
      expect(await E.runJourneyTick(only(a))).toMatchObject({ runs: 0, triggers: 0 }); // still shutting down: takes nothing
      D.allowDispatching();
      await E.runJourneyTick(only(a));
      await onceEach(a, ids);
    }, 60_000);

    it('the time limit is kept', async () => {
      const a = await shop('a');
      await campaign(a, 200);
      // The time the tick measures its limit with stands still, and only a customer's step moves it on, by 100 ms: how fast the
      // machine is changes nothing. The time is up when the tenth step begins; those in hand by then are finished.
      let time = Date.now();
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => time);
      const w = watch(0, () => { time += 100; });
      try {
        const s = await E.runJourneyTick({ ...only(a), budgetMs: 1000 });
        expect(s).toMatchObject({ runs: w.seen.length, errors: 0 });
        expect(s.runs).toBeGreaterThanOrEqual(10);
        expect(s.runs).toBeLessThan(10 + TICK_CONCURRENCY);
        expect(await states(a)).toEqual({ end: s.runs, active: 200 - s.runs });
      } finally { clock.mockRestore(); }
    }, 60_000);

    it('a journey that is stopped sends nothing more, except to those already being handled', async () => {
      const a = await shop('a');
      await campaign(a, 80);
      const w = watch(20, async (n) => { if (n === 10) await J.deactivateJourney(a.org, a.userId, a.campaign); });
      expect(await E.runJourneyTick(only(a))).toMatchObject({ runs: 80, errors: 0 });
      expect(w.seen.length).toBeLessThan(10 + 2 * TICK_CONCURRENCY); // those in hand, and those whose turn began while it was being stopped
      expect(await states(a)).toEqual({ end: w.seen.length, journey_stopped: 80 - w.seen.length });
      expect((await messages(a)).size).toBe(w.seen.length);
    }, 60_000);

    it('an order that arrives while the reminder is due: no reminder, whether it came before the tick or during it', async () => {
      const a = await shop('a');
      const who = await carts(a, 60);
      const order = (await sql(a.org, `SELECT p.id, p.external_id AS ext FROM engage.enrollments e JOIN engage.profiles p ON p.id = e.profile_id ORDER BY e.next_run_at, e.id`)).rows as Array<{ id: string; ext: string }>;
      // Those who order during the tick are the last in line: their wait ends a minute after the others'.
      const early = order.slice(0, 10); const late = order.slice(50);
      await waitUntil(a, late.map((p) => p.id), 60.5);
      await event(a, early, 'order_completed', 60);
      const w = watch(20, async (n) => { if (n === 5) await event(a, late, 'order_completed', 60); });
      expect(await E.runJourneyTick(only(a))).toMatchObject({ errors: 0 });
      expect(await states(a)).toEqual({ exit_event: 20, end: 40 });
      expect(w.seen.filter((id) => [...early, ...late].some((p) => p.id === id))).toEqual([]);
      await onceEach(a, who.map((p) => p.id).filter((id) => ![...early, ...late].some((p) => p.id === id)));
    }, 60_000);
  });

  describe('scheduled audiences', () => {
    const DAY = 24 * 3600_000;
    it('a segment run or a date run that is asked to stop goes on where it stopped, at once, and enrolls everybody once', async () => {
      const a = await shop('a');
      await people(a, 20, { club: 'yes', born: '1990-06-10' });
      await S.createSegment(a.org, a.userId, { key: 'club', name: 'Club', definition: { where: { field: 'attributes.club', op: 'eq', value: 'yes' } } });
      const segment = await journey(a, { trigger: { type: 'segment', segment: 'club', segment_version: 1, every_days: 1, at_local_time: '10:00' }, holdout_percent: 0, steps: [{ id: 'x', type: 'exit' }] });
      const date = await journey(a, { trigger: { type: 'date_attribute', attribute: 'born', offset_days: 0, at_local_time: '10:00' }, re_entry: 'after_exit', holdout_percent: 0, steps: [{ id: 'x', type: 'exit' }] });
      const year = new Date().getUTCFullYear() + 1;
      const runs = [[segment, R.runSegmentSchedule, new Date(Date.now() + 2 * DAY)], [date, X.runDateSchedule, new Date(`${year}-06-10T12:00:00Z`)]] as const;
      for (const [id, run, when] of runs) {
        let looks = 0;
        expect(await run(a.org, id, when, { chunk: 5, stopped: () => ++looks > 2 })).toEqual({ status: 'in_progress' });
        expect((await sql(a.org, 'SELECT count(*)::int AS n FROM engage.enrollments WHERE journey_id = $1', [id])).rows[0].n).toBe(10);
        expect(await run(a.org, id, when, { chunk: 5 })).toMatchObject({ status: 'done', matched: 20, enrolled: 20, skipped: 0 });
        expect((await sql(a.org, 'SELECT count(DISTINCT profile_id)::int AS n FROM engage.enrollments WHERE journey_id = $1', [id])).rows[0].n).toBe(20);
      }
    }, 60_000);

    it('a tick enrolls the audience and runs it, beside another shop\'s reminder', async () => {
      const big = await shop('big'); const small = await shop('small');
      await people(big, 30, { club: 'yes' });
      await S.createSegment(big.org, big.userId, { key: 'club', name: 'Club', definition: { where: { field: 'attributes.club', op: 'eq', value: 'yes' } } });
      await journey(big, { trigger: { type: 'segment', segment: 'club', segment_version: 1, every_days: 1, at_local_time: '10:00' }, holdout_percent: 0, steps: [mail('send')] });
      const [c] = await carts(small, 1);
      const w = watch(5);
      const s = await E.runJourneyTick({ now: () => new Date(Date.now() + 2 * DAY), onlyOrganizations: [big.org, small.org] });
      expect(s).toMatchObject({ segmentRuns: 1, enrolled: 30, runs: 31, errors: 0 });
      expect(w.seen).toContain(c!.id);
    }, 60_000);
  });
});
