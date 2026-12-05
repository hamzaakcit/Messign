// ============================================================================
// Instagram Publisher Adapter
// ============================================================================
// The calendar publisher's entry to Instagram. Graph runs only when SEND_MODE is
// live, through the same resumable share the studio buttons use.
//
// File: server/src/services/marketing/publishing/adapters/instagramAdapter.ts
// ============================================================================

import type {
  AdapterPublishSuccess,
  CalendarRecordForPublish,
  ContentPayloadForPublish,
} from '../types.js';
import { isSendModeLive } from '../adapterUtils.js';
import { instagramCaptionFromBody } from '../instagramCaption.js';
import { shareToInstagram } from '../instagramShare.js';

export { instagramCaptionFromBody };

export interface InstagramAdapterInput {
  calendar: CalendarRecordForPublish;
  content: ContentPayloadForPublish & {
    image_url?: string | null;
    image_prompt?: string | null;
    visual_description?: string | null;
  };
}

// ---------------------------------------------------------------------------
// Main publish function
// ---------------------------------------------------------------------------

export async function publishInstagramPost(
  input: InstagramAdapterInput,
): Promise<AdapterPublishSuccess> {
  const imageUrl = input.content.image_url ?? null;

  if (!imageUrl?.trim()) {
    console.warn('[PUB] Skipping Instagram publish — no image_url (generate in cockpit or set image_url)');
    return { skipped: true, publishedUrl: undefined, externalPostId: undefined };
  }

  // Every network send goes through SEND_MODE.
  if (!isSendModeLive()) {
    const caption = instagramCaptionFromBody(stripHtml(input.content.body ?? input.content.body_html ?? ''));
    return publishMock({ caption, imageUrl, calendarId: input.calendar.id });
  }

  // The workspace's saved connection, the same states and duplicate protection as a manual publish.
  const result = await shareToInstagram({
    organizationId: input.calendar.workspace_id,
    contentId: input.calendar.content_id,
    waitMs: 60_000,
  });
  if (result.state === 'published') {
    return { publishedUrl: result.permalink ?? undefined, externalPostId: result.mediaId };
  }
  if (result.state === 'processing') return { skipped: true, publishedUrl: undefined, externalPostId: undefined };
  throw new Error(result.state === 'needs_confirmation' ? result.message : 'Instagram publishing is not live.');
}

// ---------------------------------------------------------------------------
// Mock publisher (dev/staging)
// ---------------------------------------------------------------------------

function publishMock(args: {
  caption: string;
  imageUrl: string;
  calendarId: string;
}): AdapterPublishSuccess {
  const mockId = `ig_mock_${args.calendarId.replace(/-/g, '').slice(0, 12)}`;
  const permalink = `https://www.instagram.com/p/${mockId}/`;

  console.log('[instagramAdapter] MOCK publish', {
    calendarId: args.calendarId,
    captionPreview: args.caption.slice(0, 200),
    imageUrl: args.imageUrl,
    permalink,
  });

  return {
    publishedUrl: permalink,
    externalPostId: mockId,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/g, '').trim();
}

export default { publishInstagramPost };
