/**
 * Surgical revision: minimal delta across brief, copy, visuals, and TSX with self-healing compile.
 * Prefers deterministic URL/palette patches; falls back to LLM only when needed.
 */
import { z, ZodError } from 'zod';
import { logWarn } from '../../log.js';
import {
  CopyDeckSchema,
  CreativeBriefSchema,
  type CopyDeck,
  type CreativeBrief,
} from '../schemas/email-studio.schema.js';
import { compileReactEmailTsx, sanitizeTsxSource } from '../compiler/react-email.compiler.js';
import { generateEmailAssets, type EmailAssetMap } from './visual-director.agent.js';
import { EmailStudioQaRejectedError } from '../errors.js';
import { callStudioJson, callStudioModel } from './llm.js';
import { runEmailQACritic, type QAReport } from './qa-critic.agent.js';

const RevisionPlanSchema = z.object({
  needsVisualRegeneration: z.boolean(),
  slotIdsToRegenerate: z.array(z.string()).default([]),
  updatedBrief: CreativeBriefSchema,
  updatedCopyDeck: CopyDeckSchema,
  architectInstructions: z
    .string()
    .min(10)
    .default(
      'Apply the user revision surgically: update only the requested image slots and CTA accents while preserving untouched sections, dark-mode styles, and Row/Column geometry.',
    ),
});

export type RevisionPlan = z.infer<typeof RevisionPlanSchema>;

export interface SurgicalRevisionInput {
  organizationId: string;
  projectId: string;
  tenantId: string;
  revisionPrompt: string;
  targetSectionId?: string;
  /** Customer-facing copy locale — art-direction system prompts stay English. */
  language?: 'en' | 'tr';
  currentBrief: CreativeBrief;
  currentCopyDeck: CopyDeck;
  currentAssets: EmailAssetMap;
  currentTsxSource: string;
}

export interface SurgicalRevisionResult {
  creativeBrief: CreativeBrief;
  copyDeck: CopyDeck;
  generatedAssets: EmailAssetMap;
  tsxSource: string;
  compiledHtml: string;
  plainText: string;
  byteSize: number;
  plan: RevisionPlan;
  compileAttempts: number;
  qa: QAReport;
}

function planSystemPrompt(language: 'en' | 'tr'): string {
  const copyLocale = language === 'tr' ? 'fluent Turkish' : 'fluent English';
  return `You are a Principal Art Director and Email Architect performing a surgical revision on an existing bespoke React Email template.
Strictly preserve all aspects of the existing CreativeBrief and CopyDeck that the user did NOT ask to change.
Only modify the targeted section, colors, typography, copy, or image art direction requested by the user.
If an image's subject, lighting, mood, or composition needs to change, set needsVisualRegeneration=true, list the exact slotId(s) in slotIdsToRegenerate, and write an upgraded studio artDirectionPrompt in updatedBrief.imageSlots.
Customer-facing copy in updatedCopyDeck MUST stay in ${copyLocale}. Art-direction fields and architectInstructions may be English.
Respond with a single JSON object only.`;
}

const TSX_SYSTEM_PROMPT = `You are a Senior React Email Engineer.
Output pure, compilable TypeScript JSX using ONLY @react-email/components.
Never use display:flex/grid, position absolute/fixed/relative, svg, video, form, or base64 images.
Preserve dark-mode meta/style classes and Row/Column table geometry.
Return ONLY raw TSX — no markdown fences.`;

const TsxPatchSchema = z.object({
  replacements: z
    .array(
      z.object({
        find: z.string().min(1),
        replace: z.string(),
      }),
    )
    .min(1)
    .max(20),
});

/**
 * Swaps regenerated asset URLs and applies palette/CTA accents without rewriting the whole file.
 */
