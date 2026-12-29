/**
 * Measures the engage server on the database that `npm run engage:load-fill` made (WP-32, docs/quality/performance-baseline-wp32.md).
 *
 *   LOAD_ADMIN_URL=postgresql://me@127.0.0.1:5432/messign_load npm run engage:load-bench -- --only api,screens
 *
 *   --only a,b        parts to run: api, screens, website, browsing, jobs, campaign, neighbours   (all, in this order), beside (only when named)
 *   --db-ms N         extra delay per database round trip, to stand in for a network    (0)
 *   --provider-ms N   how long the mock provider takes to answer                        (100)
 *   --users N         page views in flight at the same time (website)                   (20)
 *   --tick-s N        the longest a journey tick may take, in seconds                  (45)
 *   --tick-c N        how many customers a journey tick works on at once              (its own number)
 *   --beside-s N      the longest the part `beside` may take, in seconds               (120)
 *   --slow N          also print the N statements that took the most time in each part  (0)
 *   --out FILE        also write the rows as JSON
 *
 * The real engage router runs in a process of its own on 127.0.0.1 and is called over HTTP; the jobs run in that process too,
 * as they do in production. Website request limits are lifted in that process only, because the question is what the server
 * can carry. The parts change the data (new events, a campaign), so for numbers to compare, fill a new database first or
 * copy one: createdb -h 127.0.0.1 -T messign_load messign_load_2
 *
 * It refuses any database that is not on this machine, forces SEND_MODE=sandbox with the mock provider, and sends nothing to anyone.
 */
import { AsyncLocalStorage } from 'async_hooks';
import { fork, type ChildProcess } from 'child_process';
import { randomUUID } from 'crypto';
import { writeFileSync } from 'fs';
import type { AddressInfo } from 'net';
import { monitorEventLoopDelay, performance } from 'perf_hooks';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { allowEngageLogin, loadAdminUrl, loadPool, readState, useLoadDatabase, type LoadShop, type LoadState } from './engageLoadShared.js';

const argv = process.argv.slice(2);
const text = (name: string): string | undefined => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const num = (name: string, fallback: number): number => {
  const v = text(name) === undefined ? fallback : Number(text(name));
  if (!Number.isFinite(v) || v < 0) { console.error(`--${name} needs a number`); process.exit(2); }
  return v;
};
const O = { dbMs: num('db-ms', 0), providerMs: num('provider-ms', 100), users: num('users', 20), slow: num('slow', 0), tickMs: num('tick-s', 45) * 1000, tickC: num('tick-c', 0), besideMs: num('beside-s', 120) * 1000 };
const PARTS = ['api', 'screens', 'website', 'browsing', 'jobs', 'campaign', 'neighbours', 'beside'] as const;
type Part = (typeof PARTS)[number];
const only = (text('only')?.split(',') ?? PARTS.filter((p) => p !== 'beside')) as Part[];
if (only.some((p) => !PARTS.includes(p))) { console.error(`--only takes ${PARTS.join(', ')}`); process.exit(2); }

const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const round = (v: number): number => (v < 10 ? Math.round(v * 10) / 10 : Math.round(v));
const pct = (list: number[], p: number): number => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] ?? 0;
const adminUrl = loadAdminUrl();

// ---------------------------------------------------------------------------------------------------------------
// The server process
// ---------------------------------------------------------------------------------------------------------------

type Job =
  | { job: 'tick'; clock: string; budgetMs: number } | { job: 'dispatch'; budgetMs: number }
  | { job: 'enroll'; org: string; campaign: string } | { job: 'ops' } | { job: 'rollup' } | { job: 'retention' } | { job: 'statements' };

