-- Phase 6c: daily rollup of engage.website_events, so the dashboard never scans raw events.
--
-- Recomputed, not incremented: engage.website_events_rollup_work finds which (installation, day,
-- event name) buckets have anything newly *received* in the last two hours (received_at, not
-- occurred_at — a retried or backdated client submission still needs its bucket recomputed even
-- though its own occurred_at is not "recent"), then the job fully recounts each touched bucket from
-- scratch and upserts it. Idempotent by construction: re-running never double-counts, because each
-- write replaces the bucket's count rather than adding to it.

CREATE TABLE IF NOT EXISTS engage.website_event_daily_stats (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  day date NOT NULL,
  event_name text NOT NULL CHECK (event_name ~ '^[a-z][a-z0-9_]{0,63}$'),
  event_count integer NOT NULL DEFAULT 0 CHECK (event_count >= 0),
  unique_visitors integer NOT NULL DEFAULT 0 CHECK (unique_visitors >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (installation_id, day, event_name),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS website_event_daily_stats_org_idx
  ON engage.website_event_daily_stats (organization_id, installation_id, day DESC);

ALTER TABLE engage.website_event_daily_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.website_event_daily_stats FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.website_event_daily_stats;
CREATE POLICY tenant_isolation ON engage.website_event_daily_stats FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());

-- The application role reads its own tenant's rows (dashboard) and upserts them (the rollup job, which
-- runs inside withEngageTenant like every other engage write — this table is not written by a
-- SECURITY DEFINER function, unlike the partition and retention work-list functions).
REVOKE DELETE ON engage.website_event_daily_stats FROM messign_engage;
GRANT SELECT, INSERT, UPDATE ON engage.website_event_daily_stats TO messign_engage;

-- Finds which tenants have anything for the rollup job to look at, the same shape as
-- engage.visitor_retention_work (migration 147): SECURITY DEFINER, STABLE, returns only an id.
CREATE OR REPLACE FUNCTION engage.website_events_rollup_work(p_limit integer) RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT DISTINCT organization_id FROM engage.website_events WHERE received_at >= now() - interval '2 hours' LIMIT p_limit
$$;
REVOKE ALL ON FUNCTION engage.website_events_rollup_work(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.website_events_rollup_work(integer) TO messign_engage;
