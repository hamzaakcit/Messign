/**
 * Exports a compiled Email Studio generation as a campaign-ready payload
 * (subject, preheader, HTML, plain text) for engage templates / campaigns.
 */
import { AiEmailRepository, type AiEmailGenerationRow } from './aiEmailRepository.js';
import { rewriteEngageMergeTags } from './exportMergeTags.js';

export interface CampaignReadyEmailPayload {
  projectId: string;
  versionNumber: number;
  subjectLine: string;
  preheaderText: string;
  htmlBody: string;
  plainTextBody: string;
  generatorSource: 'ai-email-studio';
  qaStatus: string;
}

function readQaStatus(qa: AiEmailGenerationRow['qa_report']): string {
  if (!qa || typeof qa !== 'object') return 'passed';
  const status = 'status' in qa ? qa.status : undefined;
  if (typeof status === 'string' && status.trim()) return status.trim();
  const passed = 'passed' in qa ? qa.passed : undefined;
  if (typeof passed === 'boolean') return passed ? 'passed' : 'failed';
  return 'passed';
}

/**
 * Loads a project generation and returns production-ready email fields for campaign handoff.
 * Defaults to the newest version when `versionNumber` is omitted.
 * Merge tags are rewritten to Engage template grammar before return.
 */
export async function exportGenerationForCampaign(params: {
  organizationId: string;
  projectId: string;
  versionNumber?: number;
}): Promise<CampaignReadyEmailPayload> {
  const data = await AiEmailRepository.getProjectWithVersions(params.organizationId, params.projectId);
  if (!data || data.generations.length === 0) {
    throw new Error('No generated email versions found for this project.');
  }

  const targetGen = params.versionNumber
    ? data.generations.find((g) => g.version_number === params.versionNumber)
    : data.generations[0];

  if (!targetGen || !targetGen.compiled_html) {
    throw new Error('Selected version does not contain compiled production HTML.');
  }

  return {
    projectId: data.project.id,
    versionNumber: targetGen.version_number,
    subjectLine: rewriteEngageMergeTags(targetGen.copy_deck?.subjectLine || data.project.title),
    preheaderText: rewriteEngageMergeTags(targetGen.copy_deck?.preheaderText || ''),
    htmlBody: rewriteEngageMergeTags(targetGen.compiled_html),
    plainTextBody: rewriteEngageMergeTags(targetGen.plain_text || ''),
    generatorSource: 'ai-email-studio',
    qaStatus: readQaStatus(targetGen.qa_report),
  };
}
