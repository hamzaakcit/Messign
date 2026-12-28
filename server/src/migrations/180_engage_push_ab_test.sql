-- PX-13 (ADR-051): an A/B test in a push campaign: two texts for a part of the audience, then the better one for the rest.
--   * website_push_campaigns.test_*: the second text, how many percent of the audience the test uses, and how many hours after
--     its last notification it is judged. All null: no test. test_result: the figures it was judged on, kept as they were.
--   * website_push_sends.variant: 'a' and 'b' are the test itself. 'rest' waits for the result (next_attempt_at is infinity,
--     so nothing sends it), and becomes 'rest_a' or 'rest_b'. Null: a campaign without a test.
--   * engage.due_push_tests: which tests can be judged now (ids only).
--
-- Additive: the server deployed before this one neither writes nor reads any of it. Apply it before the new server is deployed.
ALTER TABLE engage.website_push_campaigns
  ADD COLUMN IF NOT EXISTS test_title text CHECK (char_length(test_title) BETWEEN 1 AND 200),
  ADD COLUMN IF NOT EXISTS test_body text CHECK (char_length(test_body) <= 2000),
  ADD COLUMN IF NOT EXISTS test_percent smallint CHECK (test_percent BETWEEN 10 AND 100),
  ADD COLUMN IF NOT EXISTS test_wait_hours smallint CHECK (test_wait_hours BETWEEN 1 AND 24),
  ADD COLUMN IF NOT EXISTS test_decided_at timestamptz,
  ADD COLUMN IF NOT EXISTS test_result jsonb;
ALTER TABLE engage.website_push_campaigns DROP CONSTRAINT IF EXISTS website_push_campaigns_test_ok;
ALTER TABLE engage.website_push_campaigns ADD CONSTRAINT website_push_campaigns_test_ok CHECK (
  (test_title IS NOT NULL AND test_percent IS NOT NULL AND test_wait_hours IS NOT NULL AND NOT visitor_time)
  OR (test_title IS NULL AND test_body IS NULL AND test_percent IS NULL AND test_wait_hours IS NULL AND test_decided_at IS NULL));

ALTER TABLE engage.website_push_sends
  ADD COLUMN IF NOT EXISTS variant text CHECK (variant IN ('a', 'b', 'rest', 'rest_a', 'rest_b'));

CREATE INDEX IF NOT EXISTS website_push_campaigns_open_test_idx
  ON engage.website_push_campaigns (scheduled_at) WHERE test_title IS NOT NULL AND test_decided_at IS NULL;

-- Every test notification has been answered by the push service (or closed), and the last one that went out is old enough.
CREATE OR REPLACE FUNCTION engage.due_push_tests(p_orgs uuid[] DEFAULT NULL)
RETURNS TABLE (organization_id uuid, campaign_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT k.organization_id, k.id
    FROM engage.website_push_campaigns k
   WHERE k.test_title IS NOT NULL AND k.test_decided_at IS NULL
     AND k.status NOT IN ('draft', 'paused', 'canceled')
     AND k.scheduled_at <= now() - make_interval(hours => k.test_wait_hours)
     AND (p_orgs IS NULL OR k.organization_id = ANY (p_orgs))
     AND NOT EXISTS (SELECT 1 FROM engage.website_push_sends s
                      WHERE s.campaign_id = k.id AND s.variant IN ('a', 'b') AND s.status IN ('queued', 'sending'))
     AND NOT EXISTS (SELECT 1 FROM engage.website_push_sends s
                      WHERE s.campaign_id = k.id AND s.variant IN ('a', 'b') AND s.accepted_at > now() - make_interval(hours => k.test_wait_hours))
$$;
REVOKE ALL ON FUNCTION engage.due_push_tests(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.due_push_tests(uuid[]) TO messign_engage;
