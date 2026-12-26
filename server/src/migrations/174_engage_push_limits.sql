-- PX-07 (ADR-046): quiet hours and a weekly limit for push campaigns, per website, and the visitor's time zone.
--   * website_installations.push_quiet_start/end: no campaign push in these hours, on the visitor's own clock. Both null: off.
--   * website_installations.push_weekly_max: at most this many campaigns in seven days for one subscriber. Null: no limit.
--   * website_push_subscriptions.time_zone: what the browser reports when it subscribes. Null: the shop's own time zone.
--   * website_push_campaigns.visitor_time: the hour of the campaign is meant on each visitor's clock.
--   * website_push_sends.accepted_at: updated_at moves with a click, so it cannot say when a push went out.
-- The defaults apply to websites that already exist.
--
-- Additive: the server deployed before this one never reads these columns. Apply it before the new server is deployed.
ALTER TABLE engage.website_installations
  ADD COLUMN IF NOT EXISTS push_quiet_start time DEFAULT '22:00',
  ADD COLUMN IF NOT EXISTS push_quiet_end time DEFAULT '09:00',
  ADD COLUMN IF NOT EXISTS push_weekly_max smallint DEFAULT 3
    CONSTRAINT website_installations_push_weekly_max_ok CHECK (push_weekly_max BETWEEN 1 AND 50);
ALTER TABLE engage.website_installations DROP CONSTRAINT IF EXISTS website_installations_push_quiet_ok;
ALTER TABLE engage.website_installations ADD CONSTRAINT website_installations_push_quiet_ok
  CHECK ((push_quiet_start IS NULL AND push_quiet_end IS NULL) OR (push_quiet_start IS NOT NULL AND push_quiet_end IS NOT NULL AND push_quiet_start <> push_quiet_end));

ALTER TABLE engage.website_push_subscriptions
  ADD COLUMN IF NOT EXISTS time_zone text CHECK (char_length(time_zone) BETWEEN 1 AND 64);
ALTER TABLE engage.website_push_campaigns ADD COLUMN IF NOT EXISTS visitor_time boolean NOT NULL DEFAULT false;
ALTER TABLE engage.website_push_sends ADD COLUMN IF NOT EXISTS accepted_at timestamptz;

-- The weekly limit looks up what one subscriber got.
CREATE INDEX IF NOT EXISTS website_push_sends_subscription_idx ON engage.website_push_sends (subscription_id);
