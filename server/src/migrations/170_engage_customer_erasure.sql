-- WP-35 (ADR-034): deleting one customer's personal data on request.
--
-- engage.erase_profile deletes what identifies a person and keeps the consent and message ledgers without it. The app
-- role still cannot delete or rewrite these tables itself: the function does exactly this one thing, for one customer of
-- the current tenant, and writes the audit entry in the same transaction.
--
-- What must outlive the person is a keyed hash of each address and customer ID (engage.erased_identifiers): an address
-- that comes back, in an import or on a form, is still never messaged, and the store's next export does not bring the
-- customer back. The hash is an HMAC with a key per tenant (engage.erasure_keys), stored encrypted under the master key
-- like the channel credentials: phone numbers are few enough that a hash with a salt kept beside it could be reversed.
--
-- Additive: the server deployed before this one runs unchanged on it. Apply it before the new server is deployed.

CREATE TABLE IF NOT EXISTS engage.erasure_keys (
  organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  secret_ciphertext bytea NOT NULL,
  wrapped_data_key bytea NOT NULL,
  key_id text NOT NULL CHECK (key_id ~ '^[a-z0-9_-]{1,16}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  rewrapped_at timestamptz
);
ALTER TABLE engage.erasure_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.erasure_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.erasure_keys;
CREATE POLICY tenant_isolation ON engage.erasure_keys FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());
-- Losing or replacing the key would make every erased address sendable again, so only its wrapping can change.
REVOKE ALL ON engage.erasure_keys FROM messign_engage;
GRANT SELECT, INSERT ON engage.erasure_keys TO messign_engage;
GRANT UPDATE (wrapped_data_key, key_id, rewrapped_at) ON engage.erasure_keys TO messign_engage;

CREATE TABLE IF NOT EXISTS engage.erased_identifiers (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('email', 'phone', 'external')),
  value_hash text NOT NULL CHECK (value_hash ~ '^[0-9a-f]{64}$'),
  -- The kept ledger rows hang on this profile: with the address in hand, they can still be found.
  profile_id uuid NOT NULL,
  erased_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, type, value_hash, profile_id),
  FOREIGN KEY (organization_id, profile_id) REFERENCES engage.profiles (organization_id, id)
);
CREATE INDEX IF NOT EXISTS erased_identifiers_profile_idx ON engage.erased_identifiers (organization_id, profile_id);
ALTER TABLE engage.erased_identifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.erased_identifiers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.erased_identifiers;
CREATE POLICY tenant_isolation ON engage.erased_identifiers FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());
REVOKE ALL ON engage.erased_identifiers FROM messign_engage;
GRANT SELECT ON engage.erased_identifiers TO messign_engage;

-- When an erased address is given again, it is suppressed with this reason on the profile that now holds it.
ALTER TABLE engage.suppressions DROP CONSTRAINT IF EXISTS suppressions_reason_check;
ALTER TABLE engage.suppressions ADD CONSTRAINT suppressions_reason_check
  CHECK (reason IN ('hard_bounce', 'complaint', 'opt_out', 'manual', 'invalid', 'erased'));

-- Nothing new may be written about an erased person. A request that read the profile just before the erasure would
-- otherwise add a row just after it. The row lock makes such a write wait for the erasure and then see it (it is the lock
-- the foreign key takes anyway).
CREATE OR REPLACE FUNCTION engage.refuse_erased_profile() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, engage AS $$
DECLARE
  v_erased timestamptz;
BEGIN
  SELECT erased_at INTO v_erased FROM engage.profiles
   WHERE organization_id = NEW.organization_id AND id = NEW.profile_id FOR KEY SHARE;
  IF v_erased IS NOT NULL THEN RAISE EXCEPTION 'this profile was erased' USING ERRCODE = '42501'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS refuse_erased_profile ON engage.events;
