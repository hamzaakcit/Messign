-- WP-32: two indexes a shop with 100,000 customers and a million events needs. No table or column changes; the server that
-- runs before this change works unchanged on it. Measured before and after in docs/quality/performance-baseline-wp32.md.

-- The customer list, newest first, one page at a time. Without it every page reads and sorts all customers of the shop.
CREATE INDEX IF NOT EXISTS profiles_newest_idx ON engage.profiles (organization_id, created_at DESC, id DESC);

-- What the ops check asks every five minutes: events not handled yet, or failed. Handled ones stay in the table, so without
-- it the check reads the shop's whole event history to find the few that are open.
CREATE INDEX IF NOT EXISTS trigger_outbox_open_idx ON engage.trigger_outbox (organization_id) WHERE status IN ('pending', 'failed');
