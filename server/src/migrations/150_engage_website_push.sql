-- Phase 7a: website push subscriptions and per-installation VAPID keys.
-- A push subscription belongs to a website visitor, not a CRM profile (same reasoning as
-- website_events vs engage.events): engage.messages/campaigns stay untouched.

CREATE TABLE IF NOT EXISTS engage.website_push_vapid_keys (
  organization_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  public_key text NOT NULL CHECK (char_length(public_key) BETWEEN 1 AND 200),
  secret_ciphertext bytea NOT NULL,
  wrapped_data_key bytea NOT NULL,
  key_id text NOT NULL,
  fingerprint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (installation_id),
  UNIQUE (installation_id, organization_id),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS engage.website_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  visitor_id uuid NOT NULL,
  endpoint_hash text NOT NULL CHECK (endpoint_hash ~ '^[0-9a-f]{64}$'),
  secret_ciphertext bytea NOT NULL,
  key_id text NOT NULL,
  browser_hint text CHECK (browser_hint IS NULL OR char_length(browser_hint) <= 40),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'invalid', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_delivered_at timestamptz,
  last_failed_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz,
  CHECK (status = 'active' OR revoked_at IS NOT NULL OR status IN ('expired', 'invalid')),
  UNIQUE (id, organization_id),
  UNIQUE (installation_id, endpoint_hash),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (visitor_id, organization_id)
    REFERENCES engage.website_visitors (id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS website_push_subscriptions_visitor_idx
  ON engage.website_push_subscriptions (installation_id, visitor_id);
CREATE INDEX IF NOT EXISTS website_push_subscriptions_org_idx
  ON engage.website_push_subscriptions (organization_id, created_at DESC);

ALTER TABLE engage.website_quota_buckets
  ADD COLUMN IF NOT EXISTS push_subscribe_count integer NOT NULL DEFAULT 0 CHECK (push_subscribe_count >= 0);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['website_push_vapid_keys', 'website_push_subscriptions'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON engage.%I FOR ALL
         USING (organization_id = engage.current_org_id())
         WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;