CREATE TRIGGER refuse_erased_profile BEFORE INSERT ON engage.events FOR EACH ROW EXECUTE FUNCTION engage.refuse_erased_profile();
DROP TRIGGER IF EXISTS refuse_erased_profile ON engage.identifiers;
CREATE TRIGGER refuse_erased_profile BEFORE INSERT ON engage.identifiers FOR EACH ROW EXECUTE FUNCTION engage.refuse_erased_profile();
DROP TRIGGER IF EXISTS refuse_erased_profile ON engage.messages;
CREATE TRIGGER refuse_erased_profile BEFORE INSERT ON engage.messages FOR EACH ROW EXECUTE FUNCTION engage.refuse_erased_profile();
DROP TRIGGER IF EXISTS refuse_erased_profile ON engage.enrollments;
CREATE TRIGGER refuse_erased_profile BEFORE INSERT ON engage.enrollments FOR EACH ROW EXECUTE FUNCTION engage.refuse_erased_profile();
DROP TRIGGER IF EXISTS refuse_erased_profile ON engage.website_popup_leads;
CREATE TRIGGER refuse_erased_profile BEFORE INSERT ON engage.website_popup_leads FOR EACH ROW EXECUTE FUNCTION engage.refuse_erased_profile();
-- A withdrawal is still recorded for an erased person (an unsubscribe link in an old email); a new grant is not.
DROP TRIGGER IF EXISTS refuse_erased_profile ON engage.consents;
CREATE TRIGGER refuse_erased_profile BEFORE INSERT ON engage.consents FOR EACH ROW WHEN (NEW.status = 'granted')
  EXECUTE FUNCTION engage.refuse_erased_profile();

-- 121's guard with one exception: the enrollments of an erased profile may lose their personal data, and nothing else.
CREATE OR REPLACE FUNCTION engage.enrollment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.payload = '{}'::jsonb AND NEW.request_hash IS NULL AND NEW.trigger_key = 'erased:' || OLD.id::text
     AND NEW.organization_id = OLD.organization_id AND NEW.journey_id = OLD.journey_id
     AND NEW.journey_version_id = OLD.journey_version_id AND NEW.profile_id = OLD.profile_id
     AND NEW.trigger_kind = OLD.trigger_kind AND NEW.entered_at = OLD.entered_at AND NEW.cohort = OLD.cohort
     AND (OLD.status = 'active' OR (NEW.status = OLD.status AND NEW.end_reason = OLD.end_reason
          AND NEW.ended_at = OLD.ended_at AND NEW.current_step = OLD.current_step))
     AND EXISTS (SELECT 1 FROM engage.profiles p
                  WHERE p.organization_id = OLD.organization_id AND p.id = OLD.profile_id AND p.erased_at IS NOT NULL) THEN
    RETURN NEW;
  END IF;
  IF OLD.status <> 'active' THEN RAISE EXCEPTION 'an ended enrollment cannot change' USING ERRCODE = '42501'; END IF;
  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.journey_id IS DISTINCT FROM OLD.journey_id
     OR NEW.journey_version_id IS DISTINCT FROM OLD.journey_version_id OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
     OR NEW.trigger_key IS DISTINCT FROM OLD.trigger_key OR NEW.payload IS DISTINCT FROM OLD.payload
     OR NEW.entered_at IS DISTINCT FROM OLD.entered_at OR NEW.cohort IS DISTINCT FROM OLD.cohort THEN
    RAISE EXCEPTION 'an enrollment''s identity cannot change' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

-- A visitor's browsing is found by the visitor and by the consent id it was recorded under.
CREATE INDEX IF NOT EXISTS website_events_visitor_idx ON engage.website_events (organization_id, visitor_id) WHERE visitor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS website_events_consent_idx ON engage.website_events (organization_id, client_consent_id);

