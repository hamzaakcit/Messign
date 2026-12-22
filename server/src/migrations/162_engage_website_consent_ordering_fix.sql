-- Fix: engage.apply_website_consent() ordered its last-write-wins resolution by
-- (recorded_at, event_seq). recorded_at is set by engage.stamp_website_consent_event()
-- to now() -- the transaction's start time, frozen for the whole transaction, not the
-- time the row actually commits. Two consent-changing requests for the same installation
-- always run inside the SELECT ... FOR UPDATE installation-row lock taken in
-- recordSubmission() (server/src/engage/website/consent.ts), so they are fully
-- serialized: the second request's transaction cannot even begin its locked section
-- until the first commits. That serialization makes commit order and statement
-- order agree, which is exactly what event_seq (a GENERATED ALWAYS AS IDENTITY column,
-- assigned when the INSERT actually runs) records. But commit order and
-- transaction-start order do not agree in general: a transaction that starts first can
-- still commit second, and now() was read at start, so its recorded_at can be *earlier*
-- than an event that both started later and committed first. When that happens the
-- trigger's WHERE clause compares timestamps first and keeps the stale row, discarding
-- the correctly-later write -- even though website_consent_events (ordered by seq) has
-- the right history the whole time. Reproduced deterministically in
-- server/src/__tests__/engage/engageWebsiteConsentOrdering.integration.test.ts.
--
-- Fix: order by event_seq alone. This is safe only because every writer of
-- website_consent_events goes through that same installation-row lock (verified: the
-- only INSERT into this table is in recordSubmission()), so seq assignment order is
-- guaranteed to match real commit order for this table. recorded_at is kept as a
-- display/audit column on website_consent_state (still copied from the winning event)
-- but no longer participates in the conflict-resolution comparison.
CREATE OR REPLACE FUNCTION engage.apply_website_consent() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
BEGIN
  INSERT INTO engage.website_consent_state AS s (
    organization_id, installation_id, client_consent_id, policy_version, category,
    decision, recorded_at, event_seq
  ) VALUES (
    NEW.organization_id, NEW.installation_id, NEW.client_consent_id, NEW.policy_version, NEW.category,
    NEW.decision, NEW.recorded_at, NEW.seq
  )
  ON CONFLICT (organization_id, installation_id, client_consent_id, policy_version, category) DO UPDATE
    SET decision = EXCLUDED.decision, recorded_at = EXCLUDED.recorded_at, event_seq = EXCLUDED.event_seq
    WHERE s.event_seq < EXCLUDED.event_seq;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION engage.apply_website_consent() FROM PUBLIC;
