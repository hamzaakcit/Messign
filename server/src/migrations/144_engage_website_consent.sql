-- Phase 1: website consent preferences. A separate ledger from engage.consents.
-- The consent subject is client_consent_id. visitor_id is a one-time binding on the link
-- table and is never written back onto an event. Unset is the absence of a state row.
-- Visitor validation, recovery, creation, and retention code are unchanged.
-- storage_withdrawn_at is reserved for a later withdrawal path and does not replace
-- revoked_at or revoked_by.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION engage.consent_categories_valid(cats text[]) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  item text;
  seen text[] := ARRAY[]::text[];
BEGIN
  IF cats IS NULL THEN RETURN false; END IF;
  FOREACH item IN ARRAY cats LOOP
    IF item IS NULL OR item NOT IN ('essential', 'analytics', 'personalization', 'website_marketing') THEN
      RETURN false;
    END IF;
    IF item = ANY (seen) THEN RETURN false; END IF;
    seen := seen || item;
  END LOOP;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION engage.consent_categories_valid(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.consent_categories_valid(text[]) TO messign_engage;

CREATE TABLE IF NOT EXISTS engage.website_consent_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  version_number integer CHECK (version_number IS NULL OR version_number > 0),
  policy_text text NOT NULL DEFAULT '',
  text_hash text CHECK (text_hash IS NULL OR text_hash ~ '^[0-9a-f]{64}$'),
  categories text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK (engage.consent_categories_valid(categories)),
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  retired_at timestamptz,
  UNIQUE (installation_id, version_number),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  CHECK (status <> 'published' OR (
    version_number IS NOT NULL AND published_at IS NOT NULL AND text_hash IS NOT NULL
    AND char_length(btrim(policy_text)) > 0 AND cardinality(categories) >= 1
  )),
  CHECK (status <> 'retired' OR (
    version_number IS NOT NULL AND published_at IS NOT NULL AND retired_at IS NOT NULL AND text_hash IS NOT NULL
    AND char_length(btrim(policy_text)) > 0 AND cardinality(categories) >= 1
  )),
  CHECK (status <> 'draft' OR (version_number IS NULL AND published_at IS NULL AND retired_at IS NULL AND text_hash IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS website_consent_policies_one_published
  ON engage.website_consent_policies (installation_id) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS website_consent_policies_org_idx
  ON engage.website_consent_policies (organization_id, installation_id, status);

-- Inserts stay drafts. Version numbers are assigned only by publish_website_consent_policy,
-- which locks the installation first so two publishes cannot take the same number.
CREATE OR REPLACE FUNCTION engage.guard_website_consent_policy() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.version_number IS NOT NULL OR NEW.published_at IS NOT NULL
       OR NEW.retired_at IS NOT NULL OR NEW.text_hash IS NOT NULL THEN
      RAISE EXCEPTION 'consent policies are inserted as drafts' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.installation_id IS DISTINCT FROM OLD.installation_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'consent policy identity is immutable' USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'draft' AND NEW.status = 'published' THEN
    IF current_setting('engage.consent_policy_publish', true) IS DISTINCT FROM '1' THEN
      RAISE EXCEPTION 'publish website consent policy through engage.publish_website_consent_policy()'
        USING ERRCODE = '23514';
    END IF;
    IF NEW.version_number IS NULL OR NEW.version_number < 1
       OR char_length(btrim(NEW.policy_text)) = 0 OR cardinality(NEW.categories) < 1 THEN
      RAISE EXCEPTION 'published policy is incomplete' USING ERRCODE = '23514';
    END IF;
    NEW.text_hash := encode(digest(convert_to(NEW.policy_text, 'UTF8'), 'sha256'), 'hex');
    IF NEW.published_at IS NULL THEN NEW.published_at := now(); END IF;
    NEW.retired_at := NULL;
    RETURN NEW;
  END IF;

  IF OLD.status = 'published' AND NEW.status = 'retired' THEN
    IF NEW.policy_text IS DISTINCT FROM OLD.policy_text
       OR NEW.text_hash IS DISTINCT FROM OLD.text_hash
       OR NEW.categories IS DISTINCT FROM OLD.categories
       OR NEW.version_number IS DISTINCT FROM OLD.version_number
       OR NEW.published_at IS DISTINCT FROM OLD.published_at THEN
      RAISE EXCEPTION 'published consent policy content is immutable' USING ERRCODE = '23514';
    END IF;
    IF NEW.retired_at IS NULL THEN NEW.retired_at := now(); END IF;
    RETURN NEW;
  END IF;

  IF OLD.status IN ('published', 'retired') AND NEW.status = OLD.status THEN
    RAISE EXCEPTION 'published consent policy content is immutable' USING ERRCODE = '23514';
  END IF;

  IF OLD.status = 'draft' AND NEW.status = 'draft' THEN
    IF NEW.version_number IS NOT NULL OR NEW.published_at IS NOT NULL
       OR NEW.retired_at IS NOT NULL OR NEW.text_hash IS NOT NULL THEN
      RAISE EXCEPTION 'version is assigned at publish' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'consent policy status cannot change from % to %', OLD.status, NEW.status
    USING ERRCODE = '23514';
END $$;
REVOKE ALL ON FUNCTION engage.guard_website_consent_policy() FROM PUBLIC;

DROP TRIGGER IF EXISTS website_consent_policies_guard ON engage.website_consent_policies;
CREATE TRIGGER website_consent_policies_guard
  BEFORE INSERT OR UPDATE ON engage.website_consent_policies
  FOR EACH ROW EXECUTE FUNCTION engage.guard_website_consent_policy();

-- Locks the installation, retires the current published row, then assigns max(version)+1.
-- The publish flag is transaction-local. Callers run this inside the tenant transaction.
CREATE OR REPLACE FUNCTION engage.publish_website_consent_policy(p_policy_id uuid)
RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  draft engage.website_consent_policies;
  next_version integer;
BEGIN
  SELECT * INTO draft
    FROM engage.website_consent_policies
   WHERE id = p_policy_id AND status = 'draft'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'draft consent policy not found' USING ERRCODE = 'P0002';
  END IF;
  IF char_length(btrim(draft.policy_text)) = 0 OR cardinality(draft.categories) < 1 THEN
    RAISE EXCEPTION 'published policy is incomplete' USING ERRCODE = '23514';
  END IF;

  PERFORM 1 FROM engage.website_installations
   WHERE organization_id = draft.organization_id AND id = draft.installation_id
   FOR UPDATE;
  PERFORM set_config('engage.consent_policy_publish', '1', true);

  UPDATE engage.website_consent_policies
     SET status = 'retired'
   WHERE organization_id = draft.organization_id
     AND installation_id = draft.installation_id
     AND status = 'published';

  SELECT COALESCE(MAX(version_number), 0) + 1 INTO next_version
    FROM engage.website_consent_policies
   WHERE organization_id = draft.organization_id
     AND installation_id = draft.installation_id;

  UPDATE engage.website_consent_policies
     SET status = 'published', version_number = next_version, published_at = now()
   WHERE id = draft.id
   RETURNING version_number INTO next_version;
  RETURN next_version;
END $$;
REVOKE ALL ON FUNCTION engage.publish_website_consent_policy(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.publish_website_consent_policy(uuid) TO messign_engage;

CREATE TABLE IF NOT EXISTS engage.website_consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  client_consent_id uuid NOT NULL,
  request_id uuid NOT NULL,
  receipt_id uuid NOT NULL,
  policy_version integer NOT NULL CHECK (policy_version > 0),
  category text NOT NULL CHECK (category IN ('essential', 'analytics', 'personalization', 'website_marketing')),
  decision text NOT NULL CHECK (decision IN ('granted', 'denied', 'withdrawn')),
  source text NOT NULL CHECK (source IN ('banner', 'preferences', 'api')),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (installation_id, request_id, category),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (installation_id, policy_version)
    REFERENCES engage.website_consent_policies (installation_id, version_number) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS website_consent_events_subject_idx
  ON engage.website_consent_events (
    organization_id, installation_id, client_consent_id, policy_version, category, recorded_at DESC, seq DESC
  );

-- Server clock only. A caller-supplied recorded_at is discarded. now() is the
-- transaction timestamp, so two inserts in one transaction tie and seq orders them.
CREATE OR REPLACE FUNCTION engage.stamp_website_consent_event() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.recorded_at := now();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION engage.stamp_website_consent_event() FROM PUBLIC;

DROP TRIGGER IF EXISTS website_consent_events_stamp ON engage.website_consent_events;
CREATE TRIGGER website_consent_events_stamp
  BEFORE INSERT ON engage.website_consent_events
  FOR EACH ROW EXECUTE FUNCTION engage.stamp_website_consent_event();

CREATE TABLE IF NOT EXISTS engage.website_consent_state (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  client_consent_id uuid NOT NULL,
  policy_version integer NOT NULL CHECK (policy_version > 0),
  category text NOT NULL CHECK (category IN ('essential', 'analytics', 'personalization', 'website_marketing')),
  decision text NOT NULL CHECK (decision IN ('granted', 'denied', 'withdrawn')),
  recorded_at timestamptz NOT NULL,
  event_seq bigint NOT NULL,
  PRIMARY KEY (organization_id, installation_id, client_consent_id, policy_version, category),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (installation_id, policy_version)
    REFERENCES engage.website_consent_policies (installation_id, version_number) ON DELETE CASCADE
);

-- Same rule as engage.apply_consent: the engage role cannot write state. A later
-- (recorded_at, seq) wins. An equal timestamp yields to the higher sequence.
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
    WHERE (s.recorded_at, s.event_seq) < (EXCLUDED.recorded_at, EXCLUDED.event_seq);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION engage.apply_website_consent() FROM PUBLIC;

DROP TRIGGER IF EXISTS website_consent_events_apply ON engage.website_consent_events;
CREATE TRIGGER website_consent_events_apply
  AFTER INSERT ON engage.website_consent_events
  FOR EACH ROW EXECUTE FUNCTION engage.apply_website_consent();

CREATE TABLE IF NOT EXISTS engage.website_consent_links (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  client_consent_id uuid NOT NULL,
  visitor_id uuid,
  receipt_id uuid NOT NULL,
  policy_version integer NOT NULL CHECK (policy_version > 0),
  linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, installation_id, client_consent_id),
  UNIQUE (installation_id, receipt_id),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (installation_id, policy_version)
    REFERENCES engage.website_consent_policies (installation_id, version_number) ON DELETE CASCADE,
  FOREIGN KEY (visitor_id, organization_id)
    REFERENCES engage.website_visitors (id, organization_id) ON DELETE SET NULL (visitor_id)
);

-- One live visitor binds one subject. Nulls left by visitor deletion do not collide.
CREATE UNIQUE INDEX IF NOT EXISTS website_consent_links_one_visitor
  ON engage.website_consent_links (organization_id, visitor_id) WHERE visitor_id IS NOT NULL;

-- Identity columns stay put. visitor_id may become null when the visitor row is deleted,
-- and must not be pointed at a different visitor.
CREATE OR REPLACE FUNCTION engage.guard_website_consent_link() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.installation_id IS DISTINCT FROM OLD.installation_id
     OR NEW.client_consent_id IS DISTINCT FROM OLD.client_consent_id
     OR NEW.receipt_id IS DISTINCT FROM OLD.receipt_id
     OR NEW.policy_version IS DISTINCT FROM OLD.policy_version
     OR NEW.linked_at IS DISTINCT FROM OLD.linked_at THEN
    RAISE EXCEPTION 'consent link identity is immutable' USING ERRCODE = '23514';
  END IF;
  IF NEW.visitor_id IS NOT NULL AND NEW.visitor_id IS DISTINCT FROM OLD.visitor_id THEN
    RAISE EXCEPTION 'consent link cannot be rebound to another visitor' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION engage.guard_website_consent_link() FROM PUBLIC;

DROP TRIGGER IF EXISTS website_consent_links_guard ON engage.website_consent_links;
CREATE TRIGGER website_consent_links_guard
  BEFORE UPDATE ON engage.website_consent_links
  FOR EACH ROW EXECUTE FUNCTION engage.guard_website_consent_link();

ALTER TABLE engage.website_visitors
  ADD COLUMN IF NOT EXISTS storage_withdrawn_at timestamptz;

COMMENT ON COLUMN engage.website_visitors.storage_withdrawn_at IS
  'Set by a future essential-storage withdrawal. Null means not withdrawn. Does not replace revoked_at or revoked_by.';

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'website_consent_policies', 'website_consent_events', 'website_consent_state', 'website_consent_links'
  ] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON engage.%I FOR ALL
         USING (organization_id = engage.current_org_id())
         WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;

-- Default privileges from migration 111 granted every command. Narrow them.
REVOKE ALL ON engage.website_consent_policies FROM messign_engage;
GRANT SELECT, INSERT, UPDATE ON engage.website_consent_policies TO messign_engage;

REVOKE ALL ON engage.website_consent_events FROM messign_engage;
GRANT SELECT, INSERT ON engage.website_consent_events TO messign_engage;

REVOKE ALL ON engage.website_consent_state FROM messign_engage;
GRANT SELECT ON engage.website_consent_state TO messign_engage;

REVOKE ALL ON engage.website_consent_links FROM messign_engage;
GRANT SELECT, INSERT ON engage.website_consent_links TO messign_engage;
GRANT UPDATE (visitor_id) ON engage.website_consent_links TO messign_engage;
