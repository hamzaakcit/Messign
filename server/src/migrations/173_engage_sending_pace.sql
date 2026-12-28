-- WP-42 (ADR-043): a faster dispatcher that shares its time fairly between shops.
--   * messages.send_priority and enrollments.is_bulk: what one customer waits for goes before what a whole audience gets.
--   * engage.due_message_lanes: which accounts of which shops have something to send now (ids only). A shop whose sending
--     is switched off is not in it, so its waiting messages take nobody's place.
--   * engage.due_enrollment_work: the same list as before (123), but it takes turns between shops.
--   * engage.spend_buckets: what the gate has allowed, added up per quarter of an hour, so the budget rule no longer reads
--     every message of the month for each message. Kept by a trigger, in the same transaction as the message.
--   * engage.account_pace and engage.reserve_send_slots: the account's own speed limit, shared by every server process.
--   * claim_message also refuses when the shop's sending is off: the switch counts until the moment before the hand-over.
-- The server that runs before this change works unchanged on it.

-- 0: transactional. 1: a journey's reminder and anything else sent to one customer. 2: a campaign or a scheduled segment.
ALTER TABLE engage.messages ADD COLUMN IF NOT EXISTS send_priority smallint NOT NULL DEFAULT 1 CHECK (send_priority BETWEEN 0 AND 2);
ALTER TABLE engage.enrollments ADD COLUMN IF NOT EXISTS is_bulk boolean NOT NULL DEFAULT false;

UPDATE engage.enrollments e SET is_bulk = true
 WHERE e.status = 'active' AND NOT e.is_bulk
   AND (e.trigger_kind = 'segment' OR EXISTS (SELECT 1 FROM engage.campaigns k WHERE k.organization_id = e.organization_id AND k.journey_id = e.journey_id));
UPDATE engage.messages m SET send_priority = 0 WHERE m.status = 'queued' AND m.purpose = 'transactional';
UPDATE engage.messages m SET send_priority = 2
  FROM engage.enrollment_steps s
  JOIN engage.enrollments e ON e.organization_id = s.organization_id AND e.id = s.enrollment_id
 WHERE m.status = 'queued' AND s.organization_id = m.organization_id AND s.message_id = m.id
   AND (e.trigger_kind = 'segment' OR EXISTS (SELECT 1 FROM engage.campaigns k WHERE k.organization_id = e.organization_id AND k.journey_id = e.journey_id));

