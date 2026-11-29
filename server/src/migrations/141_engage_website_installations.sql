-- Session 1: website installations, publishable site keys, verification evidence,
-- test-browser enrollments and resolve quotas.
-- No organization and no origin is inserted. messign.com is not special here.
-- Every table: organization_id NOT NULL, ENABLE + FORCE RLS, tenant policy.
-- Two extra SELECT policies, both transaction-local and set only by engage code:
--   site_keys by hash (the browser presents msk_ before any tenant is known)
--   installations by exact origin + environment (CORS preflight has no site key)

CREATE TABLE IF NOT EXISTS engage.website_installations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  origin text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('development', 'staging', 'production')),
  mode text NOT NULL DEFAULT 'test' CHECK (mode IN ('test', 'live')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'disabled')),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'verified', 'expired')),
  verified_at timestamptz,
  verification_expires_at timestamptz,
  verification_challenge_hash text CHECK (verification_challenge_hash IS NULL OR verification_challenge_hash ~ '^[0-9a-f]{64}$'),
  verification_challenge_expires_at timestamptz,
  verification_challenge_set_at timestamptz,
  activated_at timestamptz,
  disabled_at timestamptz,
  label text CHECK (label IS NULL OR char_length(label) BETWEEN 1 AND 100),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (mode <> 'live' OR (status = 'active' AND verification_status = 'verified')),
  CHECK (verification_status <> 'verified' OR verification_expires_at IS NOT NULL),
  CONSTRAINT website_installations_origin_ok CHECK (
    char_length(origin) BETWEEN 8 AND 200
    AND origin = lower(origin)
    AND (
      (
        origin ~ '^https://[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+(:[0-9]{1,5})?$'
        AND origin !~ '^https://([0-9]{1,3}\.){3}[0-9]{1,3}(:[0-9]+)?$'
        AND origin !~ 'localhost'
        AND origin !~ '\.local(:[0-9]+)?$'
      )
      OR (
        environment = 'development'
        AND origin ~ '^http://(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$'
      )
    )
  ),
  UNIQUE (id, organization_id),
  UNIQUE (organization_id, origin, environment)
);

-- One active claim per origin and environment, across tenants.
CREATE UNIQUE INDEX IF NOT EXISTS website_installations_one_active_origin
  ON engage.website_installations (origin, environment) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS website_installations_org_idx
  ON engage.website_installations (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS engage.site_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  key_prefix text NOT NULL CHECK (key_prefix ~ '^msk_[A-Za-z0-9_-]{8}$'),
  key_hash text NOT NULL UNIQUE CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  replaces_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  last_used_at timestamptz,
  UNIQUE (id, organization_id),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (replaces_id, organization_id)
    REFERENCES engage.site_keys (id, organization_id)
);

CREATE INDEX IF NOT EXISTS site_keys_installation_idx ON engage.site_keys (installation_id, created_at DESC);

CREATE TABLE IF NOT EXISTS engage.installation_test_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  browser_prefix text NOT NULL CHECK (browser_prefix ~ '^mbt_[A-Za-z0-9_-]{8}$'),
  browser_id_hash text NOT NULL CHECK (browser_id_hash ~ '^[0-9a-f]{64}$'),
  grant_scope text NOT NULL DEFAULT 'test' CHECK (grant_scope = 'test'),
  label text CHECK (label IS NULL OR char_length(label) BETWEEN 1 AND 100),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  UNIQUE (installation_id, browser_id_hash)
);

CREATE INDEX IF NOT EXISTS installation_test_enrollments_org_idx
  ON engage.installation_test_enrollments (organization_id, installation_id);

CREATE TABLE IF NOT EXISTS engage.website_verification_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  method text NOT NULL CHECK (method IN ('dns', 'file')),
  passed boolean NOT NULL,
  code text NOT NULL CHECK (char_length(code) BETWEEN 1 AND 64),
  checked_by uuid,
  checked_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS website_verification_checks_inst_idx
  ON engage.website_verification_checks (installation_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS engage.website_quota_buckets (
  organization_id uuid NOT NULL,
  installation_id uuid NOT NULL,
  day date NOT NULL,
  resolve_count integer NOT NULL DEFAULT 0 CHECK (resolve_count >= 0),
  event_count integer NOT NULL DEFAULT 0 CHECK (event_count >= 0),
  PRIMARY KEY (installation_id, day),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS website_quota_buckets_org_idx ON engage.website_quota_buckets (organization_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'website_installations', 'site_keys', 'installation_test_enrollments',
    'website_verification_checks', 'website_quota_buckets'
  ] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON engage.%I FOR ALL
         USING (organization_id = engage.current_org_id())
         WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS site_key_lookup ON engage.site_keys;
CREATE POLICY site_key_lookup ON engage.site_keys FOR SELECT
  USING (key_hash = NULLIF(current_setting('engage.lookup_site_key_hash', true), ''));

DROP POLICY IF EXISTS website_origin_lookup ON engage.website_installations;
CREATE POLICY website_origin_lookup ON engage.website_installations FOR SELECT
  USING (
    origin = NULLIF(current_setting('engage.lookup_origin', true), '')
    AND environment = NULLIF(current_setting('engage.lookup_environment', true), '')
    AND status <> 'disabled'
  );

-- Evidence is append-only. Default privileges from migration 111 granted everything.
REVOKE UPDATE, DELETE ON engage.website_verification_checks FROM messign_engage;
GRANT SELECT, INSERT ON engage.website_verification_checks TO messign_engage;
