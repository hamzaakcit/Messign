-- LW-08 (ADR-067): where answers to an email go, and who it is from, at the bottom of every email.
--   * reply_to: the address answers go to. NULL: they go to the address the email came from.
--   * company_*: a registered company or trader gives its trade name and MERSIS number (16 digits), a sole trader gives a
--     name and a tax number (10 digits) or T.C. identity number (11 digits). The postal address is optional.
--   * the audit log says THAT one of these was changed, not to what: a sole trader's are personal, and the log is kept for good.
-- One line each, no angle brackets or braces: they are written into the HTML of every email.
--
-- Additive: the server deployed before this one works unchanged on it. Apply it before the new server is deployed.

ALTER TABLE engage.tenant_settings
  ADD COLUMN IF NOT EXISTS reply_to text,
  ADD COLUMN IF NOT EXISTS company_kind text,
  ADD COLUMN IF NOT EXISTS company_name text,
  ADD COLUMN IF NOT EXISTS company_number text,
  ADD COLUMN IF NOT EXISTS company_address text;

ALTER TABLE engage.tenant_settings DROP CONSTRAINT IF EXISTS tenant_settings_reply_to_check;
ALTER TABLE engage.tenant_settings ADD CONSTRAINT tenant_settings_reply_to_check
  CHECK (reply_to IS NULL OR (char_length(reply_to) BETWEEN 6 AND 254 AND reply_to ~ '^[^@[:space:]<>"{}(),;:\\]+@[a-z0-9.-]+\.[a-z0-9-]{2,}$'));

ALTER TABLE engage.tenant_settings DROP CONSTRAINT IF EXISTS tenant_settings_company_check;
ALTER TABLE engage.tenant_settings ADD CONSTRAINT tenant_settings_company_check CHECK (
  CASE company_kind
    WHEN 'company' THEN company_name IS NOT NULL AND company_number IS NOT NULL AND company_number ~ '^[0-9]{16}$'
    WHEN 'trader' THEN company_name IS NOT NULL AND company_number IS NOT NULL AND company_number ~ '^[0-9]{10,11}$'
    ELSE company_kind IS NULL AND company_name IS NULL AND company_number IS NULL AND company_address IS NULL
  END
  AND (company_name IS NULL OR (char_length(company_name) BETWEEN 2 AND 200 AND company_name = btrim(company_name) AND company_name ~ '^[^\r\n<>{}]+$'))
  AND (company_address IS NULL OR (char_length(company_address) BETWEEN 5 AND 300 AND company_address = btrim(company_address) AND company_address ~ '^[^\r\n<>{}]+$')));

-- The function of migration 158, with what is added here.
CREATE OR REPLACE FUNCTION engage.audit_tenant_settings() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
DECLARE
  changes jsonb;
  actor text := engage.audit_actor(NULL);
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM engage.audit_append(NEW.organization_id, actor, 'tenant.created', 'tenant', NEW.organization_id::text, '{}'::jsonb);
    RETURN NEW;
  END IF;
  IF NEW.send_enabled IS DISTINCT FROM OLD.send_enabled THEN
    PERFORM engage.audit_append(NEW.organization_id, actor,
      CASE WHEN NEW.send_enabled THEN 'sending.turned_on' ELSE 'sending.turned_off' END,
      'tenant', NEW.organization_id::text, '{}'::jsonb);
  END IF;
  changes := engage.audit_changes(to_jsonb(OLD), to_jsonb(NEW), ARRAY[
    'timezone', 'quiet_hours_start', 'quiet_hours_end', 'frequency_cap_max', 'frequency_cap_window_hours',
    'sender_name', 'event_retention_days']);
  IF NEW.reply_to IS DISTINCT FROM OLD.reply_to THEN
    changes := changes || '{"reply_to": {"changed": true}}'::jsonb;
  END IF;
  IF (NEW.company_kind, NEW.company_name, NEW.company_number, NEW.company_address)
     IS DISTINCT FROM (OLD.company_kind, OLD.company_name, OLD.company_number, OLD.company_address) THEN
    changes := changes || '{"company": {"changed": true}}'::jsonb;
  END IF;
  IF changes <> '{}'::jsonb THEN
    PERFORM engage.audit_append(NEW.organization_id, actor, 'settings.changed', 'tenant', NEW.organization_id::text, changes);
  END IF;
  RETURN NEW;
END $$;
