import { fetchAPI } from '@/lib/apiCore';

export type ReelProfile = 'fast' | 'studio' | 'extended_15' | 'extended_30';
export type ReelStatus = 'submitting' | 'queued' | 'rendering' | 'ready' | 'failed' | 'unknown';
export interface ReelJob { id: string; profile: ReelProfile; seconds: number; costCents: number; status: ReelStatus; errorCode: string | null }
export interface ReelQuote { id: ReelProfile; seconds: number; costCents: number }
export interface ReelOptions { configured: boolean; canConfigure: boolean; profiles: ReelQuote[] }

export const reelVideoPath = (id: string) => `/engage/reel-videos/${encodeURIComponent(id)}`;
export const reelPrice = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

export const reelVideoApi = {
  options(signal: AbortSignal) {
    return fetchAPI<ReelOptions>('/engage/reel-videos/options', { signal });
  },
  start(id: string, quote: ReelQuote, motion: string, requestKey: string, shots?: string[]) {
    return fetchAPI<{ job: ReelJob }>(reelVideoPath(id), {
      method: 'POST', body: JSON.stringify({ profile: quote.id, costCents: quote.costCents, motion, requestKey, shots }),
    });
  },
};
