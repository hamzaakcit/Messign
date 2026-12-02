-- Phase 7.1: website_push_dispatch_work (migration 151) only ever looked at `queued` rows, so an
-- organization whose *only* due work was a stale `sending` lease (a worker that claimed a send and then
-- crashed or was restarted, recovered by claimDueSends's own stale-lease clause in pushDispatch.ts) was
-- never even discovered — runPushDispatch() iterates exactly the organizations this function returns, so
-- that lease sat unprocessed until some unrelated new send for the same organization happened to revive
-- discovery. Found while testing pause/resume's worker-restart safety (Phase 7.1 item 3); fixed by matching
-- the same stale-lease window claimDueSends already uses (pushDispatch.ts's LEASE_SECONDS, 120 seconds —
-- not importable into SQL, so kept here as a literal; the two must be changed together).
CREATE OR REPLACE FUNCTION engage.website_push_dispatch_work(p_limit integer) RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT DISTINCT organization_id FROM engage.website_push_sends
   WHERE (status = 'queued' AND next_attempt_at <= now())
      OR (status = 'sending' AND claimed_at < now() - interval '120 seconds')
   LIMIT p_limit
$$;
