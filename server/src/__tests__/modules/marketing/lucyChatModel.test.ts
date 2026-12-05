/**
 * Which model answers a Lucy chat turn, and what happens when it cannot. The SDK is faked: no network, no database.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  requests: [] as Array<{ baseURL?: string; body: Record<string, unknown> }>,
  openaiFails: false,
}));

vi.mock('openai', () => ({
  default: class {
    chat: unknown;

    constructor(options: { baseURL?: string }) {
      this.chat = {
        completions: {
          create: async (body: Record<string, unknown>) => {
            sdk.requests.push({ baseURL: options.baseURL, body });
            if (!options.baseURL && sdk.openaiFails) throw Object.assign(new Error('unavailable'), { status: 503 });
            return {
              choices: [{ message: { content: options.baseURL ? '{"from":"tier"}' : '{"from":"preferred"}' } }],
              usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
            };
          },
        },
      };
    }
  },
}));

import { buildLucyChatCall } from '../../../services/marketing/lucyChatModel.js';

const turn = () => buildLucyChatCall('org-1')({ model: 'fast', systemPrompt: 'Return JSON.', userMessage: 'hi', maxTokens: 500 });

describe('Lucy chat model', () => {
  beforeEach(() => {
    sdk.requests.length = 0;
    sdk.openaiFails = false;
    vi.stubEnv('OPENAI_API_KEY', 'test-only');
    vi.stubEnv('GROQ_API_KEY', 'test-only');
    vi.stubEnv('LUCY_CHAT_MODEL', '');
    vi.stubEnv('LITELLM_URL', '');
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('asks gpt-6-luna at low effort, in JSON mode and without temperature', async () => {
    await expect(turn()).resolves.toBe('{"from":"preferred"}');
    expect(sdk.requests).toHaveLength(1);
    expect(sdk.requests[0]!.body).toMatchObject({
      model: 'gpt-6-luna', reasoning_effort: 'low', max_completion_tokens: 500, response_format: { type: 'json_object' },
    });
    expect(sdk.requests[0]!.body).not.toHaveProperty('temperature');
  });

  it('falls back to the fast tier when the preferred model fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    sdk.openaiFails = true;
    await expect(turn()).resolves.toBe('{"from":"tier"}');
    expect(sdk.requests.map((request) => Boolean(request.baseURL))).toEqual([false, true]);
  });

  it('uses the fast tier only when switched off or without a key', async () => {
    vi.stubEnv('LUCY_CHAT_MODEL', 'off');
    await expect(turn()).resolves.toBe('{"from":"tier"}');
    vi.stubEnv('LUCY_CHAT_MODEL', '');
    vi.stubEnv('OPENAI_API_KEY', '');
    await expect(turn()).resolves.toBe('{"from":"tier"}');
    expect(sdk.requests.every((request) => request.baseURL)).toBe(true);
  });
});
