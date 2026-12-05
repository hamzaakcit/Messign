/**
 * The model behind Lucy's chat turns. gpt-6-luna won the 2026-12-05 comparison on sample Turkish and English briefs
 * (77/80 checks against 32/80 for the fast tier, at a lower cost per call). If it is unavailable the turn falls back to
 * the fast tier, so chat keeps working. `LUCY_CHAT_MODEL=off` uses the fast tier only; no deploy is needed.
 */
import { generateResponse, LLM_TIER } from '../ai/llmGateway.js';
import type { LLMCallFunction } from './channelGenerators/types.js';

export const DEFAULT_LUCY_CHAT_MODEL = 'gpt-6-luna';

export function buildLucyChatCall(tenantId: string): LLMCallFunction {
  return async ({ systemPrompt, userMessage, maxTokens }) => {
    const model = process.env.LUCY_CHAT_MODEL?.trim() || DEFAULT_LUCY_CHAT_MODEL;
    const result = await generateResponse({
      tier: LLM_TIER.FAST,
      systemPrompt,
      userMessage,
      maxTokens,
      tenantId,
      jsonMode: true,
      ...(model === 'off' ? {} : { preferred: { model, reasoningEffort: 'low' as const } }),
    });
    return result.content;
  };
}
