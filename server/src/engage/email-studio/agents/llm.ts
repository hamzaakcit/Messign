/**
 * Shared LLM helpers for Email Studio agents — always via services/ai/gateway (ADR-002 allowlist).
 */
import { z } from 'zod';
import {
  callModelSafe,
  generateResponse,
  LLM_TIER,
  type ModelTier,
} from '../../../services/ai/gateway.js';

/**
 * Extracts the first JSON object or array from an LLM response (strips fences).
 */
export function extractJsonPayload(raw: string): unknown {
  const cleaned = raw
    .replace(/^```(?:json|tsx|typescript|javascript)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .trim();
  const objectStart = cleaned.indexOf('{');
  const arrayStart = cleaned.indexOf('[');
  let start = -1;
  if (objectStart >= 0 && (arrayStart < 0 || objectStart < arrayStart)) start = objectStart;
  else if (arrayStart >= 0) start = arrayStart;
  if (start < 0) throw new Error('Model response did not include JSON.');
  const opener = cleaned[start];
  const closer = opener === '[' ? ']' : '}';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i]!;
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === opener) depth += 1;
    if (ch === closer) {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(cleaned.slice(start, i + 1)) as unknown;
      }
    }
  }
  throw new Error('Model response JSON was incomplete.');
}

/**
 * Calls the LiteLLM / direct gateway for tiers including frontier and balanced.
 */
export async function callStudioModel(options: {
  tier: ModelTier;
  systemPrompt: string;
  userMessage: string;
  tenantId: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const response = await callModelSafe({
    tier: options.tier,
    tenantId: options.tenantId,
    maxTokens: options.maxTokens ?? 4096,
    temperature: options.temperature ?? 0.35,
    messages: [
      { role: 'system', content: options.systemPrompt },
      { role: 'user', content: options.userMessage },
    ],
  });
  const content = response.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error(`Email Studio model (${options.tier}) returned an empty response.`);
  }
  return content.trim();
}

/**
 * Complex / fast JSON turns via gateway-exported llmGateway (Anthropic / Groq with jsonMode).
 */
export async function callStudioJsonViaLlmGateway<T>(options: {
  tier: typeof LLM_TIER.COMPLEX | typeof LLM_TIER.FAST;
  systemPrompt: string;
  userMessage: string;
  tenantId: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  maxTokens?: number;
  temperature?: number;
}): Promise<T> {
  const result = await generateResponse({
    tier: options.tier,
    systemPrompt: `${options.systemPrompt}\n\nRespond with a single valid JSON object only. No markdown fences.`,
    userMessage: options.userMessage,
    tenantId: options.tenantId,
    jsonMode: true,
    maxTokens: options.maxTokens ?? 4096,
    temperature: options.temperature ?? 0.35,
  });
  return options.schema.parse(extractJsonPayload(result.content));
}

/**
 * JSON call for frontier / balanced / complex via gateway.ts.
 */
export async function callStudioJson<T>(options: {
  tier: ModelTier;
  systemPrompt: string;
  userMessage: string;
  tenantId: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  maxTokens?: number;
  temperature?: number;
}): Promise<T> {
  const raw = await callStudioModel({
    ...options,
    systemPrompt: `${options.systemPrompt}\n\nRespond with a single valid JSON object only. No markdown fences.`,
  });
  return options.schema.parse(extractJsonPayload(raw));
}

export function formatManualContext(context: {
  brandName?: string;
  logoUrl?: string;
  primaryColor?: string;
  productDetails?: string;
  offerDetails?: string;
  targetAudience?: string;
} | undefined): string {
  if (!context) return 'No additional brand kit was provided.';
  const lines: string[] = [];
  if (context.brandName) lines.push(`Brand name: ${context.brandName}`);
  if (context.logoUrl) lines.push(`Logo URL (reference only — do not invent assets): ${context.logoUrl}`);
  if (context.primaryColor) lines.push(`Primary brand color: ${context.primaryColor}`);
  if (context.productDetails) lines.push(`Product details:\n${context.productDetails}`);
  if (context.offerDetails) lines.push(`Offer details:\n${context.offerDetails}`);
  if (context.targetAudience) lines.push(`Target audience: ${context.targetAudience}`);
  return lines.length > 0 ? lines.join('\n') : 'No additional brand kit was provided.';
}

export { LLM_TIER };
