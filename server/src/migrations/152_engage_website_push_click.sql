-- Phase 7.1: which action (if any) a clicked send's notification was clicked through. status='clicked' and
-- clicked_at already exist (migration 151) and already give idempotent click counting (a compare-and-swap
-- from 'accepted' to 'clicked' — a second click on the same send finds the row no longer 'accepted' and is a
-- safe no-op); this column only adds which of the notification's action buttons (if any) was used, for the
-- per-action breakdown the dashboard shows alongside total clicks and CTR.
ALTER TABLE engage.website_push_sends
  ADD COLUMN IF NOT EXISTS clicked_action text CHECK (clicked_action IS NULL OR char_length(clicked_action) <= 100);
