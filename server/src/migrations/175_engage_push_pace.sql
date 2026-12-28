-- ADR-047: website push campaigns go out for most of each minute, many at a time, instead of 50 a minute per shop.
--   * engage.due_push_lanes: which campaigns of which shops have something to send now (ids only). A shop whose sending is
--     switched off is not in it, and neither is a paused or cancelled campaign, so what waits there takes nobody's place.
--   * website_push_sends.handed_over_at: set, and committed, before the push service is called. A send still `sending` long
--     after that belongs to a server that stopped: it may have been delivered, so it is not sent again.
--   * Two indexes: a campaign's next sends, and what a stopped server left behind, without reading the sends of the past.
--
-- Additive: the server deployed before this one runs unchanged on it (it still uses website_push_dispatch_work). Apply it
-- before the new server is deployed.
ALTER TABLE engage.website_push_sends ADD COLUMN IF NOT EXISTS handed_over_at timestamptz;

CREATE INDEX IF NOT EXISTS website_push_sends_lane_idx ON engage.website_push_sends (campaign_id, next_attempt_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS website_push_sends_left_idx ON engage.website_push_sends (campaign_id, claimed_at) WHERE status = 'sending';

-- One index probe per campaign, however many sends wait. 120 seconds: PUSH_LEASE_SECONDS in pushLimits.ts.
CREATE OR REPLACE FUNCTION engage.due_push_lanes(p_orgs uuid[] DEFAULT NULL)
RETURNS TABLE (organization_id uuid, campaign_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT k.organization_id, k.id
    FROM engage.website_push_campaigns k
    JOIN engage.tenant_settings t ON t.organization_id = k.organization_id AND t.send_enabled
   CROSS JOIN LATERAL (
     SELECT 1 FROM (
       (SELECT 1 FROM engage.website_push_sends s WHERE s.campaign_id = k.id AND s.status = 'queued' AND s.next_attempt_at <= now() LIMIT 1)
       UNION ALL
       (SELECT 1 FROM engage.website_push_sends s WHERE s.campaign_id = k.id AND s.status = 'sending' AND s.claimed_at < now() - interval '120 seconds' LIMIT 1)
     ) x LIMIT 1) due
   WHERE k.status NOT IN ('paused', 'canceled') AND (p_orgs IS NULL OR k.organization_id = ANY (p_orgs))
$$;
REVOKE ALL ON FUNCTION engage.due_push_lanes(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.due_push_lanes(uuid[]) TO messign_engage;
