-- PX-10 (ADR-059): journeys that start when a browser left a cart on the website.
--   * enrollments.trigger_kind may be 'cart_left'.
--   * an index for finding the running ones: that is asked for at every event about a cart.
--
-- Additive: the server deployed before this one works unchanged on it. Apply it before the new server is deployed.
ALTER TABLE engage.enrollments DROP CONSTRAINT IF EXISTS enrollments_trigger_kind_check;
ALTER TABLE engage.enrollments ADD CONSTRAINT enrollments_trigger_kind_check
  CHECK (trigger_kind IN ('event', 'api', 'segment', 'date', 'push_subscribed', 'popup_answered', 'cart_left'));

CREATE INDEX IF NOT EXISTS journey_versions_cart_idx ON engage.journey_versions (organization_id, (definition->'trigger'->>'website'))
  WHERE activated_at IS NOT NULL AND deactivated_at IS NULL AND definition->'trigger'->>'type' = 'cart_left';
