/**
 * Synthesizes React Email TSX and self-heals against the compiler lint loop.
 */
import { logWarn } from '../../log.js';
import type { CompileEmailResult } from '../compiler/index.js';
import { compileReactEmailTsx } from '../compiler/index.js';
import type { CopyDeck, CreativeBrief } from '../schemas/index.js';
import type { EmailAssetMap } from './visual-director.agent.js';
import { callStudioModel } from './llm.js';

const MAX_ATTEMPTS = 3;

const SYSTEM_PROMPT = `You are a principal React Email engineer. Generate a complete, standalone email component.

Hard requirements:
- Default-export a function component named GeneratedEmail.
- Import ONLY from '@react-email/components' (Html, Head, Body, Container, Section, Row, Column, Text, Button, Img, Hr, Preview, Font as needed).
- You may import React from 'react' if required by the transform; prefer automatic JSX runtime patterns that esbuild can transform.
- Body = outer canvas background; Container maxWidth 600px, margin 0 auto = safe canvas.
- NEVER use display:flex/grid, position:absolute/fixed/relative, float, box-shadow, backdrop-filter, <svg>, <video>, <form>, or data:image base64 URLs.
- Multi-column layouts MUST use <Row> and <Column> with explicit width percentages and cell padding.
- Include <Preview>, color-scheme meta tags, and a <style> block with @media (prefers-color-scheme: dark) classes: .dark-bg, .dark-surface, .dark-text, .dark-muted, .dark-border.
- Apply dark-mode classNames on key tables/td/text wrappers.
- Use only the provided permanent https image URLs — never invent CDNs.
- Editorial spacing: section vertical rhythm 36–56px; inner padding 28–44px.
- Typography: eyebrows 11px uppercase letterSpacing 0.16em; H1 34–44px; H2 22–26px; body 15–16px lineHeight 1.65.
- Primary CTA padding 16px 34px with high-contrast colors from the palette.
- Footer MUST include an <a href="{{unsubscribe_url}}"> unsubscribe link (use localized label from the copy deck when present).
- Honor each section's layoutType recipe:
  - minimal-header-bar: centered brand wordmark, hairline bottom border, 28–36px vertical padding
  - full-bleed-hero: full-width Img then headline/CTA stack with 40–56px section padding
  - editorial-split-50-50 / asymmetric-feature-40-60: Row+Column with explicit widths, image + copy
  - two-column-product-grid: two equal Columns with product cards
  - single-spotlight-card: elevated surface card, generous padding, one CTA
  - social-proof-quote: left 3px accent border pull-quote
  - offer-urgency-banner: accent band with short headline + CTA
  - luxury-footer: muted legal stack + {{unsubscribe_url}}
- Keep compiled HTML under 102KB.
- Output ONLY the TSX source. No markdown fences unless unavoidable.`;

export interface CodeArchitectInput {
  brief: CreativeBrief;
  copy: CopyDeck;
  assets: EmailAssetMap;
  tenantId: string;
}

export interface CodeArchitectResult {
  tsxSource: string;
  compile: CompileEmailResult;
  attempts: number;
}

function buildAssetCatalog(assets: EmailAssetMap): string {
  return Object.values(assets)
    .map(
      (asset) =>
        `- ${asset.slotId}: ${asset.publicUrl} (alt="${asset.altText}", ${asset.width}x${asset.height})`,
    )
    .join('\n');
}

function buildAuthoringPrompt(input: CodeArchitectInput): string {
  return [
    'CreativeBrief JSON:',
    JSON.stringify(input.brief, null, 2),
    '',
    'CopyDeck JSON:',
    JSON.stringify(input.copy, null, 2),
    '',
    'Resolved permanent image assets (use these exact URLs):',
    buildAssetCatalog(input.assets),
    '',
    'Generate the complete GeneratedEmail TSX component now.',
  ].join('\n');
}

function buildRepairPrompt(previousTsx: string, compile: CompileEmailResult): string {
  return [
    'The previous React Email TSX failed compilation or static lint.',
    'Fix every issue and return a complete corrected TSX file.',
    '',
    `Compiler success: ${compile.success}`,
    compile.error ? `Error:\n${compile.error}` : '',
    compile.warnings.length > 0 ? `Warnings:\n${compile.warnings.join('\n')}` : '',
    '',
    'Previous TSX:',
    previousTsx,
  ]
    .filter(Boolean)
    .join('\n');
}

async function synthesizeTsx(
  tenantId: string,
  systemPrompt: string,
  userMessage: string,
): Promise<string> {
  try {
    return await callStudioModel({
      tier: 'frontier',
      systemPrompt,
      userMessage,
      tenantId,
      maxTokens: 8000,
      temperature: 0.25,
    });
  } catch (frontierError) {
    logWarn('email-studio/code-architect frontier failed; falling back to complex', {
      message: frontierError instanceof Error ? frontierError.message : String(frontierError),
    });
    return callStudioModel({
      tier: 'complex',
      systemPrompt,
      userMessage,
      tenantId,
      maxTokens: 8000,
      temperature: 0.2,
    });
  }
}

/**
 * Generates React Email TSX and retries up to 3 times with compiler feedback.
 */
export async function runCodeArchitectAgent(input: CodeArchitectInput): Promise<CodeArchitectResult> {
  let tsxSource = await synthesizeTsx(input.tenantId, SYSTEM_PROMPT, buildAuthoringPrompt(input));
  let compile = await compileReactEmailTsx(tsxSource, {});
  let attempts = 1;

  while ((!compile.success || (compile.warnings?.some((w) => w.startsWith('FORBIDDEN_')))) && attempts < MAX_ATTEMPTS) {
    tsxSource = await synthesizeTsx(
      input.tenantId,
      SYSTEM_PROMPT,
      buildRepairPrompt(tsxSource, compile),
    );
    compile = await compileReactEmailTsx(tsxSource, {});
    attempts += 1;
  }

  if (!compile.success) {
    throw new Error(
      `CodeArchitect failed after ${attempts} attempt(s): ${compile.error ?? 'unknown compiler error'}`,
    );
  }

  return { tsxSource, compile, attempts };
}
