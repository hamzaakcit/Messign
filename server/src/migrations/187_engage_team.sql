-- LW-10 (ADR-069): an admin adds people to the shop, changes their role and removes them.
--   * invitations: who was invited and has not joined yet. The id of an invitation becomes the id of the person, so the log,
--     which holds ids only, can name them before and after they join.
--   * former_people: the name of somebody who was removed, so the log can still be read. Nothing else of them is kept.
--   * the engage role can neither read nor write users and accounts. It gets one narrow function for each thing it may do, and
--     the rules that must always hold (somebody is an admin, one account per address) are kept here, behind a lock.
--
-- Additive: the server deployed before this one works unchanged on it. Apply it before the new server is deployed.

CREATE TABLE IF NOT EXISTS engage.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  role text NOT NULL CHECK (role IN ('admin', 'member')),
  -- sha256 of the secret in the link. The link itself is shown once and kept nowhere.
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid NOT NULL,
  invited_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  UNIQUE (organization_id, email)
);

CREATE TABLE IF NOT EXISTS engage.former_people (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  full_name text NOT NULL,
  removed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['invitations', 'former_people'] LOOP
    EXECUTE format('ALTER TABLE engage.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE engage.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON engage.%I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON engage.%I FOR ALL USING (organization_id = engage.current_org_id()) WITH CHECK (organization_id = engage.current_org_id())', t);
    EXECUTE format('REVOKE ALL ON engage.%I FROM messign_engage', t);
  END LOOP;
END $$;
-- Everything but the secret's hash can be read; the address and the role of an invitation stay as they were.
GRANT SELECT (id, organization_id, email, role, invited_by, invited_at, expires_at), INSERT, DELETE ON engage.invitations TO messign_engage;
GRANT UPDATE (token_hash, invited_by, invited_at, expires_at) ON engage.invitations TO messign_engage;
GRANT SELECT ON engage.former_people TO messign_engage;

-- Whether an address signs in to Messign already, anywhere. One address is one account.
CREATE OR REPLACE FUNCTION engage.account_exists(p_email text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (SELECT 1 FROM public.reimbursement_users u WHERE lower(btrim(u.email)) = lower(btrim(p_email)))
      OR EXISTS (SELECT 1 FROM public.employee_auth a WHERE lower(btrim(a.email)) = lower(btrim(p_email)))
$$;
REVOKE ALL ON FUNCTION engage.account_exists(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.account_exists(text) TO messign_engage;

-- Why this person may not do that to somebody of the shop in the session; null when they may. It waits for whoever is changing
-- the same team, and looks after that: two admins cannot take the role from each other at the same moment.
CREATE OR REPLACE FUNCTION engage.team_refusal(p_by uuid, p_user uuid, p_stops_being_admin boolean) RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  org uuid := engage.current_org_id();
BEGIN
  -- Messign's own workspace is not a shop: an account there opens far more than this page knows about.
  IF org IS NULL OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = org AND o.product = 'engage') THEN RETURN 'not_managed_here'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('engage.team:' || org::text, 0));
  IF NOT EXISTS (SELECT 1 FROM public.reimbursement_users u WHERE u.organization_id = org AND u.id = p_by AND u.role = 'admin') THEN RETURN 'not_admin'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.reimbursement_users u WHERE u.organization_id = org AND u.id = p_user) THEN RETURN 'nobody'; END IF;
  IF p_stops_being_admin AND NOT EXISTS (
    SELECT 1 FROM public.reimbursement_users u WHERE u.organization_id = org AND u.role = 'admin' AND u.auth_user_id IS NOT NULL AND u.id <> p_user) THEN RETURN 'last_admin'; END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION engage.team_refusal(uuid, uuid, boolean) FROM PUBLIC;

