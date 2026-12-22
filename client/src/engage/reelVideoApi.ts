import { fetchAPI } from '@/lib/apiCore';

export type ReelProfile = 'fast' | 'studio' | 'extended_15' | 'extended_30';
export type ReelStatus = 'submitting' | 'queued' | 'rendering' | 'ready' | 'failed' | 'unknown';
export type ReelResolution = '720p' | '1080p';
export interface ReelJob { id: string; profile: ReelProfile; seconds: number; costCents: number; status: ReelStatus; errorCode: string | null }
export interface ReelQuote { id: ReelProfile; seconds: number; costCents: number; audioCostCents?: number }
/** What the server will reserve: Veo with a soundtrack costs more than a silent render; Kling is always silent. */
export const reelCost = (quote: ReelQuote, withAudio: boolean) => (withAudio ? quote.audioCostCents ?? quote.costCents : quote.costCents);
export const reelHasAudio = (profile: ReelProfile) => profile === 'fast' || profile === 'studio';
export interface ReelOptions { configured: boolean; canConfigure: boolean; profiles: ReelQuote[] }
export interface SavedReel extends ReelJob { contentId: string; coverUrl: string | null; createdAt: string }
export interface ReelAccess { previewUrl: string; downloadUrl: string }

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
  library(before: string | null, signal: AbortSignal) {
    return fetchAPI<{ items: SavedReel[]; nextCursor: string | null }>(
      `/engage/reel-videos/library${before ? `?before=${encodeURIComponent(before)}` : ''}`, { signal },
    );
  },
  access(contentId: string, jobId: string, signal?: AbortSignal) {
    return fetchAPI<ReelAccess>(`${reelVideoPath(contentId)}/${encodeURIComponent(jobId)}/access`, { signal });
  },
  options(signal: AbortSignal) {
    return fetchAPI<ReelOptions>('/engage/reel-videos/options', { signal });
  },
  start(id: string, quote: ReelQuote, motion: string, requestKey: string, options: ReelStartOptions = {}) {
    return fetchAPI<{ job: ReelJob }>(reelVideoPath(id), {
      method: 'POST',
      body: JSON.stringify({
        profile: quote.id,
        motion,
        costCents: reelCost(quote, reelHasAudio(quote.id) && options.withAudio !== false),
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
