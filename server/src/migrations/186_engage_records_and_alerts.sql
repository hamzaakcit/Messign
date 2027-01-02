-- LW-09 (ADR-068): the rest of what changes in a shop goes into its log, and the people of a shop hear when something breaks.
--   * alert_choices: who gets an email when something breaks. No row: an admin does, a member does not.
--   * ops_alerts.shop_*: what the people of the shop were told about an alert, beside what the operators were told.
--   * the log also covers pop-ups, websites, customer lists and notifications, and what a monthly limit was before.
--   * team_members, organization_name: the names the engage role cannot read for itself, of the shop in the session only.
--
-- Additive: the server deployed before this one works unchanged on it. Apply it before the new server is deployed.

CREATE TABLE IF NOT EXISTS engage.alert_choices (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES reimbursement_users(id) ON DELETE CASCADE,
  wants boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS alert_choices_user_idx ON engage.alert_choices (user_id);

ALTER TABLE engage.alert_choices ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.alert_choices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.alert_choices;
CREATE POLICY tenant_isolation ON engage.alert_choices FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());
REVOKE ALL ON engage.alert_choices FROM messign_engage;
GRANT SELECT, INSERT, UPDATE ON engage.alert_choices TO messign_engage;

ALTER TABLE engage.ops_alerts
  ADD COLUMN IF NOT EXISTS shop_told_at timestamptz,
  ADD COLUMN IF NOT EXISTS shop_told_severity text CHECK (shop_told_severity IS NULL OR shop_told_severity IN ('warning', 'critical')),
  ADD COLUMN IF NOT EXISTS shop_told_times smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shop_told_over_at timestamptz;
GRANT UPDATE (shop_told_at, shop_told_severity, shop_told_times, shop_told_over_at) ON engage.ops_alerts TO messign_engage;

-- The function of migration 136, with two more reasons to look at a shop: it has a website that is on (its proof can end
-- although it sends nothing), and its people have not heard yet that something is over.
CREATE OR REPLACE FUNCTION engage.ops_work(p_limit integer, p_orgs uuid[] DEFAULT NULL)
RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT w.organization_id FROM (
    SELECT a.organization_id FROM engage.channel_accounts a WHERE a.status = 'active'
    UNION
    SELECT i.organization_id FROM engage.website_installations i WHERE i.status = 'active'
    UNION
    SELECT l.organization_id FROM engage.ops_alerts l
     WHERE l.state = 'open'
        OR (l.resolved_notified_at IS NULL AND l.last_notified_at IS NOT NULL AND l.resolved_at > now() - interval '1 day')
        OR (l.shop_told_over_at IS NULL AND l.shop_told_at IS NOT NULL AND l.resolved_at > now() - interval '1 day')
  ) w
  WHERE p_orgs IS NULL OR w.organization_id = ANY (p_orgs)
  ORDER BY w.organization_id
  LIMIT LEAST(GREATEST(p_limit, 1), 5000)
$$;

