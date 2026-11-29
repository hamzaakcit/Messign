-- Phase 1 hardening. Forward-only. Migration 144 is unchanged.
--
-- Policies: messign_engage could UPDATE any column, and the guard allowed
-- published -> retired without the publish flag. The flag is not a privilege
-- boundary: the application role can set engage.consent_policy_publish itself.
-- Column UPDATE is therefore limited to draft text and categories. Status,
-- version, hash, and timestamps are written only by publish_website_consent_policy,
-- which runs as its owner. The function filters on engage.current_org_id() because
-- that owner bypasses RLS. The guard still requires the flag, so a raw update by
-- the owner is rejected. A failure inside the function aborts the caller transaction,
-- which rolls the retirement back with the failed publish.
--
-- Links: on this Postgres, RI_FKey_setnull_del (AFTER DELETE on website_visitors)
-- nulls visitor_id without UPDATE privilege on the link. The column grant is
-- revoked. The guard remains for any role that can update the table: it rejects a
-- new visitor id, and it rejects null while the visitor row still exists. The
-- referential action runs after the visitor row is gone, so that delete still nulls
-- the link. The guard is SECURITY DEFINER with a fixed search_path so the existence
-- check is not hidden by RLS, and it is not executable by PUBLIC.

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
    NEW.text_hash := encode(public.digest(convert_to(NEW.policy_text, 'UTF8'), 'sha256'), 'hex');
    IF NEW.published_at IS NULL THEN NEW.published_at := now(); END IF;
    NEW.retired_at := NULL;
    RETURN NEW;
  END IF;

  IF OLD.status = 'published' AND NEW.status = 'retired' THEN
    IF current_setting('engage.consent_policy_publish', true) IS DISTINCT FROM '1' THEN
      RAISE EXCEPTION 'retire a published consent policy through engage.publish_website_consent_policy()'
        USING ERRCODE = '23514';
    END IF;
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

CREATE OR REPLACE FUNCTION engage.publish_website_consent_policy(p_policy_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
DECLARE
  draft engage.website_consent_policies;
  next_version integer;
BEGIN
  SELECT * INTO draft
    FROM engage.website_consent_policies
   WHERE id = p_policy_id
     AND status = 'draft'
     AND organization_id = engage.current_org_id()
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
     AND organization_id = draft.organization_id
     AND status = 'draft'
   RETURNING version_number INTO next_version;
  IF next_version IS NULL THEN
    RAISE EXCEPTION 'draft consent policy not found' USING ERRCODE = 'P0002';
  END IF;
  RETURN next_version;
END $$;
REVOKE ALL ON FUNCTION engage.publish_website_consent_policy(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.publish_website_consent_policy(uuid) TO messign_engage;

REVOKE UPDATE ON engage.website_consent_policies FROM messign_engage;
GRANT UPDATE (policy_text, categories) ON engage.website_consent_policies TO messign_engage;

CREATE OR REPLACE FUNCTION engage.guard_website_consent_link() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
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
  IF NEW.visitor_id IS NULL AND OLD.visitor_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM engage.website_visitors v
     WHERE v.id = OLD.visitor_id AND v.organization_id = OLD.organization_id
  ) THEN
    RAISE EXCEPTION 'consent link cannot be detached while the visitor exists' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION engage.guard_website_consent_link() FROM PUBLIC;

REVOKE UPDATE ON engage.website_consent_links FROM messign_engage;
