-- Session A: anonymous website visitors. The raw mvi_ token is never stored.
-- Lookup is the SHA-256 hash. A one-hour recovery copy is AES-256-GCM ciphertext
-- (seal in engage/crypto.ts), wiped by the API when the hour ends and by the hourly job.
-- No profile, consent, or event rows. Issuance stays off in the application.

CREATE TABLE IF NOT EXISTS engage.website_visitors (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  token_prefix text NOT NULL CHECK (token_prefix ~ '^mvi_[A-Za-z0-9_-]{8}$'),
  visitor_hash text NOT NULL CHECK (visitor_hash ~ '^[0-9a-f]{64}$'),
  environment text NOT NULL CHECK (environment IN ('development', 'staging', 'production')),
  created_at timestamptz NOT NULL DEFAULT now(),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  creation_id uuid NOT NULL,
  recovery_ciphertext bytea,
  recovery_key_id text,
  recovery_expires_at timestamptz,
  UNIQUE (id, organization_id),
  UNIQUE (installation_id, visitor_hash),
  UNIQUE (installation_id, creation_id),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  CHECK (expires_at > created_at),
  CHECK (recovery_key_id IS NULL OR recovery_key_id ~ '^[a-z0-9_-]{1,16}$'),
  CHECK (
    (recovery_ciphertext IS NULL AND recovery_key_id IS NULL AND recovery_expires_at IS NULL)
    OR (recovery_ciphertext IS NOT NULL AND recovery_key_id IS NOT NULL AND recovery_expires_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS website_visitors_org_idx
  ON engage.website_visitors (organization_id, installation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS website_visitors_recovery_due_idx
  ON engage.website_visitors (organization_id, recovery_expires_at)
  WHERE recovery_ciphertext IS NOT NULL;
CREATE INDEX IF NOT EXISTS website_visitors_revoked_due_idx
  ON engage.website_visitors (organization_id, revoked_at)
  WHERE revoked_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS website_visitors_expired_due_idx
  ON engage.website_visitors (organization_id, expires_at)
  WHERE revoked_at IS NULL;

ALTER TABLE engage.website_quota_buckets
  ADD COLUMN IF NOT EXISTS visitor_count integer NOT NULL DEFAULT 0 CHECK (visitor_count >= 0);

ALTER TABLE engage.website_visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.website_visitors FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.website_visitors;
CREATE POLICY tenant_isolation ON engage.website_visitors FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON engage.website_visitors TO messign_engage;

-- Identifiers only, for the hourly retention wake-up. The engage role cannot bypass RLS, so this
-- runs as the migration owner, which must be a superuser or have BYPASSRLS (true on Railway and
-- in the test harness). The deletes themselves run later inside each tenant's transaction.
CREATE OR REPLACE FUNCTION engage.visitor_retention_work(p_limit integer)
RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT DISTINCT v.organization_id
    FROM engage.website_visitors v
   WHERE (v.recovery_ciphertext IS NOT NULL AND v.recovery_expires_at <= now())
      OR (v.revoked_at IS NOT NULL AND v.revoked_at < now() - interval '30 days')
      OR (v.revoked_at IS NULL AND v.expires_at < now() - interval '30 days')
   ORDER BY v.organization_id
   LIMIT LEAST(GREATEST(p_limit, 1), 100)
$$;

REVOKE ALL ON FUNCTION engage.visitor_retention_work(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.visitor_retention_work(integer) TO messign_engage;
