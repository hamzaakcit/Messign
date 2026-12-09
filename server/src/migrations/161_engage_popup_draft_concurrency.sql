-- Phase 8D.3 Checkpoint G: optimistic-concurrency protection for popup-campaign draft autosave.
-- `savePopupDraft` (popupCampaigns.ts) previously did an unconditional last-write-wins UPDATE — two
-- browser tabs (or two people) editing the same draft could silently overwrite each other's work with no
-- signal to either caller. `updated_at` is the lock token: a caller may send back the `updatedAt` it last
-- read, and the save is refused (not applied) if the row has since moved on, rather than clobbering it.
-- Omitting the token keeps the old unconditional behavior (existing callers that predate this are unaffected).
ALTER TABLE engage.website_popup_campaign_versions ADD COLUMN IF NOT EXISTS updated_at timestamptz;
-- Truncated to milliseconds for the same reason the trigger below does it: a backfilled row a client reads
-- before it is ever UPDATEd again must still round-trip exactly through a JS Date.
UPDATE engage.website_popup_campaign_versions SET updated_at = date_trunc('milliseconds', created_at) WHERE updated_at IS NULL;
ALTER TABLE engage.website_popup_campaign_versions ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE engage.website_popup_campaign_versions ALTER COLUMN updated_at SET DEFAULT date_trunc('milliseconds', now());

-- Redefines the lifecycle guard of 154: every accepted UPDATE (draft edit, publish, supersede) stamps
-- updated_at itself, so a client can never forge "nothing changed since you read it" by passing through an
-- unrelated column, and the autosave path (which only ever sets format/design_document) does not need its
-- own separate timestamp-bump statement.
CREATE OR REPLACE FUNCTION engage.website_popup_campaign_version_lifecycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.campaign_id IS DISTINCT FROM OLD.campaign_id
     OR NEW.version IS DISTINCT FROM OLD.version OR NEW.schema_version IS DISTINCT FROM OLD.schema_version
     OR NEW.created_via IS DISTINCT FROM OLD.created_via
     OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'identity and origin of a popup campaign version cannot change' USING ERRCODE = '42501';
  END IF;
  IF OLD.published_at IS NOT NULL AND (NEW.format IS DISTINCT FROM OLD.format OR NEW.design_document IS DISTINCT FROM OLD.design_document) THEN
    RAISE EXCEPTION 'a published popup campaign version is immutable' USING ERRCODE = '42501';
  END IF;
  IF OLD.published_at IS NOT NULL AND (NEW.published_at IS DISTINCT FROM OLD.published_at OR NEW.published_by IS DISTINCT FROM OLD.published_by) THEN
    RAISE EXCEPTION 'a popup campaign version publish cannot be changed or undone' USING ERRCODE = '42501';
  END IF;
  IF OLD.superseded_at IS NOT NULL AND NEW.superseded_at IS DISTINCT FROM OLD.superseded_at THEN
    RAISE EXCEPTION 'a popup campaign version supersession cannot be changed or undone' USING ERRCODE = '42501';
  END IF;
  -- Truncated to milliseconds: the optimistic-concurrency token a caller sends back (savePopupDraft's
  -- `expectedUpdatedAt`) necessarily round-trips through a JS Date/`toISOString()`, which only has
  -- millisecond resolution — comparing that against a microsecond-precision `now()` would always miss by
  -- a few microseconds and report every save as a conflict, token or no token.
  NEW.updated_at := date_trunc('milliseconds', now());
  RETURN NEW;
END $$;

-- messign_engage already has UPDATE on (format, design_document, published_by, published_at, superseded_at);
-- updated_at is only ever written by the trigger above (NEW.updated_at above, not the client's UPDATE SET
-- list), so no grant change is needed — Postgres checks column privileges against the statement's own SET
-- list, not a BEFORE trigger's further changes to NEW.
