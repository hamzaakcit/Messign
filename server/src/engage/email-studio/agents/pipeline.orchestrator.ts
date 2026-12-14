/**
 * Email Studio Phase 1 pipeline:
 * CommerceContext -> CreativeDirector -> (Copywriter || VisualDirector) -> CodeArchitect -> QACritic
 */
import { resolveEmailManualContext } from '../commerce/index.js';
import { EmailStudioQaRejectedError } from '../errors.js';
import {
  EmailGenerationInputSchema,
  type CopyDeck,
  type CreativeBrief,
  type EmailGenerationInput,
  type EmailManualContext,
} from '../schemas/index.js';
import { runCodeArchitectAgent, type CodeArchitectResult } from './code-architect.agent.js';
import { runCopywriterAgent } from './copywriter.agent.js';
import { runCreativeDirectorAgent } from './creative-director.agent.js';
import { runEmailQACritic, type QaReport } from './qa-critic.agent.js';
import { runVisualDirectorAgent, type EmailAssetMap } from './visual-director.agent.js';

function manualContextToRaw(manual: EmailManualContext | undefined): Record<string, unknown> {
  if (!manual) return {};
  return {
    ...(manual.brandName ? { brandName: manual.brandName } : {}),
    ...(manual.logoUrl ? { logoUrl: manual.logoUrl } : {}),
    ...(manual.primaryColor ? { primaryColor: manual.primaryColor } : {}),
    ...(manual.productDetails ? { productDetails: manual.productDetails } : {}),
    ...(manual.offerDetails ? { offerDetails: manual.offerDetails } : {}),
    ...(manual.targetAudience ? { targetAudience: manual.targetAudience } : {}),
  };
}

export interface EmailStudioProgressEvent {
  stage:
    | 'creative_director'
    | 'parallel_copy_visual'
    | 'code_architect'
    | 'qa_critic'
    | 'complete'
    | 'failed';
  agentName: string;
  progressPercent: number;
  message: string;
  previewHtml?: string;
}

export type EmailStudioProgressCallback = (event: EmailStudioProgressEvent) => void | Promise<void>;

export interface EmailStudioPipelineResult {
  brief: CreativeBrief;
  copy: CopyDeck;
  assets: EmailAssetMap;
  code: CodeArchitectResult;
  qa: QaReport;
  html: string;
  plainText: string;
  byteSize: number;
}

async function emit(
  onProgress: EmailStudioProgressCallback | undefined,
  event: EmailStudioProgressEvent,
): Promise<void> {
  if (!onProgress) return;
  await onProgress(event);
}

/**
 * Runs the full multi-agent email generation pipeline for one project.
 */
export async function runEmailStudioPipeline(
  rawInput: EmailGenerationInput,
  onProgress?: EmailStudioProgressCallback,
): Promise<EmailStudioPipelineResult> {
  const input = EmailGenerationInputSchema.parse(rawInput);
  const tenantId = input.tenantId?.trim() || input.organizationId;

  try {
    const { manualContext } = await resolveEmailManualContext({
      organizationId: input.organizationId,
      source: input.contextSource ?? 'manual',
      rawInput: input.brandContextRaw ?? manualContextToRaw(input.manualContext),
    });

    await emit(onProgress, {
      stage: 'creative_director',
      agentName: 'CreativeDirectorAgent',
      progressPercent: 8,
      message: 'Creative Director is defining aesthetic direction, palette, and layout architecture.',
    });

    const brief = await runCreativeDirectorAgent({
      userPrompt: input.userPrompt,
      manualContext,
      tenantId,
    });

    await emit(onProgress, {
      stage: 'parallel_copy_visual',
      agentName: 'CopywriterAgent+VisualDirectorAgent',
      progressPercent: 28,
      message: 'Copywriter and Visual Director are producing the copy deck and permanent image assets.',
    });

    const [copy, assets] = await Promise.all([
      runCopywriterAgent({
        userPrompt: input.userPrompt,
        brief,
        manualContext,
        tenantId,
        language: input.language ?? 'en',
      }),
      runVisualDirectorAgent({
        organizationId: input.organizationId,
        projectId: input.projectId,
        brief,
      }),
    ]);

    await emit(onProgress, {
      stage: 'code_architect',
      agentName: 'CodeArchitectAgent',
      progressPercent: 62,
      message: 'Code Architect is synthesizing React Email TSX with a self-healing compile loop.',
    });

    const code = await runCodeArchitectAgent({
      brief,
      copy,
      assets,
      tenantId,
    });

    await emit(onProgress, {
      stage: 'qa_critic',
      agentName: 'QACriticAgent',
      progressPercent: 88,
      message: 'QA Critic is verifying assets, links, and brand-aligned copy.',
      previewHtml: code.compile.html,
    });

    const qa = await runEmailQACritic({
      compiledHtml: code.compile.html ?? '',
      plainText: code.compile.plainText ?? '',
      creativeBrief: brief,
      copyDeck: copy,
      generatedAssets: assets,
      tenantId,
    });

    if (!qa.passed) {
      throw new EmailStudioQaRejectedError(`QA Critic rejected the email: ${qa.issues.join('; ') || qa.summary}`);
    }

    const html = code.compile.html ?? '';
    const plainText = code.compile.plainText ?? '';
    const byteSize = code.compile.byteSize ?? Buffer.byteLength(html, 'utf8');

    const result: EmailStudioPipelineResult = {
      brief,
      copy,
      assets,
      code,
      qa,
      html,
      plainText,
      byteSize,
    };

    await emit(onProgress, {
      stage: 'complete',
      agentName: 'PipelineOrchestrator',
      progressPercent: 100,
      message: 'Agency-grade email is ready.',
      previewHtml: html,
    });

    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await emit(onProgress, {
      stage: 'failed',
      agentName: 'PipelineOrchestrator',
      progressPercent: 100,
      message,
    });
    throw err;
  }
}
