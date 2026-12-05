/**
 * The resumable Instagram share: photo, story, carousel and Reel against a fake Graph and an in-memory draft.
 * No database, no network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const draft = vi.hoisted(() => ({
  row: null as null | Record<string, unknown> & { tags: string[]; instagram_media_id: string | null; status: string },
}));

vi.mock('../../../dal/marketing/content.js', () => ({
  getInstagramShareSource: async () => (draft.row ? { ...draft.row, tags: [...draft.row.tags] } : null),
  addInstagramStateTag: async (_org: string, _id: string, prefix: string, value: string) => {
    if (draft.row!.tags.some((tag) => tag.startsWith(prefix))) return false;
    draft.row!.tags.push(prefix + value);
    return true;
  },
  removeInstagramStateTags: async (_org: string, _id: string, prefixes: string[]) => {
    draft.row!.tags = draft.row!.tags.filter((tag) => !prefixes.some((prefix) => tag.startsWith(prefix)));
  },
  markInstagramPublished: async (_org: string, _id: string, mediaId: string, prefixes: string[]) => {
    draft.row!.instagram_media_id = mediaId;
    draft.row!.status = 'published';
    draft.row!.tags = draft.row!.tags.filter((tag) => !prefixes.some((prefix) => tag.startsWith(prefix)));
  },
}));
vi.mock('../../../services/marketing/publishing/instagramConnection.js', () => ({
  getInstagramCredentials: async () => ({ token: 'org-token', accountId: '17840000000000000', username: 'shop' }),
}));
vi.mock('../../../services/marketing/publishing/adapters/instagramImageUrl.js', () => ({
  validateInstagramImageUrlStruct: () => ({ ok: true }),
  verifyInstagramImageUrlReachable: async () => ({ ok: true }),
}));
vi.mock('../../../engage/reels/jobs.js', () => ({
  accessReelVideo: async () => ({ previewUrl: 'https://store.example/video.mp4', downloadUrl: '' }),
}));
vi.mock('../../../engage/reels/storage.js', () => ({
  prepareInstagramReelCover: async () => 'https://store.example/cover.jpg',
}));

import { shareToInstagram } from '../../../services/marketing/publishing/instagramShare.js';

const input = { organizationId: 'org-1', contentId: 'content-1', waitMs: 0 };
const JOB = '11111111-1111-4111-8111-111111111111';

interface Graph {
  /** Status answers, in order; the last one repeats. */
  statuses?: string[];
  publish?: () => Response | Promise<Response>;
}

function graph({ statuses = ['FINISHED'], publish }: Graph = {}) {
  let containers = 0;
  let reads = 0;
  const calls: Array<{ path: string; params: Record<string, string> }> = [];
  vi.stubGlobal('fetch', vi.fn(async (target: string, init?: RequestInit) => {
    const url = new URL(target);
    const params = init?.body ? Object.fromEntries(init.body as URLSearchParams) : {};
    calls.push({ path: url.pathname, params });
    if (url.pathname.endsWith('/media_publish')) return publish ? publish() : Response.json({ id: '9001' });
    if (url.pathname.endsWith('/media')) return Response.json({ id: `c${++containers}` });
    if (url.searchParams.get('fields') === 'status_code,status') {
      const status = statuses[Math.min(reads++, statuses.length - 1)]!;
      return Response.json({ status_code: status, status: status === 'ERROR' ? 'Error: 2207026 unsupported format' : '' });
    }
    return Response.json({ permalink: 'https://www.instagram.com/p/abc/' });
  }));
  return {
    created: () => calls.filter((call) => call.path.endsWith('/media')),
    published: () => calls.filter((call) => call.path.endsWith('/media_publish')),
  };
}

function seed(overrides: Record<string, unknown> = {}) {
  draft.row = {
    id: 'content-1', channel: 'instagram', status: 'draft', body: 'Fresh tulips today. #flowers',
    image_url: 'https://store.example/photo.jpg', carousel_images: null, tags: [], instagram_media_id: null,
    ...overrides,
  };
}

