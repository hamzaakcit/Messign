/**
 * Persistence for AI Email Studio projects and versioned generations.
 * Always goes through withEngageTenant (engage schema + RLS via app.current_tenant).
 */
import type pg from 'pg';
import { withEngageTenant } from '../db.js';
import type { CopyDeck, CreativeBrief } from './schemas/email-studio.schema.js';
import type { EmailAssetMap } from './agents/visual-director.agent.js';
import type { QaReport } from './agents/qa-critic.agent.js';

export type AiEmailProjectStatus = 'idle' | 'queued' | 'generating' | 'ready' | 'failed';
export type AiEmailGenerationType = 'full' | 'surgical_revision';

export interface AiEmailProjectRow {
  id: string;
  organization_id: string;
  created_by: string;
  title: string;
  brand_context: Record<string, unknown>;
  current_version: number;
  latest_status: AiEmailProjectStatus;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiEmailGenerationRow {
  id: string;
  project_id: string;
  organization_id: string;
  version_number: number;
  generation_type: AiEmailGenerationType;
  parent_version: number | null;
  prompt: string;
  target_section_id: string | null;
  creative_brief: CreativeBrief | null;
  copy_deck: CopyDeck | null;
  generated_assets: EmailAssetMap;
  tsx_source: string | null;
  compiled_html: string | null;
  plain_text: string | null;
  qa_report: QaReport | Record<string, unknown> | null;
  metrics: Record<string, unknown>;
  created_at: string;
}

interface ProjectDbRow {
  id: string;
  organization_id: string;
  created_by: string;
  title: string;
  brand_context: Record<string, unknown>;
  current_version: number;
  latest_status: AiEmailProjectStatus;
  last_error: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface GenerationDbRow {
  id: string;
  project_id: string;
  organization_id: string;
  version_number: number;
  generation_type: AiEmailGenerationType;
  parent_version: number | null;
  prompt: string;
  target_section_id: string | null;
  creative_brief: CreativeBrief | null;
  copy_deck: CopyDeck | null;
  generated_assets: EmailAssetMap;
  tsx_source: string | null;
  compiled_html: string | null;
  plain_text: string | null;
  qa_report: QaReport | Record<string, unknown> | null;
  metrics: Record<string, unknown>;
  created_at: Date | string;
}

function asIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function mapProject(row: ProjectDbRow): AiEmailProjectRow {
  return {
    ...row,
    brand_context: row.brand_context ?? {},
    created_at: asIso(row.created_at),
    updated_at: asIso(row.updated_at),
  };
}

function mapGeneration(row: GenerationDbRow): AiEmailGenerationRow {
  return {
    ...row,
    generated_assets: row.generated_assets ?? {},
    metrics: row.metrics ?? {},
    created_at: asIso(row.created_at),
  };
}

/**
 * AI Email Studio repository (engage.ai_email_* tables).
 */
export class AiEmailRepository {
  /**
   * Creates a project in queued state, ready for the generation worker.
   */
  static async createProject(
    organizationId: string,
    userId: string,
    title: string,
    brandContext: Record<string, unknown> = {},
  ): Promise<AiEmailProjectRow> {
    return withEngageTenant(organizationId, async (client: pg.PoolClient) => {
      const { rows } = await client.query<ProjectDbRow>(
        `INSERT INTO engage.ai_email_projects (
           organization_id, created_by, title, brand_context, latest_status
         ) VALUES ($1, $2, $3, $4::jsonb, 'queued')
         RETURNING *`,
        [organizationId, userId, title.trim(), JSON.stringify(brandContext)],
      );
      const row = rows[0];
      if (!row) throw new Error('Could not create the AI Email Studio project.');
      return mapProject(row);
    });
  }

  /**
   * Updates project lifecycle status (and optional last_error).
   */
  static async updateProjectStatus(
    organizationId: string,
    projectId: string,
    status: AiEmailProjectStatus,
    lastError: string | null = null,
  ): Promise<void> {
    await withEngageTenant(organizationId, async (client: pg.PoolClient) => {
      const result = await client.query(
        `UPDATE engage.ai_email_projects
         SET latest_status = $1,
             last_error = $2,
             updated_at = NOW()
         WHERE id = $3 AND organization_id = $4`,
        [status, lastError, projectId, organizationId],
      );
      if (result.rowCount !== 1) {
        throw new Error('AI Email Studio project was not found for this organization.');
      }
    });
  }