-- What stays of a consent record's evidence: how, where and when it was given. Everything else goes (an IP address, a
-- free-text note, keys a store made up), and so does any kept value that contains one of the person's identifiers. The
-- names of the removed keys stay, so the record shows that there was more.
CREATE OR REPLACE FUNCTION engage.erased_evidence(p_evidence jsonb, p_values text[]) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  WITH e AS (
    SELECT key, value,
           key = ANY (ARRAY['method', 'via', 'evidence_ref', 'recorded_at', 'entered_at', 'entered_by', 'token_version', 'text_version',
                            'policy_version', 'provider_event_id', 'message_id'])
           AND jsonb_typeof(value) IN ('string', 'number', 'boolean')
           AND value::text !~ '@'
           AND NOT EXISTS (SELECT 1 FROM unnest(p_values) v WHERE lower(v) = lower(value #>> '{}')
                             OR (char_length(v) >= 6 AND position(lower(v) IN lower(value #>> '{}')) > 0)) AS keep
      FROM jsonb_each(p_evidence) WHERE key NOT IN ('erased', 'removed')
  )
  SELECT coalesce(jsonb_object_agg(key, value) FILTER (WHERE keep), '{}'::jsonb)
         || jsonb_build_object('erased', true, 'removed', coalesce(jsonb_agg(left(key, 64) ORDER BY key) FILTER (WHERE NOT keep), '[]'::jsonb))
    FROM e
$$;

-- p_hashes: [{"type": "email", "value": "...", "hash": "<64 hex>"}, ...] for every address and customer ID the profile ever
-- had. The caller computes them (the key is not in the database in the clear); one missing refuses the erasure, because
-- that address could be messaged again.
CREATE OR REPLACE FUNCTION engage.erase_profile(p_org uuid, p_profile uuid, p_hashes jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, engage AS $$
DECLARE
  v_external text;
  v_erased timestamptz;
  v_now timestamptz := now();
  v_values text[];
  v_visitors uuid[];
  v_consent_ids uuid[];
  n_events bigint; n_messages bigint; n_enrollments bigint; n_consents bigint; n_leads bigint; n_browsing bigint;
BEGIN
  IF p_org IS DISTINCT FROM engage.current_org_id() THEN
    RAISE EXCEPTION 'erasure outside the current tenant' USING ERRCODE = '42501';
  END IF;
  SELECT external_id, erased_at INTO v_external, v_erased FROM engage.profiles
   WHERE organization_id = p_org AND id = p_profile FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown profile' USING ERRCODE = 'P0002'; END IF;
  IF v_erased IS NOT NULL THEN RAISE EXCEPTION 'this profile was already erased' USING ERRCODE = '42501'; END IF;

  IF EXISTS (
    SELECT 1 FROM (SELECT type, value_normalized AS value FROM engage.identifiers WHERE organization_id = p_org AND profile_id = p_profile
                   UNION SELECT 'external', v_external) own
     WHERE NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(p_hashes) AS h(type text, value text, hash text)
                        WHERE h.type = own.type AND h.value = own.value AND h.hash ~ '^[0-9a-f]{64}$')
  ) THEN
    RAISE EXCEPTION 'a hash is missing for an identifier of this profile' USING ERRCODE = '22023';
  END IF;

  -- An address this person used before but another customer uses now belongs to that customer: it is neither blocked nor
  -- taken off the lists below.
  SELECT coalesce(array_agg(o.type || ':' || o.value), '{}') INTO v_values FROM (
    SELECT type, value_normalized AS value FROM engage.identifiers i WHERE i.organization_id = p_org AND i.profile_id = p_profile
    UNION SELECT 'external', v_external) o
   WHERE NOT EXISTS (SELECT 1 FROM engage.identifiers x WHERE x.organization_id = p_org AND x.type = o.type
                        AND x.value_normalized = o.value AND x.is_active AND x.profile_id <> p_profile);

  INSERT INTO engage.erased_identifiers (organization_id, type, value_hash, profile_id, erased_at)
  SELECT DISTINCT p_org, h.type, h.hash, p_profile, v_now FROM jsonb_to_recordset(p_hashes) AS h(type text, value text, hash text)
   WHERE h.type || ':' || h.value = ANY (v_values)
  ON CONFLICT DO NOTHING;
  DELETE FROM engage.suppressions s
   WHERE s.organization_id = p_org
     AND (CASE WHEN s.channel = 'email' THEN 'email:' ELSE 'phone:' END) || s.value_normalized = ANY (v_values);
  DELETE FROM engage.send_allowlist a
   WHERE a.organization_id = p_org
     AND (CASE WHEN a.channel = 'email' THEN 'email:' ELSE 'phone:' END) || a.value_normalized = ANY (v_values);

  -- The evidence is checked against every value this person had, whoever uses it now.
  UPDATE engage.consents SET evidence = engage.erased_evidence(evidence,
           ARRAY(SELECT value_normalized FROM engage.identifiers WHERE organization_id = p_org AND profile_id = p_profile UNION SELECT v_external))
   WHERE organization_id = p_org AND profile_id = p_profile;
  GET DIAGNOSTICS n_consents = ROW_COUNT;

  UPDATE engage.profiles
     SET external_id = 'erased:' || id::text, attributes = '{}'::jsonb, timezone = NULL, locale = NULL, erased_at = v_now, updated_at = v_now
   WHERE organization_id = p_org AND id = p_profile;
  DELETE FROM engage.identifiers WHERE organization_id = p_org AND profile_id = p_profile;

  -- Behaviour: gone, with the keys that recognise a repeated event and the queue of journey triggers.
  DELETE FROM engage.trigger_outbox o USING engage.events e
   WHERE e.organization_id = p_org AND e.profile_id = p_profile AND o.organization_id = p_org AND o.event_id = e.id;
  DELETE FROM engage.event_keys k USING engage.events e
   WHERE e.organization_id = p_org AND e.profile_id = p_profile AND k.organization_id = p_org AND k.client_event_id = e.client_event_id;
  DELETE FROM engage.events WHERE organization_id = p_org AND profile_id = p_profile;
  GET DIAGNOSTICS n_events = ROW_COUNT;

  UPDATE engage.enrollments
     SET payload = '{}'::jsonb, request_hash = NULL, trigger_key = 'erased:' || id::text, updated_at = v_now,
         status = CASE WHEN status = 'active' THEN 'exited' ELSE status END,
         end_reason = CASE WHEN status = 'active' THEN 'profile_erased' ELSE end_reason END,
         ended_at = CASE WHEN status = 'active' THEN v_now ELSE ended_at END
   WHERE organization_id = p_org AND profile_id = p_profile;
  GET DIAGNOSTICS n_enrollments = ROW_COUNT;

  -- Messages stay in the ledger with their status, cost and gate decisions; what they said goes. One still waiting is
  -- stopped. One being handed to the provider at this moment cannot be recalled.
  INSERT INTO engage.message_events (organization_id, message_id, type, source, error_code)
  SELECT p_org, m.id, 'blocked', 'system', 'profile_erased' FROM engage.messages m
   WHERE m.organization_id = p_org AND m.profile_id = p_profile AND m.status = 'queued';
  UPDATE engage.messages
     SET content = jsonb_strip_nulls(jsonb_build_object('erased', true, 'template_id', content -> 'template_id',
                     'template_version', content -> 'template_version', 'template', content -> 'template', 'language', content -> 'language')),
         request_hash = encode(sha256(convert_to(id::text, 'UTF8')), 'hex'),
         idempotency_key = CASE WHEN idempotency_key LIKE 'journey:%' THEN idempotency_key ELSE 'erased:' || id::text END,
         updated_at = v_now
   WHERE organization_id = p_org AND profile_id = p_profile;
  GET DIAGNOSTICS n_messages = ROW_COUNT;

  -- An opt-out that İYS has not been told about yet keeps its address until it is reported; the sync clears it then.
  UPDATE engage.iys_outbox SET recipient = NULL
   WHERE organization_id = p_org AND profile_id = p_profile AND status <> 'pending' AND recipient IS NOT NULL;

  -- Website: the form answers, and the browser they came from with its page views and push subscription.
  SELECT coalesce(array_agg(DISTINCT visitor_id), '{}') INTO v_visitors FROM engage.website_popup_leads
   WHERE organization_id = p_org AND profile_id = p_profile AND visitor_id IS NOT NULL;
  SELECT coalesce(array_agg(DISTINCT client_consent_id), '{}') INTO v_consent_ids FROM engage.website_consent_links
   WHERE organization_id = p_org AND visitor_id = ANY (v_visitors);
  UPDATE engage.website_popup_leads SET fields = '{}'::jsonb WHERE organization_id = p_org AND profile_id = p_profile;
  GET DIAGNOSTICS n_leads = ROW_COUNT;
  DELETE FROM engage.website_event_keys k USING engage.website_events e
   WHERE e.organization_id = p_org AND (e.visitor_id = ANY (v_visitors) OR e.client_consent_id = ANY (v_consent_ids))
     AND k.organization_id = p_org AND k.installation_id = e.installation_id AND k.client_event_id = e.client_event_id;
  DELETE FROM engage.website_events
   WHERE organization_id = p_org AND (visitor_id = ANY (v_visitors) OR client_consent_id = ANY (v_consent_ids));
  GET DIAGNOSTICS n_browsing = ROW_COUNT;
  DELETE FROM engage.website_visitors WHERE organization_id = p_org AND id = ANY (v_visitors);

  -- Counts only: the audit log is never rewritten, so nothing personal may enter it.
  PERFORM engage.audit_append(p_org, engage.audit_actor(NULL), 'customer.erased', 'profile', p_profile::text, jsonb_build_object(
    'events', n_events, 'messages', n_messages, 'journeys', n_enrollments, 'consents', n_consents, 'form_answers', n_leads, 'page_events', n_browsing));
  RETURN jsonb_build_object('erased_at', v_now, 'events', n_events, 'messages', n_messages, 'journeys', n_enrollments,
    'consents', n_consents, 'form_answers', n_leads, 'page_events', n_browsing);
END $$;
REVOKE ALL ON FUNCTION engage.erase_profile(uuid, uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engage.erase_profile(uuid, uuid, jsonb) TO messign_engage;
