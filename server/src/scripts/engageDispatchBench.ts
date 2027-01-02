/**
 * Measures the dispatcher on a throwaway LOCAL database with the mock provider (WP-42, docs/quality/sending-pace-wp42.md).
 *
 *   createdb -h 127.0.0.1 messign_bench
 *   BENCH_ADMIN_URL=postgresql://me@127.0.0.1:5432/messign_bench npm run engage:dispatch-bench -- --tenants 3 --messages 2000
 *   dropdb -h 127.0.0.1 messign_bench
 *
 *   --tenants N        shops, each with its own mock email account                         (1)
 *   --messages N       waiting marketing messages per shop                                 (1000)
 *   --history N        messages each shop already sent this month (what the budget counts) (0)
 *   --provider-ms N    how long the provider takes to answer                               (0)
 *   --db-ms N          extra delay per database round trip, to stand in for a network      (0)
 *   --max-per-second N the accounts' own limit (config max_per_second)                     (the provider's default)
 *   --reminder         afterwards one more shop, and the first one, each queue ONE cart reminder: how long until it leaves
 *   --off-shop         one more shop with 250 waiting messages whose sending is switched off, queued before the others
 *   --seconds N        stop measuring after this long                                      (60)
 *
 * It refuses any database that is not on this machine, creates invented shops with @example.com customers, forces
 * SEND_MODE=sandbox in its own process, and sends nothing to anyone.
 */
import { AsyncLocalStorage } from 'async_hooks';
import { randomBytes } from 'crypto';
import { performance } from 'perf_hooks';
import pg from 'pg';
import { stripAmbientProductionCredentials } from '../db/prodCredentialGuard.js';

stripAmbientProductionCredentials();
const argv = process.argv.slice(2);
const num = (name: string, fallback: number): number => {
  const i = argv.indexOf(`--${name}`);
  const v = i >= 0 ? Number(argv[i + 1]) : fallback;
  if (!Number.isFinite(v) || v < 0) { console.error(`--${name} needs a number`); process.exit(2); }
  return v;
};
const T = { tenants: num('tenants', 1), messages: num('messages', 1000), history: num('history', 0), providerMs: num('provider-ms', 0), dbMs: num('db-ms', 0), perSecond: num('max-per-second', 0), seconds: num('seconds', 60) };
const REMINDER = argv.includes('--reminder');
const OFF_SHOP = argv.includes('--off-shop');

const adminUrl = process.env.BENCH_ADMIN_URL ?? '';
let host = '';
try { host = new URL(adminUrl).hostname; } catch { /* reported below */ }
if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host)) {
  console.error('BENCH_ADMIN_URL must be a throwaway database on this machine (127.0.0.1).');
  process.exit(2);
}

const sleep = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const PASSWORD = 'engage-bench-only';

/** Time per kind of statement, measured where the server waits for it. */
const spent = new Map<string, { ms: number; n: number }>();
const KINDS: Array<[RegExp, string]> = [
  [/^(BEGIN|COMMIT|ROLLBACK)|set_config/, 'transaction begin/commit/tenant'],
  [/pg_advisory/, 'gate: wait for the lock'],
  [/sum\(cost_estimate_minor\)|spend_/, 'gate: budget'],
  [/INTO engage\.send_decisions/, 'gate: write the decision'],
  [/SET gate_allowed_at/, 'gate: reserve the cost'],
  [/claim_message/, 'claim'],
  [/reserve_send_slot/, 'account pace'],
  [/message_events/, 'record the result'],
  [/SET provider_message_id/, 'record the result'],
  [/due_message|status = 'queued'/, 'find work'],
  [/secret_ciphertext/, 'load the account'],
];
/** True inside the stand-in for the rest of the server: its statements are not the dispatcher's. */
const outside = new AsyncLocalStorage<boolean>();
function instrument(): void {
  const proto = pg.Client.prototype as unknown as { query: (...a: unknown[]) => unknown };
  const real = proto.query;
  proto.query = function patched(this: unknown, ...args: unknown[]): unknown {
    if (typeof args[args.length - 1] === 'function') return real.apply(this, args);
    const text = typeof args[0] === 'string' ? args[0] : String((args[0] as { text?: string })?.text ?? '');
    if (outside.getStore()) return real.apply(this, args);
    const kind = KINDS.find(([re]) => re.test(text))?.[1] ?? 'gate: other rules';
    const t0 = performance.now();
    const run = async (): Promise<unknown> => {
      if (T.dbMs > 0) await sleep(T.dbMs);
      try { return await (real.apply(this, args) as Promise<unknown>); } finally {
        const s = spent.get(kind) ?? { ms: 0, n: 0 };
        s.ms += performance.now() - t0; s.n++;
        spent.set(kind, s);
      }
    };
    return run();
  };
}

