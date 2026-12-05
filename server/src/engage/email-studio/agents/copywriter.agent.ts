/**
 * Conversion-focused copywriter for Email Studio (locale-aware for customer-facing strings).
 */
import {
  CopyDeckSchema,
  type CopyDeck,
  type CreativeBrief,
  type EmailManualContext,
} from '../schemas/index.js';
import { callStudioJsonViaLlmGateway, formatManualContext, LLM_TIER } from './llm.js';

function buildCopywriterSystemPrompt(language: 'en' | 'tr'): string {
  const localeRule = language === 'tr'
    ? 'Write ALL customer-facing strings (subject, preheader, headlines, body, CTAs, secondary notes) in fluent Turkish. Do not mix English into visible copy unless a brand name requires it.'
    : 'Write ALL customer-facing strings in fluent, persuasive English only.';

  return `You are a senior direct-response copywriter specializing in high-converting brand emails.
${localeRule}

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
- Keep body scannable; short paragraphs; respect the section copyRole.
- Footer / secondaryNote must include an unsubscribe affordance that will use {{unsubscribe_url}}.`;
}

export interface CopywriterInput {
  userPrompt: string;
  brief: CreativeBrief;
  manualContext?: EmailManualContext;
  tenantId: string;
  language?: 'en' | 'tr';
}

/**
 * Writes a validated CopyDeck calibrated to the CreativeBrief.
 */
export async function runCopywriterAgent(input: CopywriterInput): Promise<CopyDeck> {
  const language = input.language ?? 'en';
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
    `Copy language: ${language === 'tr' ? 'Turkish' : 'English'}`,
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
    systemPrompt: buildCopywriterSystemPrompt(language),
    userMessage,
    tenantId: input.tenantId,
    schema: CopyDeckSchema,
    maxTokens: 5000,
    temperature: 0.5,
  });
}
