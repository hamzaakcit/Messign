-- Phase 8H: pop-up lead capture. One immutable row per real form submission — never updated, never
-- deleted by the app (REVOKE below; an erasure/export job, if ever needed, runs as the migration owner
-- like the website-visitor retention sweep does, not through messign_engage).
--
-- Dedup/idempotency: UNIQUE (organization_id, installation_id, campaign_id, visitor_id) means a visitor
-- can submit a given campaign's form at most once ever, by construction, not by an application-level
-- check that a retry or a double-click could race past. `visitor_id` is NOT NULL on purpose: a lead with
-- no visitor context cannot be deduplicated or rate-limited per-visitor, so the public endpoint requires
-- one (the SDK always resolves a visitor token before anything else).
--
-- `fields` holds only values the submission handler (popupLeads.ts) already validated against that exact
-- campaign version's own form-field node names and types — never raw, unvalidated request body. A
-- `consent_checkbox` answer (website_marketing/analytics/personalization/essential — see popupSchema.ts's
-- CONSENT_CATEGORIES) is stored here as plain submitted data for this lead's own record only. It is never
-- written to engage.consents/consent_state: those tables hold channel consent (sms/email/call/whatsapp)
-- and require their own evidence (migration 113), which a website-category checkbox is not. `profile_id`
-- links this lead to a customer profile (engage.profiles) matched by submitted email/phone if one already
-- exists, or created fresh if not — never by overwriting an existing profile's data (popupLeads.ts).

CREATE TABLE IF NOT EXISTS engage.website_popup_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  campaign_id uuid NOT NULL,
  version_id uuid NOT NULL,
  visitor_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  fields jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(fields) = 'object' AND octet_length(fields::text) <= 16384),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, installation_id, campaign_id, visitor_id),
  FOREIGN KEY (organization_id, installation_id) REFERENCES engage.website_installations (organization_id, id),
  FOREIGN KEY (organization_id, campaign_id) REFERENCES engage.website_popup_campaigns (organization_id, id),
  FOREIGN KEY (organization_id, version_id) REFERENCES engage.website_popup_campaign_versions (organization_id, id),
  FOREIGN KEY (visitor_id, organization_id) REFERENCES engage.website_visitors (id, organization_id),
  FOREIGN KEY (organization_id, profile_id) REFERENCES engage.profiles (organization_id, id)
);

CREATE INDEX IF NOT EXISTS website_popup_leads_campaign_idx
  ON engage.website_popup_leads (organization_id, campaign_id, created_at DESC);
CREATE INDEX IF NOT EXISTS website_popup_leads_profile_idx
  ON engage.website_popup_leads (organization_id, profile_id);

ALTER TABLE engage.website_quota_buckets
  ADD COLUMN IF NOT EXISTS popup_lead_count integer NOT NULL DEFAULT 0 CHECK (popup_lead_count >= 0);

ALTER TABLE engage.website_popup_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.website_popup_leads FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.website_popup_leads;
CREATE POLICY tenant_isolation ON engage.website_popup_leads FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());

-- Immutable from the app's point of view: insert and read, never update, never delete.
REVOKE UPDATE, DELETE ON engage.website_popup_leads FROM messign_engage;
GRANT SELECT, INSERT ON engage.website_popup_leads TO messign_engage;
