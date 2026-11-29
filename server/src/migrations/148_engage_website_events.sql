-- Phase 6a: website events. A new table, not a profile_id row in engage.events (WP-08): an anonymous
-- website visitor is not a CRM profile, and engage.events' profile_id NOT NULL / journey-trigger outbox
-- are load-bearing for that system and are not touched here.
--
-- Partitioned by occurred_at, same monthly scheme and accepted window as engage.events (migration 114):
-- engage.ensure_website_event_partition mirrors engage.ensure_event_partition exactly, under its own name
-- and its own partition table prefix, so the two cannot collide.
--
-- visitor_id is deliberately not a foreign key to website_visitors: a visitor row can be deleted by
-- retention (30 days after revoke/withdrawal, migration 147) while its historical events are kept for
-- the tenant's own retention window. An orphaned visitor_id is expected, not an integrity failure.
--
-- client_consent_id is required: an event with no consent subject could not have passed the consent
-- gate that authorized it (server/src/engage/website/events.ts), so there is nothing to attribute it to.

CREATE OR REPLACE FUNCTION engage.ensure_website_event_partition(ts timestamptz) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
DECLARE
  month_start timestamptz := date_trunc('month', ts AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  month_end timestamptz := month_start + interval '1 month';
  part text := format('website_events_%s', to_char(month_start AT TIME ZONE 'UTC', 'YYYYMM'));
BEGIN
  IF ts < now() - interval '400 days' OR ts > now() + interval '2 days' THEN
    RAISE EXCEPTION 'event timestamp outside the accepted window' USING ERRCODE = '22008';
  END IF;
  IF to_regclass(format('engage.%I', part)) IS NOT NULL THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(7040803);
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'engage' AND c.relname = part) THEN RETURN; END IF;
  EXECUTE format('CREATE TABLE engage.%I PARTITION OF engage.website_events FOR VALUES FROM (%L) TO (%L)', part, month_start, month_end);
  EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', part);
  EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', part);
  EXECUTE format('CREATE POLICY tenant_isolation ON engage.%I FOR ALL
    USING (organization_id = engage.current_org_id()) WITH CHECK (organization_id = engage.current_org_id())', part);
  EXECUTE format('REVOKE ALL ON engage.%I FROM PUBLIC, messign_engage', part);
END $$;
REVOKE ALL ON FUNCTION engage.ensure_website_event_partition(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.ensure_website_event_partition(timestamptz) TO messign_engage;

CREATE TABLE IF NOT EXISTS engage.website_event_keys (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  client_event_id text NOT NULL CHECK (char_length(client_event_id) BETWEEN 1 AND 200),
  event_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (installation_id, client_event_id),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS engage.website_events (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  installation_id uuid NOT NULL,
  visitor_id uuid,
  client_consent_id uuid NOT NULL,
  client_event_id text NOT NULL CHECK (char_length(client_event_id) BETWEEN 1 AND 200),
  name text NOT NULL CHECK (name ~ '^[a-z][a-z0-9_]{0,63}$'),
  category text NOT NULL CHECK (category IN ('analytics', 'personalization', 'website_marketing')),
  policy_version integer NOT NULL CHECK (policy_version > 0),
  properties jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(properties) = 'object'),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, id, occurred_at),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
) PARTITION BY RANGE (occurred_at);

CREATE INDEX IF NOT EXISTS website_events_installation_idx ON engage.website_events (organization_id, installation_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS website_events_name_idx ON engage.website_events (organization_id, installation_id, name, occurred_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['website_event_keys', 'website_events'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON engage.%I FOR ALL
      USING (organization_id = engage.current_org_id())
      WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;

-- Immutable, same as engage.events/event_keys: the engage role can insert and read, never update or delete.
REVOKE UPDATE, DELETE ON engage.website_event_keys, engage.website_events FROM messign_engage;

-- website_quota_buckets.event_count was reserved since migration 141; this is its first write
-- (server/src/engage/website/quota.ts's consumeEventQuotaOn).

-- The current month's partition exists from the start; later ones are created on first use, and the
-- partition-maintenance job (server/src/engage/partitions.ts) keeps the next two days ready ahead of time.
SELECT engage.ensure_website_event_partition(now());
SELECT engage.ensure_website_event_partition(now() + interval '1 day');
