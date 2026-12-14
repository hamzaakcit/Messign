/**
 * Website consent tables on real Postgres, through the non-bypass engage role.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteConsent.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';

describe.skipIf(!adminUrl)('website consent foundation (real Postgres, non-bypass role)', () => {
  let f: TenancyFixture;
  let A: string;
  let B: string;
  const sql = (org: string, text: string, params: unknown[] = []) =>
    f.engage.withEngageTenant(org, (c) => c.query(text, params));

  async function installation(org: string): Promise<string> {
    const port = 20000 + Math.floor(Math.random() * 40000);
    const row = await sql(
      org,
      `INSERT INTO engage.website_installations (organization_id, origin, environment, label)
       VALUES ($1, $2, 'development', 'Consent') RETURNING id`,
      [org, `http://127.0.0.1:${port}`],
    );
    return String(row.rows[0].id);
  }

  async function draft(org: string, installationId: string, text = 'Store a visitor identifier on this browser.'): Promise<string> {
    const row = await sql(
      org,
      `INSERT INTO engage.website_consent_policies (organization_id, installation_id, policy_text, categories)
       VALUES ($1, $2, $3, ARRAY['essential','analytics']::text[]) RETURNING id`,
      [org, installationId, text],
    );
    return String(row.rows[0].id);
  }

  async function publish(org: string, policyId: string): Promise<number> {
    const row = await sql(org, `SELECT engage.publish_website_consent_policy($1::uuid) AS version`, [policyId]);
    return Number(row.rows[0].version);
  }

  async function visitor(org: string, installationId: string): Promise<string> {
    const id = randomUUID();
    await sql(
      org,
      `INSERT INTO engage.website_visitors (
         id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id
       ) VALUES ($1, $2, $3, $4, $5, 'development', now() + interval '180 days', $6)`,
      [id, org, installationId, `mvi_${randomBytes(6).toString('hex').slice(0, 8)}`, randomBytes(32).toString('hex'), randomUUID()],
    );
    return id;
  }

  async function event(org: string, installationId: string, version: number, input: {
    clientId?: string; requestId?: string; receiptId?: string; category?: string; decision?: string; recordedAt?: string;
  } = {}): Promise<string> {
    const row = await sql(
      org,
      `INSERT INTO engage.website_consent_events (
         organization_id, installation_id, client_consent_id, request_id, receipt_id,
         policy_version, category, decision, source, recorded_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'banner', COALESCE($9::timestamptz, now()))
       RETURNING id, recorded_at`,
      [
        org, installationId, input.clientId ?? randomUUID(), input.requestId ?? randomUUID(), input.receiptId ?? randomUUID(),
        version, input.category ?? 'essential', input.decision ?? 'granted', input.recordedAt ?? null,
      ],
    );
    return String(row.rows[0].id);
  }

  beforeAll(async () => {
    f = await setupTenancyFixture();
    A = f.A.organization.id;
    B = f.B.organization.id;
  }, 90_000);

  afterAll(async () => {
    await f?.teardown();
  });

  it('forces tenant isolation and keeps the marketing ledger unchanged', async () => {
    const flags = await f.admin.query<{ relname: string; forced: boolean }>(
      `SELECT c.relname, c.relforcerowsecurity AS forced
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'engage' AND c.relkind = 'r' AND c.relname LIKE 'website_consent%'
        ORDER BY c.relname`,
    );
    expect(flags.rows.map((row) => row.relname)).toEqual([
      'website_consent_events', 'website_consent_links', 'website_consent_policies', 'website_consent_requests', 'website_consent_state',
    ]);
    expect(flags.rows.every((row) => row.forced)).toBe(true);

    const profile = await sql(A, `INSERT INTO engage.profiles (organization_id, external_id) VALUES ($1, $2) RETURNING id`, [A, `consent-${randomUUID()}`]);
    const profileId = String(profile.rows[0].id);
    await sql(
      A,
      `INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence)
       VALUES ($1, $2, 'email', 'granted', 'web', '{"text_version":"v1"}')`,
      [A, profileId],
    );
    const state = await sql(A, `SELECT status FROM engage.consent_state WHERE organization_id = $1 AND profile_id = $2 AND channel = 'email'`, [A, profileId]);
    expect(state.rows[0].status).toBe('granted');
    await expect(sql(
      A,
      `INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence)
       VALUES ($1, $2, 'essential', 'granted', 'web', '{"text_version":"v1"}')`,
      [A, profileId],
    )).rejects.toThrow(/website_consent|consents_channel_check|check constraint/i);

    const hidden = await sql(B, `SELECT count(*)::int AS n FROM engage.consent_state WHERE profile_id = $1`, [profileId]);
    expect(hidden.rows[0].n).toBe(0);
  });

  it('hides and rejects another tenant on every consent table', async () => {
    const installationId = await installation(A);
    const policyId = await draft(A, installationId);
    const version = await publish(A, policyId);
    const clientId = randomUUID();
    await event(A, installationId, version, { clientId, decision: 'granted' });
    const visitorId = await visitor(A, installationId);
    await sql(
      A,
      `INSERT INTO engage.website_consent_links (
         organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [A, installationId, clientId, visitorId, randomUUID(), version],
    );

    for (const table of ['website_consent_policies', 'website_consent_events', 'website_consent_state', 'website_consent_links']) {
      const seen = await sql(B, `SELECT count(*)::int AS n FROM engage.${table}`);
      expect(seen.rows[0].n).toBe(0);
    }

    await expect(sql(
      B,
      `INSERT INTO engage.website_consent_events (
         organization_id, installation_id, client_consent_id, request_id, receipt_id,
         policy_version, category, decision, source
       ) VALUES ($1, $2, $3, $4, $5, $6, 'analytics', 'granted', 'api')`,
      [A, installationId, randomUUID(), randomUUID(), randomUUID(), version],
    )).rejects.toThrow(/row-level security/);

    await expect(draft(B, installationId)).rejects.toThrow(/row-level security|foreign key/i);
  });

  it('lets only the trigger write current state, ordered by sequence (migration 162)', async () => {
    const installationId = await installation(A);
    const version = await publish(A, await draft(A, installationId));
    const clientId = randomUUID();

    await expect(sql(
      A,
      `INSERT INTO engage.website_consent_state (
         organization_id, installation_id, client_consent_id, policy_version, category, decision, recorded_at, event_seq
       ) VALUES ($1, $2, $3, $4, 'essential', 'granted', now(), 1)`,
      [A, installationId, clientId, version],
    )).rejects.toThrow(/permission denied/);

    const first = randomUUID();
    const second = randomUUID();
    await sql(A, `SELECT 1`, []);
    await f.engage.withEngageTenant(A, async (c) => {
      await c.query(
        `INSERT INTO engage.website_consent_events (
           organization_id, installation_id, client_consent_id, request_id, receipt_id,
           policy_version, category, decision, source
         ) VALUES ($1, $2, $3, $4, $5, $6, 'essential', 'granted', 'banner')`,
        [A, installationId, clientId, first, randomUUID(), version],
      );
      await c.query(
        `INSERT INTO engage.website_consent_events (
           organization_id, installation_id, client_consent_id, request_id, receipt_id,
           policy_version, category, decision, source
         ) VALUES ($1, $2, $3, $4, $5, $6, 'essential', 'withdrawn', 'preferences')`,
        [A, installationId, clientId, second, randomUUID(), version],
      );
    });
    const tied = await sql(
      A,
      `SELECT s.decision, s.event_seq, e.decision AS event_decision
         FROM engage.website_consent_state s
         JOIN engage.website_consent_events e ON e.seq = s.event_seq
        WHERE s.client_consent_id = $1 AND s.category = 'essential'`,
      [clientId],
    );
    expect(tied.rows[0].decision).toBe('withdrawn');
    expect(tied.rows[0].event_decision).toBe('withdrawn');
    const times = await sql(
      A,
      `SELECT count(DISTINCT recorded_at)::int AS n, count(*)::int AS rows,
              (max(seq) > min(seq)) AS ordered
         FROM engage.website_consent_events WHERE client_consent_id = $1`,
      [clientId],
    );
    expect(times.rows[0].n).toBe(1);
    expect(times.rows[0].rows).toBe(2);
    expect(times.rows[0].ordered).toBe(true);

    const newer = await sql(
      A,
      `SELECT id FROM engage.website_consent_events
        WHERE client_consent_id = $1 AND decision = 'withdrawn'`,
      [clientId],
    );
    // Migration 162: apply_website_consent() orders by event_seq alone, not (recorded_at, event_seq).
    // recorded_at is frozen at transaction *start*, so it can be earlier than an event that both
    // started later and committed first - the real bug this migration fixes. seq is assigned when
    // the INSERT actually runs, and every writer of this table is serialized by the installation-row
    // FOR UPDATE lock in recordSubmission(), so seq order always matches real commit order for this
    // table. This insert below (bypassing the stamp trigger to force an old recorded_at, something
    // the messign_engage app role can never do) now correctly wins: it is the latest row by seq,
    // which is what the ordering contract is keyed on, regardless of what recorded_at claims.
    await f.admin.query('ALTER TABLE engage.website_consent_events DISABLE TRIGGER website_consent_events_stamp');
    try {
      await f.admin.query(
        `INSERT INTO engage.website_consent_events (
           organization_id, installation_id, client_consent_id, request_id, receipt_id,
           policy_version, category, decision, source, recorded_at
         ) VALUES ($1, $2, $3, $4, $5, $6, 'essential', 'granted', 'api', now() - interval '2 days')`,
        [A, installationId, clientId, randomUUID(), randomUUID(), version],
      );
    } finally {
      await f.admin.query('ALTER TABLE engage.website_consent_events ENABLE TRIGGER website_consent_events_stamp');
    }
    const kept = await sql(
      A,
      `SELECT decision, event_seq FROM engage.website_consent_state WHERE client_consent_id = $1 AND category = 'essential'`,
      [clientId],
    );
    expect(kept.rows[0].decision).toBe('granted');
    const forged = await event(A, installationId, version, { clientId, decision: 'denied', recordedAt: '2000-01-01T00:00:00Z' });
    const stored = await sql(A, `SELECT recorded_at FROM engage.website_consent_events WHERE id = $1`, [forged]);
    expect(new Date(stored.rows[0].recorded_at).getFullYear()).toBeGreaterThan(2000);
    expect(newer.rows[0].id).toBeTruthy();
  });

  it('rejects event updates, duplicate requests, and direct state changes', async () => {
    const installationId = await installation(A);
    const version = await publish(A, await draft(A, installationId));
    const requestId = randomUUID();
    const id = await event(A, installationId, version, { requestId, category: 'analytics', decision: 'denied' });
    await expect(sql(A, `UPDATE engage.website_consent_events SET decision = 'granted' WHERE id = $1`, [id])).rejects.toThrow(/permission denied/);
    await expect(sql(A, `DELETE FROM engage.website_consent_events WHERE id = $1`, [id])).rejects.toThrow(/permission denied/);
    await expect(event(A, installationId, version, { requestId, category: 'analytics', decision: 'granted' })).rejects.toThrow(/duplicate key|unique/i);
    await expect(sql(A, `UPDATE engage.website_consent_state SET decision = 'granted' WHERE installation_id = $1`, [installationId])).rejects.toThrow(/permission denied/);
    await expect(sql(A, `DELETE FROM engage.website_consent_state WHERE installation_id = $1`, [installationId])).rejects.toThrow(/permission denied/);

    const other = await event(A, installationId, version, { requestId, category: 'personalization', decision: 'granted' });
    expect(other).toMatch(/^[0-9a-f-]{36}$/);
    const absent = await sql(
      A,
      `SELECT count(*)::int AS n FROM engage.website_consent_state
        WHERE installation_id = $1 AND category = 'website_marketing'`,
      [installationId],
    );
    expect(absent.rows[0].n).toBe(0);
  });

  it('publishes one immutable version at a time', async () => {
    const installationId = await installation(A);
    const first = await draft(A, installationId, 'Version one text');
    const second = await draft(A, installationId, 'Version two text');
    expect(await publish(A, first)).toBe(1);
    expect(await publish(A, second)).toBe(2);

    const rows = await sql(
      A,
      `SELECT status, version_number, text_hash FROM engage.website_consent_policies
        WHERE installation_id = $1 ORDER BY version_number NULLS FIRST`,
      [installationId],
    );
    expect(rows.rows.map((row) => row.status)).toEqual(['retired', 'published']);
    expect(rows.rows.map((row) => Number(row.version_number))).toEqual([1, 2]);
    expect(String(rows.rows[1].text_hash)).toMatch(/^[0-9a-f]{64}$/);
    expect(rows.rows[0].text_hash).not.toBe(rows.rows[1].text_hash);

    await expect(sql(
      A,
      `UPDATE engage.website_consent_policies SET policy_text = 'changed' WHERE id = $1`,
      [second],
    )).rejects.toThrow(/immutable/);
    await expect(sql(
      A,
      `UPDATE engage.website_consent_policies SET categories = ARRAY['essential']::text[] WHERE installation_id = $1 AND status = 'retired'`,
      [installationId],
    )).rejects.toThrow(/immutable/);
    await expect(sql(
      A,
      `UPDATE engage.website_consent_policies SET status = 'published' WHERE id = $1`,
      [first],
    )).rejects.toThrow(/permission denied/);
    await expect(sql(
      A,
      `INSERT INTO engage.website_consent_policies (organization_id, installation_id, status, version_number, policy_text, categories)
       VALUES ($1, $2, 'published', 3, 'skip the function', ARRAY['essential']::text[])`,
      [A, installationId],
    )).rejects.toThrow(/inserted as drafts/);

    const editable = await draft(A, installationId, 'still a draft');
    await sql(A, `UPDATE engage.website_consent_policies SET policy_text = 'revised draft' WHERE id = $1`, [editable]);
    const revised = await sql(A, `SELECT policy_text, version_number FROM engage.website_consent_policies WHERE id = $1`, [editable]);
    expect(revised.rows[0].policy_text).toBe('revised draft');
    expect(revised.rows[0].version_number).toBeNull();

    await expect(publish(B, second)).rejects.toThrow(/draft consent policy not found/);
  });

  it('binds one receipt and one visitor, and keeps events when the visitor is deleted', async () => {
    const installationId = await installation(A);
    const version = await publish(A, await draft(A, installationId));
    const clientId = randomUUID();
    const receiptId = randomUUID();
    await event(A, installationId, version, { clientId, receiptId, decision: 'granted' });
    const visitorId = await visitor(A, installationId);
    const otherVisitor = await visitor(A, installationId);
    await sql(
      A,
      `INSERT INTO engage.website_consent_links (
         organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [A, installationId, clientId, visitorId, receiptId, version],
    );

    await expect(sql(
      A,
      `INSERT INTO engage.website_consent_links (
         organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [A, installationId, randomUUID(), otherVisitor, receiptId, version],
    )).rejects.toThrow(/duplicate key|unique/i);
    await expect(sql(
      A,
      `INSERT INTO engage.website_consent_links (
         organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [A, installationId, randomUUID(), visitorId, randomUUID(), version],
    )).rejects.toThrow(/duplicate key|unique/i);
    await expect(sql(
      A,
      `UPDATE engage.website_consent_links SET visitor_id = $2
        WHERE organization_id = $1 AND client_consent_id = $3`,
      [A, otherVisitor, clientId],
    )).rejects.toThrow(/permission denied/);
    await expect(sql(
      A,
      `UPDATE engage.website_consent_links SET receipt_id = $2 WHERE client_consent_id = $1`,
      [clientId, randomUUID()],
    )).rejects.toThrow(/permission denied/);

    const before = await sql(A, `SELECT count(*)::int AS n FROM engage.website_consent_events WHERE client_consent_id = $1`, [clientId]);
    await sql(A, `DELETE FROM engage.website_visitors WHERE id = $1`, [visitorId]);
    const link = await sql(A, `SELECT visitor_id FROM engage.website_consent_links WHERE client_consent_id = $1`, [clientId]);
    const after = await sql(A, `SELECT count(*)::int AS n FROM engage.website_consent_events WHERE client_consent_id = $1`, [clientId]);
    expect(link.rows[0].visitor_id).toBeNull();
    expect(after.rows[0].n).toBe(before.rows[0].n);

    const column = await f.admin.query(
      `SELECT has_column_privilege('messign_engage', 'engage.website_consent_links', 'visitor_id', 'UPDATE') AS visitor_id,
              has_column_privilege('messign_engage', 'engage.website_consent_links', 'client_consent_id', 'UPDATE') AS subject,
              has_table_privilege('messign_engage', 'engage.website_consent_events', 'DELETE') AS event_delete,
              has_table_privilege('messign_engage', 'engage.website_consent_state', 'INSERT') AS state_insert`,
    );
    expect(column.rows[0]).toMatchObject({ visitor_id: false, subject: false, event_delete: false, state_insert: false });
  });

  it('retires a published policy only inside the publish function', async () => {
    const installationId = await installation(A);
    const first = await draft(A, installationId, 'Version one text');
    expect(await publish(A, first)).toBe(1);
    const replacement = await draft(A, installationId, 'Version two text');

    await expect(f.engage.withEngageTenant(A, async (c) => {
      await c.query("SELECT set_config('engage.consent_policy_publish', '1', true)");
      await c.query(`UPDATE engage.website_consent_policies SET status = 'retired' WHERE id = $1`, [first]);
    })).rejects.toThrow(/permission denied/);
    await expect(sql(
      A,
      `UPDATE engage.website_consent_policies
          SET status = 'published', version_number = 9, published_at = now()
        WHERE id = $1`,
      [replacement],
    )).rejects.toThrow(/permission denied/);

    const incomplete = await sql(
      A,
      `INSERT INTO engage.website_consent_policies (organization_id, installation_id, policy_text, categories)
       VALUES ($1, $2, '', ARRAY[]::text[]) RETURNING id`,
      [A, installationId],
    );
    await expect(publish(A, String(incomplete.rows[0].id))).rejects.toThrow(/incomplete/);
    const afterEarlyFailure = await sql(
      A,
      `SELECT status FROM engage.website_consent_policies WHERE id = $1`,
      [first],
    );
    expect(afterEarlyFailure.rows[0].status).toBe('published');

    await f.admin.query(`
      CREATE OR REPLACE FUNCTION engage.website_consent_publish_probe() RETURNS trigger
      LANGUAGE plpgsql AS $fn$
      BEGIN
        IF current_setting('engage.consent_publish_probe', true) = '1'
           AND OLD.status = 'draft' AND NEW.status = 'published' THEN
          RAISE EXCEPTION 'forced publish failure' USING ERRCODE = 'P0001';
        END IF;
        RETURN NEW;
      END $fn$;
      DROP TRIGGER IF EXISTS website_consent_policies_probe ON engage.website_consent_policies;
      CREATE TRIGGER website_consent_policies_probe
        BEFORE UPDATE ON engage.website_consent_policies
        FOR EACH ROW EXECUTE FUNCTION engage.website_consent_publish_probe();
    `);
    try {
      await expect(f.engage.withEngageTenant(A, async (c) => {
        await c.query("SELECT set_config('engage.consent_publish_probe', '1', true)");
        await c.query(`SELECT engage.publish_website_consent_policy($1::uuid)`, [replacement]);
      })).rejects.toThrow(/forced publish failure/);
    } finally {
      await f.admin.query(`
        DROP TRIGGER IF EXISTS website_consent_policies_probe ON engage.website_consent_policies;
        DROP FUNCTION IF EXISTS engage.website_consent_publish_probe();
      `);
    }
    const afterForcedFailure = await sql(
      A,
      `SELECT id, status, version_number FROM engage.website_consent_policies
        WHERE installation_id = $1 ORDER BY version_number NULLS FIRST`,
      [installationId],
    );
    expect(afterForcedFailure.rows.map((row) => row.status)).toEqual(['draft', 'draft', 'published']);
    expect(afterForcedFailure.rows.filter((row) => row.status === 'published')).toHaveLength(1);
    expect(String(afterForcedFailure.rows.find((row) => row.id === first)?.status)).toBe('published');

    await sql(A, `UPDATE engage.website_consent_policies SET policy_text = 'Revised replacement' WHERE id = $1`, [replacement]);
    const revised = await sql(A, `SELECT policy_text, status FROM engage.website_consent_policies WHERE id = $1`, [replacement]);
    expect(revised.rows[0].policy_text).toBe('Revised replacement');
    expect(revised.rows[0].status).toBe('draft');
    await expect(publish(B, replacement)).rejects.toThrow(/draft consent policy not found/);

    expect(await publish(A, replacement)).toBe(2);
    const done = await sql(
      A,
      `SELECT status FROM engage.website_consent_policies
        WHERE installation_id = $1 AND status = 'published'`,
      [installationId],
    );
    expect(done.rows).toHaveLength(1);
    const retired = await sql(A, `SELECT status FROM engage.website_consent_policies WHERE id = $1`, [first]);
    expect(retired.rows[0].status).toBe('retired');

    const privileges = await f.admin.query(
      `SELECT has_column_privilege('messign_engage', 'engage.website_consent_policies', 'policy_text', 'UPDATE') AS text,
              has_column_privilege('messign_engage', 'engage.website_consent_policies', 'status', 'UPDATE') AS status`,
    );
    expect(privileges.rows[0]).toMatchObject({ text: true, status: false });
  });

  it('keeps a consent link attached until the visitor row is deleted', async () => {
    const installationId = await installation(A);
    const version = await publish(A, await draft(A, installationId));
    const clientId = randomUUID();
    const visitorId = await visitor(A, installationId);
    const otherVisitor = await visitor(A, installationId);
    await event(A, installationId, version, { clientId, decision: 'granted' });
    await sql(
      A,
      `INSERT INTO engage.website_consent_links (
         organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [A, installationId, clientId, visitorId, randomUUID(), version],
    );

    await expect(sql(
      A,
      `UPDATE engage.website_consent_links SET visitor_id = NULL WHERE client_consent_id = $1`,
      [clientId],
    )).rejects.toThrow(/permission denied/);
    await expect(sql(
      A,
      `UPDATE engage.website_consent_links SET visitor_id = $2 WHERE client_consent_id = $1`,
      [clientId, otherVisitor],
    )).rejects.toThrow(/permission denied/);
    await expect(f.admin.query(
      `UPDATE engage.website_consent_links SET visitor_id = NULL WHERE client_consent_id = $1`,
      [clientId],
    )).rejects.toThrow(/cannot be detached/);
    await expect(f.admin.query(
      `UPDATE engage.website_consent_links SET visitor_id = $2 WHERE client_consent_id = $1`,
      [clientId, otherVisitor],
    )).rejects.toThrow(/cannot be rebound/);

    const before = await sql(
      A,
      `SELECT
         (SELECT count(*)::int FROM engage.website_consent_events WHERE client_consent_id = $1) AS events,
         (SELECT decision FROM engage.website_consent_state WHERE client_consent_id = $1 AND category = 'essential') AS decision`,
      [clientId],
    );
    const hiddenDelete = await sql(B, `DELETE FROM engage.website_visitors WHERE id = $1`, [visitorId]);
    expect(hiddenDelete.rowCount).toBe(0);
    await expect(sql(
      B,
      `UPDATE engage.website_consent_links SET visitor_id = NULL WHERE client_consent_id = $1`,
      [clientId],
    )).rejects.toThrow(/permission denied/);
    const stillBound = await sql(A, `SELECT visitor_id FROM engage.website_consent_links WHERE client_consent_id = $1`, [clientId]);
    expect(stillBound.rows[0].visitor_id).toBe(visitorId);

    await sql(A, `DELETE FROM engage.website_visitors WHERE id = $1`, [visitorId]);
    const after = await sql(
      A,
      `SELECT l.visitor_id,
              (SELECT count(*)::int FROM engage.website_consent_events WHERE client_consent_id = $1) AS events,
              (SELECT decision FROM engage.website_consent_state WHERE client_consent_id = $1 AND category = 'essential') AS decision
         FROM engage.website_consent_links l
        WHERE l.client_consent_id = $1`,
      [clientId],
    );
    expect(after.rows[0].visitor_id).toBeNull();
    expect(after.rows[0].events).toBe(before.rows[0].events);
    expect(after.rows[0].decision).toBe(before.rows[0].decision);
  });

  it('leaves visitor revoke columns and marketing rows untouched', async () => {
    const installationId = await installation(A);
    const visitorId = await visitor(A, installationId);
    const row = await sql(
      A,
      `SELECT storage_withdrawn_at, revoked_at, revoked_by, visitor_hash FROM engage.website_visitors WHERE id = $1`,
      [visitorId],
    );
    expect(row.rows[0].storage_withdrawn_at).toBeNull();
    expect(row.rows[0].revoked_at).toBeNull();
    expect(row.rows[0].revoked_by).toBeNull();
    expect(String(row.rows[0].visitor_hash)).toMatch(/^[0-9a-f]{64}$/);
    const events = await sql(A, `SELECT count(*)::int AS n FROM engage.website_consent_events WHERE installation_id = $1`, [installationId]);
    expect(events.rows[0].n).toBe(0);
  });
});