CREATE INDEX IF NOT EXISTS messages_lane_idx ON engage.messages (organization_id, channel_account_id, send_priority, next_attempt_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS enrollments_turn_idx ON engage.enrollments (organization_id, is_bulk, next_run_at) WHERE status = 'active';

-- Ids only, like the other work lists. One index probe per account and priority, however many messages wait.
CREATE OR REPLACE FUNCTION engage.due_message_lanes(p_orgs uuid[] DEFAULT NULL)
RETURNS TABLE (organization_id uuid, channel_account_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT a.organization_id, a.id
    FROM engage.channel_accounts a
    JOIN engage.tenant_settings t ON t.organization_id = a.organization_id AND t.send_enabled
   WHERE (p_orgs IS NULL OR a.organization_id = ANY (p_orgs))
     AND EXISTS (SELECT 1 FROM generate_series(0, 2) AS p(n) CROSS JOIN LATERAL (
           SELECT 1 FROM engage.messages m
            WHERE m.organization_id = a.organization_id AND m.channel_account_id = a.id AND m.status = 'queued'
              AND m.send_priority = p.n AND m.next_attempt_at <= now() LIMIT 1) AS due)
$$;
REVOKE ALL ON FUNCTION engage.due_message_lanes(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.due_message_lanes(uuid[]) TO messign_engage;

-- Every shop's first in line, then every shop's second, and so on; within a shop, single customers before audiences.
CREATE OR REPLACE FUNCTION engage.due_enrollment_work(p_limit integer, p_now timestamptz, p_orgs uuid[] DEFAULT NULL)
RETURNS TABLE (organization_id uuid, enrollment_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT o.organization_id, w.id
    FROM (SELECT DISTINCT j.organization_id FROM engage.journeys j WHERE p_orgs IS NULL OR j.organization_id = ANY (p_orgs)) o
   CROSS JOIN LATERAL (
     SELECT x.id, x.next_run_at, row_number() OVER (ORDER BY x.is_bulk, x.next_run_at, x.id) AS turn
       FROM generate_series(0, 1) AS b(n) CROSS JOIN LATERAL (
         SELECT e.id, e.next_run_at, e.is_bulk FROM engage.enrollments e
          WHERE e.organization_id = o.organization_id AND e.status = 'active' AND e.is_bulk = (b.n = 1) AND e.next_run_at <= p_now
          ORDER BY e.next_run_at LIMIT LEAST(GREATEST(p_limit, 1), 1000)) x) w
   ORDER BY w.turn, w.next_run_at LIMIT LEAST(GREATEST(p_limit, 1), 1000)
$$;

-- What a message counts for in the budget: its reserved cost, from the gate's yes until it is refused or fails unsent.
CREATE OR REPLACE FUNCTION engage.message_spend(p_allowed_at timestamptz, p_status text, p_provider_message_id text, p_cost bigint) RETURNS bigint
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT CASE WHEN p_allowed_at IS NULL OR p_status = 'blocked' OR (p_status = 'failed' AND p_provider_message_id IS NULL) THEN 0 ELSE COALESCE(p_cost, 0) END
$$;
-- A month starts on a quarter of an hour in every time zone, so whole buckets make a month exactly.
CREATE OR REPLACE FUNCTION engage.spend_bucket(p_at timestamptz) RETURNS timestamptz
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT date_bin('15 minutes', p_at, timestamptz '2000-01-01 00:00:00+00')
$$;
GRANT EXECUTE ON FUNCTION engage.message_spend(timestamptz, text, text, bigint) TO messign_engage;
GRANT EXECUTE ON FUNCTION engage.spend_bucket(timestamptz) TO messign_engage;

CREATE TABLE IF NOT EXISTS engage.spend_buckets (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  bucket timestamptz NOT NULL,
  amount_minor bigint NOT NULL,
  PRIMARY KEY (organization_id, channel, currency, bucket)
);

CREATE OR REPLACE FUNCTION engage.track_spend() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
DECLARE
  before_minor bigint := 0;
  after_minor bigint := engage.message_spend(NEW.gate_allowed_at, NEW.status, NEW.provider_message_id, NEW.cost_estimate_minor);
BEGIN
  -- Once reserved, the time, the amount and the currency never change (messages_freeze_reservation), so both sides of a
  -- change belong to the same bucket.
  IF TG_OP = 'UPDATE' THEN
    before_minor := engage.message_spend(OLD.gate_allowed_at, OLD.status, OLD.provider_message_id, OLD.cost_estimate_minor);
  END IF;
  IF after_minor <> before_minor THEN
    INSERT INTO engage.spend_buckets AS b (organization_id, channel, currency, bucket, amount_minor)
    VALUES (NEW.organization_id, NEW.channel, NEW.currency, engage.spend_bucket(NEW.gate_allowed_at), after_minor - before_minor)
    ON CONFLICT (organization_id, channel, currency, bucket) DO UPDATE SET amount_minor = b.amount_minor + EXCLUDED.amount_minor;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION engage.track_spend() FROM PUBLIC;

-- The trigger first (it locks the table against writes until this migration commits), then the sum of what is there.
DROP TRIGGER IF EXISTS messages_track_spend_insert ON engage.messages;
CREATE TRIGGER messages_track_spend_insert AFTER INSERT ON engage.messages
  FOR EACH ROW WHEN (NEW.gate_allowed_at IS NOT NULL) EXECUTE FUNCTION engage.track_spend();
DROP TRIGGER IF EXISTS messages_track_spend_update ON engage.messages;
CREATE TRIGGER messages_track_spend_update AFTER UPDATE ON engage.messages
  FOR EACH ROW WHEN (NEW.gate_allowed_at IS NOT NULL AND (OLD.gate_allowed_at IS NULL OR OLD.status IS DISTINCT FROM NEW.status
                                                          OR OLD.provider_message_id IS DISTINCT FROM NEW.provider_message_id))
  EXECUTE FUNCTION engage.track_spend();
INSERT INTO engage.spend_buckets (organization_id, channel, currency, bucket, amount_minor)
SELECT m.organization_id, m.channel, m.currency, engage.spend_bucket(m.gate_allowed_at),
       sum(engage.message_spend(m.gate_allowed_at, m.status, m.provider_message_id, m.cost_estimate_minor))
  FROM engage.messages m WHERE m.gate_allowed_at IS NOT NULL AND m.currency IS NOT NULL
 GROUP BY 1, 2, 3, 4
ON CONFLICT (organization_id, channel, currency, bucket) DO UPDATE SET amount_minor = EXCLUDED.amount_minor;

-- When the account may hand over its next message. In the database, because two server processes run side by side during a
-- deploy and the provider counts them together.
CREATE UNIQUE INDEX IF NOT EXISTS channel_accounts_org_id_uq ON engage.channel_accounts (organization_id, id);
CREATE TABLE IF NOT EXISTS engage.account_pace (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  channel_account_id uuid NOT NULL,
  next_free_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, channel_account_id),
  FOREIGN KEY (organization_id, channel_account_id) REFERENCES engage.channel_accounts (organization_id, id) ON DELETE CASCADE
);

-- Takes p_count places in the account's line, 1/p_per_second apart, and says in how many milliseconds the first one comes.
-- With nothing free within p_max_wait_ms it takes none and answers NULL. Not a definer function: RLS applies to it.
CREATE OR REPLACE FUNCTION engage.reserve_send_slots(p_account uuid, p_per_second numeric, p_count integer, p_max_wait_ms integer) RETURNS integer
LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
DECLARE
  at_now timestamptz;
  free_at timestamptz;
BEGIN
  IF p_per_second <= 0 OR p_count < 1 THEN RAISE EXCEPTION 'invalid pace' USING ERRCODE = '22023'; END IF;
  INSERT INTO engage.account_pace (organization_id, channel_account_id) VALUES (engage.current_org_id(), p_account) ON CONFLICT DO NOTHING;
  SELECT next_free_at INTO free_at FROM engage.account_pace
   WHERE organization_id = engage.current_org_id() AND channel_account_id = p_account FOR UPDATE;
  at_now := clock_timestamp();
  free_at := GREATEST(free_at, at_now);
  IF free_at > at_now + make_interval(secs => p_max_wait_ms / 1000.0) THEN RETURN NULL; END IF;
  UPDATE engage.account_pace SET next_free_at = free_at + make_interval(secs => (p_count / p_per_second)::double precision)
   WHERE organization_id = engage.current_org_id() AND channel_account_id = p_account;
  RETURN ceil(extract(epoch FROM free_at - at_now) * 1000);
END $$;
GRANT EXECUTE ON FUNCTION engage.reserve_send_slots(uuid, numeric, integer, integer) TO messign_engage;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['spend_buckets', 'account_pace'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON engage.%I FOR ALL
      USING (organization_id = engage.current_org_id())
      WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;
-- Only the trigger writes the sums.
REVOKE INSERT, UPDATE, DELETE ON engage.spend_buckets FROM messign_engage;
REVOKE DELETE ON engage.account_pace FROM messign_engage;

-- As in 117, and new: nothing is claimed for a shop whose sending is off.
CREATE OR REPLACE FUNCTION engage.claim_message(p_org uuid, p_id uuid, p_lease interval, p_decision bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
DECLARE
  claimed integer;
BEGIN
  IF p_org IS DISTINCT FROM engage.current_org_id() THEN
    RAISE EXCEPTION 'claim outside the current tenant' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM engage.send_decisions
                  WHERE id = p_decision AND organization_id = p_org AND message_id = p_id
                    AND decision = 'allow' AND created_at > now() - interval '2 minutes') THEN
    RAISE EXCEPTION 'no recent allow decision for this message' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM engage.tenant_settings WHERE organization_id = p_org AND send_enabled) THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM engage.messages
              WHERE organization_id = p_org AND id = p_id AND status = 'sending'
                AND claimed_at < now() - p_lease AND attempt_count >= max_attempts) THEN
    INSERT INTO engage.message_events (organization_id, message_id, type, source, error_code)
    VALUES (p_org, p_id, 'failed', 'system', 'lease_expired');
    RETURN false;
  END IF;
  UPDATE engage.messages
     SET status = 'sending', attempt_count = attempt_count + 1, claimed_at = now(), status_changed_at = now(), updated_at = now()
   WHERE organization_id = p_org AND id = p_id AND attempt_count < max_attempts
     AND ((status = 'queued' AND next_attempt_at <= now()) OR (status = 'sending' AND claimed_at < now() - p_lease));
  GET DIAGNOSTICS claimed = ROW_COUNT;
  IF claimed = 0 THEN RETURN false; END IF;
  INSERT INTO engage.message_events (organization_id, message_id, type, source, detail)
  VALUES (p_org, p_id, 'sending', 'system', jsonb_build_object('decision_id', p_decision));
  RETURN true;
END $$;
