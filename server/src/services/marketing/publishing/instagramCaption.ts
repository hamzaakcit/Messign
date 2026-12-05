import { parseReelPackage } from '../workflows/reelStoryboard.js';

export const INSTAGRAM_CAPTION_MAX = 2200;
export const INSTAGRAM_HASHTAG_MAX = 30;

/**
 * The draft body holds the whole strategist output: a "[DRAFT — Pending Review]" line, the caption, and internal
 * sections (A/B hook notes, review notes, checks). Only the caption (with its hashtags) may go public.
 * Throws if internal markers are still present after cutting, so an internal note can never be posted.
 */
export function instagramCaptionFromBody(raw: string): string {
  let text = raw.replace(/\[DRAFT\s*[—-]\s*Pending Review\]\s*This has not been published\.?/gi, '');
  text = text.replace(/\*\*Caption\*\*/i, '');
  const internal = text.search(/\*\*\s*(A\/B|Notes for review|Checks|Scheduling|Product truth)/i);
  if (internal >= 0) text = text.slice(0, internal);
  text = text.replace(/\*\*/g, '').trim();
  if (/\[DRAFT|Notes for review|Pending Review|A\/B hook/i.test(text)) {
    throw new Error('Caption still contains internal draft notes; not publishing.');
  }
  if (!text) throw new Error('Caption is empty; not publishing.');
  return text;
}

/**
 * What goes under the post. A Reel draft body is a storyboard package: only its caption line is public.
 * Instagram's limits are reported to the writer instead of cutting their words.
 */
export function instagramCaption(body: string | null | undefined): string {
  const raw = (body ?? '').trim();
  const reel = parseReelPackage(raw);
  const source = reel
    ? reel.caption
    : raw.replace(/\[(IMAGE_PROMPT|STORYBOARD)\][\s\S]*?(\[\/\1\]|$)/gi, '');
  const caption = instagramCaptionFromBody(source.replace(/<\/?[a-z][^>]*>/gi, '').trim());
  if (caption.length > INSTAGRAM_CAPTION_MAX) {
    throw new Error(`The caption is ${caption.length} characters; Instagram allows ${INSTAGRAM_CAPTION_MAX}. Shorten it and publish again.`);
  }
  const hashtags = caption.match(/(^|\s)#[\p{L}\p{N}_]+/gu)?.length ?? 0;
  if (hashtags > INSTAGRAM_HASHTAG_MAX) {
    throw new Error(`The caption has ${hashtags} hashtags; Instagram allows ${INSTAGRAM_HASHTAG_MAX}. Remove some and publish again.`);
  }
  return caption;
}
