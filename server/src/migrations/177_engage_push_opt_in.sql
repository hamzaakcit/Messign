-- PX-08 (ADR-048): asking again after a pause, and renewing a subscription that the browser replaced.
--   * website_installations.push_ask_again_days: how long nobody is offered notifications again after closing such an offer.
--   * website_push_subscriptions.renewed_at: when the browser last got a new address of the push service. Null: never.
-- The default applies to websites that already exist.
--
-- Additive: the server deployed before this one never reads these columns. Apply it before the new server is deployed.
ALTER TABLE engage.website_installations
  ADD COLUMN IF NOT EXISTS push_ask_again_days smallint NOT NULL DEFAULT 14
    CONSTRAINT website_installations_push_ask_again_ok CHECK (push_ask_again_days BETWEEN 1 AND 365);
ALTER TABLE engage.website_push_subscriptions ADD COLUMN IF NOT EXISTS renewed_at timestamptz;
