-- Phase 8B: website pop-up campaigns — database foundation and lifecycle (phase8-popups-plan.md §3.1, §3.5).
--   * engage.website_popup_campaigns: one row per campaign. `status` is the admin-controlled serving dial
--     (draft/scheduled/active/paused/archived), independent of content. `audience_rule` reuses the exact
--     AudienceRule shape from pushAudience.ts (parsed/compiled there, not re-validated by this migration).
--     `trigger` and `frequency_caps` are plain config jsonb: 8F/8G add real enforcement later without a
--     migration, since both are already columns here. `archived` is terminal (trigger below).
--   * engage.website_popup_campaign_versions: the versioned, immutable-once-published component schema
--     document (server/src/engage/website/popup/schema.ts validates `design_document` before it ever
--     reaches this table). Exactly one open draft (published_at IS NULL) and at most one current published
--     version (published_at IS NOT NULL AND superseded_at IS NULL) per campaign, each enforced by a partial
--     unique index. A draft's design_document/format may be updated freely (autosave); once published_at is
--     set, a trigger forbids changing it ever again — "editing an active campaign does not silently change
--     the version currently displayed" is enforced here, not only in application code (principle 4).
--     Rollback is implemented in application code as copying an old published version's content into the
--     current open draft, not as an UPDATE of history — history is never rewritten.
--   * Not built here (explicitly deferred, not speculative schema): a variants table (8I) — nothing above
--     blocks adding `website_popup_campaign_variants (campaign_id, ...)` later, since campaigns are already
--     independent rows; a trigger engine (8F) or frequency-cap enforcement (8G) — both read the config
--     columns that already exist; attribution (8J) — reuses engage.website_events with new event names,
--     no schema change needed.

CREATE TABLE IF NOT EXISTS engage.website_popup_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'active', 'paused', 'archived')),
  audience_rule jsonb NOT NULL DEFAULT '{"all":true}'::jsonb
    CHECK (jsonb_typeof(audience_rule) = 'object' AND octet_length(audience_rule::text) <= 16384),
  trigger jsonb NOT NULL DEFAULT '{"type":"page_load"}'::jsonb
    CHECK (jsonb_typeof(trigger) = 'object' AND octet_length(trigger::text) <= 4096),
  frequency_caps jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(frequency_caps) = 'object' AND octet_length(frequency_caps::text) <= 4096),
  scheduled_at timestamptz,
  ends_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, installation_id) REFERENCES engage.website_installations (organization_id, id),
  CHECK (ends_at IS NULL OR scheduled_at IS NULL OR ends_at > scheduled_at)
);

CREATE INDEX IF NOT EXISTS website_popup_campaigns_org_install_idx
  ON engage.website_popup_campaigns (organization_id, installation_id, status);

CREATE TABLE IF NOT EXISTS engage.website_popup_campaign_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL,
  version integer NOT NULL CHECK (version BETWEEN 1 AND 100000),
  schema_version text NOT NULL DEFAULT 'popup-v1' CHECK (schema_version = 'popup-v1'),
  format text NOT NULL CHECK (format IN (
    'centered_modal', 'slide_in', 'floating_notification', 'top_announcement_bar',
    'bottom_announcement_bar', 'fullscreen_overlay', 'embedded_form', 'floating_button', 'multi_step'
  )),
  design_document jsonb NOT NULL
    CHECK (jsonb_typeof(design_document) = 'object' AND octet_length(design_document::text) <= 262144),
  created_via text NOT NULL DEFAULT 'manual' CHECK (created_via IN ('manual', 'ai_draft')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid,
  published_at timestamptz,
  superseded_at timestamptz,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, campaign_id, version),
  FOREIGN KEY (organization_id, campaign_id) REFERENCES engage.website_popup_campaigns (organization_id, id),
  CHECK ((published_at IS NULL) = (published_by IS NULL)),
  CHECK (superseded_at IS NULL OR published_at IS NOT NULL),
  CHECK (published_at IS NULL OR published_at >= created_at),
  CHECK (superseded_at IS NULL OR superseded_at >= published_at)
);

-- At most one open (unpublished) draft per campaign.
CREATE UNIQUE INDEX IF NOT EXISTS website_popup_campaign_versions_one_draft_uq
  ON engage.website_popup_campaign_versions (organization_id, campaign_id)
  WHERE published_at IS NULL;

-- At most one current (published, not yet superseded) version per campaign — this is "the version
-- currently displayed on customer websites" that editing a draft must never silently change.
CREATE UNIQUE INDEX IF NOT EXISTS website_popup_campaign_versions_one_current_uq
  ON engage.website_popup_campaign_versions (organization_id, campaign_id)
  WHERE published_at IS NOT NULL AND superseded_at IS NULL;

-- A published version's identity and content can never change again; a superseded_at, once set, never
-- changes either. Only a still-open draft's design_document/format may be edited (autosave), and the one
-- allowed transition out of "draft" is setting published_at/published_by together.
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
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS website_popup_campaign_version_lifecycle ON engage.website_popup_campaign_versions;
CREATE TRIGGER website_popup_campaign_version_lifecycle BEFORE UPDATE ON engage.website_popup_campaign_versions
  FOR EACH ROW EXECUTE FUNCTION engage.website_popup_campaign_version_lifecycle();

-- Archived is terminal: once a campaign is archived it can never be un-archived or otherwise changed, so an
-- archived campaign can never silently resume showing on a live site.
CREATE OR REPLACE FUNCTION engage.website_popup_campaign_status_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'archived' THEN
    RAISE EXCEPTION 'an archived popup campaign cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS website_popup_campaign_status_guard ON engage.website_popup_campaigns;
CREATE TRIGGER website_popup_campaign_status_guard BEFORE UPDATE ON engage.website_popup_campaigns
  FOR EACH ROW EXECUTE FUNCTION engage.website_popup_campaign_status_guard();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['website_popup_campaigns', 'website_popup_campaign_versions'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON engage.%I FOR ALL
      USING (organization_id = engage.current_org_id())
      WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;

-- Grants: no DELETE anywhere (archive is a status, not a row removal). Campaign rows are mutable on their
-- config columns (the lifecycle triggers above are what actually enforce immutability, not the grant).
-- Version rows: design_document/format are grantable because a draft must be editable; the trigger is what
-- blocks changing them once published.
REVOKE UPDATE, DELETE ON engage.website_popup_campaigns, engage.website_popup_campaign_versions FROM messign_engage;
GRANT UPDATE (status, audience_rule, trigger, frequency_caps, scheduled_at, ends_at, updated_at)
  ON engage.website_popup_campaigns TO messign_engage;
GRANT UPDATE (format, design_document, published_by, published_at, superseded_at)
  ON engage.website_popup_campaign_versions TO messign_engage;
