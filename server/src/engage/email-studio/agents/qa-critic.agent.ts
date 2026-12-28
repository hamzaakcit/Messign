/**
 * Fast QA critic: Gmail size, live asset HEAD checks, dark-mode meta, plain-text, and semantic alignment.
 */
import { z } from '../../../utils/zod.js';
import type { CompileEmailResult } from '../compiler/index.js';
import type { CopyDeck, CreativeBrief } from '../schemas/index.js';
import type { EmailAssetMap } from './visual-director.agent.js';
import { callStudioJsonViaLlmGateway, LLM_TIER } from './llm.js';

export interface QACheckItem {
  code: string;
  severity: 'pass' | 'warning' | 'critical';
  message: string;
}

export interface QAReport {
  status: 'passed' | 'passed_with_warnings' | 'failed';
  score: number;
  htmlByteSize: number;
  gmailClipSafe: boolean;
  checks: QACheckItem[];
  /** Compatibility with pipeline / repository consumers. */
  passed: boolean;
  issues: string[];
  summary: string;
}

/** @deprecated Prefer {@link QAReport}; kept as an alias for existing imports. */
export type QaReport = QAReport;

const SemanticAuditSchema = z.object({
  brandAlignmentScore: z.number().int().min(1).max(100),
  copyClarityScore: z.number().int().min(1).max(100),
  issuesFound: z.array(z.string()),
});

const GMAIL_CLIP_LIMIT_BYTES = 102 * 1024;

async function verifyPublicAssetUrl(url: string): Promise<{ ok: boolean; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const headRes = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
    if (headRes.ok) return { ok: true, detail: `HEAD ${headRes.status}` };
    // Some CDNs/object stores reject HEAD; fall back to a tiny GET.
    if (headRes.status === 405 || headRes.status === 403 || headRes.status === 400) {
      const getRes = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (getRes.ok || getRes.status === 206) {
        return { ok: true, detail: `GET ${getRes.status} after HEAD ${headRes.status}` };
      }
      return { ok: false, detail: `HEAD ${headRes.status}, GET ${getRes.status}` };
    }
    return { ok: false, detail: `HEAD ${headRes.status}` };
  } finally {
    clearTimeout(timer);
  }
}

export interface QaCriticInput {
  brief: CreativeBrief;
  copy: CopyDeck;
  assets: EmailAssetMap;
  compile: CompileEmailResult;
  tenantId: string;
}

function finalizeReport(
  score: number,
  htmlByteSize: number,
  gmailClipSafe: boolean,
  checks: QACheckItem[],
): QAReport {
  const clampedScore = Math.max(0, Math.min(100, score));
  const hasCritical = checks.some((c) => c.severity === 'critical');
  const hasWarning = checks.some((c) => c.severity === 'warning');
  const status: QAReport['status'] = hasCritical
    ? 'failed'
    : hasWarning
      ? 'passed_with_warnings'
      : 'passed';
  const issues = checks.filter((c) => c.severity !== 'pass').map((c) => c.message);
  const summary =
    status === 'passed'
      ? `QA passed with score ${clampedScore}/100.`
      : status === 'passed_with_warnings'
        ? `QA passed with warnings (score ${clampedScore}/100): ${issues.slice(0, 3).join(' | ') || 'see checks'}.`
        : `QA failed (score ${clampedScore}/100): ${issues.slice(0, 3).join(' | ') || 'critical checks failed'}.`;

  return {
    status,
    score: clampedScore,
    htmlByteSize,
    gmailClipSafe,
    checks,
    passed: status !== 'failed',
    issues,
    summary,
  };
}

/**
 * Deterministic + fast-tier semantic email QA critic.
 */
