-- Phase 2: one row per consent submission. The event ledger cannot prove that a
-- retried request is the same payload, because an unchanged category writes no event.
-- payload_hash is the canonical choices, client consent id, and policy version.
-- The application role can insert and read. It cannot change or delete a request.

CREATE TABLE IF NOT EXISTS engage.website_consent_requests (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  request_id uuid NOT NULL,
  client_consent_id uuid NOT NULL,
  policy_version integer NOT NULL CHECK (policy_version > 0),
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  receipt_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (installation_id, request_id),
  UNIQUE (installation_id, receipt_id),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (installation_id, policy_version)
    REFERENCES engage.website_consent_policies (installation_id, version_number) ON DELETE CASCADE
);

ALTER TABLE engage.website_consent_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.website_consent_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.website_consent_requests;
CREATE POLICY tenant_isolation ON engage.website_consent_requests FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());

REVOKE ALL ON engage.website_consent_requests FROM messign_engage;
GRANT SELECT, INSERT ON engage.website_consent_requests TO messign_engage;
