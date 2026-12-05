/**
 * Conversion-focused English copywriter for Email Studio.
 */
import { LLM_TIER } from '../../../services/ai/llmGateway.js';
import {
  CopyDeckSchema,
  type CopyDeck,
  type CreativeBrief,
  type EmailManualContext,
} from '../schemas/index.js';
import { callStudioJsonViaLlmGateway, formatManualContext } from './llm.js';

const SYSTEM_PROMPT = `You are a senior direct-response copywriter specializing in high-converting brand emails.
Write fluent, persuasive English only. Never use another language.

Produce a CopyDeck JSON:
- subjectLine (10–90 chars): curiosity + clarity, no spammy ALL CAPS or excessive punctuation
- preheaderText (15–140 chars): complements the subject; never repeats it verbatim
- sections[]: one object per CreativeBrief sectionId
  - optional eyebrow, headline, subheadline
  - bodyParagraphs[], bulletPoints[]
  - ctaLabel + ctaUrlPlaceholder (default {{campaign.primary_url}})
  - secondaryNote when useful

Craft rules:
- Match the aestheticDirection and brandPersona.
- Use personalization tokens when natural: {{customer.first_name}}, {{campaign.primary_url}}.
- Headlines must feel bespoke — no "Unlock your potential" clichés.
- CTAs are specific verbs (Shop the edit, Reserve your seat, See pricing) not "Click here".
- Keep body scannable; short paragraphs; respect the section copyRole.`;

export interface CopywriterInput {
  userPrompt: string;
  brief: CreativeBrief;
  manualContext?: EmailManualContext;
  tenantId: string;
}

/**
 * Writes a validated CopyDeck calibrated to the CreativeBrief.
 */
export async function runCopywriterAgent(input: CopywriterInput): Promise<CopyDeck> {
  const sectionIndex = input.brief.sections
    .map((section) => `- ${section.sectionId} (${section.layoutType}): ${section.copyRole}`)
    .join('\n');

  const userMessage = [
    'Original campaign request:',
    input.userPrompt.trim(),
    '',
    'Brand / product context:',
    formatManualContext(input.manualContext),
    '',
    `Campaign title: ${input.brief.campaignTitle}`,
    `Aesthetic: ${input.brief.aestheticDirection}`,
    `Brand persona: ${input.brief.brandPersona}`,
    '',
    'Sections to write (use these exact sectionId values):',
    sectionIndex,
    '',
    'Signature design moves to honor in tone:',
    input.brief.signatureDesignMoves.map((move) => `- ${move}`).join('\n'),
    '',
    'Return the CopyDeck JSON now.',
  ].join('\n');

  return callStudioJsonViaLlmGateway({
    tier: LLM_TIER.COMPLEX,
    systemPrompt: SYSTEM_PROMPT,
    userMessage,
    tenantId: input.tenantId,
    schema: CopyDeckSchema,
    maxTokens: 5000,
    temperature: 0.5,
  });
}