async function serve(): Promise<void> {
  const inRequest = new AsyncLocalStorage<{ n: number; ms: number }>();
  const statements = new Map<string, { n: number; ms: number; max: number }>();
  const proto = pg.Client.prototype as unknown as { query: (...a: unknown[]) => unknown };
  const real = proto.query;
  proto.query = function patched(this: unknown, ...args: unknown[]): unknown {
    if (typeof args[args.length - 1] === 'function') return real.apply(this, args);
    const sql = (typeof args[0] === 'string' ? args[0] : String((args[0] as { text?: string })?.text ?? '')).replace(/\s+/g, ' ').trim().slice(0, 110);
    const own = inRequest.getStore();
    const t0 = performance.now();
    return (async () => {
      if (O.dbMs > 0) await sleep(O.dbMs);
      try { return await (real.apply(this, args) as Promise<unknown>); } finally {
        const ms = performance.now() - t0;
        if (own) { own.n++; own.ms += ms; }
        const s = statements.get(sql) ?? { n: 0, ms: 0, max: 0 };
        s.n++; s.ms += ms; s.max = Math.max(s.max, ms);
        statements.set(sql, s);
      }
    })();
  };
  console.info = () => undefined; // one line per request would be measured too

  const express = (await import('express')).default;
  const { appJsonParser } = await import('../engage/jsonBodyParser.js');
  const { optionalJwt } = await import('../middleware/authMiddleware.js');
  const { engageRouter } = await import('../engage/routes.js');
  const { runJourneyTick } = await import('../engage/journeys/engine.js');
  const { runCampaignEnrollment } = await import('../engage/campaigns/enrollment.js');
  const M = await import('../engage/messaging/index.js');
  const { mockAdapter } = await import('../engage/messaging/mockAdapter.js');
  const { runOpsCheck } = await import('../engage/ops/monitor.js');
  const { runEventsRollup } = await import('../engage/website/eventsRollup.js');
  const { runVisitorRetention } = await import('../engage/website/visitorRetention.js');

  const sent = new Map<string, number>();
  M.registerAdapter({ ...mockAdapter, send: async (req, account) => {
    if (O.providerMs > 0) await sleep(O.providerMs);
    sent.set(req.idempotencyKey, Date.now());
    return mockAdapter.send(req, account);
  } });

  const app = express();
  app.set('trust proxy', true);
  app.use((_req, res, next) => {
    const own = { n: 0, ms: 0 };
    const head = res.writeHead.bind(res) as (...a: unknown[]) => typeof res;
    res.writeHead = ((...a: unknown[]) => { res.setHeader('x-load-db', `${own.n},${own.ms.toFixed(1)}`); return head(...a); }) as typeof res.writeHead;
    inRequest.run(own, next);
  });
  app.use(appJsonParser());
  app.use('/api', optionalJwt);
  app.use('/api/engage', engageRouter);

  const run = async (j: Job): Promise<unknown> => {
    if (j.job === 'tick') {
      const ahead = new Date(j.clock).getTime() - Date.now();
      return runJourneyTick({ now: () => new Date(Date.now() + ahead), budgetMs: j.budgetMs, ...(O.tickC ? { concurrency: O.tickC } : {}) });
    }
    if (j.job === 'dispatch') { const before = sent.size; const tally = await M.dispatchDueAcrossTenants({ budgetMs: j.budgetMs }); return { sent: sent.size - before, tally }; }
    if (j.job === 'enroll') return runCampaignEnrollment(j.org, j.campaign);
    if (j.job === 'ops') return runOpsCheck({ persist: false, heartbeat: false, send: (async () => { throw new Error('not in a benchmark'); }) as never, queueFailures: async () => ({}) });
    if (j.job === 'rollup') return runEventsRollup();
    if (j.job === 'retention') return runVisitorRetention();
    const out = [...statements].map(([sql, s]) => ({ sql, ...s })).sort((a, b) => b.ms - a.ms).slice(0, O.slow);
    statements.clear();
    return out;
  };
  process.on('message', (m: { id: number } & Job) => {
    const loop = monitorEventLoopDelay({ resolution: 10 }); loop.enable();
    const t0 = performance.now();
    inRequest.exit(() => run(m)).then(
      (result) => { loop.disable(); process.send!({ id: m.id, result, ms: performance.now() - t0, blockedMs: loop.max / 1e6, rssMb: process.memoryUsage().rss / 1048576 }); },
      (err: unknown) => process.send!({ id: m.id, error: String((err as Error)?.stack ?? err) }));
  });
  process.on('disconnect', () => process.exit(0));
  const server = app.listen(0, '127.0.0.1', () => process.send!({ port: (server.address() as AddressInfo).port }));
}

// ---------------------------------------------------------------------------------------------------------------
// The measuring process
// ---------------------------------------------------------------------------------------------------------------

interface Row { part: string; what: string; n: number; median: number; p95: number; statements?: number; note?: string }
interface Reply { status: number; json: Record<string, any>; ms: number; statements: number } // eslint-disable-line @typescript-eslint/no-explicit-any
interface Done { result: any; ms: number; blockedMs: number; rssMb: number } // eslint-disable-line @typescript-eslint/no-explicit-any

