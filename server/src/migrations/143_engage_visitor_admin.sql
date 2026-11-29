-- Session C: tenant-admin visitor list and revoke. Adds the actor on the row.
-- There is no Engage audit table; created_by on installations is the same bare uuid.
-- The three list indexes match ORDER BY column DESC NULLS LAST, id DESC.
-- A plain DESC index is NULLS FIRST and cannot serve that sort.
-- last_seen_at stays NOT NULL, as migration 142 defined it. The null order is
-- still written so a null cannot sort ahead of a timestamp.

ALTER TABLE engage.website_visitors
  ADD COLUMN IF NOT EXISTS revoked_by uuid;

COMMENT ON COLUMN engage.website_visitors.revoked_by IS
  'Engage user id of the admin who first revoked this visitor. Not a foreign key, same as installations.created_by.';

CREATE INDEX IF NOT EXISTS website_visitors_org_created_idx
  ON engage.website_visitors (organization_id, created_at DESC NULLS LAST, id DESC);

CREATE INDEX IF NOT EXISTS website_visitors_org_seen_idx
  ON engage.website_visitors (organization_id, last_seen_at DESC NULLS LAST, id DESC);

CREATE INDEX IF NOT EXISTS website_visitors_org_expires_idx
  ON engage.website_visitors (organization_id, expires_at DESC NULLS LAST, id DESC);