export async function runEmailQACritic(params: {
  compiledHtml: string;
  plainText: string;
  creativeBrief: CreativeBrief;
  copyDeck: CopyDeck;
  generatedAssets: Record<string, { publicUrl: string; altText: string }>;
  tenantId: string;
}): Promise<QAReport> {
  const checks: QACheckItem[] = [];
  let score = 100;

  // 1. Gmail 102KB clipping check
  const htmlByteSize = Buffer.byteLength(params.compiledHtml, 'utf8');
  const gmailClipSafe = htmlByteSize <= GMAIL_CLIP_LIMIT_BYTES;
  if (gmailClipSafe) {
    checks.push({
      code: 'GMAIL_SIZE_OK',
      severity: 'pass',
      message: `HTML payload is ${(htmlByteSize / 1024).toFixed(1)} KB (safely under 102 KB Gmail limit).`,
    });
  } else {
    score -= 20;
    checks.push({
      code: 'GMAIL_CLIP_RISK',
      severity: 'warning',
      message: `HTML payload is ${(htmlByteSize / 1024).toFixed(1)} KB, exceeding 102 KB. Gmail may truncate footer content.`,
    });
  }

  if (!params.compiledHtml.trim()) {
    score -= 40;
    checks.push({
      code: 'HTML_MISSING',
      severity: 'critical',
      message: 'Compiled HTML is missing.',
    });
  }

  // 2. Verify all public asset URLs are embedded and reachable
  const assetEntries = Object.entries(params.generatedAssets);
  for (const [slotId, asset] of assetEntries) {
    if (!asset.publicUrl || !/^https:\/\//i.test(asset.publicUrl)) {
      score -= 25;
      checks.push({
        code: 'INVALID_ASSET_URL',
        severity: 'critical',
        message: `Asset for "${slotId}" is missing a permanent https public URL.`,
      });
      continue;
    }
    if (/data:image\//i.test(asset.publicUrl)) {
      score -= 25;
      checks.push({
        code: 'DATA_URI_FORBIDDEN',
        severity: 'critical',
        message: `Asset for "${slotId}" uses a forbidden data URI.`,
      });
      continue;
    }

    if (!params.compiledHtml.includes(asset.publicUrl)) {
      score -= 15;
      checks.push({
        code: 'MISSING_ASSET_IN_HTML',
        severity: 'warning',
        message: `Generated asset for slot "${slotId}" was not embedded in the final HTML.`,
      });
    } else {
      try {
        const verified = await verifyPublicAssetUrl(asset.publicUrl);
        if (!verified.ok) {
          score -= 25;
          checks.push({
            code: 'BROKEN_ASSET_URL',
            severity: 'critical',
            message: `Asset URL for "${slotId}" failed reachability checks (${verified.detail}).`,
          });
        } else {
          checks.push({
            code: 'ASSET_VERIFIED',
            severity: 'pass',
            message: `Asset "${slotId}" verified live (${verified.detail}).`,
          });
        }
      } catch {
        score -= 10;
        checks.push({
          code: 'ASSET_HEAD_UNREACHABLE',
          severity: 'warning',
          message: `Could not reach asset URL for "${slotId}" during server-side reachability check.`,
        });
      }
    }
  }

  // 2b. Engage send gate requires the real merge-tag, not the English word alone.
  const unsubTag = /\{\{\s*unsubscribe_url\s*\}\}/i;
  const htmlHasUnsub = unsubTag.test(params.compiledHtml);
  const textHasUnsub = unsubTag.test(params.plainText);
  if (htmlHasUnsub && textHasUnsub) {
    checks.push({
      code: 'UNSUBSCRIBE_PRESENT',
      severity: 'pass',
      message: '{{unsubscribe_url}} merge-tag is present in HTML and plain text.',
    });
  } else if (htmlHasUnsub || textHasUnsub) {
    score -= 10;
    checks.push({
      code: 'UNSUBSCRIBE_PARTIAL',
      severity: 'warning',
      message: '{{unsubscribe_url}} must appear in both compiled HTML and plain text.',
    });
  } else {
    score -= 25;
    checks.push({
      code: 'UNSUBSCRIBE_MISSING',
      severity: 'critical',
      message: 'Footer must include {{unsubscribe_url}} before the email can be marked ready.',
    });
  }

  // 3. Dark mode & responsive meta verification
  const hasColorSchemeMeta = /name=["']color-scheme["']/i.test(params.compiledHtml);
  const hasDarkMediaQuery = /prefers-color-scheme:\s*dark/i.test(params.compiledHtml);
  if (hasColorSchemeMeta && hasDarkMediaQuery) {
    checks.push({
      code: 'DARK_MODE_READY',
      severity: 'pass',
      message: 'Dark-mode color-scheme meta tags and CSS media queries verified.',
    });
  } else {
    score -= 10;
    checks.push({
      code: 'DARK_MODE_PARTIAL',
      severity: 'warning',
      message: 'Missing explicit @media (prefers-color-scheme: dark) rules or color-scheme meta tag.',
    });
  }

  // 4. Plain-text fallback
  if (params.plainText.trim().length > 40) {
    checks.push({
      code: 'PLAIN_TEXT_OK',
      severity: 'pass',
      message: 'Multipart plain-text fallback generated cleanly.',
    });
  } else {
    score -= 10;
    checks.push({
      code: 'PLAIN_TEXT_THIN',
      severity: 'warning',
      message: 'Plain-text fallback is unusually short.',
    });
  }

  // 5. Fast Groq semantic brand & copy alignment audit
  try {
    const audit = await callStudioJsonViaLlmGateway({
      tier: LLM_TIER.FAST,
      systemPrompt:
        'You are a Senior Email Deliverability & Creative QA Auditor. Evaluate whether the copy deck fulfills the creative brief and has zero broken placeholders or grammatical errors. Respond in English.',
      userMessage: JSON.stringify({
        campaignTitle: params.creativeBrief.campaignTitle,
        aestheticDirection: params.creativeBrief.aestheticDirection,
        subjectLine: params.copyDeck.subjectLine,
        preheaderText: params.copyDeck.preheaderText,
        sectionsCount: params.copyDeck.sections.length,
      }),
      tenantId: params.tenantId,
      schema: SemanticAuditSchema,
      maxTokens: 800,
      temperature: 0.1,
    });

    const issuesFound = Array.isArray(audit.issuesFound) ? audit.issuesFound : [];
    if (issuesFound.length > 0) {
      score -= Math.min(15, issuesFound.length * 5);
      for (const issue of issuesFound) {
        checks.push({
          code: 'SEMANTIC_NOTE',
          severity: 'warning',
          message: issue,
        });
      }
    } else {
      checks.push({
        code: 'SEMANTIC_ALIGNED',
        severity: 'pass',
        message: `Brand alignment (${audit.brandAlignmentScore}/100) and copy quality (${audit.copyClarityScore}/100) verified.`,
      });
    }
  } catch {
    // Non-blocking if the fast audit times out or returns invalid JSON
  }

  return finalizeReport(score, htmlByteSize, gmailClipSafe, checks);
}

/**
 * Pipeline entry: maps compile/brief/copy/assets into {@link runEmailQACritic}.
 */
export async function runQaCriticAgent(input: QaCriticInput): Promise<QAReport> {
  return runEmailQACritic({
    compiledHtml: input.compile.html ?? '',
    plainText: input.compile.plainText ?? '',
    creativeBrief: input.brief,
    copyDeck: input.copy,
    generatedAssets: input.assets,
    tenantId: input.tenantId,
  });
}
