/**
 * Publishing one Instagram draft: photo, story, carousel or Reel.
 *
 * Meta works in two steps (create a container, publish it once it is processed) and a Reel can take minutes, so this
 * is resumable: every call does as much as it can and answers `processing` when Meta is not done. The container id is
 * saved on the draft. Because a container can be published only once and its status is read before anything else,
 * pressing Publish again after a timeout never posts twice.
 */

import { createHash } from 'node:crypto';
import {
  addInstagramStateTag,
  getInstagramShareSource,
  markInstagramPublished,
  removeInstagramStateTags,
  type InstagramShareSource,
} from '../../../dal/marketing/content.js';
import { accessReelVideo } from '../../../engage/reels/jobs.js';
import { prepareInstagramReelCover } from '../../../engage/reels/storage.js';
import { validateInstagramImageUrlStruct, verifyInstagramImageUrlReachable } from './adapters/instagramImageUrl.js';
import { instagramCaption } from './instagramCaption.js';
import { getInstagramCredentials } from './instagramConnection.js';
import {
  createInstagramContainer,
  getContainerStatus,
  getInstagramPermalink,
  InstagramGraphError,
  publishInstagramContainer,
} from './instagramGraph.js';
import { ensurePublicInstagramImageUrl } from './instagramPublicImage.js';
import { instagramPublishMode } from './instagramPublishMode.js';

const CONTAINER = 'ig-container:';
const CLAIM = 'ig-claim:';
/** Written by the earlier Reel share. It cannot say whether the post went out, so a person has to. */
const LEGACY_PENDING = 'ig-reel-publish-pending';
const STATE = [CONTAINER, CLAIM, LEGACY_PENDING];
const CLAIM_STALE_MS = 2 * 60_000;
const POLL_MS = 3_000;

export type InstagramKind = 'photo' | 'story' | 'carousel' | 'reel';

export type InstagramShareResult =
  | { state: 'published'; mediaId: string; permalink: string | null }
  | { state: 'processing' }
  | { state: 'mock' }
  | { state: 'needs_confirmation'; message: string };

export class InstagramShareError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 502, readonly kind: string = 'other') {
    super(message);
    this.name = 'InstagramShareError';
  }
}

export interface InstagramShareInput {
  organizationId: string;
  contentId: string;
  /** The finished video, for a Reel. */
  jobId?: string;
  /** The person checked Instagram and the earlier share did not appear. */
  confirmNotPosted?: boolean;
  /** How long this call may wait for Meta before answering `processing`. */
  waitMs?: number;
}

function carouselUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((slide) => (slide as { image_url?: unknown } | null)?.image_url)
    .filter((url): url is string => typeof url === 'string' && Boolean(url.trim()))
    .slice(0, 10);
}

export function instagramKind(source: Pick<InstagramShareSource, 'tags' | 'carousel_images'>): InstagramKind {
  if (source.tags.includes('ig_format:reel')) return 'reel';
  if (source.tags.includes('ig_format:story')) return 'story';
  return carouselUrls(source.carousel_images).length > 1 ? 'carousel' : 'photo';
}

async function publicImage(url: string): Promise<string> {
  const hosted = await ensurePublicInstagramImageUrl(url);
  const struct = validateInstagramImageUrlStruct(hosted);
  if (!struct.ok) throw new InstagramShareError(struct.reason, 400, 'media');
  const reachable = await verifyInstagramImageUrlReachable(hosted);
  if (!reachable.ok) throw new InstagramShareError(reachable.reason, 400, 'media');
  return hosted;
}

interface SharePlan {
  fingerprint: string;
  /** Builds the container. Runs only when there is no usable container yet. */
  create: (accountId: string, token: string) => Promise<string>;
}

