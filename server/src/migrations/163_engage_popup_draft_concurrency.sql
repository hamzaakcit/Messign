-- Phase 8D.3 Checkpoint G: optimistic-concurrency protection for popup-campaign draft autosave.
-- `savePopupDraft` (popupCampaigns.ts) previously did an unconditional last-write-wins UPDATE — two
-- browser tabs (or two people) editing the same draft could silently overwrite each other's work with no
-- signal to either caller.
--
-- Renumbered from 161 to 162 before this branch was ever pushed anywhere (confirmed via
-- `git log origin/<branch>..HEAD` returning nothing for this branch): main already has an unrelated
-- `161_engage_ai_email_studio.sql`, so 161 was never a safe number to land on here. Nothing outside this
-- session's own local scratch database ever applied the original 161-numbered file, so this is a rename,
-- not an edit of an already-applied migration.
--
-- Renumbered again, 162 to 163, after PR #156 was synced onto the corrected PR #149 branch: a separate,
-- unmerged branch (fix/website-consent-state-concurrency, PR #158) independently added its own
-- `162_engage_website_consent_ordering_fix.sql`. Per the resolution recorded in the integration report, the
-- consent fix keeps 162 (privacy-sensitive, opened first) and this migration moved to 163. As with the first
-- rename, this file had only ever run against this session's own disposable local scratch databases under
-- its 162 name — never a shared or production database — so renumbering it again is a rename, not an edit of
-- an already-applied migration.
--
-- Originally this used `updated_at` itself as the concurrency token. A `timestamptz` is not a safe revision
-- identifier: two distinct successful UPDATEs issued close enough together (or any two whose statement
-- clocks round to the same point once truncated to millisecond resolution, since `now()` in a transaction is
-- the transaction's start time, not the statement's) can legitimately produce the same stored timestamp, so
-- a stale caller could match a newer row by coincidence and clobber it undetected. `revision` is a plain,
-- strictly-increasing integer with no such collision: the trigger increments it by exactly 1 per accepted
-- UPDATE, so two accepted UPDATEs on the same row can never produce the same new value. `updated_at` is kept
-- unchanged, purely for display/audit (shown to a human as "last saved at"), and is no longer part of the
-- concurrency contract.
ALTER TABLE engage.website_popup_campaign_versions ADD COLUMN IF NOT EXISTS updated_at timestamptz;
-- Truncated to milliseconds for the same reason the trigger below does it to updated_at: a backfilled row a
-- client reads before it is ever UPDATEd again must still round-trip exactly through a JS Date.
UPDATE engage.website_popup_campaign_versions SET updated_at = date_trunc('milliseconds', created_at) WHERE updated_at IS NULL;
ALTER TABLE engage.website_popup_campaign_versions ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE engage.website_popup_campaign_versions ALTER COLUMN updated_at SET DEFAULT date_trunc('milliseconds', now());

-- The actual concurrency token: a plain per-row edit counter, distinct from `version` (the publish-sequence
-- number, ADR-027) and from `updated_at` (display only). `integer` rather than `bigint` so the driver returns
-- it as a plain JS number with no custom type-parser needed (bigint/OID 20 round-trips through node-postgres
-- as a string by default); a single draft row being edited more than ~2.1 billion times is not a real limit.
ALTER TABLE engage.website_popup_campaign_versions ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;

-- Redefines the lifecycle guard of 154 (first redefined by the original, since-renamed 161): every accepted
-- UPDATE (draft edit, publish, supersede) stamps updated_at and advances revision itself, so a client can
-- never forge "nothing changed since you read it" by passing through an unrelated column, and the autosave
-- path (which only ever sets format/design_document) does not need its own separate bump statement.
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
  NEW.updated_at := date_trunc('milliseconds', now());
  -- The concurrency token: always exactly OLD + 1, so it is impossible for two distinct accepted UPDATEs on
  -- this row to ever produce the same revision, unlike a timestamp.
  NEW.revision := OLD.revision + 1;
  RETURN NEW;
END $$;

-- messign_engage already has UPDATE on (format, design_document, published_by, published_at, superseded_at);
-- updated_at and revision are only ever written by the trigger above (not the client's UPDATE SET list), so
-- no grant change is needed — Postgres checks column privileges against the statement's own SET list, not a
-- BEFORE trigger's further changes to NEW.