class Server {
  private next = 1;
  private waiting = new Map<number, { ok: (d: Done) => void; no: (e: Error) => void }>();
  private constructor(private child: ChildProcess, private base: string) {
    child.on('message', (m: Done & { id: number; error?: string }) => {
      const w = this.waiting.get(m.id); this.waiting.delete(m.id);
      if (m.error) w?.no(new Error(m.error)); else w?.ok(m);
    });
    child.on('exit', (code) => { for (const w of this.waiting.values()) w.no(new Error(`the server process ended (${code})`)); });
  }
  static async start(state: LoadState): Promise<Server> {
    const env: NodeJS.ProcessEnv = { ...process.env, LOAD_MASTER_KEY: state.masterKey, ENGAGE_IP_RATE_LIMIT: '1000000000', ENGAGE_USER_RATE_LIMIT: '1000000000' };
    for (const k of ['RESOLVE_PER_IP', 'OPTIONS_PER_IP', 'RESOLVE_PER_INSTALL_MIN', 'RESOLVE_PER_INSTALL_DAY', 'CONSENT_READ_PER_IP', 'CONSENT_READ_PER_INSTALL_MIN', 'CONSENT_WRITE_PER_IP', 'CONSENT_WRITE_PER_INSTALL_MIN',
      'EVENTS_PER_IP', 'EVENTS_PER_INSTALL_MIN', 'EVENTS_PER_INSTALL_DAY', 'POPUP_FETCH_PER_IP', 'POPUP_FETCH_PER_INSTALL_MIN', 'POPUP_LEAD_PER_IP', 'POPUP_LEAD_PER_INSTALL_MIN', 'POPUP_LEAD_PER_INSTALL_DAY']) env[`ENGAGE_WEBSITE_${k}`] = '1000000000';
    const child = fork(fileURLToPath(import.meta.url), ['--server', ...argv], { env });
    const port = await new Promise<number>((ok, no) => { child.once('message', (m: { port: number }) => ok(m.port)); child.once('exit', () => no(new Error('the server process did not start'))); });
    return new Server(child, `http://127.0.0.1:${port}/api/engage`);
  }
  run(j: Job): Promise<Done> {
    const id = this.next++;
    return new Promise((ok, no) => { this.waiting.set(id, { ok, no }); this.child.send({ id, ...j }); });
  }
  async call(method: string, path: string, headers: Record<string, string>, body?: unknown): Promise<Reply> {
    const t0 = performance.now();
    const r = await fetch(this.base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const raw = await r.text();
    const ms = performance.now() - t0;
    if (r.status >= 300) throw new Error(`${method} ${path.split('?')[0]} answered ${r.status}: ${raw.slice(0, 300)}`);
    return { status: r.status, json: raw ? JSON.parse(raw) as Reply['json'] : {}, ms, statements: Number(r.headers.get('x-load-db')?.split(',')[0] ?? 0) };
  }
  stop(): void { this.child.disconnect(); }
}

async function main(): Promise<void> {
  const admin = loadPool(adminUrl);
  const state = await readState(admin);
  await allowEngageLogin(admin);
  useLoadDatabase(adminUrl, state.masterKey);
  const { signAccess } = await import('../utils/jwt.js');
  const server = await Server.start(state);
  const [large, ...small] = state.shops as [LoadShop, ...LoadShop[]];
  const user = (s: LoadShop) => ({ authorization: `Bearer ${signAccess({ sub: s.authUserId, role: 'admin', organizationId: s.org })}` });
  const key = (s: LoadShop) => ({ 'x-api-key': s.apiKey });
  const site = (s: LoadShop) => ({ origin: s.origin, 'x-site-key': s.siteKey });
  const people = new Map<string, Array<{ id: string; external_id: string; email: string | null }>>();
  for (const s of state.shops) {
    people.set(s.org, (await admin.query(
      `SELECT p.id, p.external_id, (SELECT value_normalized FROM engage.identifiers i WHERE i.organization_id = p.organization_id AND i.profile_id = p.id AND i.type = 'email' AND i.is_active) AS email
         FROM engage.profiles p WHERE organization_id = $1 AND external_id LIKE 'syn-%' ORDER BY md5(p.id::text) LIMIT 4000`, [s.org])).rows);
  }
  const someone = (s: LoadShop, i: number) => { const l = people.get(s.org)!; return l[i % l.length]!; };

  const rows: Row[] = [];
  let part: Part = 'api';
  const add = (what: string, list: Array<Pick<Reply, 'ms' | 'statements'>>, note?: string): void => {
    const ms = list.map((x) => x.ms);
    const row: Row = { part, what, n: list.length, median: round(pct(ms, 0.5)), p95: round(pct(ms, 0.95)), statements: Math.round(pct(list.map((x) => x.statements), 0.5)), ...(note ? { note } : {}) };
    rows.push(row);
    console.log(`${part.padEnd(11)} ${what.padEnd(52)} n ${String(row.n).padStart(5)}  median ${String(row.median).padStart(7)} ms  p95 ${String(row.p95).padStart(7)} ms  ${String(row.statements).padStart(5)} statements  ${note ?? ''}`);
  };
  const job = (what: string, d: Done, note: string): void => {
    rows.push({ part, what, n: 1, median: round(d.ms), p95: round(d.ms), note });
    console.log(`${part.padEnd(11)} ${what.padEnd(52)} ${(d.ms / 1000).toFixed(1)} s  ${note}  (longest pause ${Math.round(d.blockedMs)} ms, ${Math.round(d.rssMb)} MB)`);
  };
  /** Up to `n` calls one after another, and no more than `seconds`. The first is a warm-up and not counted. */
  const repeat = async (n: number, seconds: number, fn: (i: number) => Promise<Reply>): Promise<Reply[]> => {
    const out: Reply[] = []; const stop = Date.now() + seconds * 1000;
    await fn(0);
    for (let i = 1; i <= n && (Date.now() < stop || out.length < 3); i++) out.push(await fn(i));
    return out;
  };

  const run = randomUUID().slice(0, 8);
  let seq = 0;
  const event = (s: LoadShop, name = 'product_viewed') => {
    const i = ++seq;
    return { client_event_id: `bench-${run}-${i}`, external_id: someone(s, i * 7).external_id, name, occurred_at: new Date().toISOString(),
      properties: name === 'cart_updated' ? { cart_id: `c-${i}`, items: [{ product_id: 'book-00001', quantity: 1 }], total: 90 } : { product_id: `book-${i % 5000}`, price: 45, currency: 'TRY' } };
  };
  const track = (s: LoadShop, n: number, name?: string) => server.call('POST', '/v1/events:track', key(s), { events: Array.from({ length: n }, () => event(s, name)) });
  const upsert = (s: LoadShop, externalId: string) => server.call('POST', '/v1/profiles:upsert', key(s), {
    external_id: externalId, identifiers: { email: `${externalId}@example.com` }, attributes: { first_name: 'Deniz', city: 'Ankara', last_seen: new Date().toISOString() },
    consents: [{ channel: 'email', status: 'granted', source: 'web', evidence: { ref: 'bench' } }],
  });
  const websiteEvents = (s: LoadShop, i: number) => server.call('POST', '/website/v1/events', { ...site(s), 'x-forwarded-for': `203.0.113.${i % 250}` }, {
    clientConsentId: s.visitors[i % s.visitors.length]!.consentId, policyVersion: s.policyVersion, visitorToken: s.visitors[i % s.visitors.length]!.token,
    events: [{ clientEventId: randomUUID(), name: 'page_view', category: 'analytics', properties: { url: `/kitap/${i}` }, occurredAt: new Date().toISOString() }] });
  const resolve = (s: LoadShop) => server.call('POST', '/website/v1/resolve', site(s), {});
  const policy = (s: LoadShop) => server.call('GET', '/website/v1/consent/policy', site(s));
  const popups = (s: LoadShop, i: number) => server.call('POST', '/website/v1/popup-campaigns', site(s), { url: `${s.origin}/kitap/${i}`, visitorToken: s.visitors[i % s.visitors.length]!.token });
  const answer = (s: LoadShop, i: number) => server.call('POST', `/website/v1/popup-campaigns/${s.popup}/leads`, site(s), {
    visitorToken: s.visitors[s.visitors.length - 1 - (i % s.visitors.length)]!.token, versionId: s.popupVersion, fields: { email: `lead-${run}-${++seq}@example.com`, first_name: 'Ada' } });

  const choose = (s: LoadShop) => server.call('POST', '/website/v1/consent', site(s), {
    requestId: randomUUID(), clientConsentId: randomUUID(), policyVersion: s.policyVersion, choices: ['essential', 'analytics'].map((category) => ({ category, decision: 'granted' })) });

  /** Page views, `users` at a time, for `seconds`: what a browser asks for on each page of a shop. */
  const pageViews = async (s: LoadShop, users: number, seconds: number): Promise<Array<{ ms: number; statements: number }>> => {
    const views: Array<{ ms: number; statements: number }> = []; const stop = Date.now() + seconds * 1000; let i = Math.floor(Math.random() * 1000);
    await Promise.all(Array.from({ length: users }, async () => {
      while (Date.now() < stop) {
        const n = ++i; const t0 = performance.now();
        const first = await resolve(s);
        const rest = await Promise.all([policy(s), popups(s, n), websiteEvents(s, n)]);
        views.push({ ms: performance.now() - t0, statements: first.statements + rest.reduce((a, r) => a + r.statements, 0) });
      }
    }));
    return views;
  };
  /** The journey clock: the moment the data was made for, plus this many minutes. */
  const clock = (minutes: number): string => new Date(new Date(state.filledAt).getTime() + minutes * 60_000).toISOString();

  /** Events of an earlier part that no tick has handled yet would be counted in the next one. */
  const settle = () => admin.query(`UPDATE engage.trigger_outbox SET status = 'done', processed_at = now() WHERE status = 'pending'`);

  /** A campaign of the large shop to everybody with consent, enrolled to the end. */
  const startCampaign = async (): Promise<{ id: string; enrolled: number }> => {
    const before = Number((await admin.query('SELECT count(*) AS n FROM engage.enrollments WHERE organization_id = $1', [large.org])).rows[0].n);
    const t0 = performance.now();
    const c = await server.call('POST', '/campaigns', user(large), { name: `Bench ${run}`, templateId: large.template, segmentId: large.segmentAll, holdoutPercent: 10, idempotencyKey: `bench-${run}-campaign` });
    const answered = c.ms;
    await server.run({ job: 'enroll', org: large.org, campaign: String(c.json.campaign.id) }); // what the journey tick does by itself
    const took = (performance.now() - t0) / 1000;
    const enrolled = Number((await admin.query('SELECT count(*) AS n FROM engage.enrollments WHERE organization_id = $1', [large.org])).rows[0].n) - before;
    add('start a campaign for everyone', [c], `${enrolled} customers enrolled after ${took.toFixed(1)} s (${Math.round(enrolled / took)} a second); the button's request took ${(answered / 1000).toFixed(1)} s`);
    return { id: String(c.json.campaign.id), enrolled };
  };
  const checkCampaign = async (id: string): Promise<{ messages: number; customers: number; without_consent: number }> => {
    const check = (await admin.query(
      `SELECT count(*)::int AS messages, count(DISTINCT m.profile_id)::int AS customers,
              count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM engage.consent_state s WHERE s.organization_id = m.organization_id AND s.profile_id = m.profile_id AND s.channel = 'email' AND s.status = 'granted'))::int AS without_consent
         FROM engage.messages m JOIN engage.enrollment_steps s ON s.organization_id = m.organization_id AND s.message_id = m.id JOIN engage.enrollments e ON e.organization_id = s.organization_id AND e.id = s.enrollment_id
        WHERE m.organization_id = $1 AND e.journey_id = (SELECT journey_id FROM engage.campaigns WHERE id = $2)`, [large.org, id])).rows[0];
    console.log(`campaign    check: ${JSON.stringify(check)}`);
    return check;
  };

  const parts: Record<Part, () => Promise<void>> = {
    async api() {
      add('one event', await repeat(300, 10, () => track(large, 1)));
      const batches = await repeat(20, 20, () => track(large, 500));
      add('500 events in one request', batches, `${Math.round(500 / (pct(batches.map((b) => b.ms), 0.5) / 1000))} events a second`);
      add('customer update', await repeat(300, 10, (i) => upsert(large, someone(large, i).external_id)));
      add('new customer', await repeat(300, 10, (i) => upsert(large, `new-${run}-${i}`)));
      const t0 = performance.now(); let n = 0;
      await Promise.all(Array.from({ length: 8 }, async () => { while (performance.now() - t0 < 8000) { await track(large, 1); n++; } }));
      const perSecond = Math.round(n / ((performance.now() - t0) / 1000));
      rows.push({ part, what: 'one event, 8 callers at a time', n, median: 0, p95: 0, note: `${perSecond} events a second` });
      console.log(`api         one event, 8 callers at a time: ${perSecond} events a second`);
    },
    async screens() {
      const u = user(large); const get = (path: string) => () => server.call('GET', path, u);
      const first = await server.call('GET', '/profiles?limit=50', u);
      const list: Array<[string, () => Promise<Reply>]> = [
        ['customers: first page', get('/profiles?limit=50')],
        ['customers: second page', get(`/profiles?limit=50&cursor=${encodeURIComponent(first.json.nextCursor)}`)],
        ['customers: search an email address', get(`/profiles?limit=50&q=${encodeURIComponent(people.get(large.org)!.find((p) => p.email)!.email!)}`)],
        ['customers: search a customer number', get('/profiles?limit=50&q=syn-bookstore-00500')],
        ['customers: one customer', get(`/profiles/${someone(large, 3).id}`)],
        ['customers: one customer\'s history', get(`/profiles/${someone(large, 3).id}/trail`)],
        ['segments: list', get('/segments')],
        ['segments: count, everyone with consent', get(`/segments/${large.segmentAll}/versions/1/count`)],
        ['segments: count, recent buyers', get(`/segments/${large.segmentOrders}/versions/1/count`)],
        ['campaigns: list', get('/campaigns')],
        ['campaigns: preview, everyone', () => server.call('POST', '/campaigns/preview', u, { templateId: large.template, segmentId: large.segmentAll })],
        ['journeys: list', get('/journeys')],
        ['journeys: results', get(`/journeys/${large.cartJourney}/analytics?windowHours=168`)],
        ['settings: needs attention', get('/settings/attention')],
        ['settings: delivery health', get('/settings/delivery-health')],
        ['pop-ups: list', get(`/website/installations/${large.installation}/popup-campaigns`)],
        ['pop-ups: results', get(`/website/installations/${large.installation}/popup-campaigns/${large.popup}/stats`)],
        ['pop-ups: results over time', get(`/website/installations/${large.installation}/popup-campaigns/${large.popup}/stats/timeseries`)],
        ['pop-ups: summary', get(`/website/installations/${large.installation}/popup-campaigns/analytics-summary`)],
        ['pop-ups: form answers', get(`/website/installations/${large.installation}/popup-campaigns/${large.popup}/leads`)],
        ['website: visitors', get('/website/visitors')],
        ['website: event numbers', get(`/website/installations/${large.installation}/events/stats`)],
      ];
      for (const [what, fn] of list) add(what, await repeat(20, 5, fn));
    },
    async website() {
      add('site check (resolve)', await repeat(200, 5, () => resolve(large)));
      add('cookie policy', await repeat(200, 5, () => policy(large)));
      add('pop-up fetch', await repeat(200, 5, (i) => popups(large, i)));
      add('one website event', await repeat(200, 5, (i) => websiteEvents(large, i)));
      add('form answer', await repeat(200, 5, (i) => answer(large, i)));
      for (const users of [1, O.users]) {
        const t0 = performance.now();
        const choices: Reply[] = []; const stop = Date.now() + 10_000;
        const [v] = await Promise.all([pageViews(large, users, 10), (async () => { while (Date.now() < stop) { choices.push(await choose(large)); await sleep(50); } })()]);
        add(`cookie choice beside ${users} page views at a time`, choices);
        add(`page view, ${users} at a time`, v, `${Math.round(v.length / ((performance.now() - t0) / 60_000))} page views a minute`);
      }
    },
    async browsing() {
      await settle();
      for (let i = 0; i < 6; i++) await track(large, 500, 'product_viewed');
      // Two days back: nobody's wait is over then, so the time below is the events' alone.
      const t = await server.run({ job: 'tick', clock: clock(-2 * 24 * 60), budgetMs: O.tickMs });
      job('journey tick: 3,000 products looked at', t, `${t.result.triggers} events handled: ${Math.round(t.result.triggers / (t.ms / 1000))} a second; ${t.result.runs} customers moved on; ${t.result.errors} errors`);
    },
    async jobs() {
      await settle();
      for (let i = 0; i < 10; i++) await track(large, 500, 'cart_updated');
      const events = await server.run({ job: 'tick', clock: clock(0), budgetMs: O.tickMs });
      job('journey tick: 5,000 new cart events', events, `${events.result.triggers} events handled, ${events.result.enrolled} enrolled, ${events.result.runs} customers moved on: together ${Math.round((events.result.triggers + events.result.runs) / (events.ms / 1000))} a second; ${events.result.errors} errors`);
      await settle(); // events left over would share the next tick, and its number would be about both
      const t = await server.run({ job: 'tick', clock: clock(150), budgetMs: Math.min(30_000, O.tickMs) });
      job('journey tick: customers whose wait is over', t, `${t.result.runs} customers moved on: ${Math.round(t.result.runs / (t.ms / 1000))} a second; ${t.result.errors} errors`);
      const o = await server.run({ job: 'ops' });
      job('ops check, all shops', o, `${o.result.tenants} shops`);
      const r = await server.run({ job: 'rollup' });
      job('website numbers, hourly job', r, JSON.stringify(r.result));
      const v = await server.run({ job: 'retention' });
      job('visitor clean-up', v, JSON.stringify(v.result));
    },
    async campaign() {
      await settle();
      const { id } = await startCampaign();
      const t = await server.run({ job: 'tick', clock: new Date().toISOString(), budgetMs: 20_000 });
      job('journey tick, 20 s of the campaign', t, `${t.result.runs} customers handled: ${Math.round(t.result.runs / (t.ms / 1000))} a second; ${t.result.errors} errors`);
      const d = await server.run({ job: 'dispatch', budgetMs: 20_000 });
      job(`dispatcher, 20 s, provider answers in ${O.providerMs} ms`, d, `${d.result.sent} handed to the mock provider: ${(d.result.sent / (d.ms / 1000)).toFixed(1)} a second ${JSON.stringify(d.result.tally)}`);
      const check = await checkCampaign(id);
      add('campaign results screen', await repeat(10, 5, () => server.call('GET', `/campaigns/${id}`, user(large))));
      if (check.messages !== check.customers || check.without_consent > 0) throw new Error('A customer got the campaign twice or without consent');
    },
    async neighbours() {
      await settle();
      const s = small[1]!;
      const probe = async (seconds: number) => {
        const stop = Date.now() + seconds * 1000; const got: Record<string, Reply[]> = {};
        for (let i = 0; Date.now() < stop; i++) {
          for (const [what, fn] of [['customers: first page', () => server.call('GET', '/profiles?limit=50', user(s))], ['one event', () => track(s, 1)], ['pop-up fetch', () => popups(s, i)]] as const) (got[what] ??= []).push(await fn());
        }
        return got;
      };
      const quiet = await probe(5);
      for (const [what, l] of Object.entries(quiet)) add(`small shop alone, ${what}`, l);
      const loads: Array<[string, () => Promise<unknown>]> = [
        ['large shop sends events, 4 × 500 at a time', async () => { const stop = Date.now() + 10_000; await Promise.all(Array.from({ length: 4 }, async () => { while (Date.now() < stop) await track(large, 500); })); }],
        [`large shop's website, ${O.users} page views at a time`, () => pageViews(large, O.users, 10)],
        ['large shop: journeys and sending', () => Promise.all([server.run({ job: 'tick', clock: clock(180), budgetMs: 10_000 }), server.run({ job: 'dispatch', budgetMs: 10_000 })])],
        ['large shop: 4 people count segments', async () => { const stop = Date.now() + 10_000; await Promise.all(Array.from({ length: 4 }, async () => { while (Date.now() < stop) await server.call('GET', `/segments/${large.segmentOrders}/versions/1/count`, user(large)); })); }],
      ];
      for (const [name, load] of loads) {
        const [got] = await Promise.all([probe(10), load()]);
        for (const [what, l] of Object.entries(got)) add(`${name}: small shop, ${what}`, l);
      }
    },
    /**
     * A small shop beside the large shop's campaign to everybody (WP-45), as in production: the tick and the dispatcher start at
     * every full minute. Meanwhile, every two seconds, the hour of one of the small shop's customers is over and another one
     * changes a cart; measured is how long each waits for its turn. Ends with the campaign, or after --beside-s.
     */
    async beside() {
      await settle();
      const s = small[1]!;
      const ahead = clock(150); // the waits of the probes are over by then
      // Nobody else's turn comes meanwhile: the tick's whole time goes to the campaign and the probes.
      const probes = (await admin.query<{ id: string }>(
        `SELECT e.id FROM engage.enrollments e JOIN engage.enrollment_steps t ON t.organization_id = e.organization_id AND t.enrollment_id = e.id AND t.status = 'started'
          WHERE e.organization_id = $1 AND e.status = 'active' AND t.wake_at <= $2 ORDER BY t.wake_at`, [s.org, ahead])).rows.map((x) => x.id);
      await admin.query(`UPDATE engage.enrollments SET next_run_at = '2100-01-01' WHERE status = 'active'`);
      await admin.query('VACUUM ANALYZE engage.enrollments');
      const newcomers = (await admin.query<{ external_id: string }>(
        `SELECT p.external_id FROM engage.profiles p WHERE p.organization_id = $1 AND NOT EXISTS (SELECT 1 FROM engage.enrollments e WHERE e.profile_id = p.id) ORDER BY p.id LIMIT 1000`, [s.org])).rows.map((x) => x.external_id);
      const { id, enrolled } = await startCampaign();
      const left = async (): Promise<number> => Number((await admin.query(
        `SELECT count(*) AS n FROM engage.enrollments WHERE organization_id = $1 AND status = 'active' AND journey_id = (SELECT journey_id FROM engage.campaigns WHERE id = $2)`, [large.org, id])).rows[0].n);

      const t0 = Date.now(); const working: Array<[number, number]> = []; const ticks: Done[] = []; let sent = 0;
      let over = false;
      const everyMinute = async (fn: () => Promise<void>): Promise<void> => {
        for (let next = t0; !over && next < t0 + O.besideMs; next += 60_000) { while (!over && Date.now() < next) await sleep(100); if (!over) await fn(); }
      };
      const jobs = Promise.all([
        everyMinute(async () => {
          const from = Date.now(); ticks.push(await server.run({ job: 'tick', clock: new Date(Date.now() + 150 * 60_000).toISOString(), budgetMs: O.tickMs })); working.push([from, Date.now()]);
          if (await left() === 0) over = true;
        }),
        everyMinute(async () => { sent += (await server.run({ job: 'dispatch', budgetMs: 50_000 })).result.sent as number; }),
      ]).then(() => { over = true; });

      const due = new Map<string, number>(); const carts = new Map<string, number>(); const calls: Record<string, Reply[]> = {};
      const probing = (async () => {
        for (let i = 0; !over; i++) {
          await sleep(1000);
          const probe = probes[i]; const cart = newcomers[i];
          if (probe) { due.set(probe, Date.now()); await admin.query(`UPDATE engage.enrollments SET next_run_at = now() WHERE id = $1`, [probe]); }
          await sleep(1000);
          if (cart) {
            carts.set(cart, Date.now());
            await server.call('POST', '/v1/events:track', key(s), { events: [{ client_event_id: `beside-${run}-${i}`, external_id: cart, name: 'cart_updated', occurred_at: new Date().toISOString(), properties: { cart_id: `b-${i}`, items: [{ product_id: 'book-00001', quantity: 1 }], total: 90 } }] });
          }
        }
      })();
      const calling = (async () => {
        for (let i = 0; !over; i++) {
          for (const [what, fn] of [['customers: first page', () => server.call('GET', '/profiles?limit=50', user(s))], ['one event', () => track(s, 1)], ['pop-up fetch', () => popups(s, i)]] as const) (calls[what] ??= []).push(await fn());
          await sleep(100);
        }
      })();
      await Promise.all([jobs, probing, calling]);

      const handled = enrolled - await left();
      const work = working.reduce((a, [from, to]) => a + to - from, 0) / 1000;
      const lastAt = Number((await admin.query(`SELECT extract(epoch FROM max(updated_at)) * 1000 AS t FROM engage.enrollments WHERE organization_id = $1 AND status <> 'active' AND journey_id = (SELECT journey_id FROM engage.campaigns WHERE id = $2)`, [large.org, id])).rows[0].t);
      const perSecond = handled / work;
      const took = handled === enrolled ? `all through after ${((lastAt - t0) / 60_000).toFixed(1)} minutes` : `all ${enrolled} would need ${(enrolled / (perSecond * O.tickMs / 1000)).toFixed(0)} minutes at this pace`;
      const note = `${handled} of ${enrolled} customers in ${work.toFixed(0)} s of ticks: ${perSecond.toFixed(1)} a second; ${took}; ${ticks.reduce((a, t) => a + Number(t.result.errors), 0)} errors; ${sent} sent meanwhile; longest pause ${Math.round(Math.max(...ticks.map((t) => t.blockedMs)))} ms`;
      rows.push({ part, what: 'campaign through the tick', n: handled, median: 0, p95: 0, note });
      console.log(`${part.padEnd(11)} ${note}`);
      const waits = async (what: string, asked: Map<string, number>, text: string): Promise<void> => {
        const got = new Map((await admin.query<{ k: string; t: number }>(text, [s.org, [...asked.keys()]])).rows.map((x) => [x.k, Number(x.t)]));
        for (const [which, list] of [['asked while a tick worked', [...asked].filter(([, t]) => working.some(([from, to]) => t >= from && t < to - 5000))], ['all, the pauses between ticks included', [...asked]]] as const) {
          const ms = list.filter(([k]) => got.has(k)).map(([k, t]) => ({ ms: got.get(k)! - t, statements: 0 }));
          if (list.length) add(`${what}: ${which}`, ms, `${list.length - ms.length} still waiting at the end; longest ${round(Math.max(0, ...ms.map((x) => x.ms)))} ms`);
        }
      };
      await waits('small shop, reminder due', due, `SELECT id::text AS k, extract(epoch FROM updated_at) * 1000 AS t FROM engage.enrollments WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND (status <> 'active' OR next_run_at > now())`);
      await waits('small shop, cart to journey', carts, `SELECT p.external_id AS k, extract(epoch FROM e.created_at) * 1000 AS t FROM engage.enrollments e JOIN engage.profiles p ON p.id = e.profile_id WHERE e.organization_id = $1 AND p.external_id = ANY($2::text[])`);
      for (const [what, l] of Object.entries(calls)) add(`small shop meanwhile, ${what}`, l);
      const check = await checkCampaign(id);
      if (check.messages !== check.customers || check.without_consent > 0) throw new Error('A customer got the campaign twice or without consent');
    },
  };

  try {
    for (const p of only) {
      part = p;
      await parts[p]();
      if (O.slow > 0) for (const s of (await server.run({ job: 'statements' })).result as Array<{ sql: string; n: number; ms: number; max: number }>) console.log(`    ${String(Math.round(s.ms)).padStart(7)} ms total ${String(s.n).padStart(7)} × ${(s.ms / s.n).toFixed(2).padStart(8)} ms (max ${Math.round(s.max)})  ${s.sql}`);
    }
  } finally {
    const out = text('out');
    if (out) writeFileSync(out, `${JSON.stringify({ at: new Date().toISOString(), ...O, rows }, null, 1)}\n`);
    server.stop();
    await admin.end();
  }
}

if (argv.includes('--server')) {
  useLoadDatabase(adminUrl, process.env.LOAD_MASTER_KEY ?? '');
  serve().catch((err: unknown) => { console.error(err); process.exit(1); });
} else {
  main().then(() => process.exit(0), (err: unknown) => { console.error(err); process.exit(1); });
}