export function applyDeterministicSurgicalPatches(
  tsxSource: string,
  previousAssets: EmailAssetMap,
  mergedAssets: EmailAssetMap,
  plan: RevisionPlan,
  revisionPrompt: string,
): string {
  let next = tsxSource;

  for (const [slotId, asset] of Object.entries(mergedAssets)) {
    const previous = previousAssets[slotId];
    if (!previous) continue;
    if (previous.publicUrl === asset.publicUrl) continue;
    if (next.includes(previous.publicUrl)) {
      next = next.split(previous.publicUrl).join(asset.publicUrl);
    }
  }

  const promptLower = `${revisionPrompt}\n${plan.architectInstructions}`.toLowerCase();
  const wantsGoldCta =
    /\b(brushed\s+gold|gold\s+cta|cta.*gold|button.*gold|gold.*button|gold.*cta)\b/i.test(promptLower);
  const brushedGold = '#C8A97E';
  const brushedGoldText = '#1A1208';
  let goldCtaApplied = false;

  if (wantsGoldCta) {
    // Prefer dedicated gold token when present in generated TSX color maps.
    if (/\bgold\s*:/.test(next) && /backgroundColor:\s*c\.accent\b/.test(next)) {
      next = next.replace(/backgroundColor:\s*c\.accent\b/g, 'backgroundColor: c.gold');
      goldCtaApplied = true;
    } else if (/accent:\s*'#[0-9A-Fa-f]{6}'/.test(next)) {
      next = next.replace(/accent:\s*'#[0-9A-Fa-f]{6}'/, `accent: '${brushedGold}'`);
      if (/accentText:\s*'#[0-9A-Fa-f]{6}'/.test(next)) {
        next = next.replace(/accentText:\s*'#[0-9A-Fa-f]{6}'/, `accentText: '${brushedGoldText}'`);
      }
      goldCtaApplied = true;
    } else {
      const priorAccent = plan.updatedBrief.palette.primaryAccent;
      if (priorAccent && priorAccent !== brushedGold && next.includes(priorAccent)) {
        next = next.split(priorAccent).join(brushedGold);
        goldCtaApplied = true;
      }
    }
  }

  // Sync non-CTA palette tokens from the updated brief (skip accent when gold CTA already applied).
  const palette = plan.updatedBrief.palette;
  const paletteMap: Array<[string, string]> = [
    ['canvas', palette.canvasBg],
    ['surface', palette.surfaceBg],
    ['elevated', palette.elevatedSurfaceBg],
    ...(goldCtaApplied
      ? []
      : ([
          ['accent', palette.primaryAccent],
          ['accentText', palette.primaryAccentText],
        ] as Array<[string, string]>)),
    ['heading', palette.headingText],
    ['body', palette.bodyText],
    ['muted', palette.mutedText],
    ['border', palette.borderHairline],
  ];
  for (const [token, hex] of paletteMap) {
    if (!hex) continue;
    const re = new RegExp(`(${token}\\s*:\\s*)'#[0-9A-Fa-f]{6}'`, 'g');
    if (new RegExp(`${token}\\s*:`).test(next)) {
      next = next.replace(re, `$1'${hex}'`);
    }
  }

  return next;
}

async function planSurgicalRevision(input: SurgicalRevisionInput): Promise<RevisionPlan> {
  const language = input.language ?? 'en';
  const systemPrompt = planSystemPrompt(language);
  const basePayload = {
    revisionPrompt: input.revisionPrompt,
    targetSectionId: input.targetSectionId || 'global',
    language,
    currentBrief: input.currentBrief,
    currentCopyDeck: input.currentCopyDeck,
  };

  try {
    return await callStudioJson({
      tier: 'complex',
      systemPrompt,
      userMessage: JSON.stringify(basePayload),
      schema: RevisionPlanSchema as z.ZodType<RevisionPlan, z.ZodTypeDef, unknown>,
      tenantId: input.tenantId,
      maxTokens: 10000,
      temperature: 0.2,
    });
  } catch (firstError) {
    const repairNotes =
      firstError instanceof ZodError
        ? JSON.stringify(firstError.flatten(), null, 2)
        : firstError instanceof Error
          ? firstError.message
          : String(firstError);
    logWarn('email-studio/surgical-revision plan failed; repairing', {
      message: firstError instanceof Error ? firstError.message : String(firstError),
    });
    return callStudioJson({
      tier: 'complex',
      systemPrompt: `${systemPrompt}
A previous plan failed validation or was truncated. Return a COMPLETE valid JSON object only.
Preserve untouched brief/copy fields. Enums must match the CreativeBrief and CopyDeck contracts exactly.`,
      userMessage: JSON.stringify({
        ...basePayload,
        repairNotes,
      }),
      schema: RevisionPlanSchema as z.ZodType<RevisionPlan, z.ZodTypeDef, unknown>,
      tenantId: input.tenantId,
      maxTokens: 12000,
      temperature: 0.15,
    });
  }
}

async function applyLlmTsxPatches(
  tsxSource: string,
  plan: RevisionPlan,
  mergedAssets: EmailAssetMap,
  tenantId: string,
  lastError: string,
): Promise<string> {
  const patch = await callStudioJson({
    tier: 'complex',
    systemPrompt: `You apply surgical string replacements to React Email TSX.
Return JSON only: { "replacements": [{ "find": "...", "replace": "..." }] }.
Each find must be an exact substring from the provided TSX.
Prefer the smallest possible replacements. Do not rewrite the whole file.`,
    userMessage: JSON.stringify({
      architectInstructions: plan.architectInstructions,
      assets: Object.fromEntries(
        Object.entries(mergedAssets).map(([slotId, asset]) => [
          slotId,
          { publicUrl: asset.publicUrl, altText: asset.altText },
        ]),
      ),
      previousError: lastError || undefined,
      tsxExcerpt: tsxSource.length > 14000 ? `${tsxSource.slice(0, 14000)}\n/* …truncated… */` : tsxSource,
    }),
    schema: TsxPatchSchema as z.ZodType<z.infer<typeof TsxPatchSchema>, z.ZodTypeDef, unknown>,
    tenantId,
    maxTokens: 4000,
    temperature: 0.1,
  });

  let next = tsxSource;
  for (const item of patch.replacements) {
    if (!item.find || !next.includes(item.find)) continue;
    next = next.split(item.find).join(item.replace);
  }
  return next;
}

