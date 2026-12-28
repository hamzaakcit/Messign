/**
 * Measures the pace of website push campaigns on a throwaway LOCAL database with a stand-in for the push service
 * (docs/quality/push-pace.md, ADR-047).
 *
 *   createdb -h 127.0.0.1 messign_push_bench
 *   BENCH_ADMIN_URL=postgresql://me@127.0.0.1:5432/messign_push_bench npm run engage:push-bench -- --people 5000
 *   dropdb -h 127.0.0.1 messign_push_bench
 *
 *   --shops N        shops, each with one campaign to all its subscribers                (1)
 *   --people N       subscribers per shop                                                (1000)
 *   --history N      earlier campaigns per shop that every subscriber already got        (0)
 *   --provider-ms N  how long the push service takes to answer                           (0)
 *   --db-ms N        extra delay per database round trip, to stand in for a network      (0)
 *   --late           one more shop queues ONE notification a second after the start: how long until it leaves
 *   --runs N         stop after this many scheduled runs                                 (until nothing is left)
 *
 * The stand-in encrypts and signs every notification as for a real push service and then only waits: nothing leaves this
 * machine. It refuses any database that is not on this machine, and sets SEND_MODE=live in its own process only.
 */
import { randomBytes } from 'crypto';
import { monitorEventLoopDelay, performance } from 'perf_hooks';
import pg from 'pg';
import * as webpush from 'web-push';
import { stripAmbientProductionCredentials } from '../db/prodCredentialGuard.js';

stripAmbientProductionCredentials();
const argv = process.argv.slice(2);
const num = (name: string, fallback: number): number => {
  const i = argv.indexOf(`--${name}`);
  const v = i >= 0 ? Number(argv[i + 1]) : fallback;
  if (!Number.isFinite(v) || v < 0) { console.error(`--${name} needs a number`); process.exit(2); }
  return v;
};
const T = { shops: num('shops', 1), people: num('people', 1000), history: num('history', 0), providerMs: num('provider-ms', 0), dbMs: num('db-ms', 0) };
const RUNS = num('runs', 1e9);
const LATE = argv.includes('--late');

const adminUrl = process.env.BENCH_ADMIN_URL ?? '';
let host = '';
try { host = new URL(adminUrl).hostname; } catch { /* reported below */ }
if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host)) {
  console.error('BENCH_ADMIN_URL must be a throwaway database on this machine (127.0.0.1).');
  process.exit(2);
}

const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const PASSWORD = 'engage-bench-only';

/** Every statement of the server waits this much longer. */
function slowDatabase(): void {
  if (T.dbMs === 0) return;
  const proto = pg.Client.prototype as unknown as { query: (...a: unknown[]) => unknown };
  const real = proto.query;
  proto.query = function patched(this: unknown, ...args: unknown[]): unknown {
    if (typeof args[args.length - 1] === 'function') return real.apply(this, args);
    return sleep(T.dbMs).then(() => real.apply(this, args));
  };
}

