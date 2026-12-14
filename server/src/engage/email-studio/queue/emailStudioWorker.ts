/**
 * BullMQ worker for AI Email Studio full generation and surgical revisions.
 */
import { UnrecoverableError, Worker, type Job } from 'bullmq';
import type { ConnectionOptions } from 'bullmq';
import { logWarn } from '../../log.js';
import { redisConnection } from '../../../queue/connection.js';
import { AiEmailRepository } from '../aiEmailRepository.js';
import { runEmailStudioPipeline } from '../agents/pipeline.orchestrator.js';
import { executeSurgicalRevision } from '../agents/surgical-revision.agent.js';
import { isEmailStudioNonRetryableError } from '../errors.js';
import {
  EMAIL_STUDIO_QUEUE_NAME,
  EmailStudioJobPayloadSchema,
  type EmailStudioJobPayload,
} from './emailStudioQueue.js';
import { emitEmailStudioProgress } from './emailStudioRealtime.js';
import { rewriteEngageMergeTags } from '../exportMergeTags.js';

const connection = redisConnection as unknown as ConnectionOptions;

/**
 * Persists compiled HTML onto the Lucy marketing_content draft (if linked).
 * Failures are logged only — generation success must not depend on Lucy sync.
 */
async function syncCompiledHtmlToLucyDraft(params: {
  organizationId: string;
  projectId: string;
  subjectLine: string;
  htmlBody: string;
  plainTextBody: string;
  versionNumber: number;
}): Promise<void> {
  try {
    const { syncAiEmailStudioHtmlToMarketingContent } = await import(
      '../../../dal/marketing/content.js'
    );
    await syncAiEmailStudioHtmlToMarketingContent({
      organizationId: params.organizationId,
      projectId: params.projectId,
      subjectLine: rewriteEngageMergeTags(params.subjectLine),
      htmlBody: rewriteEngageMergeTags(params.htmlBody),
      plainTextBody: rewriteEngageMergeTags(params.plainTextBody),
      versionNumber: params.versionNumber,
    });
  } catch (err) {
    logWarn('Email Studio Lucy draft sync failed', {
      projectId: params.projectId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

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
          // Pipeline emits stage `complete` before DB persist — keep UI in qa_critic until save succeeds.
          const stage =
            step.stage === 'complete' ? 'qa_critic'
              : step.stage === 'parallel_copy_visual' ? 'copy_and_visuals'
                : step.stage;
          emitEmailStudioProgress(organizationId, {
            projectId,
            stage,
            agentName: step.agentName,
            progressPercent: step.stage === 'complete' ? Math.min(step.progressPercent, 97) : step.progressPercent,
            message: step.stage === 'complete' ? 'Persisting compiled HTML…' : step.message,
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

      await syncCompiledHtmlToLucyDraft({
        organizationId,
        projectId,
        subjectLine: result.copy?.subjectLine || 'Studio email',
        htmlBody: result.html,
        plainTextBody: result.plainText || '',
        versionNumber: saved.version_number,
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
      language: language ?? 'en',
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

    await syncCompiledHtmlToLucyDraft({
      organizationId,
      projectId,
      subjectLine: revResult.copyDeck?.subjectLine || 'Studio email',
      htmlBody: revResult.compiledHtml,
      plainTextBody: revResult.plainText || '',
      versionNumber: saved.version_number,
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
    const maxAttempts = job.opts.attempts ?? 1;
    // BullMQ increments attemptsMade before the processor runs; terminal only when exhausted.
    const isFinalAttempt = job.attemptsMade >= maxAttempts;
    const nonRetryable = isEmailStudioNonRetryableError(err);

    if (nonRetryable || isFinalAttempt) {
      await AiEmailRepository.updateProjectStatus(organizationId, projectId, 'failed', errorMessage).catch(() => undefined);
      emitEmailStudioProgress(organizationId, {
        projectId,
        stage: 'failed',
        agentName: 'PipelineGuard',
        progressPercent: 100,
        message: errorMessage,
        error: errorMessage,
      });
    } else {
      emitEmailStudioProgress(organizationId, {
        projectId,
        stage: 'queued',
        agentName: 'PipelineGuard',
        progressPercent: 5,
        message: `Retrying after error: ${errorMessage}`,
      });
    }

    if (nonRetryable) {
      throw new UnrecoverableError(errorMessage);
    }
    throw err;
  }
}

async function markJobProjectFailed(job: Job<EmailStudioJobPayload> | undefined, reason: string): Promise<void> {
  if (!job?.data?.organizationId || !job?.data?.projectId) return;
  const { organizationId, projectId } = job.data;
  await AiEmailRepository.updateProjectStatus(organizationId, projectId, 'failed', reason).catch(() => undefined);
  emitEmailStudioProgress(organizationId, {
    projectId,
    stage: 'failed',
    agentName: 'PipelineGuard',
    progressPercent: 100,
    message: reason,
    error: reason,
  });
}

const emailStudioWorker = new Worker<EmailStudioJobPayload>(
  EMAIL_STUDIO_QUEUE_NAME,
  processEmailStudioJob,
  { connection, concurrency: 2 },
);

emailStudioWorker.on('error', (err: Error) => {
  logWarn(`Workers ${EMAIL_STUDIO_QUEUE_NAME} error (Redis?)`, { message: err.message });
});

emailStudioWorker.on('failed', (job, err) => {
  const message = err?.message || 'Email Studio job failed';
  logWarn(`Workers ${EMAIL_STUDIO_QUEUE_NAME} job failed`, {
    jobId: job?.id,
    projectId: job?.data?.projectId,
    message,
  });
  // Ensure DB leaves generating if the processor crashed before its own catch ran.
  void markJobProjectFailed(job, message);
});

emailStudioWorker.on('stalled', (jobId) => {
  logWarn(`Workers ${EMAIL_STUDIO_QUEUE_NAME} job stalled`, { jobId });
});

export default emailStudioWorker;
export { processEmailStudioJob };