  /**
   * Loads one project and its generations (newest version first).
   */
  static async getProjectWithVersions(
    organizationId: string,
    projectId: string,
  ): Promise<{ project: AiEmailProjectRow; generations: AiEmailGenerationRow[] } | null> {
    return withEngageTenant(organizationId, async (client: pg.PoolClient) => {
      const projectRes = await client.query<ProjectDbRow>(
        `SELECT * FROM engage.ai_email_projects
         WHERE id = $1 AND organization_id = $2`,
        [projectId, organizationId],
      );
      const project = projectRes.rows[0];
      if (!project) return null;

      const genRes = await client.query<GenerationDbRow>(
        `SELECT * FROM engage.ai_email_generations
         WHERE project_id = $1 AND organization_id = $2
         ORDER BY version_number DESC`,
        [projectId, organizationId],
      );

      return {
        project: mapProject(project),
        generations: genRes.rows.map(mapGeneration),
      };
    });
  }

  /**
   * Deletes a design with all its versions (LW-11). A template made from it is a record of its own and stays. Not while Lucy is
   * still at it: her result would have nowhere to go. After 30 minutes nobody is at it any more.
   */
  static async deleteProject(organizationId: string, projectId: string): Promise<'deleted' | 'busy' | 'missing'> {
    return withEngageTenant(organizationId, async (client: pg.PoolClient) => {
      const gone = await client.query(
        `DELETE FROM engage.ai_email_projects WHERE organization_id = $1 AND id = $2
            AND NOT (latest_status IN ('queued', 'generating') AND updated_at > now() - interval '30 minutes')`,
        [organizationId, projectId],
      );
      if (gone.rowCount) return 'deleted';
      const there = await client.query('SELECT 1 FROM engage.ai_email_projects WHERE organization_id = $1 AND id = $2', [organizationId, projectId]);
      return there.rowCount ? 'busy' : 'missing';
    });
  }

  /**
   * Lists recent projects for the tenant.
   */
  static async listProjects(organizationId: string, limit = 30): Promise<AiEmailProjectRow[]> {
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 100);
    return withEngageTenant(organizationId, async (client: pg.PoolClient) => {
      const { rows } = await client.query<ProjectDbRow>(
        `SELECT * FROM engage.ai_email_projects
         WHERE organization_id = $1
         ORDER BY updated_at DESC
         LIMIT $2`,
        [organizationId, safeLimit],
      );
      return rows.map(mapProject);
    });
  }

  /**
   * Inserts the next generation version and marks the project ready.
   * Runs inside the existing withEngageTenant transaction (no nested BEGIN/COMMIT).
   */
  static async saveGenerationVersion(params: {
    organizationId: string;
    projectId: string;
    generationType: AiEmailGenerationType;
    parentVersion?: number | null;
    prompt: string;
    targetSectionId?: string | null;
    creativeBrief: CreativeBrief;
    copyDeck: CopyDeck;
    generatedAssets: EmailAssetMap;
    tsxSource: string;
    compiledHtml: string;
    plainText: string;
    qaReport: QaReport | Record<string, unknown>;
    metrics: Record<string, unknown>;
  }): Promise<AiEmailGenerationRow> {
    return withEngageTenant(params.organizationId, async (client: pg.PoolClient) => {
      const versionRes = await client.query<{ next_ver: number }>(
        `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_ver
         FROM engage.ai_email_generations
         WHERE project_id = $1 AND organization_id = $2`,
        [params.projectId, params.organizationId],
      );
      const nextVersion = versionRes.rows[0]?.next_ver;
      if (!nextVersion || nextVersion < 1) {
        throw new Error('Could not allocate the next AI Email Studio version number.');
      }

      const insertRes = await client.query<GenerationDbRow>(
        `INSERT INTO engage.ai_email_generations (
           project_id, organization_id, version_number, generation_type, parent_version,
           prompt, target_section_id, creative_brief, copy_deck, generated_assets,
           tsx_source, compiled_html, plain_text, qa_report, metrics
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8::jsonb, $9::jsonb, $10::jsonb,
           $11, $12, $13, $14::jsonb, $15::jsonb
         ) RETURNING *`,
        [
          params.projectId,
          params.organizationId,
          nextVersion,
          params.generationType,
          params.parentVersion ?? null,
          params.prompt,
          params.targetSectionId ?? null,
          JSON.stringify(params.creativeBrief),
          JSON.stringify(params.copyDeck),
          JSON.stringify(params.generatedAssets),
          params.tsxSource,
          params.compiledHtml,
          params.plainText,
          JSON.stringify(params.qaReport),
          JSON.stringify(params.metrics),
        ],
      );

      const inserted = insertRes.rows[0];
      if (!inserted) throw new Error('Could not save the AI Email Studio generation.');

      const updated = await client.query(
        `UPDATE engage.ai_email_projects
         SET current_version = $1,
             latest_status = 'ready',
             last_error = NULL,
             updated_at = NOW()
         WHERE id = $2 AND organization_id = $3`,
        [nextVersion, params.projectId, params.organizationId],
      );
      if (updated.rowCount !== 1) {
        throw new Error('AI Email Studio project was not found while saving the generation.');
      }

      return mapGeneration(inserted);
    });
  }
}
