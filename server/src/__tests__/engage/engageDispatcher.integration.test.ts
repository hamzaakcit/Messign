/**
 * The scheduled dispatcher (WP-42, ADR-043) on real Postgres: a fair share for every shop, what one customer waits for before a
 * campaign, both kill switches in the middle of a run, no message twice, and the account's own speed limit.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageDispatcher
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { FairPermits } from '../../engage/messaging/dispatcher.js';
import { usualRate } from '../../engage/messaging/dispatch.js';
import { accountRate } from '../../engage/messaging/index.js';

const tickOver = () => new Promise((r) => { setImmediate(r); });
const sleep = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

describe('FairPermits', () => {
  it('gives a free permit to the waiting shop that holds the fewest, and never hands out more than there are', async () => {
    const p = new FairPermits(3);
    const got: string[] = [];
    const ask = (shop: string) => void p.acquire(shop).then(() => { got.push(shop); });
    for (let i = 0; i < 5; i++) ask('big');
    await tickOver();
    expect(got).toEqual(['big', 'big', 'big']);
    ask('small');
    p.release('big');
    await tickOver();
    expect(got).toEqual(['big', 'big', 'big', 'small']); // before the two of `big` that asked earlier
    p.release('small');
    await tickOver();
    expect(got.at(-1)).toBe('big');
    expect(got).toHaveLength(5);
  });
});

describe('accountRate', () => {
  it('is the account\'s own limit, else the provider\'s careful default; nonsense is ignored and nothing is unlimited', () => {
    expect(accountRate(usualRate('ses'), {})).toBe(1);
    expect(accountRate(usualRate('ses'), { max_per_second: 14 })).toBe(14);
    expect(accountRate(usualRate('ses'), { max_per_second: '14' })).toBe(14);
    expect(accountRate(usualRate('whatsapp_cloud'), {})).toBe(10);
    for (const bad of [0, -1, NaN, Infinity, 'fast', '', true, null]) expect(accountRate(1, { max_per_second: bad })).toBe(1);
    expect(accountRate(1000, { max_per_second: 1e9 })).toBe(500);
    expect(accountRate(1000, {})).toBe(500);
  });
});

describe.skipIf(!adminUrl)('dispatcher (real Postgres, non-bypass role)', () => {
  let f: TenancyFixture;
  let M: typeof import('../../engage/messaging/index.js');
  let D: typeof import('../../engage/messaging/dispatch.js');
  let mock: typeof import('../../engage/messaging/mockAdapter.js');
  let creds: typeof import('../../engage/credentials.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const sql = (org: string, text: string, params: unknown[] = []) => f.engage.withEngageTenant(org, (c) => c.query(text, params));
  const URL_ = 'https://example.com/u/x';
  const CONTENT = JSON.stringify({ subject: 'Hello', html: `<p>Hi</p><a href="${URL_}">unsubscribe</a>`, unsubscribe_url: URL_, unsubscribe_one_click_url: 'https://api.example.com/u/t' });

  interface Shop { org: string; account: string; name: string }
  async function shop(name: string, o: { config?: Record<string, number>; cap?: number } = {}): Promise<Shop> {
    const t = await f.provisionTenant(`${name}-${u()}`);
    const org = t.organization.id;
    await sql(org, 'UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1', [org]);
    for (const category of ['marketing', 'transactional'] as const) await M.addRateCard(org, { channel: 'email', category, unitCostMinor: 1, currency: 'TRY' });
    await M.setBudgetCap(org, 'email', o.cap ?? 1_000_000, 'TRY');
    const account = (await creds.createAccount(org, t.admin.userId, { channel: 'email', provider: 'mock', mode: 'test', label: 'mock', config: o.config ?? {}, secrets: { webhook_secret: 'whsec' } })).id;
    return { org, account, name };
  }
  /** Consented, allow-listed customers, one message each; the idempotency key says whose it is: `<shop>:<kind>:<n>`. */
  async function queue(s: Shop, kind: 'campaign' | 'reminder' | 'receipt', n: number): Promise<void> {
    const c = await f.admin.connect();
    try {
      await c.query('BEGIN');
      await c.query("SELECT set_config('app.current_tenant', $1, true)", [s.org]);
      await c.query(
        `WITH p AS (INSERT INTO engage.profiles (organization_id, external_id) SELECT $1, $2 || g FROM generate_series(1, $3::int) g RETURNING id, external_id),
              i AS (INSERT INTO engage.identifiers (organization_id, profile_id, type, value_normalized) SELECT $1, id, 'email', external_id || '@example.com' FROM p),
              a AS (INSERT INTO engage.send_allowlist (organization_id, channel, value_normalized) SELECT $1, 'email', external_id || '@example.com' FROM p)
         SELECT 1`, [s.org, `${kind}-${u()}-`, n]);
      await c.query(`INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence)
                     SELECT $1, id, 'email', 'granted', 'api', '{"t":1}' FROM engage.profiles p WHERE organization_id = $1 AND NOT EXISTS (SELECT 1 FROM engage.consents x WHERE x.profile_id = p.id)`, [s.org]);
      await c.query('COMMIT');
    } catch (err) { await c.query('ROLLBACK'); throw err; } finally { c.release(); }
    const people = (await sql(s.org, `SELECT p.id FROM engage.profiles p WHERE p.external_id LIKE $1 AND NOT EXISTS (SELECT 1 FROM engage.messages m WHERE m.profile_id = p.id) ORDER BY p.external_id`, [`${kind}-%`])).rows as Array<{ id: string }>;
    let i = 0;
    for (const p of people) {
      await M.createMessage(s.org, {
        profileId: p.id, channel: 'email', purpose: kind === 'receipt' ? 'transactional' : 'marketing', channelAccountId: s.account,
        idempotencyKey: `${s.name}:${kind}:${i++}:${u()}`, content: JSON.parse(CONTENT) as Record<string, unknown>, bulk: kind === 'campaign',
      });
    }
  }
  /** Watches the provider: every hand-over in order, each taking `ms`. */
  function provider(ms = 5, onSend?: (n: number) => void | Promise<void>): string[] {
    const real = mock.mockAdapter.send.bind(mock.mockAdapter);
    const seen: string[] = [];
    spies.push(vi.spyOn(mock.mockAdapter, 'send').mockImplementation(async (req, account) => {
      seen.push(req.idempotencyKey);
      await onSend?.(seen.length);
      await sleep(ms);
      return real(req, account);
    }));
    return seen;
  }
  const only = (...s: Shop[]) => ({ onlyOrganizations: s.map((x) => x.org) });
  const statuses = async (s: Shop) => Object.fromEntries((await sql(s.org, 'SELECT status, count(*)::int AS n FROM engage.messages GROUP BY 1')).rows.map((r) => [r.status, r.n])) as Record<string, number>;
  const sentEvents = async (s: Shop) => (await sql(s.org, `SELECT count(*)::int AS n FROM engage.message_events WHERE type = 'sent' GROUP BY message_id`)).rows.map((r) => r.n as number);
  const from = (seen: string[], s: Shop, kind = '') => seen.filter((k) => k.startsWith(`${s.name}:${kind}`)).length;

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
    M = await import('../../engage/messaging/index.js');
    D = await import('../../engage/messaging/dispatch.js');
    mock = await import('../../engage/messaging/mockAdapter.js');
    creds = await import('../../engage/credentials.js');
  }, 90_000);
  afterEach(() => { delete process.env.SEND_MODE; M.allowDispatching(); spies.splice(0).forEach((s) => s.mockRestore()); mock.resetMockAdapter(); });
  afterAll(async () => { vi.restoreAllMocks(); await f?.teardown(); });

  describe('a fair share', () => {
    it('one run sends more than the old limit of 200, and a second one finds nothing', async () => {
      const a = await shop('a');
      await queue(a, 'campaign', 230);
      const seen = provider(0);
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({ sent: 230 });
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({});
      expect(new Set(seen).size).toBe(230);
    }, 60_000);

    it('another shop\'s reminder does not wait for a campaign that was there first', async () => {
      const big = await shop('big'); const small = await shop('small');
      await queue(big, 'campaign', 80);
      await queue(small, 'reminder', 1);
      const seen = provider();
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants(only(big, small))).toEqual({ sent: 81 });
      expect(seen.findIndex((k) => k.startsWith('small:'))).toBeLessThan(2 * M.CONCURRENCY);
    }, 60_000);

    it('a reminder that comes in while the campaign runs is found by the same run', async () => {
      const big = await shop('big'); const small = await shop('small');
      await queue(big, 'campaign', 150);
      let asked = false;
      const seen = provider(60, async (n) => { if (n === 6 && !asked) { asked = true; await queue(small, 'reminder', 1); } });
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants(only(big, small))).toEqual({ sent: 151 });
      expect(seen.at(-1)).toMatch(/^big:/); // the campaign was still running when the reminder had left
    }, 60_000);

    it('three shops with campaigns get about a third each', async () => {
      const shops = [await shop('s1'), await shop('s2'), await shop('s3')];
      for (const s of shops) await queue(s, 'campaign', 40);
      const seen = provider(10);
      process.env.SEND_MODE = 'sandbox';
      await M.dispatchDueAcrossTenants(only(...shops));
      expect(seen).toHaveLength(120);
      for (const s of shops) expect(from(seen.slice(0, 60), s)).toBeGreaterThanOrEqual(13);
    }, 60_000);

    it('a shop whose sending is off takes nobody\'s place, and its messages wait untouched', async () => {
      const off = await shop('off'); const on = await shop('on');
      await queue(off, 'campaign', 30);
      await queue(on, 'reminder', 3);
      await sql(off.org, 'UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1', [off.org]);
      const seen = provider();
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants(only(off, on))).toEqual({ sent: 3 });
      expect(from(seen, off)).toBe(0);
      expect(await statuses(off)).toEqual({ queued: 30 });
      expect((await sql(off.org, 'SELECT 1 FROM engage.send_decisions')).rowCount).toBe(0);
    }, 60_000);

    it('in one shop, a receipt and a reminder that come in during its campaign overtake it', async () => {
      const a = await shop('a');
      await queue(a, 'campaign', 90);
      let asked = false;
      const seen = provider(5, async (n) => { if (n === 6 && !asked) { asked = true; await queue(a, 'reminder', 1); await queue(a, 'receipt', 1); } });
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({ sent: 92 });
      const place = (kind: string) => seen.findIndex((k) => k.startsWith(`a:${kind}`));
      expect(place('receipt')).toBeLessThan(75);
      expect(place('reminder')).toBeLessThan(75);
    }, 60_000);

    it('the priority follows from the purpose and from being one of many', async () => {
      const a = await shop('a');
      for (const kind of ['campaign', 'reminder', 'receipt'] as const) await queue(a, kind, 1);
      const r = (await sql(a.org, `SELECT split_part(idempotency_key, ':', 2) AS kind, send_priority FROM engage.messages ORDER BY send_priority`)).rows;
      expect(r).toEqual([{ kind: 'receipt', send_priority: 0 }, { kind: 'reminder', send_priority: 1 }, { kind: 'campaign', send_priority: 2 }]);
    });

    it('journeys take turns too: another shop\'s due customer is in the first handful, behind no campaign', async () => {
      const big = await shop('big'); const small = await shop('small');
      const enroll = async (s: Shop, n: number, bulk: boolean, minutesAgo: number) => {
        await queue(s, bulk ? 'campaign' : 'reminder', n);
        const j = (await sql(s.org, `INSERT INTO engage.journeys (organization_id, key, name) VALUES ($1, $2, 'J') RETURNING id`, [s.org, `j-${u()}`])).rows[0].id;
        const v = (await sql(s.org, `INSERT INTO engage.journey_versions (organization_id, journey_id, version, definition) VALUES ($1, $2, 1, '{"steps":[]}') RETURNING id`, [s.org, j])).rows[0].id;
        await sql(s.org, `INSERT INTO engage.enrollments (organization_id, journey_id, journey_version_id, profile_id, trigger_kind, trigger_key, entered_at, current_step, next_run_at, is_bulk)
          SELECT $1, $2, $3, id, 'api', 'k-' || id, now(), 's', now() - make_interval(mins => $4), $5 FROM engage.profiles WHERE external_id LIKE $6`, [s.org, j, v, minutesAgo, bulk, bulk ? 'campaign-%' : 'reminder-%']);
      };
      await enroll(big, 30, true, 60);
      await enroll(big, 1, false, 1);
      await enroll(small, 1, false, 1);
      const work = await f.engage.withEngageScheduler(async (c) => (await c.query<{ organization_id: string; enrollment_id: string }>(
        'SELECT * FROM engage.due_enrollment_work(3, now(), $1::uuid[])', [[big.org, small.org]])).rows);
      expect(work.map((w) => w.organization_id).slice(0, 2).sort()).toEqual([big.org, small.org].sort());
      const bigFirst = work.find((w) => w.organization_id === big.org)!;
      expect((await sql(big.org, 'SELECT is_bulk FROM engage.enrollments WHERE id = $1', [bigFirst.enrollment_id])).rows[0].is_bulk).toBe(false);
      expect(work).toHaveLength(3);
    }, 60_000);
  });

  describe('kill switches in the middle of a run', () => {
    it('SEND_MODE off: only what was already being handed over leaves; switched back on, the rest goes once each', async () => {
      const a = await shop('a'); const b = await shop('b');
      await queue(a, 'campaign', 40); await queue(b, 'campaign', 40);
      const seen = provider(20, (n) => { if (n === 10) process.env.SEND_MODE = 'off'; });
      process.env.SEND_MODE = 'sandbox';
      const first = await M.dispatchDueAcrossTenants(only(a, b));
      const left = seen.length;
      expect(left).toBeLessThan(10 + M.CONCURRENCY);
      expect(first.sent).toBe(left);
      expect((await statuses(a)).queued! + (await statuses(b)).queued!).toBe(80 - left);
      expect(await M.dispatchDueAcrossTenants(only(a, b))).toEqual({}); // off: reads nothing
      process.env.SEND_MODE = 'sandbox';
      await M.dispatchDueAcrossTenants(only(a, b));
      expect(seen).toHaveLength(80);
      expect(new Set(seen).size).toBe(80);
      for (const s of [a, b]) expect(await sentEvents(s)).toEqual(Array(40).fill(1));
    }, 60_000);

    it('one shop off: no message of it is claimed after the switch, and the other shop goes on', async () => {
      const a = await shop('a'); const b = await shop('b');
      await queue(a, 'campaign', 40); await queue(b, 'campaign', 40);
      let offAt: Date | null = null;
      const seen = provider(20, async (n) => {
        if (n !== 10) return;
        await sql(a.org, 'UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1', [a.org]);
        offAt = (await f.admin.query<{ t: Date }>('SELECT clock_timestamp() AS t')).rows[0]!.t;
      });
      process.env.SEND_MODE = 'sandbox';
      await M.dispatchDueAcrossTenants(only(a, b));
      expect(from(seen, b)).toBe(40);
      expect(from(seen, a)).toBeLessThan(10 + M.CONCURRENCY);
      const claimed = (await sql(a.org, 'SELECT max(claimed_at) AS t FROM engage.messages')).rows[0].t as Date;
      expect(claimed.getTime()).toBeLessThanOrEqual(offAt!.getTime());
      expect(await statuses(a)).toEqual({ sent: from(seen, a), queued: 40 - from(seen, a) });
    }, 60_000);

    it('a message the gate has just allowed still stays when either switch goes off before the hand-over', async () => {
      const a = await shop('a');
      await queue(a, 'reminder', 1);
      const seen = provider(0);
      process.env.SEND_MODE = 'sandbox';
      const m = (await sql(a.org, `SELECT ${D.DISPATCHABLE_COLS} FROM engage.messages`)).rows[0] as import('../../engage/messaging/dispatch.js').DispatchableMessage;
      const judged = await D.judgeMessage(a.org, m.id);
      if (!('allowed' in judged)) throw new Error('expected the gate to allow it');
      process.env.SEND_MODE = 'off';
      expect(await D.deliverMessage(a.org, m, judged.allowed)).toEqual({ outcome: 'held', code: 'send_mode_off' });
      process.env.SEND_MODE = 'sandbox';
      await sql(a.org, 'UPDATE engage.tenant_settings SET send_enabled = false WHERE organization_id = $1', [a.org]);
      expect((await D.deliverMessage(a.org, m, judged.allowed)).outcome).toBe('skipped');
      expect(seen).toEqual([]);
      expect(await statuses(a)).toEqual({ queued: 1 });
    });

    it('a server that shuts down records what it is handing over and starts nothing new', async () => {
      const a = await shop('a');
      await queue(a, 'campaign', 40);
      const seen = provider(20, (n) => { if (n === 5) M.stopDispatching(); });
      process.env.SEND_MODE = 'sandbox';
      await M.dispatchDueAcrossTenants(only(a));
      expect(seen.length).toBeLessThan(5 + M.CONCURRENCY);
      expect(await statuses(a)).toEqual({ sent: seen.length, queued: 40 - seen.length }); // none left in 'sending'
    }, 60_000);
  });

  describe('never twice', () => {
    it('three dispatchers at once on the same messages: each is handed over once', async () => {
      const a = await shop('a'); const b = await shop('b');
      await queue(a, 'campaign', 60); await queue(b, 'campaign', 60);
      const seen = provider(3);
      process.env.SEND_MODE = 'sandbox';
      const runs = await Promise.all([1, 2, 3].map(() => M.dispatchDueAcrossTenants(only(a, b))));
      await M.dispatchDueAcrossTenants(only(a, b)); // what the three left to each other
      expect(seen).toHaveLength(120);
      expect(new Set(seen).size).toBe(120);
      expect(runs.reduce((n, r) => n + (r.error ?? 0), 0)).toBe(0);
      for (const s of [a, b]) { expect(await sentEvents(s)).toEqual(Array(60).fill(1)); expect(await statuses(s)).toEqual({ sent: 60 }); }
    }, 60_000);

    it('when the provider took the message but the result cannot be written, it is not sent again', async () => {
      const a = await shop('a');
      await queue(a, 'reminder', 2);
      const seen: string[] = [];
      // The provider answers with an id that is already taken, so the write of the result fails every time.
      spies.push(vi.spyOn(mock.mockAdapter, 'send').mockImplementation(async (req) => { seen.push(req.idempotencyKey); return { providerMessageId: `same-id-${a.org}` }; }));
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({ sent: 1, error: 1 });
      await sql(a.org, `UPDATE engage.messages SET next_attempt_at = now() - interval '1 minute'`);
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({});
      expect(seen).toHaveLength(2);
      expect(await statuses(a)).toEqual({ sent: 1, sending: 1 }); // the ops check reports a message that stays in 'sending'
    });

    it('a failed attempt is tried once in a run, not again and again', async () => {
      const a = await shop('a', { config: { transient_failures: 1 } });
      await queue(a, 'reminder', 3);
      const seen = provider(0);
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants({ ...only(a), backoffBaseSeconds: 0 })).toEqual({ retry_scheduled: 3 });
      expect(await M.dispatchDueAcrossTenants({ ...only(a), backoffBaseSeconds: 0 })).toEqual({ sent: 3 });
      expect(seen).toHaveLength(6);
    });
  });

  describe('the account\'s own speed limit', () => {
    it('holds for two dispatchers together, and slows no other shop', async () => {
      const slow = await shop('slow', { config: { max_per_second: 10 } }); const fast = await shop('fast');
      await queue(slow, 'campaign', 21); await queue(fast, 'campaign', 21);
      const at: Record<string, number[]> = { slow: [], fast: [] };
      const seen = provider(0, () => { at[seen.at(-1)!.split(':')[0]!]!.push(performance.now()); });
      process.env.SEND_MODE = 'sandbox';
      const t0 = performance.now();
      await Promise.all([M.dispatchDueAcrossTenants(only(slow, fast)), M.dispatchDueAcrossTenants(only(slow, fast))]);
      await M.dispatchDueAcrossTenants(only(slow, fast));
      expect(at.slow).toHaveLength(21);
      expect(at.slow!.at(-1)! - t0).toBeGreaterThan(1700); // 21 messages, 10 a second
      expect(at.fast!.at(-1)!).toBeLessThan(at.slow!.at(-1)!);
      expect(new Set(seen).size).toBe(42);
    }, 60_000);

    it('a provider that says "too fast" gets no more of that account for a while; other shops go on', async () => {
      const a = await shop('a'); const b = await shop('b');
      await queue(a, 'campaign', 40); await queue(b, 'campaign', 20);
      const real = mock.mockAdapter.send.bind(mock.mockAdapter);
      const seen: string[] = [];
      spies.push(vi.spyOn(mock.mockAdapter, 'send').mockImplementation(async (req, account) => {
        seen.push(req.idempotencyKey);
        if (account.id === a.account) throw new M.AdapterError('transient', 'mock_throttled');
        return real(req, account);
      }));
      const normal = mock.mockAdapter.normalizeError.bind(mock.mockAdapter);
      spies.push(vi.spyOn(mock.mockAdapter, 'normalizeError').mockImplementation((e) => ({ ...normal(e), throttled: true })));
      process.env.SEND_MODE = 'sandbox';
      await M.dispatchDueAcrossTenants(only(a, b));
      expect(from(seen, b)).toBe(20);
      expect(from(seen, a)).toBeLessThanOrEqual(2 * M.CONCURRENCY);
      const wait = (await sql(a.org, 'SELECT extract(epoch FROM next_free_at - now()) AS s FROM engage.account_pace')).rows[0].s;
      expect(Number(wait)).toBeGreaterThan(20);
    }, 60_000);

    it('one shop cannot take places in another shop\'s line', async () => {
      const a = await shop('a'); const b = await shop('b');
      await expect(sql(a.org, 'SELECT engage.reserve_send_slots($1, 10, 1, 1000)', [b.account])).rejects.toThrow(/foreign key/);
    });
  });

  describe('the budget', () => {
    const raw = (s: Shop) => sql(s.org, `SELECT COALESCE(sum(cost_estimate_minor), 0)::int AS n FROM engage.messages WHERE gate_allowed_at IS NOT NULL AND NOT (status = 'blocked' OR (status = 'failed' AND provider_message_id IS NULL))`).then((r) => r.rows[0].n as number);
    const kept = (s: Shop) => sql(s.org, 'SELECT COALESCE(sum(amount_minor), 0)::int AS n FROM engage.spend_buckets').then((r) => r.rows[0].n as number);

    it('the monthly cap holds exactly with many messages at once, and the kept sum is the sum of the messages', async () => {
      const a = await shop('a', { cap: 25 });
      await queue(a, 'campaign', 60);
      const seen = provider(3);
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({ sent: 25, blocked: 35 });
      expect(seen).toHaveLength(25);
      expect(await kept(a)).toBe(25);
      expect(await raw(a)).toBe(25);
    }, 60_000);

    it('a message that fails unsent gives its money back; a retry is not charged twice', async () => {
      const a = await shop('a', { cap: 3 });
      await queue(a, 'reminder', 3);
      let fail = true;
      const real = mock.mockAdapter.send.bind(mock.mockAdapter);
      spies.push(vi.spyOn(mock.mockAdapter, 'send').mockImplementation(async (req, account) => {
        if (fail && req.idempotencyKey.startsWith('a:reminder:0')) throw new M.AdapterError('permanent', 'mock_no');
        if (fail && req.idempotencyKey.startsWith('a:reminder:1')) throw new M.AdapterError('transient', 'mock_later');
        return real(req, account);
      }));
      process.env.SEND_MODE = 'sandbox';
      expect(await M.dispatchDueAcrossTenants({ ...only(a), backoffBaseSeconds: 0 })).toEqual({ sent: 1, failed: 1, retry_scheduled: 1 });
      expect([await kept(a), await raw(a)]).toEqual([2, 2]);
      fail = false;
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({ sent: 1 }); // its own reservation does not count against it
      await queue(a, 'receipt', 2);
      expect(await M.dispatchDueAcrossTenants(only(a))).toEqual({ sent: 1, blocked: 1 });
      expect([await kept(a), await raw(a)]).toEqual([3, 3]);
    }, 60_000);

    it('the shop cannot change the sum itself', async () => {
      const a = await shop('a');
      await expect(sql(a.org, `INSERT INTO engage.spend_buckets (organization_id, channel, currency, bucket, amount_minor) VALUES ($1, 'email', 'TRY', now(), -5)`, [a.org])).rejects.toThrow(/permission denied/);
    });
  });
});
