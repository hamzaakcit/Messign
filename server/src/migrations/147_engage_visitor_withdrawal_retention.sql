-- Phase 3: the hourly retention wake-up also has to see visitors whose essential
-- storage was withdrawn. The 30-day delete itself runs in the tenant transaction.
-- CREATE OR REPLACE keeps the existing execute grant.

CREATE INDEX IF NOT EXISTS website_visitors_withdrawn_due_idx
  ON engage.website_visitors (organization_id, storage_withdrawn_at)
  WHERE storage_withdrawn_at IS NOT NULL;

CREATE OR REPLACE FUNCTION engage.visitor_retention_work(p_limit integer)
RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT DISTINCT v.organization_id
    FROM engage.website_visitors v
   WHERE (v.recovery_ciphertext IS NOT NULL AND v.recovery_expires_at <= now())
      OR (v.revoked_at IS NOT NULL AND v.revoked_at < now() - interval '30 days')
      OR (v.revoked_at IS NULL AND v.expires_at < now() - interval '30 days')
      OR (v.storage_withdrawn_at IS NOT NULL AND v.storage_withdrawn_at < now() - interval '30 days')
   ORDER BY v.organization_id
   LIMIT LEAST(GREATEST(p_limit, 1), 100)
$$;
