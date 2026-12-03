CREATE TABLE engage.reel_video_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  monthly_limit_cents integer NOT NULL CHECK (monthly_limit_cents BETWEEN 160 AND 100000),
  secret_ciphertext bytea NOT NULL,
  wrapped_data_key bytea NOT NULL,
  key_id text NOT NULL
);

CREATE TABLE engage.reel_video_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  -- Keep budget history when a draft is deleted. API access still requires the draft.
  content_id uuid NOT NULL,
  request_key uuid NOT NULL,
  created_by uuid NOT NULL,
  profile text NOT NULL CHECK (profile IN ('fast', 'studio')),
  motion text NOT NULL CHECK (motion IN ('push_in', 'reveal', 'ambient')),
  endpoint text NOT NULL,
  seconds integer NOT NULL CHECK (seconds IN (6, 8)),
  cost_cents integer NOT NULL CHECK (cost_cents > 0),
  status text NOT NULL DEFAULT 'submitting' CHECK (status IN ('submitting', 'queued', 'rendering', 'ready', 'failed', 'unknown')),
  provider_id text,
  object_key text,
  error_code text,
  check_after timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, request_key),
  CHECK ((status = 'ready') = (object_key IS NOT NULL))
);

CREATE INDEX reel_video_jobs_content_idx ON engage.reel_video_jobs (organization_id, content_id, created_at DESC);
CREATE INDEX reel_video_jobs_budget_idx ON engage.reel_video_jobs (organization_id, created_at);
CREATE UNIQUE INDEX reel_video_jobs_active ON engage.reel_video_jobs (organization_id)
  WHERE status IN ('submitting', 'queued', 'rendering');

ALTER TABLE engage.reel_video_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.reel_video_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON engage.reel_video_settings
  USING (organization_id = engage.current_org_id()) WITH CHECK (organization_id = engage.current_org_id());

ALTER TABLE engage.reel_video_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.reel_video_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON engage.reel_video_jobs
  USING (organization_id = engage.current_org_id()) WITH CHECK (organization_id = engage.current_org_id());

GRANT SELECT, INSERT ON engage.reel_video_settings, engage.reel_video_jobs TO messign_engage;
GRANT UPDATE (monthly_limit_cents, secret_ciphertext, wrapped_data_key, key_id) ON engage.reel_video_settings TO messign_engage;
GRANT UPDATE (status, provider_id, object_key, error_code, check_after) ON engage.reel_video_jobs TO messign_engage;
-- The existing marketing-content RLS policy also uses app.current_tenant.
GRANT SELECT (id, organization_id, channel, tags, status, image_url, reference_image_url)
  ON public.marketing_content TO messign_engage;
CREATE POLICY engage_reel_cover_read ON public.marketing_content AS RESTRICTIVE FOR SELECT TO messign_engage
  USING (organization_id = engage.current_org_id() AND channel = 'instagram' AND tags ? 'ig_format:reel');
