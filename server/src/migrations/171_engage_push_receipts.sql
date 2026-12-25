-- PX-02 (ADR-040): what a browser reports about a push it received.
--
-- "accepted" only says that the push service (Google, Apple, Mozilla) took the notification. The worker on the shop's
-- site now also reports that the browser received it and was told to show it, and that the visitor closed it. Neither
-- says that a person saw it: a computer or phone can still hide it.
--
-- A table of its own, not columns on website_push_sends: the report arrives while the dispatcher still holds the send's
-- row in its open batch, and an UPDATE there would make each report wait, with a database connection, for the batch.
--
-- Additive: the server deployed before this one runs unchanged on it. Apply it before the new server is deployed.

ALTER TABLE engage.website_push_sends
  ADD CONSTRAINT website_push_sends_id_organization_id_key UNIQUE (id, organization_id);

CREATE TABLE IF NOT EXISTS engage.website_push_receipts (
  send_id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  FOREIGN KEY (send_id, organization_id)
    REFERENCES engage.website_push_sends (id, organization_id) ON DELETE CASCADE
);

-- "Send test" is not a campaign send and never counts as one. Its row only lets the screen follow that one test; rows
-- older than a week are deleted with the next test of the same website.
CREATE TABLE IF NOT EXISTS engage.website_push_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  subscription_id uuid NOT NULL,
  received_at timestamptz,
  clicked_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (subscription_id, organization_id)
    REFERENCES engage.website_push_subscriptions (id, organization_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS website_push_tests_subscription_idx ON engage.website_push_tests (subscription_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['website_push_receipts', 'website_push_tests'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON engage.%I FOR ALL
         USING (organization_id = engage.current_org_id())
         WITH CHECK (organization_id = engage.current_org_id())', t);
  END LOOP;
END $$;
