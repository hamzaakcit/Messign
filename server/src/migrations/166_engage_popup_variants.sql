-- Phase 8J: pop-up A/B testing — campaign variants. Explicitly anticipated and deferred by migration 154's
-- own header comment: "Not built here (explicitly deferred, not speculative schema): a variants table
-- (8I) — nothing above blocks adding website_popup_campaign_variants (campaign_id, ...) later, since
-- campaigns are already independent rows."
--
-- A campaign now has one or more variants, each with its own independent draft/publish version chain:
-- website_popup_campaign_versions gains variant_id below and is re-scoped by it everywhere campaign_id
-- used to scope versions directly (one open draft, one current published version, version numbering — all
-- now per variant, not per campaign). Every existing campaign keeps working unchanged: this migration
-- backfills exactly one variant ("Control", position 0, full weight, running) per existing campaign and
-- points its existing versions at it, and the application layer's "no variantId given" calls
-- (savePopupDraft, publishPopupDraft, rollbackPopupDraftTo, listPopupCampaignVersions) default to a
-- campaign's lowest-position variant — so the already-shipped single-variant editor/publish/rollback flow
-- never has to learn variants exist.
--
-- traffic_weight is a RELATIVE share among a campaign's currently 'running' variants, re-normalized by
-- whoever reads it (the SDK when assigning a visitor, popupStats.ts when reporting), never required to sum
-- to 100 in storage. Pausing or completing a variant therefore never needs a write to any sibling row to
-- keep weights consistent — the remaining running variants' share simply grows because the denominator
-- (the sum of running variants' weights) shrinks. Two variants left at the default weight of 100 split
-- evenly regardless of how many other variants exist, by the same arithmetic.
--
-- Manual winner selection (selectPopupVariantWinner, popupCampaigns.ts) is one atomic UPDATE across a
-- campaign's whole variant set: the chosen variant becomes is_winner / running / weight 100, every other
-- variant of that campaign becomes not-winner / completed / weight 0. An admin can redo this by picking a
-- different winner later — the same "always admin-correctable" posture every other dial in this feature
-- already takes (unschedule, pause/resume) — but a completed variant's own historical stats are never
-- deleted, only excluded from further serving.

CREATE TABLE IF NOT EXISTS engage.website_popup_campaign_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  traffic_weight integer NOT NULL DEFAULT 100 CHECK (traffic_weight BETWEEN 0 AND 100),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'paused', 'completed')),
  is_winner boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, campaign_id, position),
  FOREIGN KEY (organization_id, campaign_id) REFERENCES engage.website_popup_campaigns (organization_id, id)
);

CREATE INDEX IF NOT EXISTS website_popup_campaign_variants_campaign_idx
  ON engage.website_popup_campaign_variants (organization_id, campaign_id);

-- At most one winner per campaign.
CREATE UNIQUE INDEX IF NOT EXISTS website_popup_campaign_variants_one_winner_uq
  ON engage.website_popup_campaign_variants (organization_id, campaign_id) WHERE is_winner;

-- Backfill: every existing campaign gets exactly one "Control" variant at position 0.
INSERT INTO engage.website_popup_campaign_variants (organization_id, campaign_id, name, traffic_weight, status, position)
SELECT organization_id, id, 'Control', 100, 'running', 0
FROM engage.website_popup_campaigns
ON CONFLICT DO NOTHING;

ALTER TABLE engage.website_popup_campaign_versions ADD COLUMN IF NOT EXISTS variant_id uuid;

UPDATE engage.website_popup_campaign_versions v
   SET variant_id = variants.id
  FROM engage.website_popup_campaign_variants variants
 WHERE v.variant_id IS NULL AND variants.organization_id = v.organization_id AND variants.campaign_id = v.campaign_id AND variants.position = 0;

ALTER TABLE engage.website_popup_campaign_versions
  ALTER COLUMN variant_id SET NOT NULL;

ALTER TABLE engage.website_popup_campaign_versions
  ADD CONSTRAINT website_popup_campaign_versions_variant_id_fkey
    FOREIGN KEY (organization_id, variant_id) REFERENCES engage.website_popup_campaign_variants (organization_id, id);

-- Version numbering, "exactly one open draft" and "at most one current published version" are now scoped
-- per variant, not per campaign: two variants of the same campaign are independently drafted and
-- published, each with its own v1, v2, v3... and each its own current/draft pair.
ALTER TABLE engage.website_popup_campaign_versions
  DROP CONSTRAINT website_popup_campaign_versio_organization_id_campaign_id_v_key;
ALTER TABLE engage.website_popup_campaign_versions
  ADD CONSTRAINT website_popup_campaign_versions_org_variant_version_key UNIQUE (organization_id, variant_id, version);

DROP INDEX IF EXISTS engage.website_popup_campaign_versions_one_draft_uq;
CREATE UNIQUE INDEX website_popup_campaign_versions_one_draft_uq
  ON engage.website_popup_campaign_versions (organization_id, variant_id)
  WHERE published_at IS NULL;

DROP INDEX IF EXISTS engage.website_popup_campaign_versions_one_current_uq;
CREATE UNIQUE INDEX website_popup_campaign_versions_one_current_uq
  ON engage.website_popup_campaign_versions (organization_id, variant_id)
  WHERE published_at IS NOT NULL AND superseded_at IS NULL;

CREATE INDEX IF NOT EXISTS website_popup_campaign_versions_variant_idx
  ON engage.website_popup_campaign_versions (organization_id, variant_id);

-- The lifecycle trigger's identity-immutability check gains variant_id: a version can never be moved to a
-- different variant after creation, same as it can never change campaign_id. The trigger itself (created in
-- migration 154) is untouched; only the function body it calls is replaced.
CREATE OR REPLACE FUNCTION engage.website_popup_campaign_version_lifecycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.campaign_id IS DISTINCT FROM OLD.campaign_id
     OR NEW.variant_id IS DISTINCT FROM OLD.variant_id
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
  -- The concurrency token: always exactly OLD + 1 (migration 163's own comment) — this migration only adds
  -- the variant_id identity check above, it must not drop 163's revision/updated_at bump.
  NEW.revision := OLD.revision + 1;
  RETURN NEW;
END $$;

ALTER TABLE engage.website_popup_campaign_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.website_popup_campaign_variants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.website_popup_campaign_variants;
CREATE POLICY tenant_isolation ON engage.website_popup_campaign_variants FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());

-- No DELETE: a variant, like a campaign, is retired by status (completed), never removed.
REVOKE UPDATE, DELETE ON engage.website_popup_campaign_variants FROM messign_engage;
GRANT UPDATE (name, traffic_weight, status, is_winner, updated_at) ON engage.website_popup_campaign_variants TO messign_engage;