-- 'ok', or why not.
CREATE OR REPLACE FUNCTION engage.set_person_role(p_by uuid, p_user uuid, p_role text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  org uuid := engage.current_org_id();
  refused text;
BEGIN
  IF p_role IS NULL OR p_role NOT IN ('admin', 'member') THEN RAISE EXCEPTION 'unknown role' USING ERRCODE = '22023'; END IF;
  refused := engage.team_refusal(p_by, p_user, p_role = 'member');
  IF refused IS NOT NULL THEN RETURN refused; END IF;
  UPDATE public.reimbursement_users SET role = CASE p_role WHEN 'admin' THEN 'admin' ELSE 'employee' END, updated_at = now()
   WHERE organization_id = org AND id = p_user AND (role = 'admin') <> (p_role = 'admin');
  IF FOUND THEN
    PERFORM engage.audit_append(org, 'user:' || p_by::text, 'team.role_changed', 'user', p_user::text, jsonb_build_object('role', p_role));
  END IF;
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION engage.set_person_role(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.set_person_role(uuid, uuid, text) TO messign_engage;

-- 'ok', or why not. The account, its sessions and its choices go; what the person made stays, and so does their name in the log.
-- What they had invited and nobody had joined with yet goes too, so that nobody keeps a way in.
CREATE OR REPLACE FUNCTION engage.remove_person(p_by uuid, p_user uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  org uuid := engage.current_org_id();
  refused text;
  who record;
  taken_back uuid[];
  open_invitation uuid;
BEGIN
  IF p_by = p_user THEN RETURN 'yourself'; END IF;
  refused := engage.team_refusal(p_by, p_user, false);
  IF refused IS NOT NULL THEN RETURN refused; END IF;
  SELECT u.auth_user_id, u.full_name INTO who FROM public.reimbursement_users u WHERE u.organization_id = org AND u.id = p_user;
  -- Before anything is written to the log: joining holds its invitation first and the log second, and so does this.
  WITH gone AS (DELETE FROM engage.invitations i WHERE i.organization_id = org AND i.invited_by = p_user RETURNING i.id)
  SELECT array_agg(gone.id) INTO taken_back FROM gone;
  DELETE FROM public.reimbursement_users WHERE organization_id = org AND id = p_user;
  IF NOT EXISTS (SELECT 1 FROM public.reimbursement_users u WHERE u.auth_user_id = who.auth_user_id) THEN
    DELETE FROM public.auth_sessions WHERE auth_user_id = who.auth_user_id;
    DELETE FROM public.employee_auth WHERE auth_user_id = who.auth_user_id;
  END IF;
  IF btrim(coalesce(who.full_name, '')) <> '' THEN
    INSERT INTO engage.former_people (organization_id, user_id, full_name) VALUES (org, p_user, btrim(who.full_name))
    ON CONFLICT (organization_id, user_id) DO UPDATE SET full_name = EXCLUDED.full_name, removed_at = now();
  END IF;
  PERFORM engage.audit_append(org, 'user:' || p_by::text, 'team.removed', 'user', p_user::text, '{}'::jsonb);
  FOREACH open_invitation IN ARRAY coalesce(taken_back, '{}'::uuid[]) LOOP
    PERFORM engage.audit_append(org, 'user:' || p_by::text, 'team.invitation_taken_back', 'user', open_invitation::text, '{}'::jsonb);
  END LOOP;
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION engage.remove_person(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.remove_person(uuid, uuid) TO messign_engage;

-- What the page behind a link shows. Without the secret of the link there is nothing to see, and after its time neither.
CREATE OR REPLACE FUNCTION engage.invitation_of(p_token_hash text)
RETURNS TABLE (shop text, email text, role text, invited_by text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT coalesce(s.sender_name, o.name)::text, i.email, i.role,
         (SELECT u.full_name::text FROM public.reimbursement_users u WHERE u.organization_id = i.organization_id AND u.id = i.invited_by)
    FROM engage.invitations i
    JOIN public.organizations o ON o.id = i.organization_id AND o.product = 'engage'
    LEFT JOIN engage.tenant_settings s ON s.organization_id = i.organization_id
   WHERE i.token_hash = p_token_hash AND i.expires_at > now()
$$;
REVOKE ALL ON FUNCTION engage.invitation_of(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.invitation_of(text) TO messign_engage;

-- Joining: 'ok' with the address to sign in with, 'gone' (used, taken back or too late) or 'taken' (the address got an account
-- in the meantime). The shop, the address and the role come from the invitation, never from the caller.
CREATE OR REPLACE FUNCTION engage.join_shop(p_token_hash text, p_full_name text, p_password_hash text)
RETURNS TABLE (outcome text, sign_in_with text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  i engage.invitations%ROWTYPE;
  auth_id text := gen_random_uuid()::text;
BEGIN
  IF length(btrim(coalesce(p_full_name, ''))) < 2 OR coalesce(p_password_hash, '') !~ '^\$2[aby]\$' THEN
    RAISE EXCEPTION 'a name and a hashed password are needed' USING ERRCODE = '22023';
  END IF;
  -- A second click on the same link waits here, and then finds the invitation gone.
  SELECT v.* INTO i FROM engage.invitations v JOIN public.organizations o ON o.id = v.organization_id AND o.product = 'engage'
   WHERE v.token_hash = p_token_hash AND v.expires_at > now() FOR UPDATE OF v;
  IF NOT FOUND THEN outcome := 'gone'; RETURN NEXT; RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('engage.account:' || i.email, 0));
  IF engage.account_exists(i.email) THEN outcome := 'taken'; RETURN NEXT; RETURN; END IF;
  INSERT INTO public.reimbursement_users (id, organization_id, tenant_id, auth_user_id, email, full_name, role, status)
  VALUES (i.id, i.organization_id, i.organization_id, auth_id, i.email, btrim(p_full_name), CASE i.role WHEN 'admin' THEN 'admin' ELSE 'employee' END, 'active');
  INSERT INTO public.employee_auth (auth_user_id, email, password_hash, must_change_password, password_changed_at, account_status)
  VALUES (auth_id, i.email, p_password_hash, false, now(), 'active');
  DELETE FROM engage.invitations WHERE id = i.id;
  PERFORM set_config('app.current_tenant', i.organization_id::text, true);
  PERFORM engage.audit_append(i.organization_id, 'user:' || i.id::text, 'team.joined', 'user', i.id::text, jsonb_build_object('role', i.role));
  outcome := 'ok'; sign_in_with := i.email;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION engage.join_shop(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.join_shop(text, text, text) TO messign_engage;

-- The address of somebody who never joined goes 30 days after the invitation ended, and the name of a former person after two years.
CREATE OR REPLACE FUNCTION engage.prune_team() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  n integer;
  total integer := 0;
BEGIN
  DELETE FROM engage.invitations WHERE expires_at < now() - interval '30 days';
  GET DIAGNOSTICS n = ROW_COUNT; total := total + n;
  DELETE FROM engage.former_people WHERE removed_at < now() - interval '2 years';
  GET DIAGNOSTICS n = ROW_COUNT; total := total + n;
  RETURN total;
END $$;
REVOKE ALL ON FUNCTION engage.prune_team() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.prune_team() TO messign_engage;
