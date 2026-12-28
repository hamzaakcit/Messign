/**
 * The pace of push campaigns and a fair share for every shop (ADR-047), on real Postgres with a stand-in for the push service.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushPace.integration.test.ts
 */
import { randomBytes } from 'node:crypto';
import * as webpush from 'web-push';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { allowDispatching, stopDispatching } from '../../engage/messaging/dispatcher.js';
import { cancelPushCampaign, getPushCampaign, pausePushCampaign, resumePushCampaign } from '../../engage/website/pushCampaigns.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';
import { seedPushCampaign, seedPushSite, seedPushSubscribers, type SeededSite } from '../../scripts/pushAudienceSeed.js';

/** At most this many are being handed over at a moment: 4 handfuls of 25. */
const ON_THE_WAY = 100;

describe.skipIf(!adminUrl)('the pace of push campaigns (real Postgres)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  const real = pushDispatchDeps.sendWebPush;
  let shops = 0;
  /** Who got one, in this order. The name before the "-" is the shop's. */
  let got: string[] = [];

  async function shop(name: string, people: number): Promise<SeededSite> {
    const t = await f.provisionTenant(`Pace${++shops}`);
    const site = await seedPushSite(f.admin, t.organization.id);
    await seedPushSubscribers(f.admin, site, people, name);
    return site;
  }
  /** With fresh statistics: when other test files have just removed all their shops, Postgres can hold these tables for empty,
   * and looks up every handful by reading the whole audience, thousands of times slower. */
  async function campaign(s: SeededSite, due?: string): Promise<string> {
    const id = await seedPushCampaign(f.admin, s, due);
    await f.admin.query('ANALYZE engage.website_push_sends, engage.website_push_subscriptions, engage.website_consent_state, engage.website_visitors');
    return id;
  }
  /** The push service: takes `ms`, and `answer` may refuse the nth call or do something in the middle of a run. */
  function service(ms: number, answer: (n: number, who: string) => unknown = () => undefined): { calls: number } {
    const seen = { calls: 0 };
    pushDispatchDeps.sendWebPush = (async (s: webpush.PushSubscription) => {
      const who = s.endpoint.split('/').pop()!;
      const n = ++seen.calls;
      await answer(n, who);
      if (ms > 0) await new Promise((r) => { setTimeout(r, ms); });
      got.push(who);
      return { statusCode: 201, body: '', headers: {} };
    }) as unknown as typeof real;
    return seen;
  }
  const refuse = (status: number): never => { throw new webpush.WebPushError('refused', status, {}, '', 'https://fcm.googleapis.com/fcm/send/x'); };
  const run = (...sites: SeededSite[]) => runPushDispatch({ onlyOrganizations: sites.map((s) => s.org) });
  const result = async (campaign: string): Promise<Record<string, number>> => Object.fromEntries((await f.admin.query<{ k: string; n: number }>(
    `SELECT concat_ws(' ', status, error_code) AS k, count(*)::int AS n FROM engage.website_push_sends WHERE campaign_id = $1 GROUP BY 1`, [campaign])).rows.map((r) => [r.k, r.n]));
  const once = () => { expect(new Set(got).size).toBe(got.length); };
  const ENV = { SEND_MODE: 'live', ENGAGE_MASTER_KEY: randomBytes(32).toString('hex'), ENGAGE_MASTER_KEY_ID: 'k1', ENGAGE_VAPID_SUBJECT: 'mailto:test@example.com' };

  beforeAll(async () => {
    Object.assign(process.env, ENV);
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    f = await setupTenancyFixture();
  }, 120_000);
  afterAll(async () => {
    for (const name of Object.keys(ENV)) delete process.env[name];
    await f?.teardown();
  });
  beforeEach(() => { Object.assign(process.env, ENV); got = []; });
  afterEach(() => { pushDispatchDeps.sendWebPush = real; allowDispatching(); });

  describe('a big audience', () => {
    it('is finished in one run, also when it has only a minute left before it expires', async () => {
      const s = await shop('big', 3000); // at 50 a minute: an hour, and nearly all of them expired
      const id = await campaign(s, `now() - interval '23 hours 59 minutes'`);
      service(5);
      expect(await run(s)).toEqual({ organizations: 1, accepted: 3000, failed: 0 });
      expect(await result(id)).toEqual({ accepted: 3000 });
      expect(got).toHaveLength(3000);
      once();
      const events = await f.admin.query(`SELECT count(*)::int AS n, count(DISTINCT visitor_id)::int AS people FROM engage.website_events WHERE installation_id = $1 AND name = 'push_delivered'`, [s.installationId]);
      expect(events.rows).toEqual([{ n: 3000, people: 3000 }]);
      expect(await getPushCampaign(s.org, s.installationId, id)).toMatchObject({ status: 'completed', expiredSends: 0 });
    }, 60_000);
    it('stops when the time is up, and the next run goes on', async () => {
      const s = await shop('long', 400);
      const id = await campaign(s);
      service(100);
      await runPushDispatch({ onlyOrganizations: [s.org], budgetMs: 700 });
      const first = await result(id);
      expect(first.accepted).toBeGreaterThan(0);
      expect(first.queued).toBeGreaterThan(0);
      expect(first.sending).toBeUndefined(); // what was on its way is recorded
      await run(s);
      expect(await result(id)).toEqual({ accepted: 400 });
      once();
    });
    it('is moved to the morning at once when night has begun', async () => {
      const s = await shop('night', 1000);
      const id = await campaign(s);
      await f.admin.query(
        `UPDATE engage.website_installations SET push_quiet_start = (now() AT TIME ZONE 'Europe/Istanbul' - interval '1 hour')::time, push_quiet_end = (now() AT TIME ZONE 'Europe/Istanbul' + interval '1 hour')::time WHERE id = $1`, [s.installationId]);
      const seen = service(0);
      await run(s);
      expect(seen.calls).toBe(0);
      expect(await result(id)).toEqual({ 'queued quiet_hours': 1000 });
    });
  });

  describe('a fair share', () => {
    it('one notification of a small shop leaves while the campaign of a big one is running', async () => {
      const [big, small] = [await shop('big', 1500), await shop('small', 1)];
      const id = await campaign(big);
      service(100, async (n) => { if (n === 100) await seedPushCampaign(f.admin, small); });
      await run(big, small);
      expect(got).toHaveLength(1501);
      // A look every second finds it: at most 100 at a time, 100 ms each, so about 1,000 of the big shop's leave in between.
      expect(got.indexOf('small-0')).toBeLessThan(1400);
      expect(await result(id)).toEqual({ accepted: 1500 });
    });
    it('shops that send at the same time take turns', async () => {
      const sites = [await shop('a', 600), await shop('b', 600), await shop('c', 600)];
      for (const s of sites) await campaign(s);
      service(20);
      await run(...sites);
      const half = got.slice(0, 900);
      for (const name of ['a', 'b', 'c']) expect(half.filter((x) => x.startsWith(name)).length).toBeGreaterThan(180);
      expect(got).toHaveLength(1800);
    });
    it('a shop with three campaigns gets no more than a shop with one', async () => {
      const [three, one] = [await shop('three', 500), await shop('one', 600)];
      for (const s of [three, three, three, one]) await campaign(s);
      service(20);
      await run(three, one);
      expect(got.slice(0, 800).filter((x) => x.startsWith('one')).length).toBeGreaterThan(300); // a quarter would be 200
      expect(got).toHaveLength(2100);
    });
    it('a shop whose sending is off, and a paused campaign, take nobody\'s place', async () => {
      const [off, on] = [await shop('off', 300), await shop('on', 30)];
      const held = await campaign(off);
      await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1`, [off.org]);
      const paused = await campaign(on);
      await pausePushCampaign(on.org, on.installationId, paused);
      const id = await campaign(on);
      service(0);
      expect(await run(off, on)).toEqual({ organizations: 1, accepted: 30, failed: 0 });
      expect([await result(held), await result(paused), await result(id)]).toEqual([{ queued: 300 }, { queued: 30 }, { accepted: 30 }]);
    });
  });

  describe('in the middle of a campaign', () => {
    it('pausing stops it within a moment, and resuming sends the rest once', async () => {
      const s = await shop('p', 800);
      const id = await campaign(s);
      let at = 0;
      const seen = service(30, async (n) => { if (n === 200) { await pausePushCampaign(s.org, s.installationId, id); at = seen.calls; } });
      await run(s);
      expect(seen.calls - at).toBeLessThanOrEqual(ON_THE_WAY);
      const paused = await result(id);
      expect(paused).toEqual({ accepted: seen.calls, queued: 800 - seen.calls });
      await resumePushCampaign(s.org, s.installationId, id);
      await run(s);
      expect(await result(id)).toEqual({ accepted: 800 });
      once();
    });
    it('cancelling stops it, and what was to be tried again is closed too', async () => {
      const s = await shop('c', 800);
      const id = await campaign(s);
      const seen = service(30, async (n) => {
        if (n === 200) await cancelPushCampaign(s.org, s.installationId, id);
        if (n > 200 && n % 2 === 0) { await new Promise((r) => { setTimeout(r, 200); }); refuse(503); }
      });
      await run(s);
      expect(seen.calls).toBeLessThanOrEqual(200 + 2 * ON_THE_WAY);
      const r = await result(id);
      expect(Object.keys(r).sort()).toEqual(['accepted', 'failed campaign_canceled']); // nothing waits in a cancelled campaign
      const calls = seen.calls;
      await run(s);
      expect(seen.calls).toBe(calls);
    });
    it('a switch turned off stops it: SEND_MODE at once, the shop\'s own within a moment', async () => {
      const s = await shop('w', 600);
      const id = await campaign(s);
      let at = 0;
      let seen = service(20, (n) => { if (n === 150) { process.env.SEND_MODE = 'sandbox'; at = n; } });
      await run(s);
      expect(seen.calls).toBe(at); // read before every single call
      process.env.SEND_MODE = 'live';
      seen = service(20, async (n) => { if (n === 100) { await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1`, [s.org]); at = seen.calls; } });
      await run(s);
      expect(seen.calls - at).toBeLessThanOrEqual(ON_THE_WAY);
      await f.admin.query(`UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1`, [s.org]);
      service(0);
      await run(s);
      expect(await result(id)).toEqual({ accepted: 600 });
      once();
    });
    it('a server that shuts down records what is on its way and starts nothing new', async () => {
      const s = await shop('d', 500);
      const id = await campaign(s);
      const seen = service(50, (n) => { if (n === 100) stopDispatching(); });
      await run(s);
      expect(seen.calls).toBeLessThanOrEqual(100 + ON_THE_WAY);
      expect(await result(id)).toEqual({ accepted: seen.calls, queued: 500 - seen.calls });
    });
  });

  describe('never twice', () => {
    it('when three servers send at the same moment', async () => {
      const s = await shop('t', 1200);
      const id = await campaign(s);
      service(10);
      const runs = await Promise.all([run(s), run(s), run(s)]);
      expect(runs.filter((r) => r.accepted > 0).length).toBeGreaterThan(1);
      expect(got).toHaveLength(1200);
      once();
      expect(await result(id)).toEqual({ accepted: 1200 });
    });
    it('when a server stops in the middle: what it had handed over is closed, not sent again, and the rest goes out', async () => {
      const s = await shop('x', 40);
      const id = await campaign(s);
      // The hand-over is committed before the call: this is what a second server sees, and what is left after a crash.
      let during: Record<string, unknown> | null = null;
      service(0, async (n) => {
        if (n === 1) during = (await f.admin.query(`SELECT count(*)::int AS n FROM engage.website_push_sends WHERE campaign_id = $1 AND status = 'sending' AND handed_over_at IS NOT NULL`, [id])).rows[0];
      });
      await run(s);
      expect(during).toEqual({ n: 1 });

      const next = await campaign(s);
      const left = (handedOver: string, n: number) => f.admin.query(
        `UPDATE engage.website_push_sends SET status = 'sending', claimed_at = now() - interval '3 minutes', handed_over_at = ${handedOver}
          WHERE id IN (SELECT id FROM engage.website_push_sends WHERE campaign_id = $1 AND status = 'queued' LIMIT ${n})`, [next]);
      await left(`now() - interval '3 minutes'`, 10);
      await left('NULL', 5);
      const seen = service(0);
      await run(s);
      expect(seen.calls).toBe(30);
      expect(await result(next)).toEqual({ accepted: 30, 'failed result_unknown': 10 });
    });
    it('and a visitor gets no more than the weekly limit, but the place of a push that failed goes to the next one', async () => {
      const s = await shop('l', 60);
      await f.admin.query(`UPDATE engage.website_installations SET push_weekly_max = 1 WHERE id = $1`, [s.installationId]);
      const ids = [await campaign(s), await campaign(s), await campaign(s)];
      const tried = new Set<string>();
      service(15, (_n, who) => { if (Number(who.split('-')[1]) < 10 && !tried.has(who)) { tried.add(who); refuse(503); } });
      await Promise.all([run(s), run(s)]);
      await run(s);
      expect(got).toHaveLength(60);
      once();
      const all = await Promise.all(ids.map(result));
      expect(all.reduce((n, r) => n + (r.accepted ?? 0), 0)).toBe(60);
    });
  });

  describe('a push service in trouble', () => {
    it('does not cost the audience its notification: the campaign stops after a few and goes on later', async () => {
      const s = await shop('e', 500);
      const id = await campaign(s);
      const seen = service(0, () => refuse(503));
      await run(s);
      expect(seen.calls).toBe(10);
      expect(await result(id)).toEqual({ 'queued server_503': 10, queued: 490 });
      await f.admin.query(`UPDATE engage.website_push_sends SET next_attempt_at = now() WHERE campaign_id = $1`, [id]);
      service(0);
      await run(s);
      expect(await result(id)).toEqual({ accepted: 500 });
    });
    it('"too fast" slows the campaign down to one at a time at once, and then it speeds up again', async () => {
      const s = await shop('f', 412); // 1 + 2 + 4 + 8 + 16 twice, and 14 full handfuls
      const id = await campaign(s);
      service(20, async (n) => {
        if (n === 200) refuse(429);
        // Its neighbours in the handful take their time: the campaign must not wait for them to hear it.
        if (n === 199 || n === 201) await new Promise((r) => { setTimeout(r, 700); });
      });
      await run(s);
      expect(await result(id)).toEqual({ accepted: 411, 'queued rate_limited': 1 });
      // A handful is taken in one transaction, so its sends have the same time. Sizes, not a clock: how much overlaps depends on
      // the speed of the machine. (The refused one went back to the queue, so its handful counts 24.)
      const sizes = (await f.admin.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM engage.website_push_sends WHERE campaign_id = $1 AND handed_over_at IS NOT NULL GROUP BY handed_over_at ORDER BY handed_over_at`, [id])).rows.map((r) => r.n);
      // Two handfuls side by side after "too fast" would show here as a size that comes twice.
      expect(sizes.filter((n) => n < 24)).toEqual([1, 2, 4, 8, 16, 1, 2, 4, 8, 16]);
      const before = sizes.slice(0, sizes.lastIndexOf(1)).reduce((sum, n) => sum + n, 0);
      expect(before).toBeLessThan(200 + ON_THE_WAY); // nothing new at full pace after the answer
    });
    it('a missing key is this server\'s fault: nobody is sent to, and nobody loses the subscription', async () => {
      const s = await shop('k', 50);
      const id = await campaign(s);
      await f.admin.query(`UPDATE engage.website_push_subscriptions SET key_id = 'gone' WHERE installation_id = $1`, [s.installationId]);
      const seen = service(0);
      await run(s);
      expect(seen.calls).toBe(0);
      expect(await result(id)).toEqual({ queued: 50 });
      expect((await f.admin.query(`SELECT DISTINCT status FROM engage.website_push_subscriptions WHERE installation_id = $1`, [s.installationId])).rows).toEqual([{ status: 'active' }]);
    });
  });
});
