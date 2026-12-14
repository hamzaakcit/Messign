/**
 * Deterministic reproduction of the website-consent-state ordering defect, and proof that the
 * migration 162 fix preserves the intended "a later decision overrides an earlier one" contract.
 *
 * engage.apply_website_consent() (migration 144) resolved conflicting writes to
 * engage.website_consent_state by comparing (recorded_at, event_seq). recorded_at is the
 * transaction's *start* time (engage.stamp_website_consent_event() sets it unconditionally,
 * so a caller cannot override it), not its commit time. Two consent-changing requests for the
 * same installation always run inside the SELECT ... FOR UPDATE installation-row lock taken in
 * recordSubmission() (server/src/engage/website/consent.ts), which fully serializes them -
 * the second transaction's locked section cannot even begin until the first commits. Under that
 * serialization, commit order and event_seq order always agree (seq is assigned when the INSERT
 * statement actually runs), but a transaction that *starts* first can still *commit* second, so
 * its recorded_at (frozen at start) can be earlier than a transaction that both started later
 * and committed first. When that happens, comparing recorded_at first discards the correct,
 * later write.
 *
 * This test reproduces that deterministically: no sleeps, no Promise.all race. It opens two
 * separate connections, BEGINs the one that will supply the *earlier* timestamp first (Postgres's
 * own monotonic clock then guarantees its xact_start is <= the other's), then runs the *other*
 * connection's insert-and-commit to completion before running the first connection's
 * insert-and-commit - so real commit order and recorded_at order are deliberately put in
 * conflict, every time, by construction rather than by chance.
 *
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteConsentOrdering.integration.test.ts
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';

describe.skipIf(!adminUrl)('website consent state ordering (deterministic, real Postgres)', () => {
  let f: TenancyFixture;
  let org: string;
  const sql = (text: string, params: unknown[] = []) => f.engage.withEngageTenant(org, (c) => c.query(text, params));

  async function installation(): Promise<string> {
    const port = 20000 + Math.floor(Math.random() * 40000);
    const row = await sql(
      `INSERT INTO engage.website_installations (organization_id, origin, environment, label)
       VALUES ($1, $2, 'development', 'Ordering') RETURNING id`,
      [org, `http://127.0.0.1:${port}`],
    );
    return String(row.rows[0].id);
  }

  async function publishedPolicy(installationId: string): Promise<number> {
    const draft = await sql(
      `INSERT INTO engage.website_consent_policies (organization_id, installation_id, policy_text, categories)
       VALUES ($1, $2, 'Store a visitor identifier on this browser.', ARRAY['essential']::text[]) RETURNING id`,
      [org, installationId],
    );
    const published = await sql(`SELECT engage.publish_website_consent_policy($1::uuid) AS version`, [draft.rows[0].id]);
    return Number(published.rows[0].version);
  }

  /** A connection scoped to `org`, exactly as withEngageTenant sets it up, held open across statements. */
  async function tenantClient(): Promise<pg.PoolClient> {
    const client = await f.engage.getEngagePool().connect();
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.current_tenant', $1, true)", [org]);
    return client;
  }

  async function insertEvent(
    client: pg.PoolClient,
    installationId: string, policyVersion: number, clientConsentId: string, decision: 'granted' | 'denied' | 'withdrawn',
  ): Promise<{ recordedAt: Date; seq: string }> {
    const row = await client.query<{ recorded_at: Date; seq: string }>(
      `INSERT INTO engage.website_consent_events (
         organization_id, installation_id, client_consent_id, request_id, receipt_id,
         policy_version, category, decision, source
       ) VALUES ($1, $2, $3, $4, $5, $6, 'essential', $7, 'api')
       RETURNING recorded_at, seq`,
      [org, installationId, clientConsentId, randomUUID(), randomUUID(), policyVersion, decision],
    );
    return { recordedAt: row.rows[0]!.recorded_at, seq: row.rows[0]!.seq };
  }

  async function state(installationId: string, policyVersion: number, clientConsentId: string) {
    const row = await sql(
      `SELECT decision, recorded_at, event_seq FROM engage.website_consent_state
        WHERE organization_id = $1 AND installation_id = $2 AND client_consent_id = $3
          AND policy_version = $4 AND category = 'essential'`,
      [org, installationId, clientConsentId, policyVersion],
    );
    return row.rows[0] as { decision: string; recorded_at: Date; event_seq: string } | undefined;
  }

  beforeAll(async () => {
    f = await setupTenancyFixture();
    org = f.A.organization.id;
  }, 90_000);

  afterAll(async () => {
    await f?.teardown();
  });

  it('a transaction that commits later wins even if it started earlier (reversed recorded_at)', async () => {
    const installationId = await installation();
    const policyVersion = await publishedPolicy(installationId);
    const clientConsentId = randomUUID();

    // Transaction "A" (the legitimate, real-order-second write: granted) opens first, so its
    // recorded_at (frozen at BEGIN) will be earlier than transaction "B"'s.
    const clientA = await tenantClient();
    const clientB = await tenantClient();

    // Transaction "B" (denied) runs to completion first, even though it began second.
    const b = await insertEvent(clientB, installationId, policyVersion, clientConsentId, 'denied');
    await clientB.query('COMMIT');
    clientB.release();

    // Transaction "A" (granted) runs second and commits second - the real, legitimate later write.
    const a = await insertEvent(clientA, installationId, policyVersion, clientConsentId, 'granted');
    await clientA.query('COMMIT');
    clientA.release();

    // The precondition this test depends on: A's recorded_at is strictly earlier than B's, while
    // A's event_seq (assigned at actual statement-execution time) is strictly later than B's -
    // i.e. recorded_at and true execution/commit order disagree, by construction.
    expect(a.recordedAt.getTime()).toBeLessThanOrEqual(b.recordedAt.getTime());
    expect(BigInt(a.seq)).toBeGreaterThan(BigInt(b.seq));

    const finalState = await state(installationId, policyVersion, clientConsentId);
    // The real, later-committing write (granted) must be the effective decision. Both
    // website_consent_events rows exist in the correct seq order regardless of this outcome -
    // only website_consent_state (the cache apply_website_consent() maintains) is at risk.
    expect(finalState?.decision).toBe('granted');
    expect(String(finalState?.event_seq)).toBe(a.seq);
  });

  it('equal recorded_at still resolves by event_seq (same-transaction multi-category writes)', async () => {
    const installationId = await installation();
    const policyVersion = await publishedPolicy(installationId);
    const clientConsentId = randomUUID();

    // Two events in the SAME transaction share one recorded_at (frozen at BEGIN); only seq can
    // order them. Insert 'denied' then 'granted' within one transaction, newest (granted) last.
    const client = await tenantClient();
    const first = await insertEvent(client, installationId, policyVersion, clientConsentId, 'denied');
    const second = await insertEvent(client, installationId, policyVersion, clientConsentId, 'granted');
    await client.query('COMMIT');
    client.release();

    expect(first.recordedAt.getTime()).toBe(second.recordedAt.getTime());
    expect(BigInt(second.seq)).toBeGreaterThan(BigInt(first.seq));

    const finalState = await state(installationId, policyVersion, clientConsentId);
    expect(finalState?.decision).toBe('granted');
    expect(String(finalState?.event_seq)).toBe(second.seq);
  });

  it('plain sequential commits track event_seq with no reversal in play (baseline, no bug to trigger)', async () => {
    const installationId = await installation();
    const policyVersion = await publishedPolicy(installationId);
    const clientConsentId = randomUUID();

    const clientFirst = await tenantClient();
    const clientSecond = await tenantClient();

    // Ordinary case: the transaction that both starts and commits first (granted) is genuinely
    // first by every measure - recorded_at, seq and real time all agree. No defect can manifest
    // here; this is the control case the two tests above are contrasted against.
    const first = await insertEvent(clientFirst, installationId, policyVersion, clientConsentId, 'granted');
    await clientFirst.query('COMMIT');
    clientFirst.release();

    const second = await insertEvent(clientSecond, installationId, policyVersion, clientConsentId, 'denied');
    await clientSecond.query('COMMIT');
    clientSecond.release();

    expect(BigInt(second.seq)).toBeGreaterThan(BigInt(first.seq));
    expect(second.recordedAt.getTime()).toBeGreaterThanOrEqual(first.recordedAt.getTime());
    const finalState = await state(installationId, policyVersion, clientConsentId);
    expect(finalState?.decision).toBe('denied');
    expect(String(finalState?.event_seq)).toBe(second.seq);
  });
});