async function main(): Promise<void> {
  Object.assign(process.env, {
    SEND_MODE: 'live', ENGAGE_MASTER_KEY: randomBytes(32).toString('hex'), ENGAGE_MASTER_KEY_ID: 'bench',
    ENGAGE_VAPID_SUBJECT: 'mailto:bench@example.com', ENGAGE_WEBSITE_PUBLIC_API_ORIGIN: 'https://api.example.com',
  });
  const { runMigrations } = await import('../migrations/runner.js');
  await runMigrations({ connectionString: adminUrl, log: () => undefined });
  const admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
  await admin.query(`ALTER ROLE messign_engage LOGIN PASSWORD '${PASSWORD}'`);
  const u = new URL(adminUrl);
  u.username = 'messign_engage'; u.password = PASSWORD;
  process.env.ENGAGE_DATABASE_URL = u.toString();

  const { provisionOrganization } = await import('../engage/bootstrap/provisionOrganization.js');
  const { closeEngagePool, withEngageTenant } = await import('../engage/db.js');
  const { pushDispatchDeps, runPushDispatch } = await import('../engage/website/pushDispatch.js');
  const { seedPushSite, seedPushSubscribers, seedPushCampaign } = await import('./pushAudienceSeed.js');

  const run = randomBytes(3).toString('hex');
  const shop = async (name: string, people: number) => {
    const client = await admin.connect();
    try {
      const t = await provisionOrganization(client, { name: `Push ${name}`, slug: `push-${name}-${run}`, adminEmail: `admin@push-${name}-${run}.example.com`, adminFullName: 'Bench Admin' });
      const site = await seedPushSite(admin, t.organization.id);
      await seedPushSubscribers(admin, site, people, name);
      return site;
    } finally { client.release(); }
  };
  const sites = [];
  for (let i = 0; i < T.shops; i++) sites.push(await shop(`s${i}`, T.people));
  const other = LATE ? await shop('late', 1) : null;
  for (const s of sites) {
    for (let h = 0; h < T.history; h++) {
      const old = await seedPushCampaign(admin, s);
      await admin.query(`UPDATE engage.website_push_sends SET status = 'accepted', accepted_at = now() - interval '8 days' WHERE campaign_id = $1`, [old]);
    }
    await seedPushCampaign(admin, s);
  }
  await admin.query('ANALYZE');
  slowDatabase();

  const sentAt = new Map<string, number>();
  let twice = 0;
  let inFlight = 0;
  let mostInFlight = 0;
  pushDispatchDeps.sendWebPush = (async (subscription: webpush.PushSubscription, payload: string, options: webpush.RequestOptions) => {
    webpush.generateRequestDetails(subscription, payload, options);
    mostInFlight = Math.max(mostInFlight, ++inFlight);
    if (T.providerMs > 0) await sleep(T.providerMs);
    inFlight--;
    const who = subscription.endpoint.split('/').pop()!;
    if (sentAt.has(who)) twice++;
    sentAt.set(who, performance.now());
    return { statusCode: 201, body: '', headers: {} };
  }) as typeof pushDispatchDeps.sendWebPush;

  // A stand-in for the rest of the server: a small read on the same pool every 20 ms while the job runs.
  const probe: number[] = [];
  let probing = true;
  const prober = (async () => {
    while (probing) {
      const p0 = performance.now();
      await withEngageTenant(sites[0]!.org, (c) => c.query('SELECT 1 FROM engage.tenant_settings'));
      probe.push(performance.now() - p0);
      await sleep(20);
    }
  })();
  const loop = monitorEventLoopDelay({ resolution: 5 });
  loop.enable();
  const cpu = process.cpuUsage();
  const t0 = performance.now();
  let lateAt = 0;
  const late = other ? sleep(1000).then(async () => { await seedPushCampaign(admin, other); lateAt = performance.now(); }) : null;

  // Scheduled runs back to back: the first one is what one minute gives, all together are the raw speed.
  const perRun: number[] = [];
  let lateRun: number | null = null;
  while (perRun.length < RUNS) {
    const before = sentAt.size;
    await runPushDispatch();
    perRun.push(sentAt.size - before);
    if (lateRun === null && sentAt.has('late-0')) lateRun = perRun.length;
    if (sentAt.size === before && (!late || lateRun !== null)) break;
  }
  const seconds = (performance.now() - t0) / 1000;
  await late;
  probing = false;
  await prober;
  loop.disable();
  const used = process.cpuUsage(cpu);
  const left = (await admin.query<{ status: string; error_code: string | null; n: number }>(
    `SELECT s.status, s.error_code, count(*)::int AS n FROM engage.website_push_sends s JOIN organizations o ON o.id = s.organization_id
      WHERE o.slug LIKE $1 AND (s.accepted_at IS NULL OR s.accepted_at > now() - interval '7 days') GROUP BY 1, 2`, [`push-%-${run}`])).rows;

  const pct = (list: number[], p: number): number => Math.round(([...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] ?? 0) * 10) / 10;
  const byShop: Record<string, number> = {};
  for (const k of sentAt.keys()) { const s = k.split('-')[0]!; byShop[s] = (byShop[s] ?? 0) + 1; }
  console.log(JSON.stringify({
    ...T, sent: sentAt.size, twice, seconds: Math.round(seconds * 10) / 10, perSecond: Math.round((sentAt.size / seconds) * 10) / 10,
    runs: perRun.length, firstRun: perRun[0], ...(T.shops > 1 ? { byShop } : {}), mostInFlight,
    ...(LATE ? { late: { run: lateRun, seconds: sentAt.has('late-0') ? Math.round((sentAt.get('late-0')! - lateAt) / 10) / 100 : null } } : {}),
    result: left, otherReadsMs: { p50: pct(probe, 0.5), p95: pct(probe, 0.95), max: pct(probe, 1) },
    eventLoopMs: { p99: Math.round(loop.percentile(99) / 1e5) / 10, max: Math.round(loop.max / 1e5) / 10 },
    cpuPercent: Math.round((used.user + used.system) / 1e4 / seconds), rssMb: Math.round(process.memoryUsage().rss / 1048576),
  }));
  await closeEngagePool();
  await admin.end();
}

main().catch((err: unknown) => { console.error(err); process.exit(1); });