function plan(input: InstagramShareInput, source: InstagramShareSource): SharePlan {
  const kind = instagramKind(source);
  const image = source.image_url?.trim() ?? '';
  const images = kind === 'carousel' ? carouselUrls(source.carousel_images) : [image];
  if (kind === 'reel' && !input.jobId) throw new InstagramShareError('Select a finished Reel video.', 400);
  if (!images[0]) throw new InstagramShareError(kind === 'reel' ? 'Create a Reel cover first.' : 'Add an image before publishing.', 400);

  let caption = '';
  if (kind !== 'story') {
    try {
      caption = instagramCaption(source.body);
    } catch (error) {
      throw new InstagramShareError(error instanceof Error ? error.message : 'The caption cannot be published.', 400, 'caption');
    }
  }
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([kind, input.jobId ?? '', images, caption]))
    .digest('hex')
    .slice(0, 16);

  const create: SharePlan['create'] = async (accountId, token) => {
    if (kind === 'reel') {
      const { previewUrl } = await accessReelVideo(input.organizationId, source.id, input.jobId!, 3600);
      const cover = await prepareInstagramReelCover(input.organizationId, source.id, image);
      return createInstagramContainer(accountId, token, {
        media_type: 'REELS', video_url: previewUrl, cover_url: cover, caption, share_to_feed: 'true',
      });
    }
    if (kind === 'story') {
      return createInstagramContainer(accountId, token, { media_type: 'STORIES', image_url: await publicImage(image) });
    }
    if (kind === 'carousel') {
      const children: string[] = [];
      for (const url of images) {
        children.push(await createInstagramContainer(accountId, token, {
          image_url: await publicImage(url), is_carousel_item: 'true',
        }));
      }
      for (const child of children) await waitUntilProcessed(child, token, 30_000);
      return createInstagramContainer(accountId, token, { media_type: 'CAROUSEL', children: children.join(','), caption });
    }
    return createInstagramContainer(accountId, token, { image_url: await publicImage(image), caption });
  };
  return { fingerprint, create };
}