/**
 * Applies a targeted revision with optional visual regen and a self-heal compile loop.
 */
export async function executeSurgicalRevision(input: SurgicalRevisionInput): Promise<SurgicalRevisionResult> {
  const plan = await planSurgicalRevision(input);

  const previousAssets: EmailAssetMap = { ...input.currentAssets };
  const mergedAssets: EmailAssetMap = { ...input.currentAssets };
  const slotIds = plan.slotIdsToRegenerate ?? [];
  if (plan.needsVisualRegeneration && slotIds.length > 0) {
    const slotsToRender = plan.updatedBrief.imageSlots.filter((slot) => slotIds.includes(slot.slotId));
    if (slotsToRender.length > 0) {
      const freshAssets = await generateEmailAssets({
        organizationId: input.organizationId,
        projectId: input.projectId,
        brief: plan.updatedBrief,
        slots: slotsToRender,
      });
      Object.assign(mergedAssets, freshAssets);
    }
  }

  let candidateTsx = applyDeterministicSurgicalPatches(
    input.currentTsxSource,
    previousAssets,
    mergedAssets,
    plan,
    input.revisionPrompt,
  );

  let lastError = '';
  let finalTsx = '';
  let compiledHtml = '';
  let plainText = '';
  let byteSize = 0;
  let compileAttempts = 0;

  for (let attempt = 1; attempt <= 3; attempt++) {
    compileAttempts = attempt;

    if (attempt === 2) {
      try {
        candidateTsx = await applyLlmTsxPatches(
          candidateTsx,
          plan,
          mergedAssets,
          input.tenantId,
          lastError,
        );
      } catch (patchError) {
        logWarn('email-studio/surgical-revision patch JSON failed; falling back to full rewrite', {
          message: patchError instanceof Error ? patchError.message : String(patchError),
        });
      }
    }

    if (attempt === 3) {
      const tsxPrompt = [
        'Modify the following React Email TSX component according to the revision instructions.',
        'Preserve @react-email/components best practices, dark mode styles, and table-based Row/Column geometry.',
        'CRITICAL: Return the COMPLETE file from `import` through the final closing brace. Never truncate mid-tag.',
        'Return ONLY valid raw TSX code with no markdown fences.',
        '',
        'REVISION INSTRUCTIONS:',
        plan.architectInstructions,
        '',
        'RESOLVED ASSETS (use these exact publicUrl values):',
        JSON.stringify(
          Object.fromEntries(
            Object.entries(mergedAssets).map(([slotId, asset]) => [
              slotId,
              { publicUrl: asset.publicUrl, altText: asset.altText, width: asset.width, height: asset.height },
            ]),
          ),
        ),
        '',
        'EXISTING TSX SOURCE:',
        candidateTsx,
        lastError
          ? `\nPREVIOUS COMPILATION ERROR TO FIX (return a COMPLETE, closed TSX document):\n${lastError}`
          : '',
      ].join('\n');

      try {
        const candidateRaw = await callStudioModel({
          tier: 'complex',
          systemPrompt: TSX_SYSTEM_PROMPT,
          userMessage: tsxPrompt,
          tenantId: input.tenantId,
          maxTokens: 16000,
          temperature: 0.1,
        });
        candidateTsx = sanitizeTsxSource(candidateRaw);
      } catch (rewriteError) {
        lastError = rewriteError instanceof Error ? rewriteError.message : String(rewriteError);
        if (attempt === 3) {
          throw new Error(`Surgical revision failed compilation after 3 attempts: ${lastError}`);
        }
        continue;
      }
    }

    const compileResult = await compileReactEmailTsx(candidateTsx);
    if (compileResult.success && compileResult.html) {
      finalTsx = candidateTsx;
      compiledHtml = compileResult.html;
      plainText = compileResult.plainText || '';
      byteSize = compileResult.byteSize || Buffer.byteLength(compiledHtml, 'utf8');
      break;
    }

    lastError = [
      compileResult.error || 'Unknown TSX compilation failure',
      ...(compileResult.warnings ?? []),
    ].join('\n');

    if (attempt === 3) {
      throw new Error(`Surgical revision failed compilation after 3 attempts: ${lastError}`);
    }
  }

  if (!finalTsx || !compiledHtml) {
    throw new Error('Surgical revision did not produce compiled HTML.');
  }

  const qa = await runEmailQACritic({
    compiledHtml,
    plainText,
    creativeBrief: plan.updatedBrief,
    copyDeck: plan.updatedCopyDeck,
    generatedAssets: mergedAssets,
    tenantId: input.tenantId,
  });

  if (!qa.passed) {
    throw new EmailStudioQaRejectedError(
      `QA Critic rejected the surgical revision: ${qa.issues.join('; ') || qa.summary}`,
    );
  }

  return {
    creativeBrief: plan.updatedBrief,
    copyDeck: plan.updatedCopyDeck,
    generatedAssets: mergedAssets,
    tsxSource: finalTsx,
    compiledHtml,
    plainText,
    byteSize,
    plan,
    compileAttempts,
    qa,
  };
}
