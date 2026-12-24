-- Phase 8G: pop-up campaign arbitration. When several campaigns are eligible on the same page at once,
-- only the highest-priority one should be allowed to actually mount (the SDK enforces this client-side,
-- popupTriggers.ts/popup.ts) - this column is what an admin sets to pick which one wins a tie. No new
-- table: frequency-cap tracking (impressions-per-session/day/visitor, cooldown, suppression) stays
-- client-side, the same pull-model decision already made for the rest of this feature (website_popup_*
-- has no per-recipient send ledger, see migration 154's own comment) - there is nothing here for a
-- display-ledger table to do that a stateless GET /popup-campaigns response plus browser storage doesn't
-- already cover.

ALTER TABLE engage.website_popup_campaigns
  ADD COLUMN IF NOT EXISTS priority integer NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 1000);

CREATE INDEX IF NOT EXISTS website_popup_campaigns_priority_idx
  ON engage.website_popup_campaigns (organization_id, installation_id, priority DESC);

-- Migration 154's column-level GRANT UPDATE (...) on this table does not widen to cover a column added
-- later by a later migration - it has to be granted again, explicitly, or the app role can set every
-- other admin-mutable field but gets "permission denied for table" the moment it also touches priority.
GRANT UPDATE (priority) ON engage.website_popup_campaigns TO messign_engage;
