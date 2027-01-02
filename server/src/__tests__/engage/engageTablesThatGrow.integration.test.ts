/**
 * WP-46 (ADR-056) on real Postgres: pop-up results from daily figures are the same as counted from every event, and the
 * cleanup removes only what nothing reads any more.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';

type Stats = typeof import('../../engage/website/popupStats.js');
type Counts = typeof import('../../engage/website/popupCounts.js');
interface Ev { name: string; campaign: string; variant: string | null; visitor: string | null; at: Date }
interface Lead { id: string; campaign: string; visitor: string; at: Date }

const DAY = 86_400_000;
const dayOf = (d: Date): string => d.toISOString().slice(0, 10);

describe.skipIf(!adminUrl)('tables that grow (real Postgres)', () => {
  let f: TenancyFixture; let S: Stats; let P: Counts;
  beforeAll(async () => {
    f = await setupTenancyFixture();
    S = await import('../../engage/website/popupStats.js');
    P = await import('../../engage/website/popupCounts.js');
  }, 90_000);
  afterAll(async () => { await f?.teardown(); });

  interface Site { org: string; inst: string; campaigns: Array<{ id: string; variants: string[] }> }
  async function site(campaigns: number, variants = 2): Promise<Site> {
    const t = await f.provisionTenant(`Grow ${randomUUID().slice(0, 8)}`);
    const org = t.organization.id;
    const inst = (await f.admin.query<{ id: string }>(
      `INSERT INTO engage.website_installations (organization_id, origin, environment) VALUES ($1, $2, 'production') RETURNING id`, [org, `https://${randomUUID()}.example.com`])).rows[0]!.id;
    const out: Site = { org, inst, campaigns: [] };
    for (let i = 0; i < campaigns; i++) {
      const id = (await f.admin.query<{ id: string }>(`INSERT INTO engage.website_popup_campaigns (organization_id, installation_id, name) VALUES ($1, $2, $3) RETURNING id`, [org, inst, `P${i}`])).rows[0]!.id;
      const vs: string[] = [];
      for (let v = 0; v < variants; v++) {
        vs.push((await f.admin.query<{ id: string }>(
          `INSERT INTO engage.website_popup_campaign_variants (organization_id, campaign_id, name, position) VALUES ($1, $2, $3, $4) RETURNING id`, [org, id, `V${v}`, v])).rows[0]!.id);
      }
      out.campaigns.push({ id, variants: vs });
    }
    return out;
  }

  async function store(s: Site, events: Ev[]): Promise<void> {
    for (const at of new Set(events.map((e) => dayOf(e.at).slice(0, 7)))) await f.admin.query('SELECT engage.ensure_website_event_partition($1)', [events.find((e) => dayOf(e.at).startsWith(at))!.at]);
    await f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at, visitor_id)
       SELECT $1, $2, gen_random_uuid(), gen_random_uuid()::text, x.name, 'analytics', 1,
              jsonb_strip_nulls(jsonb_build_object('campaignId', x.campaign, 'variantId', x.variant)), x.at, x.visitor
         FROM unnest($3::text[], $4::text[], $5::text[], $6::uuid[], $7::timestamptz[]) AS x(name, campaign, variant, visitor, at)`,
      [s.org, s.inst, events.map((e) => e.name), events.map((e) => e.campaign), events.map((e) => e.variant), events.map((e) => e.visitor), events.map((e) => e.at)]);
  }

  async function lead(s: Site, campaign: { id: string; variants: string[] }, visitor: string, at: Date): Promise<Lead & { profile: string }> {
    const has = await f.admin.query<{ id: string }>(`SELECT id FROM engage.website_popup_campaign_versions WHERE campaign_id = $1`, [campaign.id]);
    const version = has.rows[0]?.id ?? (await f.admin.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaign_versions (organization_id, campaign_id, variant_id, version, format, design_document) VALUES ($1, $2, $3, 1, 'centered_modal', '{}'::jsonb) RETURNING id`,
      [s.org, campaign.id, campaign.variants[0]])).rows[0]!.id;
    await f.admin.query(
      `INSERT INTO engage.website_visitors (id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id)
       VALUES ($3, $1, $2, 'mvi_seedtok1', $4, 'production', now() + interval '180 days', gen_random_uuid()) ON CONFLICT DO NOTHING`,
      [s.org, s.inst, visitor, (randomUUID() + randomUUID()).replace(/-/g, '')]);
    const profile = (await f.admin.query<{ id: string }>(`INSERT INTO engage.profiles (organization_id, external_id) VALUES ($1, $2) RETURNING id`, [s.org, randomUUID()])).rows[0]!.id;
    const id = (await f.admin.query<{ id: string }>(
      `INSERT INTO engage.website_popup_leads (organization_id, installation_id, campaign_id, version_id, visitor_id, profile_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [s.org, s.inst, campaign.id, version, visitor, profile, at])).rows[0]!.id;
    return { id, campaign: campaign.id, visitor, at, profile };
  }

  /** The figures worked out from the plain list of events, without the database. */
  function expected(s: Site, events: Ev[], leads: Lead[], campaign: { id: string; variants: string[] }) {
    const mine = events.filter((e) => e.campaign === campaign.id);
    const own = (e: Ev): string => (e.variant && campaign.variants.includes(e.variant) ? e.variant : 'none');
    const figures = (list: Ev[]) => {
      const n = (name: string) => list.filter((e) => e.name === name).length;
      const people = new Set(list.filter((e) => e.name === 'popup_impression' && e.visitor).map((e) => `${own(e)} ${e.visitor}`));
      return { impressions: n('popup_impression'), uniqueImpressions: people.size, clicks: n('popup_click'), dismissals: n('popup_dismiss'), conversions: n('popup_convert') };
    };
    const known = new Set(s.campaigns.map((k) => k.id));
    const assists = new Map<string, Set<string>>();
    for (const l of leads.filter((x) => x.campaign === campaign.id)) {
      for (const e of events) {
        if (e.name !== 'popup_impression' || e.visitor !== l.visitor || e.campaign === campaign.id || e.at >= l.at || !known.has(e.campaign)) continue;
        assists.set(e.campaign, (assists.get(e.campaign) ?? new Set()).add(l.id));
      }
    }
    return { total: figures(mine), variant: (v: string) => figures(mine.filter((e) => own(e) === v || (own(e) === 'none' && v === campaign.variants[0]))), day: (d: string, v?: string) => figures(mine.filter((e) => dayOf(e.at) === d && (!v || e.variant === v))), assists };
  }

  async function check(s: Site, events: Ev[], leads: Lead[], when: string): Promise<void> {
    const pick = (x: { impressions: number; uniqueImpressions: number; clicks: number; dismissals: number; conversions: number }) =>
      ({ impressions: x.impressions, uniqueImpressions: x.uniqueImpressions, clicks: x.clicks, dismissals: x.dismissals, conversions: x.conversions });
    const sum = { impressions: 0, uniqueImpressions: 0, clicks: 0, dismissals: 0, conversions: 0 };
    for (const k of s.campaigns) {
      const want = expected(s, events, leads, k);
      const got = await S.getPopupCampaignStats(s.org, s.inst, k.id);
      expect(pick(got), `${when}: totals`).toEqual(want.total);
      for (const v of got.variants) expect(pick(v), `${when}: version ${v.name}`).toEqual(want.variant(v.variantId));
      expect(Object.fromEntries(got.assistedByOtherCampaigns.map((a) => [a.campaignId, a.assistCount])), `${when}: assists`).toEqual(Object.fromEntries([...want.assists].map(([id, set]) => [id, set.size])));
      expect(got.assistedLeadCount, `${when}: assisted leads`).toBe(new Set([...want.assists.values()].flatMap((x) => [...x])).size);
      for (const v of [undefined, k.variants[1]]) {
        for (const d of await S.getPopupCampaignTimeseries(s.org, s.inst, k.id, 90, v)) expect(pick(d), `${when}: ${d.date} ${v ?? 'all'}`).toEqual(want.day(d.date, v));
      }
      for (const key of Object.keys(sum) as Array<keyof typeof sum>) sum[key] += want.total[key];
    }
    const summary = await S.getPopupAnalyticsSummary(s.org, s.inst);
    expect(pick(summary.byTriggerType.reduce((a, b) => ({ ...a, impressions: a.impressions + b.impressions, uniqueImpressions: a.uniqueImpressions + b.uniqueImpressions, clicks: a.clicks + b.clicks, dismissals: a.dismissals + b.dismissals, conversions: a.conversions + b.conversions }))), `${when}: summary`).toEqual(sum);
  }

  it('gives the same results as counting every event: before the first count, after it, with later events, and after every further count', async () => {
    const s = await site(3);
    const other = await site(1);
    const people = Array.from({ length: 25 }, () => randomUUID());
    let seed = 7;
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    const some = (n: number, maxDays: number): Ev[] => Array.from({ length: n }, () => {
      const k = s.campaigns[rnd(3)]!;
      // Now and then: no version, a made-up version, a pop-up that does not exist, no visitor.
      const variant = [k.variants[0]!, k.variants[1]!, k.variants[0]!, k.variants[1]!, null, 'made-up'][rnd(6)]!;
      return { name: ['popup_impression', 'popup_impression', 'popup_impression', 'popup_click', 'popup_dismiss', 'popup_convert'][rnd(6)]!, campaign: rnd(25) === 0 ? 'not-a-campaign' : k.id, variant,
        visitor: rnd(10) === 0 ? null : people[rnd(people.length)]!, at: new Date(Date.now() - rnd(maxDays * 24 * 60) * 60_000) };
    });
    const events = some(400, 80);
    const leads: Lead[] = [];
    for (let i = 0; i < 8; i++) leads.push(await lead(s, s.campaigns[i % 3]!, people[i]!, new Date(Date.now() - rnd(70) * DAY)));
    await store(s, events);
    await store(other, [{ name: 'popup_impression', campaign: s.campaigns[0]!.id, variant: null, visitor: people[0]!, at: new Date() }]); // another shop names our pop-up
    await check(s, events, leads, 'not counted yet');

    const run = () => P.runPopupCounts({ onlyOrganizations: [s.org, other.org], settleMinutes: 0 });
    expect((await run()).failed).toBe(0);
    await check(s, events, leads, 'counted');
    expect((await run()).events).toBe(0);
    await check(s, events, leads, 'counted twice');

    for (const round of [1, 2, 3]) {
      const later = some(60, round === 2 ? 3 : 80); // also events that arrive long after they happened
      events.push(...later);
      await store(s, later);
      await check(s, events, leads, `round ${round}, new events`);
      expect((await run()).events).toBe(later.filter((e) => e.campaign !== 'not-a-campaign').length);
      await check(s, events, leads, `round ${round}, counted`);
    }
    expect((await f.admin.query(`SELECT 1 FROM engage.website_popup_daily_stats WHERE organization_id = $1`, [other.org])).rowCount).toBe(0);
  }, 60_000);

  it('two counts at the same time count once, and one that breaks off has counted nothing', async () => {
    const s = await site(1);
    const k = s.campaigns[0]!;
    const events: Ev[] = Array.from({ length: 30 }, (_, i) => ({ name: 'popup_impression', campaign: k.id, variant: k.variants[0]!, visitor: randomUUID(), at: new Date(Date.now() - i * 60_000) }));
    await store(s, events);
    await f.admin.query(`ALTER TABLE engage.website_popup_count_state ADD CONSTRAINT stop_${s.org.slice(0, 8)} CHECK (organization_id <> '${s.org}' OR counted_through = '-infinity') NOT VALID`);
    try {
      await expect(P.countWebsitePopups(s.org, s.inst, 0)).rejects.toThrow(/stop_/);
    } finally {
      await f.admin.query(`ALTER TABLE engage.website_popup_count_state DROP CONSTRAINT stop_${s.org.slice(0, 8)}`);
    }
    expect((await f.admin.query(`SELECT 1 FROM engage.website_popup_viewers WHERE organization_id = $1`, [s.org])).rowCount).toBe(0);
    const n = await Promise.all([1, 2, 3].map(() => P.countWebsitePopups(s.org, s.inst, 0)));
    expect(n.reduce((a, b) => a + b, 0)).toBe(30);
    await check(s, events, [], 'three at once');
    const later = events.map((e) => ({ ...e, visitor: randomUUID() })); // now the website has its mark already
    await store(s, later);
    const again = await Promise.all([1, 2, 3].map(() => P.countWebsitePopups(s.org, s.inst, 0)));
    expect(again.reduce((a, b) => a + b, 0)).toBe(30);
    await check(s, [...events, ...later], [], 'three at once, later');
  });

  it('leaves events of the last quarter of an hour for the next run, and the screens still show them', async () => {
    const s = await site(1);
    const k = s.campaigns[0]!;
    const events: Ev[] = [{ name: 'popup_impression', campaign: k.id, variant: k.variants[0]!, visitor: randomUUID(), at: new Date() }];
    await store(s, events);
    expect(await P.countWebsitePopups(s.org, s.inst)).toBe(0);
    await check(s, events, [], 'just arrived');
  });

  it('finds the newest pop-up events through their own index, not by reading all of them', async () => {
    const plan = await f.engage.withEngageTenant(f.A.organization.id, async (c) => {
      await c.query('SET LOCAL enable_seqscan = off');
      return (await c.query<{ 'QUERY PLAN': string }>(
        `EXPLAIN SELECT 1 FROM engage.website_events e WHERE e.organization_id = $1 AND e.installation_id = gen_random_uuid() AND e.name IN ${P.POPUP_EVENT_NAMES} AND e.received_at > now()`,
        [f.A.organization.id])).rows.map((r) => r['QUERY PLAN']).join('\n');
    });
    expect(plan).toMatch(/Index Cond: .*received_at/);
  });

  it('counts the other websites when one fails, and says so', async () => {
    const a = await site(1); const b = await site(1);
    for (const s of [a, b]) await store(s, [{ name: 'popup_click', campaign: s.campaigns[0]!.id, variant: null, visitor: null, at: new Date() }]);
    const real = P.popupCountDeps.countWebsite;
    P.popupCountDeps.countWebsite = async (org, inst, m) => { if (org === a.org) throw new Error('x'); return real(org, inst, m); };
    try {
      await expect(P.runPopupCounts({ onlyOrganizations: [a.org, b.org], settleMinutes: 0 })).rejects.toThrow(/1 website/);
    } finally { P.popupCountDeps.countWebsite = real; }
    expect((await f.admin.query(`SELECT clicks::int AS n FROM engage.website_popup_daily_stats WHERE organization_id = $1`, [b.org])).rows).toEqual([{ n: 1 }]);
  });

  it('forgets who saw a pop-up when the customer is erased, also on their other browser identity, and keeps the numbers', async () => {
    const s = await site(1);
    const k = s.campaigns[0]!;
    const [mine, before, stranger] = [randomUUID(), randomUUID(), randomUUID()];
    const at = new Date(Date.now() - DAY);
    await store(s, [mine, before, stranger].map((visitor) => ({ name: 'popup_impression', campaign: k.id, variant: k.variants[0]!, visitor, at })));
    const l = await lead(s, k, mine, new Date());
    const consent = randomUUID();
    await f.admin.query(`UPDATE engage.website_events SET client_consent_id = $2 WHERE organization_id = $1 AND visitor_id = ANY($3::uuid[])`, [s.org, consent, [mine, before]]);
    const c = await f.admin.connect();
    try {
      await c.query('BEGIN'); await c.query('SET LOCAL session_replication_role = replica'); // the link matters here, not the policy it was given under
      await c.query(`INSERT INTO engage.website_consent_links (organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version) VALUES ($1, $2, $3, $4, gen_random_uuid(), 1)`, [s.org, s.inst, consent, mine]);
      await c.query('COMMIT');
    } catch (err) { await c.query('ROLLBACK'); throw err; } finally { c.release(); }
    await P.countWebsitePopups(s.org, s.inst, 0);
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex'); process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    const { eraseCustomer } = await import('../../engage/customerData.js');
    const externalId = (await f.admin.query<{ x: string }>(`SELECT external_id AS x FROM engage.profiles WHERE id = $1`, [l.profile])).rows[0]!.x;
    await eraseCustomer(s.org, l.profile, externalId);
    expect((await f.admin.query(`SELECT visitor_id FROM engage.website_popup_viewers WHERE organization_id = $1`, [s.org])).rows).toEqual([{ visitor_id: stranger }]);
    expect((await S.getPopupCampaignStats(s.org, s.inst, k.id)).uniqueImpressions).toBe(3);
  });

  it('keeps the reach of a pop-up when the list of its viewers is 13 months old and goes', async () => {
    const s = await site(1);
    const k = s.campaigns[0]!;
    await store(s, [{ name: 'popup_impression', campaign: k.id, variant: k.variants[0]!, visitor: randomUUID(), at: new Date() }]);
    await P.countWebsitePopups(s.org, s.inst, 0);
    const left = async () => (await f.admin.query(`SELECT 1 FROM engage.website_popup_viewers WHERE organization_id = $1`, [s.org])).rowCount;
    await f.admin.query(`UPDATE engage.website_popup_viewers SET first_seen_at = now() - interval '400 days' WHERE organization_id = $1`, [s.org]);
    await P.countWebsitePopups(s.org, s.inst, 0);
    expect(await left()).toBe(1);
    await f.admin.query(`UPDATE engage.website_popup_viewers SET first_seen_at = now() - interval '402 days' WHERE organization_id = $1`, [s.org]);
    await P.countWebsitePopups(s.org, s.inst, 0);
    expect(await left()).toBe(0);
    expect((await S.getPopupCampaignStats(s.org, s.inst, k.id)).uniqueImpressions).toBe(1);
  });

  it('removes triggers handled a week ago and failed ones after 90 days, never one that waits, in pieces of any size', async () => {
    const { runEngageCleanup } = await import('../../engage/cleanup.js');
    const org = (await f.provisionTenant(`Grow ${randomUUID().slice(0, 8)}`)).organization.id;
    const rows: Array<[string, string, string | null, boolean]> = [
      ['done', '8 days', '8 days', false], ['done', '8 days', '6 days', true], ['pending', '300 days', null, true], ['failed', '80 days', '80 days', true],
      ['failed', '92 days', '91 days', false], ['done', '30 days', '30 days', false], ['done', '1 day', '1 day', true]];
    // Oldest first, as the ids of real rows are, and before the new rows of other tests: the cleanup stops at the first young piece.
    let id = -1_000_000_000 + Math.floor(Math.random() * 1000) * 1000;
    const first = String(id - 1);
    const age = (x: string) => Number(x.split(' ')[0]);
    const ids = new Map<string, boolean>();
    for (const [status, created, handled, stays] of [...rows].sort((a, b) => age(b[1]) - age(a[1]))) {
      const r = await f.admin.query<{ id: string }>(
        `INSERT INTO engage.trigger_outbox (organization_id, event_id, occurred_at, status, created_at, processed_at, id) VALUES ($1, gen_random_uuid(), now(), $2, now() - $3::interval, now() - $4::interval, $5) RETURNING id`,
        [org, status, created, handled, id++]);
      ids.set(r.rows[0]!.id, stays);
    }
    await runEngageCleanup({ piece: 2, after: first });
    const left = (await f.admin.query<{ id: string }>(`SELECT id FROM engage.trigger_outbox WHERE organization_id = $1 ORDER BY id`, [org])).rows.map((r) => r.id);
    expect(left).toEqual([...ids].filter(([, stays]) => stays).map(([id]) => id));
    await expect(f.engage.withEngageTenant(org, (c) => c.query('DELETE FROM engage.trigger_outbox'))).rejects.toThrow(/permission denied/);
  });

  it('removes keys of events too old to be accepted again, and no younger one', async () => {
    const { runEngageCleanup } = await import('../../engage/cleanup.js');
    const s = await site(0);
    for (const [id, days] of [['old', 411], ['old-2', 500], ['young', 409], ['new', 0]] as const) {
      await f.admin.query(`INSERT INTO engage.event_keys (organization_id, client_event_id, event_id, occurred_at, created_at) VALUES ($1, $2, gen_random_uuid(), now(), now() - make_interval(days => $3))`, [s.org, id, days]);
      await f.admin.query(`INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at, created_at) VALUES ($1, $2, $3, gen_random_uuid(), now(), now() - make_interval(days => $4))`, [s.org, s.inst, id, days]);
    }
    await runEngageCleanup({ piece: 1 });
    for (const t of ['event_keys', 'website_event_keys']) {
      expect((await f.admin.query(`SELECT client_event_id AS id FROM engage.${t} WHERE organization_id = $1 ORDER BY 1`, [s.org])).rows.map((r) => r.id), t).toEqual(['new', 'young']);
    }
  });

  it('drops a month of website events only when it is older than 13 months and its pop-up events are counted', async () => {
    const drop = async () => (await f.engage.withEngageScheduler((c) => c.query<{ part: string | null }>('SELECT engage.drop_old_website_events() AS part'))).rows[0]!.part;
    const s = await site(1);
    const k = s.campaigns[0]!;
    // The server only makes months it may still get events for, so an old one is made by hand: 16 and 14 months ago, both later than their events.
    const month = async (back: number): Promise<string> => {
      const r = (await f.admin.query<{ name: string; a: string; b: string }>(
        `SELECT 'website_events_' || to_char(m, 'YYYYMM') AS name, m::text || '+00' AS a, (m + interval '1 month')::text || '+00' AS b FROM (SELECT date_trunc('month', now() AT TIME ZONE 'UTC') - make_interval(months => $1) AS m) x`, [back])).rows[0]!;
      await f.admin.query(`CREATE TABLE IF NOT EXISTS engage.${r.name} PARTITION OF engage.website_events FOR VALUES FROM ('${r.a}') TO ('${r.b}')`);
      return r.name;
    };
    const old = await month(16);
    const at = new Date((await f.admin.query<{ at: Date }>(`SELECT (date_trunc('month', now() AT TIME ZONE 'UTC') - interval '16 months' + interval '3 days') AT TIME ZONE 'UTC' AS at`)).rows[0]!.at);
    await f.admin.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at, visitor_id)
       VALUES ($1, $2, gen_random_uuid(), 'x', 'popup_impression', 'analytics', 1, jsonb_build_object('campaignId', $3::text), $4, gen_random_uuid())`, [s.org, s.inst, k.id, at]);
    expect(await drop(), 'not counted yet').toBeNull();
    await P.countWebsitePopups(s.org, s.inst, 0);

    // Somebody reads the table: the website is not made to wait for the cleanup.
    const reader = await f.admin.connect();
    try {
      await reader.query('BEGIN'); await reader.query('SELECT 1 FROM engage.website_events LIMIT 1');
      const { runEngageCleanup } = await import('../../engage/cleanup.js');
      expect((await runEngageCleanup()).droppedMonth).toBeNull();
    } finally { await reader.query('ROLLBACK'); reader.release(); }

    // It gives up after two seconds when another test file uses the table, for example to delete its shops: then again.
    let dropped = await drop().catch(() => null);
    for (let i = 0; dropped !== old && i < 20; i++) { await new Promise((r) => setTimeout(r, 250)); dropped = await drop().catch(() => null); }
    expect(dropped).toBe(old);
    expect(await drop()).toBeNull(); // every month that is left may still get an event, or is younger
    const youngest = (await f.admin.query<{ n: string }>(`SELECT to_regclass('engage.website_events_' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMM'))::text AS n`)).rows[0]!.n;
    expect(youngest).toMatch(/website_events_\d{6}$/);
    expect((await S.getPopupCampaignStats(s.org, s.inst, k.id)).impressions).toBe(1);
  }, 60_000);
});