describe('shareToInstagram', () => {
  beforeEach(() => { vi.stubEnv('SEND_MODE', 'live'); seed(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('calls nothing and changes nothing unless SEND_MODE is live', async () => {
    vi.stubEnv('SEND_MODE', 'off');
    const api = graph();
    await expect(shareToInstagram(input)).resolves.toEqual({ state: 'mock' });
    expect(api.created()).toHaveLength(0);
    expect(draft.row!.status).toBe('draft');
  });

  it('publishes a photo once, records it, and answers the same on a second press', async () => {
    const api = graph();
    await expect(shareToInstagram(input)).resolves.toEqual({
      state: 'published', mediaId: '9001', permalink: 'https://www.instagram.com/p/abc/',
    });
    expect(api.created()[0]!.params).toEqual({ image_url: 'https://store.example/photo.jpg', caption: 'Fresh tulips today. #flowers' });
    expect(draft.row).toMatchObject({ status: 'published', instagram_media_id: '9001', tags: [] });
    await expect(shareToInstagram(input)).resolves.toMatchObject({ state: 'published', mediaId: '9001' });
    expect(api.published()).toHaveLength(1);
  });

  it('sends a 9:16 story as STORIES without a caption', async () => {
    seed({ tags: ['ig_format:story'] });
    const api = graph();
    await shareToInstagram(input);
    expect(api.created()[0]!.params).toEqual({ media_type: 'STORIES', image_url: 'https://store.example/photo.jpg' });
  });

  it('publishes every carousel slide, not only the first', async () => {
    seed({ carousel_images: [{ image_url: 'https://store.example/1.jpg' }, { image_url: 'https://store.example/2.jpg' }] });
    const api = graph();
    await shareToInstagram(input);
    expect(api.created().map((call) => call.params)).toEqual([
      { image_url: 'https://store.example/1.jpg', is_carousel_item: 'true' },
      { image_url: 'https://store.example/2.jpg', is_carousel_item: 'true' },
      { media_type: 'CAROUSEL', children: 'c1,c2', caption: 'Fresh tulips today. #flowers' },
    ]);
  });

  it('resumes a Reel that is still processing with the same container', async () => {
    seed({
      tags: ['ig_format:reel'],
      body: '[IMAGE_PROMPT]\ncover\n[/IMAGE_PROMPT]\n[STORYBOARD]\nhook: h\nshot: a\nshot: b\nshot: c\ncaption: Only this is public\naudio: none\n[/STORYBOARD]',
    });
    const api = graph({ statuses: ['IN_PROGRESS', 'FINISHED'] });
    await expect(shareToInstagram({ ...input, jobId: JOB })).resolves.toEqual({ state: 'processing' });
    await expect(shareToInstagram({ ...input, jobId: JOB })).resolves.toMatchObject({ state: 'published' });
    expect(api.created()).toHaveLength(1);
    expect(api.created()[0]!.params).toMatchObject({
      media_type: 'REELS', video_url: 'https://store.example/video.mp4', cover_url: 'https://store.example/cover.jpg',
      caption: 'Only this is public',
    });
  });

  it('does not post twice when the publish answer is lost', async () => {
    const lost = graph({ publish: () => { throw new Error('socket hang up'); } });
    await expect(shareToInstagram(input)).rejects.toThrow('will not post it twice');
    expect(draft.row!.tags).toEqual([expect.stringMatching(/^ig-container:[0-9a-f]{16}:c1$/)]);
    expect(lost.published()).toHaveLength(1);

    const api = graph({ statuses: ['PUBLISHED'] });
    await expect(shareToInstagram(input)).resolves.toMatchObject({ state: 'published', mediaId: 'container:c1' });
    expect(api.created()).toHaveLength(0);
    expect(api.published()).toHaveLength(0);
  });

  it('waits while another call is publishing, even if the draft changed', async () => {
    seed({ tags: ['ig-container:0000000000000000:c9', `ig-claim:${Date.now()}`] });
    const api = graph();
    await expect(shareToInstagram(input)).resolves.toEqual({ state: 'processing' });
    expect(api.created()).toHaveLength(0);
    expect(draft.row!.tags).toHaveLength(2);
  });

  it('says why Instagram could not process the media and lets the next press start over', async () => {
    graph({ statuses: ['ERROR'] });
    await expect(shareToInstagram(input)).rejects.toThrow('2207026');
    expect(draft.row!.tags).toEqual([]);
  });

  it('explains an expired token without echoing it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(
      { error: { code: 190, message: 'Error validating access token org-token' } }, { status: 400 },
    )));
    await expect(shareToInstagram(input)).rejects.toMatchObject({ kind: 'reconnect', message: expect.not.stringContaining('org-token') });
  });

  it('asks before retrying a share the earlier flow left unresolved', async () => {
    seed({ tags: ['ig-reel-publish-pending'] });
    const api = graph();
    await expect(shareToInstagram(input)).resolves.toMatchObject({ state: 'needs_confirmation' });
    expect(api.created()).toHaveLength(0);
    await expect(shareToInstagram({ ...input, confirmNotPosted: true })).resolves.toMatchObject({ state: 'published' });
  });

  it('refuses internal notes and over-long captions before calling Instagram', async () => {
    const api = graph();
    seed({ body: 'Notes for review: do not post' });
    await expect(shareToInstagram(input)).rejects.toThrow('internal draft notes');
    seed({ body: 'a'.repeat(2201) });
    await expect(shareToInstagram(input)).rejects.toThrow('2,200'.replace(',', ''));
    expect(api.created()).toHaveLength(0);
  });
});
