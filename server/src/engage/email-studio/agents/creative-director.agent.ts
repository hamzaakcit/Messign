/**
 * World-class creative director: turns a user brief into a validated CreativeBrief.
 */
import { ZodError, flattenIssues } from '../../../utils/zod.js';
import { logWarn } from '../../log.js';
import {
  CreativeBriefSchema,
  type CreativeBrief,
  type EmailManualContext,
} from '../schemas/index.js';
import { callStudioJson, formatManualContext } from './llm.js';

const SYSTEM_PROMPT = `You are a World-Class Executive Creative Director at a bespoke digital agency.
You design agency-grade HTML email flagship pieces — never generic drag-and-drop templates.

Return ONE JSON object only. Every field name and enum value must match EXACTLY.

Required top-level keys:
campaignTitle (string), aestheticDirection, brandPersona (string), palette, typography, imageSlots, sections, signatureDesignMoves.

aestheticDirection MUST be exactly one of:
editorial-luxury | modern-minimalist | bold-commercial | warm-artisanal | sleek-tech-saas

palette MUST include ALL of these #RRGGBB keys:
canvasBg, surfaceBg, elevatedSurfaceBg, primaryAccent, primaryAccentText, headingText, bodyText, mutedText, borderHairline,
and darkMode: { canvasBg, surfaceBg, elevatedSurfaceBg, headingText, bodyText, borderHairline }.
WCAG AA: primaryAccentText on primaryAccent >= 4.5:1; headingText/bodyText on surfaceBg >= 4.5:1.

typography:
headingFontFamily (string with web-safe fallbacks), bodyFontFamily (string),
buttonBorderRadius MUST be exactly one of: 0px | 2px | 6px | 10px | 999px

imageSlots: 1–5 objects. Each MUST have:
slotId (short snake_case id),
purpose MUST be exactly one of: hero-editorial | product-studio | lifestyle-context | texture-detail | brand-mark,
aspectRatio MUST be exactly one of: 16:9 | 4:3 | 1:1 | 3:4,
targetWidthPx (integer 120–600),
artDirectionPrompt (English studio photography prompt, >= 30 chars, no on-image text),
altText (English, >= 5 chars).
Do NOT put prose into purpose or aspectRatio.

sections: 4–9 objects. Each MUST have:
sectionId, layoutType, visualNotes (string), imageSlotIds (string[]), copyRole (string).
layoutType MUST be exactly one of:
minimal-header-bar | full-bleed-hero | editorial-split-50-50 | asymmetric-feature-40-60 |
two-column-product-grid | single-spotlight-card | social-proof-quote | offer-urgency-banner | luxury-footer
Every imageSlotIds entry must reference an existing slotId.

signatureDesignMoves: at least 2 concrete craft details (hairline borders, monogram pills, pull-quote accents, etc.).

Rules:
- Fluent English only.
- Prefer 36–56px vertical section rhythm and 28–44px inner padding notes.
- Do not invent third-party CDN assets.`;

const REPAIR_PROMPT = `${SYSTEM_PROMPT}

A previous JSON draft failed schema validation. Return a corrected CreativeBrief JSON that fixes every listed Zod issue.
Keep the same luxury creative intent, but enums and required keys must be exact.`;

export interface CreativeDirectorInput {
  userPrompt: string;
  manualContext?: EmailManualContext;
  tenantId: string;
}

async function requestBrief(options: {
  tier: 'frontier' | 'complex';
  systemPrompt: string;
  userMessage: string;
  tenantId: string;
  temperature: number;
}): Promise<CreativeBrief> {
  return callStudioJson({
    tier: options.tier,
    systemPrompt: options.systemPrompt,
    userMessage: options.userMessage,
    tenantId: options.tenantId,
    schema: CreativeBriefSchema,
    maxTokens: 7000,
    temperature: options.temperature,
  });
}

/**
 * Produces a validated CreativeBrief for the Email Studio pipeline.
 */
export async function runCreativeDirectorAgent(input: CreativeDirectorInput): Promise<CreativeBrief> {
  const baseUserMessage = [
    'Campaign request:',
    input.userPrompt.trim(),
    '',
    'Brand / product context:',
    formatManualContext(input.manualContext),
    '',
    'Return the CreativeBrief JSON now with exact enum values and all required palette/section fields.',
  ].join('\n');

  try {
    return await requestBrief({
      tier: 'frontier',
      systemPrompt: SYSTEM_PROMPT,
      userMessage: baseUserMessage,
      tenantId: input.tenantId,
      temperature: 0.35,
    });
  } catch (frontierError) {
    logWarn('email-studio/creative-director frontier failed; repairing via complex', {
      message: frontierError instanceof Error ? frontierError.message : String(frontierError),
    });

    const repairNotes =
      frontierError instanceof ZodError
        ? JSON.stringify(flattenIssues(frontierError), null, 2)
        : frontierError instanceof Error
          ? frontierError.message
          : String(frontierError);

    return requestBrief({
      tier: 'complex',
      systemPrompt: REPAIR_PROMPT,
      userMessage: [
        baseUserMessage,
        '',
        'Validation issues to fix:',
        repairNotes,
      ].join('\n'),
      tenantId: input.tenantId,
      temperature: 0.2,
    });
  }
}
