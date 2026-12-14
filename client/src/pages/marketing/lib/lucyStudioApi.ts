import { marketingRequest } from '@/lib/marketingApi/helpers';
import type { ContentItem } from '@/lib/marketingApi';
import type { ReelProfile } from '@/engage/reelVideoApi';
import type { ContentTenantKey } from './contentTenant';

export type LucyChannel = 'instagram' | 'reel' | 'email';

export type LucyChoiceQuestion = { type: 'single' | 'multiple'; language: 'tr' | 'en'; options: string[] };
export type LucyQuestion = LucyChoiceQuestion | { type: 'text'; language: 'tr' | 'en' };

export type LucyStudioMessage =
  | { role: 'user'; text: string; selected?: number[] }
  | { role: 'assistant'; text: string; interaction?: LucyQuestion };

export interface LucyStudioBrief {
  channel: LucyChannel;
  title: string;
  goal: string;
  audience: string;
  tone: string;
  creative: string;
  language: 'tr' | 'en';
  format?: 'feed' | 'story';
  product?: string;
  shots?: string[];
  reelProfile?: ReelProfile;
  tagline?: string;
  withAudio?: boolean;
}

export type LucyStudioReply =
  | { kind: 'question'; message: string; interaction?: LucyQuestion }
  | { kind: 'brief'; message: string; brief: LucyStudioBrief };

export interface LucyStudioDraft {
  offer: ContentItem;
  draft: ContentItem;
}

export const lucyStudioApi = {
  turn(userId: string, input: { shop: ContentTenantKey; channel?: LucyChannel; messages: LucyStudioMessage[] }, signal: AbortSignal) {
    return marketingRequest<LucyStudioReply>('/lucy-studio/turn', {
      method: 'POST', body: JSON.stringify(input), signal,
    }, userId);
  },
  draft(userId: string, input: { shop: ContentTenantKey; requestId: string; brief: LucyStudioBrief }) {
    // Email drafts may need a generation + repair pass through the creative model.
    return marketingRequest<LucyStudioDraft>('/lucy-studio/draft', {
      method: 'POST', body: JSON.stringify(input),
    }, userId, 180_000);
  },
};
