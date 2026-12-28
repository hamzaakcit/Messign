-- PX-11 (ADR-050): a pop-up answer can start a journey, give permission for marketing emails, and earn a discount code of its own.
--   * code_lists: a list of single-use codes that the shop made in its own shop system, and until when they work there.
--   * discount_codes: the codes. One belongs to one person: a customer gets at most one from a list, and a code is given once.
--   * website_popup_leads.email_permission: what became of the email permission box of this answer. Null: the form had none.
--   * enrollments and steps know the new trigger and the two new steps.
--
-- Additive: the server deployed before this one never reads or writes any of it. Apply it before the new server is deployed.
CREATE TABLE IF NOT EXISTS engage.code_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  -- Until when a code works: so many days after it was given, or one last day for the whole list. Neither: no end.
  valid_days integer CHECK (valid_days BETWEEN 1 AND 365),
  ends_on date,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  CHECK (num_nonnulls(valid_days, ends_on) <= 1)
);

CREATE TABLE IF NOT EXISTS engage.discount_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  list_id uuid NOT NULL,
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9_-]{1,64}$'),
  profile_id uuid,
  given_at timestamptz,
  -- The first moment the code no longer works. Null: no end.
  valid_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Also across lists: the same code twice would go to two people.
  UNIQUE (organization_id, code),
  UNIQUE (organization_id, list_id, profile_id),
  FOREIGN KEY (organization_id, list_id) REFERENCES engage.code_lists (organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, profile_id) REFERENCES engage.profiles (organization_id, id),
  CHECK ((profile_id IS NULL) = (given_at IS NULL)),
  CHECK (valid_until IS NULL OR given_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS discount_codes_profile_idx ON engage.discount_codes (organization_id, profile_id);
CREATE INDEX IF NOT EXISTS discount_codes_free_idx ON engage.discount_codes (organization_id, list_id, id) WHERE profile_id IS NULL;

-- A code that somebody has is theirs: it is not taken back, moved or deleted (the exceptions: the customer's data or the whole organization is deleted).
CREATE OR REPLACE FUNCTION engage.discount_code_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.profile_id IS NOT NULL THEN RAISE EXCEPTION 'a code that was given cannot change' USING ERRCODE = '42501'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS discount_code_guard ON engage.discount_codes;
CREATE TRIGGER discount_code_guard BEFORE UPDATE ON engage.discount_codes FOR EACH ROW EXECUTE FUNCTION engage.discount_code_guard();

-- The shop's own orders would tell whose code it was, so it goes when the customer's data is deleted (engage.erase_profile, ADR-034).
CREATE OR REPLACE FUNCTION engage.erase_discount_codes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
BEGIN
  DELETE FROM engage.discount_codes WHERE organization_id = NEW.organization_id AND profile_id = NEW.id;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION engage.erase_discount_codes() FROM PUBLIC;
DROP TRIGGER IF EXISTS erase_discount_codes ON engage.profiles;
CREATE TRIGGER erase_discount_codes AFTER UPDATE OF erased_at ON engage.profiles
  FOR EACH ROW WHEN (OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL) EXECUTE FUNCTION engage.erase_discount_codes();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['code_lists', 'discount_codes'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON engage.%I FOR ALL
         USING (organization_id = engage.current_org_id())
         WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;
-- Only codes that nobody has can be removed: the policy hides the others from a DELETE.
DROP POLICY IF EXISTS only_free_codes_go ON engage.discount_codes;
CREATE POLICY only_free_codes_go ON engage.discount_codes AS RESTRICTIVE FOR DELETE
  USING (organization_id = engage.current_org_id() AND profile_id IS NULL);
GRANT SELECT, INSERT ON engage.code_lists TO messign_engage;
GRANT SELECT, INSERT, DELETE ON engage.discount_codes TO messign_engage;
GRANT UPDATE (profile_id, given_at, valid_until) ON engage.discount_codes TO messign_engage;

ALTER TABLE engage.website_popup_leads ADD COLUMN IF NOT EXISTS email_permission text
  CHECK (email_permission IN ('given', 'already_given', 'not_ticked', 'no_address', 'unsubscribed'));

ALTER TABLE engage.enrollments DROP CONSTRAINT IF EXISTS enrollments_trigger_kind_check;
ALTER TABLE engage.enrollments ADD CONSTRAINT enrollments_trigger_kind_check
  CHECK (trigger_kind IN ('event', 'api', 'segment', 'date', 'push_subscribed', 'popup_answered'));
ALTER TABLE engage.enrollment_steps DROP CONSTRAINT IF EXISTS enrollment_steps_step_type_check;
ALTER TABLE engage.enrollment_steps ADD CONSTRAINT enrollment_steps_step_type_check
  CHECK (step_type IN ('delay', 'wait_until', 'branch', 'message', 'push', 'code', 'wait_code_end', 'exit'));

-- Looked up at every pop-up answer.
CREATE INDEX IF NOT EXISTS journey_versions_popup_idx ON engage.journey_versions (organization_id, (definition->'trigger'->>'popup'))
  WHERE activated_at IS NOT NULL AND deactivated_at IS NULL AND definition->'trigger'->>'type' = 'popup_answered';
