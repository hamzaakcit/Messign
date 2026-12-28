/**
 * Website events rollup job and admin stats API on real Postgres. Phase 6c.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteEventsRollup.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { eventsRollupDeps, runEventsRollup } from '../../engage/website/eventsRollup.js';
import { toDateOnly } from '../../utils/dateOnly.js';

describe.skipIf(!adminUrl)('website events rollup and stats (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const u = () => Math.random().toString(36).slice(2, 10);
  const originFor = () => `https://shop-${u()}.example.com`;
  const TEXT = 'Track how this shop is used.';
  const real = eventsRollupDeps.rollupOrganization;

  interface Tn { org: string; admin: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Roll ${u()}`);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn) {
    const origin = originFor();
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    const draft = await app.http(`/website/installations/${id}/consent-policy`, { token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'analytics'] } });
    expect(draft.status).toBe(200);
    const published = await app.http(`/website/installations/${id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);
    return { id };
  }

  /** Writes a website_events row directly (the ingestion path is covered elsewhere); lets the test
   * control occurred_at and received_at independently, which the public API never allows. */
  async function seedEvent(t: Tn, installationId: string, over: { name?: string; occurredAt?: Date; receivedAt?: Date; visitorId?: string | null } = {}) {
    await f.admin.query('SELECT engage.ensure_website_event_partition($1::timestamptz)', [over.occurredAt ?? new Date()]);
    await f.engage.withEngageTenant(t.org, (c) => c.query(
      `INSERT INTO engage.website_events (organization_id, installation_id, visitor_id, client_consent_id, client_event_id, name, category, policy_version, occurred_at, received_at)
       VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 'analytics', 1, $6::timestamptz, $7::timestamptz)`,
      [t.org, installationId, over.visitorId ?? null, `seed-${randomUUID()}`, over.name ?? 'page_view', over.occurredAt ?? new Date(), over.receivedAt ?? new Date()],
    ));
  }

  async function statsRows(t: Tn, installationId: string): Promise<Array<{ day: string; event_name: string; event_count: number; unique_visitors: number }>> {
    const r = await f.engage.withEngageTenant(t.org, (c) => c.query<{ day: Date; event_name: string; event_count: number; unique_visitors: number }>(
      `SELECT day, event_name, event_count, unique_visitors FROM engage.website_event_daily_stats WHERE organization_id = $1 AND installation_id = $2 ORDER BY day, event_name`,
      [t.org, installationId],
    ));
    return r.rows.map((row) => ({ ...row, day: toDateOnly(row.day)! }));
  }

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });
  afterEach(() => { eventsRollupDeps.rollupOrganization = real; });

  it('aggregates events into daily stats, grouped by day and name, with a distinct-visitor count', async () => {
    const t = await tenant();
    const shop = await install(t);
    const visitorA = randomUUID();
    const visitorB = randomUUID();
    await seedEvent(t, shop.id, { name: 'page_view', visitorId: visitorA });
    await seedEvent(t, shop.id, { name: 'page_view', visitorId: visitorB });
    await seedEvent(t, shop.id, { name: 'page_view', visitorId: visitorA }); // same visitor again
    await seedEvent(t, shop.id, { name: 'click', visitorId: visitorA });
    await runEventsRollup({ onlyOrganizations: [t.org] });
    const rows = await statsRows(t, shop.id);
    const today = new Date().toISOString().slice(0, 10);
    expect(rows).toEqual(expect.arrayContaining([
      { day: today, event_name: 'click', event_count: 1, unique_visitors: 1 },
      { day: today, event_name: 'page_view', event_count: 3, unique_visitors: 2 },
    ]));
  });

  it('is idempotent: running twice in a row changes nothing', async () => {
    const t = await tenant();
    const shop = await install(t);
    await seedEvent(t, shop.id, { name: 'search' });
    await runEventsRollup({ onlyOrganizations: [t.org] });
    const first = await statsRows(t, shop.id);
    await runEventsRollup({ onlyOrganizations: [t.org] });
    const second = await statsRows(t, shop.id);
    expect(second).toEqual(first);
  });

  it('recounts a bucket touched by a backdated event, even though its own day is not recent', async () => {
    const t = await tenant();
    const shop = await install(t);
    const yesterday = new Date(Date.now() - 86_400_000);
    // A purchase whose own occurred_at is yesterday arrives (and is received) long ago: this run's
    // 2-hour touched window should not see it, so no bucket is created for it yet.
    await seedEvent(t, shop.id, { name: 'purchase', occurredAt: yesterday, receivedAt: new Date(yesterday.getTime() - 3 * 3_600_000) });
    await runEventsRollup({ onlyOrganizations: [t.org] });
    const before = await statsRows(t, shop.id);
    expect(before.find((row) => row.event_name === 'purchase')).toBeUndefined();
    // A second purchase for the same (installation, day, name) is received now, backdated to yesterday
    // (a late or retried submission). Its own day is still not "recent", but the bucket must be
    // recounted anyway — and that recount finds both purchases, not just the new one.
    await seedEvent(t, shop.id, { name: 'purchase', occurredAt: yesterday, receivedAt: new Date() });
    await runEventsRollup({ onlyOrganizations: [t.org] });
    const after = await statsRows(t, shop.id);
    expect(after.find((row) => row.event_name === 'purchase')?.event_count).toBe(2);
  });

  it('a failing organization does not stop the others, and the run still reports the failure', async () => {
    const a = await tenant();
    const b = await tenant();
    const shopA = await install(a);
    const shopB = await install(b);
    await seedEvent(a, shopA.id, { name: 'click' });
    await seedEvent(b, shopB.id, { name: 'click' });
    eventsRollupDeps.rollupOrganization = async (orgId: string) => {
      if (orgId === a.org) throw new Error('boom');
      return real(orgId);
    };
    await expect(runEventsRollup({ onlyOrganizations: [a.org, b.org] })).rejects.toThrow(/1 organization/);
    const rowsA = await statsRows(a, shopA.id);
    const rowsB = await statsRows(b, shopB.id);
    expect(rowsA).toEqual([]);
    expect(rowsB).toEqual([{ day: new Date().toISOString().slice(0, 10), event_name: 'click', event_count: 1, unique_visitors: 0 }]);
  });

  it('a shop deleted in the middle fails alone: the log says why in a code, and a run for other shops never meets it', async () => {
    const [gone, other] = [await tenant(), await tenant()];
    for (const t of [gone, other]) await seedEvent(t, (await install(t)).id, { name: 'click' });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const deleting = await f.admin.connect();
    try {
      await deleting.query('BEGIN');
      await deleting.query('LOCK TABLE engage.events IN ROW EXCLUSIVE MODE'); // as deleteOrganizations does
      const pid = (await deleting.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
      await deleting.query('DELETE FROM organizations WHERE id = $1', [gone.org]);
      expect(await runEventsRollup({ onlyOrganizations: [other.org] })).toMatchObject({ organizations: 1, bucketsUpdated: 1, failed: 0 });
      const run = expect(runEventsRollup({ onlyOrganizations: [gone.org] })).rejects.toThrow(/1 organization/);
      // It has read the shop's events and waits for the delete, to know whether the shop still exists.
      await vi.waitFor(async () => expect((await f.admin.query('SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))', [pid])).rowCount).toBe(1), { timeout: 10_000 });
      await deleting.query('COMMIT');
      await run;
      expect(errors.mock.calls.map((c) => c[1])).toContainEqual({ organizationId: gone.org, error: 'error', detail: expect.stringMatching(/^23503 website_event_daily_stats_\w+_fkey$/) });
    } finally {
      await deleting.query('ROLLBACK');
      deleting.release();
      errors.mockRestore();
    }
  });

  it('keeps one tenant from reading another tenant\'s stats', async () => {
    const a = await tenant();
    const b = await tenant();
    const shopA = await install(a);
    await seedEvent(a, shopA.id, { name: 'click' });
    await runEventsRollup({ onlyOrganizations: [a.org, b.org] });
    const cross = await app.http(`/website/installations/${shopA.id}/events/stats`, { token: b.admin });
    expect(cross.status).toBe(404);
  });

  it('the stats endpoint defaults to the last 30 days, validates an explicit range, and refuses a range over 92 days', async () => {
    const t = await tenant();
    const shop = await install(t);
    await seedEvent(t, shop.id, { name: 'page_view' });
    await runEventsRollup({ onlyOrganizations: [t.org] });
    const today = new Date().toISOString().slice(0, 10);

    const defaultRange = await app.http(`/website/installations/${shop.id}/events/stats`, { token: t.admin, method: 'GET' });
    expect(defaultRange.status).toBe(200);
    expect(defaultRange.json.from).toBeDefined();
    expect(defaultRange.json.to).toBe(today);
    expect(defaultRange.json.days).toEqual([{ day: today, events: [{ name: 'page_view', count: 1, uniqueVisitors: 0 }] }]);

    const explicit = await app.http(`/website/installations/${shop.id}/events/stats?from=${today}&to=${today}`, { token: t.admin, method: 'GET' });
    expect(explicit.status).toBe(200);
    expect(explicit.json.from).toBe(today);
    expect(explicit.json.to).toBe(today);

    const badOrder = await app.http(`/website/installations/${shop.id}/events/stats?from=${today}&to=2020-01-01`, { token: t.admin, method: 'GET' });
    expect(badOrder.status).toBe(400);

    const badDate = await app.http(`/website/installations/${shop.id}/events/stats?from=not-a-date`, { token: t.admin, method: 'GET' });
    expect(badDate.status).toBe(400);

    const tooWide = await app.http(`/website/installations/${shop.id}/events/stats?from=2020-01-01&to=2020-12-31`, { token: t.admin, method: 'GET' });
    expect(tooWide.status).toBe(400);
    expect(tooWide.json.code).toBe('range_too_large');
  });

  it('404s for an installation that does not exist in this tenant', async () => {
    const t = await tenant();
    const r = await app.http(`/website/installations/${randomUUID()}/events/stats`, { token: t.admin, method: 'GET' });
    expect(r.status).toBe(404);
  });
});