async function main(): Promise<void> {
  process.env.SEND_MODE = 'sandbox';
  process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
  process.env.ENGAGE_MASTER_KEY_ID = 'bench';
  const { runMigrations } = await import('../migrations/runner.js');
  await runMigrations({ connectionString: adminUrl, log: () => undefined });
  const admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
  await admin.query(`ALTER ROLE messign_engage LOGIN PASSWORD '${PASSWORD}'`);
  const u = new URL(adminUrl);
  u.username = 'messign_engage'; u.password = PASSWORD;
  process.env.ENGAGE_DATABASE_URL = u.toString();

  const { provisionOrganization } = await import('../engage/bootstrap/provisionOrganization.js');
  const { createAccount } = await import('../engage/credentials.js');
  const { closeEngagePool, withEngageTenant } = await import('../engage/db.js');
  const M = await import('../engage/messaging/index.js');
  const { mockAdapter } = await import('../engage/messaging/mockAdapter.js');

  const sentAt = new Map<string, number>();
  const sends: string[] = [];
  M.registerAdapter({
    ...mockAdapter,
    send: async (req, account) => {
      if (T.providerMs > 0) await sleep(T.providerMs);
      sends.push(req.idempotencyKey);
      sentAt.set(req.idempotencyKey, performance.now());
      return mockAdapter.send(req, account);
    },
  });

  const run = randomBytes(3).toString('hex');
  const UNSUB = 'https://example.com/u/bench';
  const content = JSON.stringify({ subject: 'Hello', html: `<p>${'Lorem ipsum dolor. '.repeat(200)}</p><a href="${UNSUB}">unsubscribe</a>`, unsubscribe_url: UNSUB, unsubscribe_one_click_url: 'https://api.example.com/api/engage/unsubscribe/t' });
  const hasPriority = (await admin.query(`SELECT 1 FROM information_schema.columns WHERE table_schema = 'engage' AND table_name = 'messages' AND column_name = 'send_priority'`)).rowCount! > 0;

  const shop = async (name: string, messages: number, history: number): Promise<{ org: string; account: string }> => {
    const client = await admin.connect();
    let org: string; let userId: string;
    try {
      const t = await provisionOrganization(client, { name: `Bench ${name}`, slug: `bench-${name}-${run}`, adminEmail: `admin@bench-${name}-${run}.example.com`, adminFullName: 'Bench Admin' });
      org = t.organization.id; userId = t.admin.userId;
    } finally { client.release(); }
    const account = (await createAccount(org, userId, { channel: 'email', provider: 'mock', mode: 'test', label: 'bench', config: T.perSecond > 0 ? { max_per_second: T.perSecond } : {}, secrets: { webhook_secret: 'bench' } })).id;
    await withEngageTenant(org, (c) => c.query(`UPDATE engage.tenant_settings SET send_enabled = true, frequency_cap_max = 1000, quiet_hours_start = NULL, quiet_hours_end = NULL WHERE organization_id = $1`, [org]));
    for (const category of ['marketing', 'transactional'] as const) await M.addRateCard(org, { channel: 'email', category, unitCostMinor: 1, currency: 'TRY' });
    await M.setBudgetCap(org, 'email', 1_000_000_000, 'TRY');
    const people = Math.max(messages, 1);
    const c = await admin.connect();
    try {
      await c.query('BEGIN');
      await c.query("SELECT set_config('app.current_tenant', $1, true)", [org]);
      await c.query(`INSERT INTO engage.profiles (organization_id, external_id) SELECT $1, 'b-' || g FROM generate_series(1, $2::int) g`, [org, people]);
      await c.query(`INSERT INTO engage.identifiers (organization_id, profile_id, type, value_normalized) SELECT $1, id, 'email', external_id || '@example.com' FROM engage.profiles WHERE organization_id = $1`, [org]);
      await c.query(`INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence) SELECT $1, id, 'email', 'granted', 'api', '{"bench":true}' FROM engage.profiles WHERE organization_id = $1`, [org]);
      await c.query(`INSERT INTO engage.send_allowlist (organization_id, channel, value_normalized) SELECT $1, 'email', external_id || '@example.com' FROM engage.profiles WHERE organization_id = $1`, [org]);
      if (history > 0) {
        // Already allowed and sent earlier this month (the first of the month at the latest).
        await c.query(
          `INSERT INTO engage.messages (organization_id, profile_id, channel, purpose, channel_account_id, provider, idempotency_key, request_hash, content, status, attempt_count, provider_message_id, gate_allowed_at, cost_estimate_minor, currency, next_attempt_at)
           SELECT $1, p.id, 'email', 'marketing', $2, 'mock', 'old-' || g, repeat('0', 64), '{}'::jsonb, 'delivered', 1, 'old-' || g, date_trunc('month', now()) + interval '1 day' * random() * 0.5, 1, 'TRY', now()
             FROM generate_series(1, $3::int) g JOIN engage.profiles p ON p.organization_id = $1 AND p.external_id = 'b-' || (1 + g % $4::int)`, [org, account, history, people]);
      }
      if (messages > 0) {
        await c.query(
          `INSERT INTO engage.messages (organization_id, profile_id, channel, purpose, channel_account_id, provider, idempotency_key, request_hash, content${hasPriority ? ', send_priority' : ''})
           SELECT $1, id, 'email', 'marketing', $2, 'mock', $4 || external_id, repeat('0', 64), $3::jsonb${hasPriority ? ', 2' : ''} FROM engage.profiles WHERE organization_id = $1`, [org, account, content, `${name}:`]);
      }
      await c.query('COMMIT');
    } catch (err) { await c.query('ROLLBACK').catch(() => undefined); throw err; } finally { c.release(); }
    return { org, account };
  };

  if (OFF_SHOP) {
    const off = await shop('off', 250, 0);
    await withEngageTenant(off.org, (c) => c.query(`UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1`, [off.org]));
  }
  const shops: Array<{ org: string; account: string }> = [];
  for (let i = 0; i < T.tenants; i++) shops.push(await shop(`s${i}`, T.messages, T.history));
  const other = REMINDER ? await shop('other', 0, 0) : null;
  await admin.query('ANALYZE');
  instrument();

  const reminders: Array<{ who: string; key: string }> = [];
  const t0 = performance.now();
  if (REMINDER) {
    for (const [who, s] of [['another shop', other!], ['the campaign\'s own shop', shops[0]!]] as const) {
      const profile = (await admin.query<{ id: string }>(`SELECT id FROM engage.profiles WHERE organization_id = $1 LIMIT 1`, [s.org])).rows[0]!.id;
      const key = `journey:${who.replace(/\W+/g, '-')}`;
      await M.createMessage(s.org, { profileId: profile, channel: 'email', purpose: 'marketing', channelAccountId: s.account, idempotencyKey: key, content: JSON.parse(content) as Record<string, unknown> });
      reminders.push({ who, key });
    }
  }

  // A stand-in for the rest of the server: a small read on the same pool every 20 ms while the dispatcher runs.
  const probe: number[] = [];
  let probing = true;
  const prober = outside.run(true, async () => {
    while (probing) {
      const p0 = performance.now();
      await withEngageTenant(shops[0]!.org, (c) => c.query('SELECT 1 FROM engage.tenant_settings'));
      probe.push(performance.now() - p0);
      await sleep(20);
    }
  });

  // Ticks back to back: the first tick is what one minute gives, all of them together the raw speed.
  let ticks = 0;
  const perTick: number[] = [];
  const reminderTick = new Map<string, number>();
  while (performance.now() - t0 < T.seconds * 1000) {
    const before = sends.length;
    ticks++;
    const tally = await M.dispatchDueAcrossTenants();
    perTick.push(sends.length - before);
    for (const r of reminders) if (sentAt.has(r.key) && !reminderTick.has(r.key)) reminderTick.set(r.key, ticks);
    if (Object.keys(tally).length === 0 || sends.length === before) break;
  }
  const seconds = (performance.now() - t0) / 1000;
  probing = false;
  await prober;

  const mem = process.memoryUsage().rss / 1048576;
  const pct = (list: number[], p: number): number => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] ?? 0;
  const byShop: Record<string, number> = {};
  for (const k of sends) { const s = k.split(':')[0]!; byShop[s] = (byShop[s] ?? 0) + 1; }
  console.log(JSON.stringify({
    ...T, sent: sends.length, twice: sends.length - new Set(sends).size, seconds: Math.round(seconds * 10) / 10, perSecond: Math.round((sends.length / seconds) * 10) / 10,
    ticks, firstTick: perTick[0], byShop,
    reminders: reminders.map((r) => ({ who: r.who, tick: reminderTick.get(r.key) ?? null, seconds: sentAt.has(r.key) ? Math.round((sentAt.get(r.key)! - t0) / 10) / 100 : null })),
    otherReadsMs: { p50: Math.round(pct(probe, 0.5) * 10) / 10, p95: Math.round(pct(probe, 0.95) * 10) / 10 }, rssMb: Math.round(mem),
  }));
  const total = [...spent.values()].reduce((a, s) => a + s.ms, 0);
  for (const [kind, s] of [...spent].sort((a, b) => b[1].ms - a[1].ms)) {
    console.log(`  ${kind.padEnd(34)} ${(s.ms / Math.max(1, sends.length)).toFixed(2).padStart(8)} ms per message  ${String(Math.round((s.ms / total) * 100)).padStart(3)} %  ${(s.n / Math.max(1, sends.length)).toFixed(1)} statements`);
  }
  await closeEngagePool();
  await admin.end();
}

main().catch((err: unknown) => { console.error(err); process.exit(1); });
