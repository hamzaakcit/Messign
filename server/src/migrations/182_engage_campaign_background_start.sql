-- WP-44 (ADR-055): a campaign starts in the background. The request records the campaign; the journey tick reads its audience
-- once into engage.campaign_audience and enrolls from that list in chunks, so a break in the middle finishes by itself and no
-- audience is too large. Run this before the server that needs it: it only adds, and the server from before works unchanged.

-- queued_at: the tick takes the campaign from this moment on. A campaign left unfinished by the server from before stays
-- null and is not sent by itself days later: an admin queues it with "Finish sending".
-- audience_total: how many customers the one read found (null until it has happened).
ALTER TABLE engage.campaigns ADD COLUMN IF NOT EXISTS queued_at timestamptz;
ALTER TABLE engage.campaigns ADD COLUMN IF NOT EXISTS audience_total integer CHECK (audience_total IS NULL OR audience_total >= 0);
GRANT UPDATE (queued_at, audience_total) ON engage.campaigns TO messign_engage;
CREATE INDEX IF NOT EXISTS campaigns_queued_idx ON engage.campaigns (organization_id, created_at) WHERE status = 'sending' AND queued_at IS NOT NULL;

-- The customers a campaign has still to enroll: ids only, and each row goes as its customer is enrolled.
CREATE TABLE IF NOT EXISTS engage.campaign_audience (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  PRIMARY KEY (organization_id, campaign_id, profile_id),
  FOREIGN KEY (organization_id, campaign_id) REFERENCES engage.campaigns (organization_id, id) ON DELETE CASCADE
);

ALTER TABLE engage.campaign_audience ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.campaign_audience FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.campaign_audience;
CREATE POLICY tenant_isolation ON engage.campaign_audience FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());
REVOKE UPDATE ON engage.campaign_audience FROM messign_engage;
GRANT SELECT, INSERT, DELETE ON engage.campaign_audience TO messign_engage;

-- The shops that have a campaign to go on with, for the journey tick (like engage.due_segment_work).
CREATE OR REPLACE FUNCTION engage.due_campaign_work(p_orgs uuid[] DEFAULT NULL)
RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT DISTINCT k.organization_id FROM engage.campaigns k
   WHERE k.status = 'sending' AND k.queued_at IS NOT NULL AND (p_orgs IS NULL OR k.organization_id = ANY (p_orgs))
   ORDER BY k.organization_id LIMIT 1000
$$;
REVOKE ALL ON FUNCTION engage.due_campaign_work(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.due_campaign_work(uuid[]) TO messign_engage;
