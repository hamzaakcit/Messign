/**
 * HTTP API for AI Email Studio projects and async generation jobs.
 *
 * Everyone in the organization reads. Only a tenant admin generates or revises (it spends the AI budget) and publishes a
 * template (it can be sent), as for templates and Lucy's drafts. `engageAdminRoutes.unit.test.ts` holds this rule for
 * every engage route.
 */
import { Router, type Response } from 'express';
import { z, ZodError, webUrl, flattenIssues } from '../../utils/zod.js';
import { requireEngageAdmin, requireEngageUser } from '../middleware/auth.js';
import { errorFields, logError } from '../log.js';
import { AiEmailRepository } from './aiEmailRepository.js';
import {
  exportGenerationForCampaign,
  publishStudioEmailAsTemplate,
} from './bridges/campaign-export.bridge.js';
import { enqueueEmailStudioJob } from './queue/emailStudioQueue.js';
import {
  TemplateConflictError,
  TemplateInputError,
  TemplateNotFoundError,
} from '../templates/templates.js';
import '../types.js';

const IN_FLIGHT = new Set(['queued', 'generating']);

const HexOptional = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/)
  .optional();

const CreateProjectAndGenerateSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  prompt: z.string().trim().min(12).max(4000),
  language: z.enum(['en', 'tr']).optional(),
  brandContext: z
    .object({
      brandName: z.string().trim().min(1).max(120).optional(),
      logoUrl: z.union([webUrl(), z.literal('')]).optional(),
      primaryColor: HexOptional,
      secondaryColor: HexOptional,
      productDetails: z.string().max(4000).optional(),
      offerDetails: z.string().max(4000).optional(),
      targetAudience: z.string().max(1000).optional(),
      toneOfVoice: z.string().max(500).optional(),
    })
    .optional()
    .default({}),
});

const ReviseProjectSchema = z.object({
  prompt: z.string().trim().min(12).max(3000),
  language: z.enum(['en', 'tr']).optional(),
  parentVersion: z.number().int().positive().optional(),
  targetSectionId: z.string().trim().min(1).max(64).optional(),
});

const ExportToCampaignSchema = z.object({
  versionNumber: z.number().int().positive().optional(),
});

const PublishTemplateSchema = z.object({
  versionNumber: z.number().int().positive().optional(),
  templateId: z.guid().optional(),
});

const ProjectIdSchema = z.guid();

function fail(res: Response, err: unknown): void {
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'Invalid request body.', details: flattenIssues(err) });
    return;
  }
  logError('ai email studio request failed', errorFields(err));
  res.status(500).json({ error: 'Request failed' });
}

export const emailStudioRouter = Router();

emailStudioRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

emailStudioRouter.get('/projects', requireEngageUser, async (req, res) => {
  try {
    const projects = await AiEmailRepository.listProjects(req.engageUser!.organizationId);
    res.json({ projects });
  } catch (err) {
    fail(res, err);
  }
});

emailStudioRouter.post('/projects/generate', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const body = CreateProjectAndGenerateSchema.parse(req.body);
    const organizationId = req.engageUser!.organizationId;
    const userId = req.engageUser!.userId;
    const derivedTitle =
      body.title?.trim()
      || `${body.prompt.slice(0, 64).trim()}${body.prompt.length > 64 ? '…' : ''}`;

    const project = await AiEmailRepository.createProject(
      organizationId,
      userId,
      derivedTitle,
      body.brandContext,
    );

    let jobId: string;
    try {
      jobId = await enqueueEmailStudioJob({
        jobType: 'full_generation',
        organizationId,
        userId,
        projectId: project.id,
        prompt: body.prompt,
        brandContext: body.brandContext,
        language: body.language,
      });
    } catch (enqueueErr) {
      const detail = enqueueErr instanceof Error ? enqueueErr.message : 'enqueue failed';
      await AiEmailRepository.updateProjectStatus(organizationId, project.id, 'failed', detail).catch(() => undefined);
      throw enqueueErr;
    }

    emitQueued(organizationId, project.id);
    res.status(202).json({ project, jobId });
  } catch (err) {
    fail(res, err);
  }
});

emailStudioRouter.get('/projects/:projectId', requireEngageUser, async (req, res) => {
  try {
    const projectId = ProjectIdSchema.parse(req.params.projectId);
    const data = await AiEmailRepository.getProjectWithVersions(req.engageUser!.organizationId, projectId);
    if (!data) {
      res.status(404).json({ error: 'AI Email Studio project not found.' });
      return;
    }
    res.json(data);
  } catch (err) {
    fail(res, err);
  }
});

emailStudioRouter.delete('/projects/:projectId', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const done = await AiEmailRepository.deleteProject(req.engageUser!.organizationId, ProjectIdSchema.parse(req.params.projectId));
    if (done === 'missing') return void res.status(404).json({ error: 'AI Email Studio project not found.' });
    if (done === 'busy') return void res.status(409).json({ error: 'Lucy is still working on this design.', code: 'generating' });
    res.json({ deleted: true });
  } catch (err) {
    fail(res, err);
  }
});

