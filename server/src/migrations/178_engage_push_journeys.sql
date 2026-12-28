-- PX-09 (ADR-049): journeys that start when a browser subscribes to push, and a step that sends a push.
--   * enrollments.visitor_id: the browser an enrollment is for. An enrollment is for a customer or for a browser, never both.
--     It goes with the visitor (retention, a customer's erasure), and its steps go with it.
--   * website_push_campaigns.journey_version_id/_step/_round: the row a push step sends through, so a journey's push passes the
--     same checks, limits and reports as a campaign. All three null: a campaign that a person sent.
--     A round is the how-manieth time the step sends to the same browser: website_push_sends allows one send per row and browser.
--
-- Additive: the server deployed before this one never writes these columns and only reads enrollments of customers. Apply it
-- before the new server is deployed.
ALTER TABLE engage.enrollments ALTER COLUMN profile_id DROP NOT NULL;
ALTER TABLE engage.enrollments ADD COLUMN IF NOT EXISTS visitor_id uuid;
ALTER TABLE engage.enrollments DROP CONSTRAINT IF EXISTS enrollments_subject_ck;
ALTER TABLE engage.enrollments ADD CONSTRAINT enrollments_subject_ck CHECK (num_nonnulls(profile_id, visitor_id) = 1);
ALTER TABLE engage.enrollments DROP CONSTRAINT IF EXISTS enrollments_visitor_fk;
ALTER TABLE engage.enrollments ADD CONSTRAINT enrollments_visitor_fk
  FOREIGN KEY (visitor_id, organization_id) REFERENCES engage.website_visitors (id, organization_id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS enrollments_one_active_visitor_uq ON engage.enrollments (organization_id, journey_id, visitor_id) WHERE status = 'active' AND visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS enrollments_visitor_idx ON engage.enrollments (visitor_id) WHERE visitor_id IS NOT NULL;

ALTER TABLE engage.enrollments DROP CONSTRAINT IF EXISTS enrollments_trigger_kind_check;
ALTER TABLE engage.enrollments ADD CONSTRAINT enrollments_trigger_kind_check CHECK (trigger_kind IN ('event', 'api', 'segment', 'date', 'push_subscribed'));
ALTER TABLE engage.enrollment_steps DROP CONSTRAINT IF EXISTS enrollment_steps_step_type_check;
ALTER TABLE engage.enrollment_steps ADD CONSTRAINT enrollment_steps_step_type_check CHECK (step_type IN ('delay', 'wait_until', 'branch', 'message', 'push', 'exit'));
ALTER TABLE engage.enrollment_steps DROP CONSTRAINT IF EXISTS enrollment_steps_organization_id_enrollment_id_fkey;
ALTER TABLE engage.enrollment_steps ADD CONSTRAINT enrollment_steps_organization_id_enrollment_id_fkey
  FOREIGN KEY (organization_id, enrollment_id) REFERENCES engage.enrollments (organization_id, id) ON DELETE CASCADE;

-- 170's guard, and the browser cannot change either.
CREATE OR REPLACE FUNCTION engage.enrollment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.payload = '{}'::jsonb AND NEW.request_hash IS NULL AND NEW.trigger_key = 'erased:' || OLD.id::text
     AND NEW.organization_id = OLD.organization_id AND NEW.journey_id = OLD.journey_id
     AND NEW.journey_version_id = OLD.journey_version_id AND NEW.profile_id = OLD.profile_id
     AND NEW.trigger_kind = OLD.trigger_kind AND NEW.entered_at = OLD.entered_at AND NEW.cohort = OLD.cohort
     AND (OLD.status = 'active' OR (NEW.status = OLD.status AND NEW.end_reason = OLD.end_reason
          AND NEW.ended_at = OLD.ended_at AND NEW.current_step = OLD.current_step))
     AND EXISTS (SELECT 1 FROM engage.profiles p
                  WHERE p.organization_id = OLD.organization_id AND p.id = OLD.profile_id AND p.erased_at IS NOT NULL) THEN
    RETURN NEW;
  END IF;
  IF OLD.status <> 'active' THEN RAISE EXCEPTION 'an ended enrollment cannot change' USING ERRCODE = '42501'; END IF;
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.journey_id IS DISTINCT FROM OLD.journey_id
     OR NEW.journey_version_id IS DISTINCT FROM OLD.journey_version_id OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
     OR NEW.visitor_id IS DISTINCT FROM OLD.visitor_id
     OR NEW.trigger_key IS DISTINCT FROM OLD.trigger_key OR NEW.payload IS DISTINCT FROM OLD.payload
     OR NEW.entered_at IS DISTINCT FROM OLD.entered_at OR NEW.cohort IS DISTINCT FROM OLD.cohort THEN
    RAISE EXCEPTION 'an enrollment''s identity cannot change' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

ALTER TABLE engage.website_push_campaigns
  ADD COLUMN IF NOT EXISTS journey_version_id uuid,
  ADD COLUMN IF NOT EXISTS journey_step text CHECK (char_length(journey_step) BETWEEN 1 AND 32),
  ADD COLUMN IF NOT EXISTS journey_round integer CHECK (journey_round >= 1);
ALTER TABLE engage.website_push_campaigns DROP CONSTRAINT IF EXISTS website_push_campaigns_journey_ck;
ALTER TABLE engage.website_push_campaigns ADD CONSTRAINT website_push_campaigns_journey_ck CHECK (num_nonnulls(journey_version_id, journey_step, journey_round) IN (0, 3));
ALTER TABLE engage.website_push_campaigns DROP CONSTRAINT IF EXISTS website_push_campaigns_journey_fk;
ALTER TABLE engage.website_push_campaigns ADD CONSTRAINT website_push_campaigns_journey_fk
  FOREIGN KEY (organization_id, journey_version_id) REFERENCES engage.journey_versions (organization_id, id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS website_push_campaigns_journey_uq ON engage.website_push_campaigns (organization_id, journey_version_id, journey_step, journey_round);

-- Looked up at every new subscription.
CREATE INDEX IF NOT EXISTS journey_versions_push_idx ON engage.journey_versions (organization_id, (definition->'trigger'->>'website'))
  WHERE activated_at IS NOT NULL AND deactivated_at IS NULL AND definition->'trigger'->>'type' = 'push_subscribed';
