-- Automatic renewal of the website domain proof (ADR-032).
-- Until now only the hash of the CURRENT challenge was kept, and a challenge expires after 24 hours, so the record that
-- passed could never be looked at again and every website lapsed 30 days after its check.
--   * verification_proof_hash / verification_proof_method remember which proof passed: the sha256 of its token and where it
--     was found. A new challenge does not touch them; only a check that passes does. The token itself is still not stored.
--   * The scheduler has no tenant, so RLS shows it no rows. Like the other work lists (132, 147, 151) the function runs as
--     its owner and returns ids and nothing else; each renewal is then done in its own tenant transaction.

ALTER TABLE engage.website_installations
  ADD COLUMN IF NOT EXISTS verification_proof_hash text,
  ADD COLUMN IF NOT EXISTS verification_proof_method text;

ALTER TABLE engage.website_installations DROP CONSTRAINT IF EXISTS website_installations_proof_ok;
ALTER TABLE engage.website_installations ADD CONSTRAINT website_installations_proof_ok CHECK (
  (verification_proof_hash IS NULL) = (verification_proof_method IS NULL)
  AND (verification_proof_hash IS NULL OR verification_proof_hash ~ '^[0-9a-f]{64}$')
  AND (verification_proof_method IS NULL OR verification_proof_method IN ('dns', 'file'))
);

-- Windows that are open now: the challenge that passed is still the stored one unless a newer code was issued since. A
-- pass writes the same instant to verified_at and to its evidence row, which is how the method is found. Where the
-- challenge was replaced, nothing is remembered and the admin verifies once more by hand.
UPDATE engage.website_installations AS i
   SET verification_proof_hash = i.verification_challenge_hash, verification_proof_method = c.method
  FROM (SELECT DISTINCT ON (installation_id) installation_id, method, checked_at
          FROM engage.website_verification_checks
         WHERE passed
         ORDER BY installation_id, checked_at DESC) AS c
 WHERE c.installation_id = i.id
   AND i.verification_proof_hash IS NULL
   AND i.verification_challenge_hash IS NOT NULL
   AND i.verification_challenge_set_at <= i.verified_at
   AND i.verified_at = c.checked_at
   AND i.verification_expires_at > now();

-- Open windows that close within p_within and were not looked at automatically in the last p_retry_after, soonest first.
-- A closed window is never listed: only a person can open one. A website that was turned off is not kept verified.
CREATE OR REPLACE FUNCTION engage.website_verification_renewal_work(
  p_environment text, p_within interval, p_retry_after interval, p_limit integer
) RETURNS TABLE (organization_id uuid, installation_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT i.organization_id, i.id
    FROM engage.website_installations i
   WHERE i.environment = p_environment
     AND i.status <> 'disabled'
     AND i.verification_proof_hash IS NOT NULL
     AND i.verification_expires_at > now()
     AND i.verification_expires_at <= now() + p_within
     AND NOT EXISTS (
       SELECT 1 FROM engage.website_verification_checks c
        WHERE c.installation_id = i.id AND c.checked_by IS NULL AND c.checked_at > now() - p_retry_after)
   ORDER BY i.verification_expires_at
   LIMIT LEAST(GREATEST(p_limit, 1), 1000)
$$;

REVOKE ALL ON FUNCTION engage.website_verification_renewal_work(text, interval, interval, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.website_verification_renewal_work(text, interval, interval, integer) TO messign_engage;
