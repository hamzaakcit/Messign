-- Phase 7c: push campaigns (schema only — no API until 7d), the per-recipient send ledger, and the
-- dispatch work-list function. A send is always revalidated against live consent and subscription status
-- at dispatch time (read fresh from website_push_subscriptions/website_consent_links), never from a
-- snapshot taken when the send was queued.

CREATE TABLE IF NOT EXISTS engage.website_push_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  body text CHECK (body IS NULL OR char_length(body) <= 2000),
  icon_url text CHECK (icon_url IS NULL OR char_length(icon_url) <= 2000),
  image_url text CHECK (image_url IS NULL OR char_length(image_url) <= 2000),
  destination_url text CHECK (destination_url IS NULL OR char_length(destination_url) <= 2000),
  actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  audience_rule jsonb NOT NULL DEFAULT '{"all": true}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sending', 'paused', 'completed', 'canceled')),
  scheduled_at timestamptz,
  timezone text NOT NULL DEFAULT 'UTC' CHECK (char_length(timezone) BETWEEN 1 AND 64),
  idempotency_key text CHECK (idempotency_key IS NULL OR idempotency_key ~ '^[A-Za-z0-9_-]{8,128}$'),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  UNIQUE (installation_id, idempotency_key),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS website_push_campaigns_org_idx ON engage.website_push_campaigns (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS engage.website_push_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  campaign_id uuid NOT NULL,
  subscription_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'accepted', 'failed', 'clicked')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  provider_status_code integer,
  error_code text CHECK (error_code IS NULL OR char_length(error_code) <= 64),
  clicked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, subscription_id),
  FOREIGN KEY (campaign_id, organization_id)
    REFERENCES engage.website_push_campaigns (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (subscription_id, organization_id)
    REFERENCES engage.website_push_subscriptions (id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS website_push_sends_due_idx
  ON engage.website_push_sends (organization_id, next_attempt_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS website_push_sends_campaign_idx ON engage.website_push_sends (campaign_id);

-- The clientConsentId a subscription was created or last re-subscribed under — read live at dispatch
-- time for the consent recheck, never cached past that one query. Nullable: rows from before this column
-- existed simply can never pass the recheck, which is the safe default (no send, not a crash).
ALTER TABLE engage.website_push_subscriptions ADD COLUMN IF NOT EXISTS client_consent_id uuid;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['website_push_campaigns', 'website_push_sends'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON engage.%I FOR ALL
         USING (organization_id = engage.current_org_id())
         WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;

-- Finds which tenants have a queued, due send — same shape as website_events_rollup_work (migration 149)
-- and visitor_retention_work (migration 147): SECURITY DEFINER, STABLE, ids only.
CREATE OR REPLACE FUNCTION engage.website_push_dispatch_work(p_limit integer) RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT DISTINCT organization_id FROM engage.website_push_sends WHERE status = 'queued' AND next_attempt_at <= now() LIMIT p_limit
$$;
REVOKE ALL ON FUNCTION engage.website_push_dispatch_work(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.website_push_dispatch_work(integer) TO messign_engage;
