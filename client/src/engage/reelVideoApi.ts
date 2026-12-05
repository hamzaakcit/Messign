import { fetchAPI } from '@/lib/apiCore';

export type ReelProfile = 'fast' | 'studio' | 'extended_15' | 'extended_30';
export type ReelStatus = 'submitting' | 'queued' | 'rendering' | 'ready' | 'failed' | 'unknown';
export type ReelResolution = '720p' | '1080p' | '4k';
export interface ReelJob { id: string; profile: ReelProfile; seconds: number; costCents: number; status: ReelStatus; errorCode: string | null }
export interface ReelQuote { id: ReelProfile; seconds: number; costCents: number }
export interface ReelOptions { configured: boolean; canConfigure: boolean; profiles: ReelQuote[] }

/** Fal I2V fields the generate endpoint accepts (aligned with submitFalReel). */
export interface ReelStartOptions {
  shots?: string[];
  /** Full Fal prompt — preferred over shots when the creator edits the scene text. */
  prompt?: string;
  withAudio?: boolean;
  negativePrompt?: string;
  resolution?: ReelResolution;
  seed?: number;
}

export const reelVideoPath = (id: string) => `/engage/reel-videos/${encodeURIComponent(id)}`;
export const reelPrice = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

export const reelVideoApi = {
  options(signal: AbortSignal) {
    return fetchAPI<ReelOptions>('/engage/reel-videos/options', { signal });
  },
  start(id: string, quote: ReelQuote, motion: string, requestKey: string, options: ReelStartOptions = {}) {
    return fetchAPI<{ job: ReelJob }>(reelVideoPath(id), {
      method: 'POST',
      body: JSON.stringify({
        profile: quote.id,
        motion,
        costCents: quote.costCents,
        requestKey,
        ...(options.prompt?.trim()
          ? { prompt: options.prompt.trim() }
          : options.shots
            ? { shots: options.shots }
            : {}),
        ...(options.withAudio === false ? { withAudio: false } : options.withAudio === true ? { withAudio: true } : {}),
        ...(options.negativePrompt?.trim() ? { negativePrompt: options.negativePrompt.trim() } : {}),
        ...(options.resolution ? { resolution: options.resolution } : {}),
        ...(options.seed != null ? { seed: options.seed } : {}),
      }),
    });
  },
};
