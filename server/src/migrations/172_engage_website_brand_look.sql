-- PX-03 (ADR-041): the look of one website, as a person confirmed it: colours, font, corners, logo and icon. New pop-ups
-- start with it. Null until someone saves one. The server validates the fields; the size check only keeps the row small.
--
-- Additive: the server deployed before this one never reads the column. Apply it before the new server is deployed.
ALTER TABLE engage.website_installations
  ADD COLUMN IF NOT EXISTS brand_look jsonb
    CONSTRAINT website_installations_brand_look_ok CHECK (
      brand_look IS NULL OR (jsonb_typeof(brand_look) = 'object' AND octet_length(brand_look::text) <= 8000)
    );
