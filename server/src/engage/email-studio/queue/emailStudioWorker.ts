/**
 * BullMQ worker for AI Email Studio full generation and surgical revisions.
 */
import { Worker, type Job } from 'bullmq';
import type { ConnectionOptions } from 'bullmq';
import { logWarn } from '../../log.js';
import { redisConnection } from '../../../queue/connection.js';
import { AiEmailRepository } from '../aiEmailRepository.js';
import { runEmailStudioPipeline } from '../agents/pipeline.orchestrator.js';
import { executeSurgicalRevision } from '../agents/surgical-revision.agent.js';
import {
  EMAIL_STUDIO_QUEUE_NAME,
  EmailStudioJobPayloadSchema,
  type EmailStudioJobPayload,
} from './emailStudioQueue.js';
import { emitEmailStudioProgress } from './emailStudioRealtime.js';

const connection = redisConnection as unknown as ConnectionOptions;

async function processEmailStudioJob(job: Job<EmailStudioJobPayload>): Promise<{ versionNumber: number }> {
  const startTime = Date.now();
  const payload = EmailStudioJobPayloadSchema.parse(job.data);
  const {
    organizationId,
    projectId,
    prompt,
    brandContext,
    jobType,
    parentVersion,
    targetSectionId,
    language,
  } = payload;

  await AiEmailRepository.updateProjectStatus(organizationId, projectId, 'generating');

  try {
    if (jobType === 'full_generation') {
      const result = await runEmailStudioPipeline(
        {
          organizationId,
          projectId,
          userPrompt: prompt,
          brandContextRaw: brandContext ?? {},
          contextSource: 'manual',
          tenantId: organizationId,
          language: language ?? 'en',
        },
        async (step) => {
          emitEmailStudioProgress(organizationId, {
            projectId,
            stage: step.stage === 'complete' ? 'completed' : step.stage === 'parallel_copy_visual' ? 'copy_and_visuals' : step.stage,
            agentName: step.agentName,
            progressPercent: step.progressPercent,
            message: step.message,
            previewHtml: step.previewHtml,
          });
        },
      );

      const saved = await AiEmailRepository.saveGenerationVersion({
        organizationId,
        projectId,
        generationType: 'full',
        prompt,
        creativeBrief: result.brief,
        copyDeck: result.copy,
        generatedAssets: result.assets,
        tsxSource: result.code.tsxSource,
        compiledHtml: result.html,
        plainText: result.plainText,
        qaReport: result.qa,
        metrics: {
          durationMs: Date.now() - startTime,
          htmlByteSize: result.byteSize,
          compileAttempts: result.code.attempts,
        },
      });

      emitEmailStudioProgress(organizationId, {
        projectId,
        stage: 'completed',
        agentName: 'StudioOrchestrator',
        progressPercent: 100,
        message: 'Bespoke email design compiled and verified.',
        versionNumber: saved.version_number,
        previewHtml: result.html,
      });

      return { versionNumber: saved.version_number };
    }

    emitEmailStudioProgress(organizationId, {
      projectId,
      stage: 'creative_director',
      agentName: 'SurgicalArtDirector',
      progressPercent: 25,
      message: 'Analyzing the requested design delta and preserving untouched layout blocks.',
    });

    const existing = await AiEmailRepository.getProjectWithVersions(organizationId, projectId);
    if (!existing || existing.generations.length === 0) {
      throw new Error('Cannot revise a project with no existing generations.');
    }

    const baseGen =
      existing.generations.find((generation) => generation.version_number === parentVersion)
      ?? existing.generations[0]!;

    if (!baseGen.creative_brief || !baseGen.copy_deck || !baseGen.tsx_source) {
      throw new Error('Base generation is missing structured artifacts required for revision.');
    }

    emitEmailStudioProgress(organizationId, {
      projectId,
      stage: 'code_architect',
      agentName: 'CodeArchitect+VisualStudio',
      progressPercent: 65,
      message: 'Regenerating targeted assets and recompiling the React Email component.',
    });

    const revResult = await executeSurgicalRevision({
      organizationId,
      projectId,
      tenantId: organizationId,
      revisionPrompt: prompt,
      targetSectionId,
      currentBrief: baseGen.creative_brief,
      currentCopyDeck: baseGen.copy_deck,
      currentAssets: baseGen.generated_assets ?? {},
      currentTsxSource: baseGen.tsx_source,
    });

    const saved = await AiEmailRepository.saveGenerationVersion({
      organizationId,
      projectId,
      generationType: 'surgical_revision',
      parentVersion: baseGen.version_number,
      prompt,
      targetSectionId: targetSectionId ?? null,
      creativeBrief: revResult.creativeBrief,
      copyDeck: revResult.copyDeck,
      generatedAssets: revResult.generatedAssets,
      tsxSource: revResult.tsxSource,
      compiledHtml: revResult.compiledHtml,
      plainText: revResult.plainText,
      qaReport: revResult.qa,
      metrics: {
        durationMs: Date.now() - startTime,
        htmlByteSize: revResult.byteSize,
        compileAttempts: revResult.compileAttempts,
      },
    });

    emitEmailStudioProgress(organizationId, {
      projectId,
      stage: 'completed',
      agentName: 'StudioOrchestrator',
      progressPercent: 100,
      message: `Revision v${saved.version_number} compiled cleanly.`,
      versionNumber: saved.version_number,
      previewHtml: revResult.compiledHtml,
    });

    return { versionNumber: saved.version_number };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : 'Unexpected AI Email Studio pipeline error';
    await AiEmailRepository.updateProjectStatus(organizationId, projectId, 'failed', errorMessage).catch(() => undefined);
    emitEmailStudioProgress(organizationId, {
      projectId,
      stage: 'failed',
      agentName: 'PipelineGuard',
      progressPercent: 100,
      message: errorMessage,
      error: errorMessage,
    });
    throw err;
  }
}

const emailStudioWorker = new Worker<EmailStudioJobPayload>(
  EMAIL_STUDIO_QUEUE_NAME,
  processEmailStudioJob,
  { connection, concurrency: 2 },
);

emailStudioWorker.on('error', (err: Error) => {
  logWarn(`Workers ${EMAIL_STUDIO_QUEUE_NAME} error (Redis?)`, { message: err.message });
});

export default emailStudioWorker;
export { processEmailStudioJob };