-- The people of the shop in the session. The engage role cannot read the users table; without a shop there is nobody.
CREATE OR REPLACE FUNCTION engage.team_members()
RETURNS TABLE (user_id uuid, full_name text, email text, role text, can_sign_in boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT u.id, u.full_name::text, u.email::text, u.role::text, u.auth_user_id IS NOT NULL
    FROM public.reimbursement_users u
   WHERE u.organization_id = engage.current_org_id()
   ORDER BY u.created_at, u.id
   LIMIT 500
$$;
REVOKE ALL ON FUNCTION engage.team_members() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.team_members() TO messign_engage;

CREATE OR REPLACE FUNCTION engage.organization_name() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT o.name::text FROM public.organizations o WHERE o.id = engage.current_org_id()
$$;
REVOKE ALL ON FUNCTION engage.organization_name() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.organization_name() TO messign_engage;

-- ---------------------------------------------------------------------------------------------------------------------
-- The log. Everything new is written when the change commits: a campaign of notifications queues its whole audience in the
-- same transaction, and nobody else of the shop should wait for the log that long.
-- ---------------------------------------------------------------------------------------------------------------------

-- The function of migration 158, with what the limit was before.
CREATE OR REPLACE FUNCTION engage.audit_budget_caps() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
DECLARE
  d jsonb := jsonb_build_object('channel', NEW.channel, 'monthly_cap_minor', NEW.monthly_cap_minor, 'currency', NEW.currency);
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.monthly_cap_minor = OLD.monthly_cap_minor AND NEW.currency = OLD.currency THEN RETURN NEW; END IF;
    d := d || jsonb_build_object('was_minor', OLD.monthly_cap_minor, 'was_currency', OLD.currency);
  END IF;
  PERFORM engage.audit_append(NEW.organization_id, engage.audit_actor(NEW.updated_by), 'budget_cap.set', 'budget_cap', NEW.channel, d);
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION engage.audit_alert_choices() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.wants = OLD.wants THEN RETURN NULL; END IF;
  PERFORM engage.audit_append(NEW.organization_id, engage.audit_actor(NULL),
    CASE WHEN NEW.wants THEN 'alerts.turned_on' ELSE 'alerts.turned_off' END, 'user', NEW.user_id::text, '{}'::jsonb);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS audit_alert_choices ON engage.alert_choices;
CREATE CONSTRAINT TRIGGER audit_alert_choices AFTER INSERT OR UPDATE ON engage.alert_choices
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION engage.audit_alert_choices();

-- A pop-up: what visitors see, and when that changes. A draft is not recorded.
CREATE OR REPLACE FUNCTION engage.audit_website_popups() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
DECLARE
  what text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    what := CASE NEW.status WHEN 'active' THEN 'popup.live' WHEN 'scheduled' THEN 'popup.planned' WHEN 'paused' THEN 'popup.paused'
      WHEN 'archived' THEN 'popup.archived' ELSE 'popup.unplanned' END;
  ELSIF NEW.status = 'active' AND (NEW.audience_rule, NEW.trigger, NEW.frequency_caps, NEW.priority, NEW.ends_at)
        IS DISTINCT FROM (OLD.audience_rule, OLD.trigger, OLD.frequency_caps, OLD.priority, OLD.ends_at) THEN
    what := 'popup.changed';
  ELSE
    RETURN NULL;
  END IF;
  PERFORM engage.audit_append(NEW.organization_id, engage.audit_actor(NULL), what, 'popup', NEW.id::text,
    CASE WHEN what = 'popup.planned' THEN jsonb_build_object('at', NEW.scheduled_at) ELSE '{}'::jsonb END);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS audit_website_popups ON engage.website_popup_campaigns;
CREATE CONSTRAINT TRIGGER audit_website_popups AFTER UPDATE ON engage.website_popup_campaigns
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION engage.audit_website_popups();

-- A new version of a pop-up that visitors see already.
CREATE OR REPLACE FUNCTION engage.audit_website_popup_versions() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM engage.website_popup_campaigns k WHERE k.organization_id = NEW.organization_id AND k.id = NEW.campaign_id AND k.status = 'active') THEN
    PERFORM engage.audit_append(NEW.organization_id, engage.audit_actor(NEW.published_by), 'popup.changed', 'popup', NEW.campaign_id::text, '{}'::jsonb);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS audit_website_popup_versions ON engage.website_popup_campaign_versions;
CREATE TRIGGER audit_website_popup_versions AFTER UPDATE ON engage.website_popup_campaign_versions
  FOR EACH ROW WHEN (OLD.published_at IS NULL AND NEW.published_at IS NOT NULL) EXECUTE FUNCTION engage.audit_website_popup_versions();