async function waitUntilProcessed(containerId: string, token: string, maxMs: number) {
  const started = Date.now();
  for (;;) {
    const status = await getContainerStatus(containerId, token);
    if (status.code !== 'IN_PROGRESS' || Date.now() - started >= maxMs) return status;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

function failedProcessing(detail: string): InstagramShareError {
  return new InstagramShareError(
    `Instagram could not process the media${detail ? `: ${detail}` : ''}. Check the file and publish again.`,
    502,
    'media',
  );
}

export async function shareToInstagram(input: InstagramShareInput): Promise<InstagramShareResult> {
  const { organizationId: org, contentId, waitMs = 20_000 } = input;
  let source = await getInstagramShareSource(org, contentId);
  if (!source) throw new InstagramShareError('Content not found.', 404);
  if ((source.channel ?? '').toLowerCase() !== 'instagram') throw new InstagramShareError('Only Instagram drafts can be published here.', 400);
  if (source.instagram_media_id) return { state: 'published', mediaId: source.instagram_media_id, permalink: null };
  if (source.status === 'published' || source.status === 'archived') {
    throw new InstagramShareError(`This draft is already ${source.status}. Duplicate it to publish again.`, 409);
  }
  if (instagramPublishMode() !== 'live') return { state: 'mock' };

  if (source.tags.includes(LEGACY_PENDING)) {
    if (!input.confirmNotPosted) {
      return {
        state: 'needs_confirmation',
        message: 'An earlier share was started and its result is unknown. Check the Instagram profile. If the post is not there, publish again.',
      };
    }
    await removeInstagramStateTags(org, contentId, [LEGACY_PENDING]);
  }

  const saved = await getInstagramCredentials(org);
  // Reels go only to the workspace's own connection. Images keep the platform fallback they already had.
  const fallback = instagramKind(source) === 'reel' ? null : process.env;
  const token = saved?.token || fallback?.META_GRAPH_ACCESS_TOKEN?.trim() || '';
  const accountId = saved?.accountId || fallback?.INSTAGRAM_BUSINESS_ACCOUNT_ID?.trim() || '';
  if (!token || !accountId) {
    throw new InstagramShareError('Connect this workspace’s Instagram account before publishing.', 409, 'reconnect');
  }

  // While another call is publishing, nothing here may discard its container: that is how a post gets doubled.
  if (source.tags.some((tag) => tag.startsWith(CLAIM) && Date.now() - Number(tag.slice(CLAIM.length)) <= CLAIM_STALE_MS)) {
    return { state: 'processing' };
  }

  const share = plan(input, source);
  const deadline = Date.now() + waitMs;
  let containerTag = source.tags.find((tag) => tag.startsWith(CONTAINER));
  let containerId = '';

  if (containerTag) {
    const [fingerprint = '', id = ''] = containerTag.slice(CONTAINER.length).split(':');
    let status: Awaited<ReturnType<typeof getContainerStatus>>;
    try {
      status = await getContainerStatus(id, token);
    } catch (error) {
      // A container Meta no longer knows is as good as expired. Anything else is reported unchanged.
      if (!(error instanceof InstagramGraphError) || error.kind !== 'media') throw error;
      status = { code: 'EXPIRED', detail: '' };
    }
    if (status.code === 'PUBLISHED') {
      // An earlier call reached Meta but its answer was lost. Record it; do not post again.
      const mediaId = `container:${id}`;
      await markInstagramPublished(org, contentId, mediaId, STATE);
      return { state: 'published', mediaId, permalink: null };
    }
    if (fingerprint === share.fingerprint && status.code === 'ERROR') {
      await removeInstagramStateTags(org, contentId, [CONTAINER, CLAIM]);
      throw failedProcessing(status.detail);
    }
    if (fingerprint === share.fingerprint && status.code !== 'EXPIRED') {
      containerId = id;
    } else {
      await removeInstagramStateTags(org, contentId, [CONTAINER, CLAIM]);
      containerTag = undefined;
    }
  }

  if (!containerId) {
    containerId = await share.create(accountId, token);
    if (!await addInstagramStateTag(org, contentId, CONTAINER, `${share.fingerprint}:${containerId}`)) {
      return { state: 'processing' };
    }
  }

  const status = await waitUntilProcessed(containerId, token, Math.max(0, deadline - Date.now()));
  if (status.code === 'ERROR') {
    await removeInstagramStateTags(org, contentId, [CONTAINER, CLAIM]);
    throw failedProcessing(status.detail);
  }
  if (status.code !== 'FINISHED') return { state: 'processing' };

  // One publisher at a time. A claim left by a crashed call goes stale.
  source = await getInstagramShareSource(org, contentId);
  if (!source) throw new InstagramShareError('Content not found.', 404);
  if (source.instagram_media_id) return { state: 'published', mediaId: source.instagram_media_id, permalink: null };
  const claim = source.tags.find((tag) => tag.startsWith(CLAIM));
  if (claim && Date.now() - Number(claim.slice(CLAIM.length)) > CLAIM_STALE_MS) {
    await removeInstagramStateTags(org, contentId, [CLAIM]);
  }
  if (!await addInstagramStateTag(org, contentId, CLAIM, String(Date.now()))) return { state: 'processing' };

  let mediaId: string;
  try {
    mediaId = await publishInstagramContainer(accountId, token, containerId);
  } catch (error) {
    await removeInstagramStateTags(org, contentId, [CLAIM]);
    if (error instanceof InstagramGraphError && error.kind === 'not_ready') return { state: 'processing' };
    if (error instanceof InstagramGraphError && error.kind === 'unconfirmed') {
      throw new InstagramShareError(
        'Instagram did not confirm the post. Press Publish again: Messign checks first and will not post it twice.',
        502,
        'unconfirmed',
      );
    }
    throw error;
  }
  await markInstagramPublished(org, contentId, mediaId, STATE);
  return { state: 'published', mediaId, permalink: await getInstagramPermalink(mediaId, token) };
}
