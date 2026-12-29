-- WP-46 (ADR-056): tables that only grew. Run this before the server that needs it: it only adds, and the server from
-- before works unchanged with it.
--   1. handled journey triggers and the keys of events too old to be accepted again are removed
--   2. website events older than 13 months go, a month at a time, once their pop-up figures are counted
--   3. pop-up results are kept as daily figures, so a results screen no longer reads every event since the start

-- Small indexes on the time a row was written (rows lie in that order, so a few pages describe the whole table).
CREATE INDEX IF NOT EXISTS event_keys_created_brin ON engage.event_keys USING brin (created_at) WITH (autosummarize = on);
CREATE INDEX IF NOT EXISTS website_event_keys_created_brin ON engage.website_event_keys USING brin (created_at) WITH (autosummarize = on);
CREATE INDEX IF NOT EXISTS website_events_received_brin ON engage.website_events USING brin (received_at) WITH (pages_per_range = 32, autosummarize = on);
-- The pop-up events that arrived last, of one website. The names are those of server/src/engage/website/popupCounts.ts.
CREATE INDEX IF NOT EXISTS website_events_popup_received_idx ON engage.website_events (organization_id, installation_id, received_at)
  WHERE name IN ('popup_impression', 'popup_click', 'popup_dismiss', 'popup_convert');

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. The engine only ever looks at pending rows. A handled one is kept a week, a failed one 90 days, to look into a fault.
-- The rules live here and not in the caller: the engage role still cannot delete a row of these tables itself.
CREATE OR REPLACE FUNCTION engage.prune_trigger_outbox(p_after bigint, p_limit integer) RETURNS TABLE (last_id bigint, removed integer, more boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_limit integer := least(greatest(p_limit, 1), 20000);
  v_seen integer;
  v_newest timestamptz;
BEGIN
  SELECT max(s.id), max(s.created_at), count(*) INTO last_id, v_newest, v_seen
    FROM (SELECT o.id, o.created_at FROM engage.trigger_outbox o WHERE o.id > p_after ORDER BY o.id LIMIT v_limit) s;
  IF v_seen = 0 THEN last_id := p_after; removed := 0; more := false; RETURN NEXT; RETURN; END IF;
  WITH old AS (
    SELECT o.id FROM engage.trigger_outbox o
     WHERE o.id > p_after AND o.id <= last_id
       AND ((o.status = 'done' AND o.processed_at < now() - interval '7 days') OR (o.status = 'failed' AND o.processed_at < now() - interval '90 days'))
       FOR UPDATE SKIP LOCKED)
  DELETE FROM engage.trigger_outbox o USING old WHERE o.id = old.id;
  GET DIAGNOSTICS removed = ROW_COUNT;
  -- Ids are given out in the order of time: once a piece reaches the last week, nothing after it is old enough.
  more := v_seen = v_limit AND v_newest < now() - interval '7 days';
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION engage.prune_trigger_outbox(bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.prune_trigger_outbox(bigint, integer) TO messign_engage;

-- A key recognises an event that is sent twice. Events older than 399 (shop) or 400 days (website) are refused, so a key
-- that was written 410 days ago can never be asked for again.
CREATE OR REPLACE FUNCTION engage.prune_event_keys(p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_limit integer := least(greatest(p_limit, 1), 20000);
  n integer;
  total integer := 0;
BEGIN
  DELETE FROM engage.event_keys k USING (
    SELECT organization_id, client_event_id FROM engage.event_keys WHERE created_at < now() - interval '410 days' LIMIT v_limit FOR UPDATE SKIP LOCKED) old
   WHERE k.organization_id = old.organization_id AND k.client_event_id = old.client_event_id;
  GET DIAGNOSTICS n = ROW_COUNT; total := total + n;
  DELETE FROM engage.website_event_keys k USING (
    SELECT installation_id, client_event_id FROM engage.website_event_keys WHERE created_at < now() - interval '410 days' LIMIT v_limit FOR UPDATE SKIP LOCKED) old
   WHERE k.installation_id = old.installation_id AND k.client_event_id = old.client_event_id;
  GET DIAGNOSTICS n = ROW_COUNT; total := total + n;
  RETURN total;
END $$;
REVOKE ALL ON FUNCTION engage.prune_event_keys(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.prune_event_keys(integer) TO messign_engage;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Pop-up results. Events received up to counted_through are in the daily figures; the results screens add the later ones.
CREATE TABLE IF NOT EXISTS engage.website_popup_count_state (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid PRIMARY KEY,
  counted_through timestamptz NOT NULL DEFAULT '-infinity',
  FOREIGN KEY (installation_id, organization_id) REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);

-- variant_id is the nil uuid for an event that names no version of the pop-up (the results screen gives it to the first one).
-- visitors: different people that day. new_visitors: people this version was never shown to before, so their sum is its reach.
CREATE TABLE IF NOT EXISTS engage.website_popup_daily_stats (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  campaign_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  day date NOT NULL,
  impressions bigint NOT NULL DEFAULT 0,
  visitors bigint NOT NULL DEFAULT 0,
  new_visitors bigint NOT NULL DEFAULT 0,
  clicks bigint NOT NULL DEFAULT 0,
  dismissals bigint NOT NULL DEFAULT 0,
  conversions bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, variant_id, day),
  FOREIGN KEY (installation_id, organization_id) REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, campaign_id) REFERENCES engage.website_popup_campaigns (organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS website_popup_daily_stats_site_idx ON engage.website_popup_daily_stats (organization_id, installation_id);

-- Who has seen which pop-up, once per person: tells a new viewer from a returning one, and which pop-up somebody saw before
-- they answered another. Kept as long as the events themselves.
CREATE TABLE IF NOT EXISTS engage.website_popup_viewers (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  campaign_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  visitor_id uuid NOT NULL,
  first_seen_at timestamptz NOT NULL,
  PRIMARY KEY (campaign_id, variant_id, visitor_id),
  FOREIGN KEY (installation_id, organization_id) REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, campaign_id) REFERENCES engage.website_popup_campaigns (organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS website_popup_viewers_visitor_idx ON engage.website_popup_viewers (organization_id, visitor_id);
CREATE INDEX IF NOT EXISTS website_popup_viewers_seen_brin ON engage.website_popup_viewers USING brin (first_seen_at) WITH (autosummarize = on);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['website_popup_count_state', 'website_popup_daily_stats', 'website_popup_viewers'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON engage.%I FOR ALL
      USING (organization_id = engage.current_org_id())
      WITH CHECK (organization_id = engage.current_org_id())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON engage.%I TO messign_engage', t);
    EXECUTE format('REVOKE DELETE ON engage.%I FROM messign_engage', t);
  END LOOP;
END $$;
GRANT DELETE ON engage.website_popup_viewers TO messign_engage;

-- Every website, the one counted longest ago first: also one without new events, so that "since then" stays short for all.
CREATE OR REPLACE FUNCTION engage.website_popup_count_work(p_limit integer) RETURNS TABLE (organization_id uuid, installation_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT i.organization_id, i.id FROM engage.website_installations i
    LEFT JOIN engage.website_popup_count_state s ON s.installation_id = i.id
   ORDER BY s.counted_through NULLS FIRST, i.id LIMIT p_limit
$$;
REVOKE ALL ON FUNCTION engage.website_popup_count_work(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.website_popup_count_work(integer) TO messign_engage;

-- When a customer's data is deleted (engage.erase_profile, ADR-034), so is what their browsers were shown: the same
-- people whose website events it deletes a moment later. The lock comes first: a count that is running finishes before, and the next one no longer finds the events.
CREATE OR REPLACE FUNCTION engage.erase_popup_viewers() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
DECLARE v_visitors uuid[];
BEGIN
  SELECT coalesce(array_agg(DISTINCT visitor_id), '{}') INTO v_visitors FROM engage.website_popup_leads
   WHERE organization_id = NEW.organization_id AND profile_id = NEW.id AND visitor_id IS NOT NULL;
  IF cardinality(v_visitors) = 0 THEN RETURN NULL; END IF;
  PERFORM 1 FROM engage.website_popup_count_state WHERE organization_id = NEW.organization_id ORDER BY installation_id FOR UPDATE;
  DELETE FROM engage.website_popup_viewers
   WHERE organization_id = NEW.organization_id
     AND (visitor_id = ANY (v_visitors) OR visitor_id IN (
       SELECT e.visitor_id FROM engage.website_events e
        WHERE e.organization_id = NEW.organization_id AND e.visitor_id IS NOT NULL AND e.client_consent_id IN (
          SELECT l.client_consent_id FROM engage.website_consent_links l WHERE l.organization_id = NEW.organization_id AND l.visitor_id = ANY (v_visitors))));
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION engage.erase_popup_viewers() FROM PUBLIC;
DROP TRIGGER IF EXISTS erase_popup_viewers ON engage.profiles;
CREATE TRIGGER erase_popup_viewers AFTER UPDATE OF erased_at ON engage.profiles
  FOR EACH ROW WHEN (OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL) EXECUTE FUNCTION engage.erase_popup_viewers();

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Drops the oldest month of website events when all of it is older than an event may be on arrival (400 days, see
-- engage.ensure_website_event_partition), and only when every pop-up event in it is counted. One month per call; it gives up
-- after two seconds instead of making the website wait for it, and the next hour tries again.
CREATE OR REPLACE FUNCTION engage.drop_old_website_events() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog SET lock_timeout = '2s' AS $$
DECLARE
  part text;
  uncounted boolean;
BEGIN
  SELECT c.relname INTO part FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
   WHERE i.inhparent = 'engage.website_events'::regclass AND c.relname ~ '^website_events_[0-9]{6}$'
     AND ((to_date(right(c.relname, 6), 'YYYYMM') + interval '1 month') AT TIME ZONE 'UTC') < now() - interval '401 days'
   ORDER BY c.relname LIMIT 1;
  IF part IS NULL THEN RETURN NULL; END IF;
  EXECUTE format('SELECT EXISTS (SELECT 1 FROM engage.%I e LEFT JOIN engage.website_popup_count_state s ON s.installation_id = e.installation_id
                   WHERE e.name IN (''popup_impression'', ''popup_click'', ''popup_dismiss'', ''popup_convert'')
                     AND (s.counted_through IS NULL OR e.received_at > s.counted_through))', part) INTO uncounted;
  IF uncounted THEN RETURN NULL; END IF;
  EXECUTE format('DROP TABLE engage.%I', part);
  RETURN part;
END $$;
REVOKE ALL ON FUNCTION engage.drop_old_website_events() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.drop_old_website_events() TO messign_engage;
