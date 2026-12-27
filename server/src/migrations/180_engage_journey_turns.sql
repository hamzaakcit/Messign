-- WP-45 (ADR-051): the list of new events takes turns between shops, like the list of waiting customers since 173. Before, one
-- shop's flood of events was in front of everybody else's. Same name, arguments and columns, and no table changes: the server
-- that runs before this change works unchanged on it, and the new server also runs without it, only less fairly.

-- Also what a shop's own turn reads: its oldest new events, without its whole history.
CREATE INDEX IF NOT EXISTS trigger_outbox_turn_idx ON engage.trigger_outbox (organization_id, id) WHERE status = 'pending';

-- Every shop's oldest event, then every shop's second, and so on. The shops are found by stepping through the index, one look
-- for each shop with new events, however many events wait.
CREATE OR REPLACE FUNCTION engage.pending_trigger_work(p_limit integer, p_orgs uuid[] DEFAULT NULL)
RETURNS TABLE (organization_id uuid, outbox_id bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  WITH RECURSIVE shops AS (
    (SELECT t.organization_id AS org FROM engage.trigger_outbox t WHERE t.status = 'pending' ORDER BY t.organization_id LIMIT 1)
    UNION ALL
    SELECT (SELECT t.organization_id FROM engage.trigger_outbox t WHERE t.status = 'pending' AND t.organization_id > s.org ORDER BY t.organization_id LIMIT 1)
      FROM shops s WHERE s.org IS NOT NULL)
  SELECT s.org, w.id
    FROM shops s
   CROSS JOIN LATERAL (
     SELECT x.id, row_number() OVER (ORDER BY x.id) AS turn
       FROM (SELECT t.id FROM engage.trigger_outbox t WHERE t.organization_id = s.org AND t.status = 'pending'
              ORDER BY t.id LIMIT LEAST(GREATEST(p_limit, 1), 1000)) x) w
   WHERE s.org IS NOT NULL AND (p_orgs IS NULL OR s.org = ANY (p_orgs))
   ORDER BY w.turn, w.id LIMIT LEAST(GREATEST(p_limit, 1), 1000)
$$;
