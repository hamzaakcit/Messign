-- AI Email Studio: projects, versioned generations, and persisted asset/HTML payloads.
-- Engage schema + FORCE RLS via engage.current_org_id() (reads app.current_tenant).
-- Do not use app.current_organization_id — that setting is not what withEngageTenant sets.

CREATE TABLE IF NOT EXISTS engage.ai_email_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  brand_context jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(brand_context) = 'object'),
  current_version integer NOT NULL DEFAULT 0 CHECK (current_version >= 0),
  latest_status text NOT NULL DEFAULT 'idle'
    CHECK (latest_status IN ('idle', 'queued', 'generating', 'ready', 'failed')),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id)
);

CREATE TABLE IF NOT EXISTS engage.ai_email_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  generation_type text NOT NULL DEFAULT 'full'
    CHECK (generation_type IN ('full', 'surgical_revision')),
  parent_version integer CHECK (parent_version IS NULL OR parent_version >= 1),
  prompt text NOT NULL CHECK (char_length(btrim(prompt)) BETWEEN 12 AND 8000),
  target_section_id text,
  creative_brief jsonb,
  copy_deck jsonb,
  generated_assets jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(generated_assets) = 'object'),
  tsx_source text,
  compiled_html text CHECK (compiled_html IS NULL OR octet_length(compiled_html) <= 524288),
  plain_text text CHECK (plain_text IS NULL OR octet_length(plain_text) <= 131072),
  qa_report jsonb,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metrics) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, version_number),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, project_id)
    REFERENCES engage.ai_email_projects (organization_id, id) ON DELETE CASCADE,
  CHECK (
    parent_version IS NULL
    OR (generation_type = 'surgical_revision' AND parent_version < version_number)
  )
);

CREATE INDEX IF NOT EXISTS idx_ai_email_projects_org_updated
  ON engage.ai_email_projects (organization_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_email_generations_project_ver
  ON engage.ai_email_generations (organization_id, project_id, version_number DESC);

ALTER TABLE engage.ai_email_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.ai_email_projects FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.ai_email_projects;
CREATE POLICY tenant_isolation ON engage.ai_email_projects FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());

ALTER TABLE engage.ai_email_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE engage.ai_email_generations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON engage.ai_email_generations;
CREATE POLICY tenant_isolation ON engage.ai_email_generations FOR ALL
  USING (organization_id = engage.current_org_id())
  WITH CHECK (organization_id = engage.current_org_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON engage.ai_email_projects TO messign_engage;
GRANT SELECT, INSERT, UPDATE, DELETE ON engage.ai_email_generations TO messign_engage;
