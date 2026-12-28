-- A pop-up form's answers are saved whether or not the page has a visitor token.
--
-- Most pages have none: the site code does not ask for one, visitor issuance can be off, and a visitor may refuse
-- storage. The endpoint refused those answers (165 required a visitor), while the pop-up said thank you.
--
-- Without a visitor the row is still written once per submission: its id is derived from the id the browser gives each
-- shown form (popupLeads.ts), so a retry meets the primary key. The unique key on the visitor is unchanged, and it never
-- matches a row without one. A lead without a visitor counts as a lead and is left out of figures that follow a visitor.
--
-- Additive: the server deployed before this one always sends a visitor. Apply this before the new server is deployed,
-- which cannot save an answer without a visitor until then.
ALTER TABLE engage.website_popup_leads ALTER COLUMN visitor_id DROP NOT NULL;

-- Old visitors are deleted 30 days after they expire, are revoked or withdraw. 165 linked an answer to its visitor
-- without saying what happens then, so one visitor who had sent a form stopped the deletion of every visitor of that
-- organization. Now the visitor goes and the answers stay, without the link, as 144 does for consent records.
ALTER TABLE engage.website_popup_leads
  DROP CONSTRAINT website_popup_leads_visitor_id_organization_id_fkey,
  ADD CONSTRAINT website_popup_leads_visitor_id_organization_id_fkey
    FOREIGN KEY (visitor_id, organization_id) REFERENCES engage.website_visitors (id, organization_id) ON DELETE SET NULL (visitor_id);