emailStudioRouter.post('/projects/:projectId/revise', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const projectId = ProjectIdSchema.parse(req.params.projectId);
    const body = ReviseProjectSchema.parse(req.body);
    const organizationId = req.engageUser!.organizationId;
    const userId = req.engageUser!.userId;

    const existing = await AiEmailRepository.getProjectWithVersions(organizationId, projectId);
    if (!existing) {
      res.status(404).json({ error: 'AI Email Studio project not found.' });
      return;
    }
    if (existing.generations.length === 0) {
      res.status(409).json({ error: 'This project has no generation to revise yet.' });
      return;
    }
    if (IN_FLIGHT.has(existing.project.latest_status)) {
      res.status(409).json({ error: 'A generation is already in progress for this project.' });
      return;
    }

    const brandLanguage = existing.project.brand_context?.language;
    const language =
      body.language
      ?? (brandLanguage === 'tr' || brandLanguage === 'en' ? brandLanguage : undefined);

    await AiEmailRepository.updateProjectStatus(organizationId, projectId, 'queued');

    let jobId: string;
    try {
      jobId = await enqueueEmailStudioJob({
        jobType: 'surgical_revision',
        organizationId,
        userId,
        projectId,
        prompt: body.prompt,
        parentVersion: body.parentVersion,
        targetSectionId: body.targetSectionId,
        language,
      });
    } catch (enqueueErr) {
      const detail = enqueueErr instanceof Error ? enqueueErr.message : 'enqueue failed';
      await AiEmailRepository.updateProjectStatus(organizationId, projectId, 'failed', detail).catch(() => undefined);
      throw enqueueErr;
    }

    emitQueued(organizationId, projectId);
    res.status(202).json({
      projectId,
      jobId,
      status: 'queued',
    });
  } catch (err) {
    fail(res, err);
  }
});

emailStudioRouter.get('/projects/:projectId/export', requireEngageUser, async (req, res) => {
  try {
    const projectId = ProjectIdSchema.parse(req.params.projectId);
    const versionRaw = typeof req.query.version === 'string' ? req.query.version : undefined;
    const versionNumber = versionRaw ? z.coerce.number().int().positive().parse(versionRaw) : undefined;
    const payload = await exportGenerationForCampaign({
      organizationId: req.engageUser!.organizationId,
      projectId,
      versionNumber,
    });
    res.json({ export: payload });
  } catch (err) {
    if (err instanceof Error && /No generated email versions|does not contain compiled/i.test(err.message)) {
      res.status(404).json({ error: err.message });
      return;
    }
    fail(res, err);
  }
});

emailStudioRouter.post('/projects/:projectId/export-to-campaign', requireEngageUser, async (req, res) => {
  try {
    const projectId = ProjectIdSchema.parse(req.params.projectId);
    const body = ExportToCampaignSchema.parse(req.body ?? {});
    const payload = await exportGenerationForCampaign({
      organizationId: req.engageUser!.organizationId,
      projectId,
      versionNumber: body.versionNumber,
    });
    res.json({
      subjectLine: payload.subjectLine,
      preheaderText: payload.preheaderText,
      htmlBody: payload.htmlBody,
      plainTextBody: payload.plainTextBody,
      generatorSource: payload.generatorSource,
      qaStatus: payload.qaStatus,
      projectId: payload.projectId,
      versionNumber: payload.versionNumber,
    });
  } catch (err) {
    if (err instanceof Error && /No generated email versions|does not contain compiled/i.test(err.message)) {
      res.status(404).json({ error: err.message });
      return;
    }
    fail(res, err);
  }
});

/**
 * Creates (or versions) an Engage email template from the compiled Studio HTML so
 * the operator can send it through the live campaign / send-gate path.
 */
emailStudioRouter.post('/projects/:projectId/publish-template', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const projectId = ProjectIdSchema.parse(req.params.projectId);
    const body = PublishTemplateSchema.parse(req.body ?? {});
    const result = await publishStudioEmailAsTemplate({
      organizationId: req.engageUser!.organizationId,
      userId: req.engageUser!.userId,
      projectId,
      versionNumber: body.versionNumber,
      templateId: body.templateId,
    });
    res.status(result.created ? 201 : 200).json({
      templateId: result.template.id,
      templateKey: result.template.key,
      templateName: result.template.name,
      version: result.version.version,
      created: result.created,
      marketingContentId: result.marketingContentId,
      subjectLine: result.export.subjectLine,
      preheaderText: result.export.preheaderText,
      htmlBody: result.export.htmlBody,
      plainTextBody: result.export.plainTextBody,
      generatorSource: result.export.generatorSource,
      qaStatus: result.export.qaStatus,
      projectId: result.export.projectId,
      versionNumber: result.export.versionNumber,
    });
  } catch (err) {
    if (err instanceof Error && /No generated email versions|does not contain compiled/i.test(err.message)) {
      res.status(404).json({ error: err.message });
      return;
    }
    if (err instanceof TemplateInputError || err instanceof TemplateNotFoundError) {
      res.status(400).json({ error: err.message });
      return;
    }
    if (err instanceof TemplateConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    fail(res, err);
  }
});


function emitQueued(organizationId: string, projectId: string): void {
  void import('./queue/emailStudioRealtime.js')
    .then(({ emitEmailStudioQueued }) => {
      emitEmailStudioQueued(organizationId, projectId);
    })
    .catch(() => undefined);
}