-- A website: its address is the shop's own, so it is recorded. Renewing a proof by itself changes nothing and is not.
CREATE OR REPLACE FUNCTION engage.audit_website_installations() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
DECLARE
  actor text := engage.audit_actor(NULL);
  d jsonb := jsonb_build_object('origin', NEW.origin);
  changes jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM engage.audit_append(NEW.organization_id, engage.audit_actor(NEW.created_by), 'website.added', 'website', NEW.id::text, d);
    RETURN NULL;
  END IF;
  IF NEW.verification_status = 'verified' AND OLD.verification_status <> 'verified' THEN
    PERFORM engage.audit_append(NEW.organization_id, actor, 'website.confirmed', 'website', NEW.id::text, d);
  END IF;
  IF NEW.status = 'disabled' AND OLD.status <> 'disabled' THEN
    PERFORM engage.audit_append(NEW.organization_id, actor, 'website.turned_off', 'website', NEW.id::text, d);
  ELSIF NEW.status = 'active' AND OLD.status = 'disabled' THEN
    PERFORM engage.audit_append(NEW.organization_id, actor, 'website.turned_on', 'website', NEW.id::text, d);
  END IF;
  IF NEW.mode IS DISTINCT FROM OLD.mode AND NEW.status <> 'disabled' THEN
    PERFORM engage.audit_append(NEW.organization_id, actor, CASE WHEN NEW.mode = 'live' THEN 'website.live' ELSE 'website.test' END, 'website', NEW.id::text, d);
  END IF;
  changes := engage.audit_changes(to_jsonb(OLD), to_jsonb(NEW), ARRAY['push_quiet_start', 'push_quiet_end', 'push_weekly_max', 'push_ask_again_days']);
  IF NEW.brand_look IS DISTINCT FROM OLD.brand_look THEN
    changes := changes || '{"brand_look": {"changed": true}}'::jsonb;
  END IF;
  IF changes <> '{}'::jsonb THEN
    PERFORM engage.audit_append(NEW.organization_id, actor, 'website.settings_changed', 'website', NEW.id::text, d || changes);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS audit_website_installations ON engage.website_installations;
CREATE CONSTRAINT TRIGGER audit_website_installations AFTER INSERT OR UPDATE ON engage.website_installations
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION engage.audit_website_installations();

-- A list of customers or orders that came with a file: how many rows, never who is in it. A trial run changes nothing.
CREATE OR REPLACE FUNCTION engage.audit_imports() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
BEGIN
  PERFORM engage.audit_append(NEW.organization_id, engage.audit_actor(NEW.created_by),
    CASE WHEN NEW.status = 'completed' THEN 'customers.loaded' ELSE 'customers.load_stopped' END, 'import', NEW.id::text,
    jsonb_build_object('kind', NEW.kind, 'rows', NEW.rows_processed));
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS audit_imports ON engage.imports;
CREATE CONSTRAINT TRIGGER audit_imports AFTER UPDATE ON engage.imports
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (NOT NEW.dry_run AND NEW.status IS DISTINCT FROM OLD.status AND (NEW.status = 'completed' OR (NEW.status = 'failed' AND NEW.rows_processed > 0)))
  EXECUTE FUNCTION engage.audit_imports();

-- Notifications somebody sends. What an automation sends belongs to the automation, which has entries of its own.
CREATE OR REPLACE FUNCTION engage.audit_website_push_campaigns() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
DECLARE
  was text := CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE 'draft' END;
  what text;
BEGIN
  IF NEW.status = was THEN RETURN NULL; END IF;
  what := CASE
    WHEN NEW.status = 'scheduled' AND was = 'paused' THEN 'push.resumed'
    WHEN NEW.status = 'scheduled' AND NEW.scheduled_at > NEW.updated_at + interval '1 minute' THEN 'push.planned'
    WHEN NEW.status = 'scheduled' THEN 'push.sent'
    WHEN NEW.status = 'paused' THEN 'push.paused'
    WHEN NEW.status = 'canceled' THEN 'push.canceled' END;
  IF what IS NULL THEN RETURN NULL; END IF;
  PERFORM engage.audit_append(NEW.organization_id, engage.audit_actor(CASE WHEN TG_OP = 'INSERT' THEN NEW.created_by END), what, 'push_campaign', NEW.id::text,
    CASE WHEN what = 'push.planned' THEN jsonb_build_object('at', NEW.scheduled_at) ELSE '{}'::jsonb END);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS audit_website_push_campaigns ON engage.website_push_campaigns;
CREATE CONSTRAINT TRIGGER audit_website_push_campaigns AFTER INSERT OR UPDATE ON engage.website_push_campaigns
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.journey_version_id IS NULL) EXECUTE FUNCTION engage.audit_website_push_campaigns();
