import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { publishInstagramReel } from '../../services/marketing/publishing/adapters/instagramAdapter.js';
import { platformReelKey } from '../../engage/reels/jobs.js';
import { checkFalReel, submitFalReel } from '../../engage/reels/fal.js';
import { REEL_SCENE_MAX_CHARS, REEL_SHOT_MAX_CHARS, reelInput, reelProfiles } from '../../engage/reels/profiles.js';
import { assertExtendedReelCover, reelCoverUrl, saveReelVideo, signReelVideo } from '../../engage/reels/storage.js';

const org = '6aef296b-e839-42ab-9f20-0876eb3306c9';
const job = '051d2df4-dd89-41d9-824b-9548c5660291';
const image = `https://media.example.com/storage/v1/object/public/marketing-images/${org}/instagram/cover.jpg`;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Reel video provider boundary', () => {
  it('allows the existing Fal key as a workspace fallback', () => {
    vi.stubEnv('PLATFORM_ORG_SLUG', 'messign-test');
    vi.stubEnv('FAL_KEY', 'fal-fixture');
    expect(platformReelKey('messign-test')).toBe('fal-fixture');
    expect(platformReelKey('another-tenant')).toBe('fal-fixture');
  });

  it('uploads the MP4 and cover as a Reel, then publishes only after reserving the share', async () => {
    const beforePublish = vi.fn(async () => {});
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ id: '123' }))
      .mockResolvedValueOnce(Response.json({ status_code: 'FINISHED' }))
      .mockImplementationOnce(async () => {
        expect(beforePublish).toHaveBeenCalledOnce();
        return Response.json({ id: '456' });
      });
    vi.stubGlobal('fetch', send);
    const params = { token: 'meta-fixture', accountId: '987', videoUrl: 'https://example.com/video.mp4', coverUrl: image, caption: 'Reel caption', beforePublish };
    vi.stubEnv('SEND_MODE', 'mock');
    await expect(publishInstagramReel(params)).rejects.toThrow('live publishing is disabled');
    expect(send).not.toHaveBeenCalled();
    vi.stubEnv('SEND_MODE', 'live');
    await expect(publishInstagramReel(params)).resolves.toBe('456');
    expect(Object.fromEntries(send.mock.calls[0]![1]!.body as URLSearchParams)).toMatchObject({
      media_type: 'REELS', video_url: params.videoUrl, cover_url: image, caption: params.caption,
    });
    expect(send.mock.calls[2]![0]).toMatch(/\/987\/media_publish$/);
  });
  it('uses the selected profile and the price the user confirmed', async () => {
    expect(() => reelInput({ profile: 'studio', motion: 'push_in', requestKey: job, costCents: 60 })).toThrow('estimate changed');
    const request = { profile: 'studio', motion: 'push_in', requestKey: job, costCents: 160 };
    expect(() => reelInput({ ...request, shots: ['First beat', 'Second beat', 'Contact a@example.com'] })).toThrow('personal contact');
    const cinematic = `${'Napoleon in candlelight. '.repeat(20)}End.`;
    expect(cinematic.length).toBeGreaterThan(380);
    expect(cinematic.length).toBeLessThanOrEqual(REEL_SHOT_MAX_CHARS);
    expect(REEL_SCENE_MAX_CHARS).toBe(19_100);
    expect(() => reelInput({
      ...request,
      shots: [cinematic, 'Second beat with enough detail for the middle of the Reel.', 'Third beat closes on the reaction.'],
    })).not.toThrow();
    expect(() => reelInput({
      ...request,
      prompt: 'Full Fal cinematic prompt with Napoleon, maps, and a glowing phone notification.',
      resolution: '4k',
      negativePrompt: 'cartoon, text overlay',
      seed: 42,
      withAudio: false,
    })).not.toThrow();
    const input = reelInput({ ...request, shots: ['First beat', 'Second beat', 'Third beat'] });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ request_id: job, status_url: 'https://unexpected.example' }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await submitFalReel('test-only', input.quality.endpoint, input.quality.seconds, image, input.motion, {
      scene: input.scene,
      withAudio: true,
      resolution: '1080p',
    })).toBe(job);
    const [url, opt] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://queue.fal.run/fal-ai/veo3.1/image-to-video');
    expect(opt).toMatchObject({ method: 'POST', redirect: 'error', headers: { Authorization: 'Key test-only' } });
    const body = JSON.parse(opt!.body as string);
    expect(body).toMatchObject({
      image_url: image, duration: '8s', aspect_ratio: '9:16', resolution: '1080p', generate_audio: true,
    });
    expect(body.prompt).toContain('Lock to the supplied image as beat 1');
    expect(body.prompt).toContain('1. First beat\n2. Second beat\n3. Third beat');
  });

  it('does not fetch a result until Fal reports completion', async () => {
    const cdn = 'https://v3b.fal.media/files/test/video.mp4';
    const fake = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ status: 'IN_PROGRESS' }))
      .mockResolvedValueOnce(Response.json({ status: 'COMPLETED' }))
      .mockResolvedValueOnce(Response.json({ video: { url: cdn } }));
    vi.stubGlobal('fetch', fake);
    const endpoint = reelProfiles.fast.endpoint;
    expect(await checkFalReel('test-only', endpoint, job)).toEqual({ status: 'rendering' });
    expect(await checkFalReel('test-only', endpoint, job)).toEqual({ status: 'ready', url: cdn });
    expect(fake.mock.calls.map(([url]) => url)).toEqual([
      `https://queue.fal.run/fal-ai/veo3.1/requests/${job}/status`,
      `https://queue.fal.run/fal-ai/veo3.1/requests/${job}/status`,
      `https://queue.fal.run/fal-ai/veo3.1/requests/${job}`,
    ]);
  });

  it.each([['extended_15', 15, 353], ['extended_30', 30, 705]] as const)('submits the Kling %s request at its confirmed estimate', async (profile, seconds, costCents) => {
    const input = reelInput({ profile, motion: 'push_in', requestKey: job, costCents });
    const fake = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ request_id: job }))
      .mockResolvedValueOnce(Response.json({ status: 'IN_QUEUE' }));
    vi.stubGlobal('fetch', fake);
    await submitFalReel('test-only', input.quality.endpoint, input.quality.seconds, image, input.motion);
    const [url, opts] = fake.mock.calls[0]!;
    expect(url).toBe('https://queue.fal.run/kling/v4/image-to-video');
    expect(JSON.parse(opts!.body as string)).toEqual({
      start_image_url: image, prompt: expect.any(String), duration: seconds, resolution: '1080p', hdr: false,
    });
    await expect(checkFalReel('test-only', input.quality.endpoint, job)).resolves.toEqual({ status: 'queued' });
    expect(fake.mock.calls[1]![0]).toBe(`https://queue.fal.run/kling/v4/requests/${job}/status`);
  });

  it('requires a vertical opening frame before using Kling', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://media.example.com');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
    vi.stubEnv('MARKETING_IMAGE_BUCKET', 'marketing-images');
    vi.stubEnv('ENGAGE_REEL_VIDEO_BUCKET', 'engage-reel-videos');
    const jpeg = (height: number) => sharp({ create: { width: 360, height, channels: 3, background: 'white' } }).jpeg().toBuffer();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(new Uint8Array(await jpeg(360))))
      .mockResolvedValueOnce(new Response(new Uint8Array(await jpeg(640)))));
    await expect(assertExtendedReelCover(org, image)).rejects.toThrow('9:16');
    await expect(assertExtendedReelCover(org, image)).resolves.toBeUndefined();
  });

  it('normalizes a 3:4 still into an exact 9:16 Reel cover for Kling', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://media.example.com');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
    vi.stubEnv('MARKETING_IMAGE_BUCKET', 'marketing-images');
    vi.stubEnv('ENGAGE_REEL_VIDEO_BUCKET', 'engage-reel-videos');
    const { prepareInstagramReelCover } = await import('../../engage/reels/storage.js');
    const portrait = await sharp({ create: { width: 1056, height: 1440, channels: 3, background: 'white' } }).jpeg().toBuffer();
    const fake = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(new Uint8Array(portrait)))
      .mockResolvedValueOnce(Response.json({}));
    vi.stubGlobal('fetch', fake);
    const url = await prepareInstagramReelCover(org, job, image);
    expect(url).toMatch(/\/instagram\/051d2df4-dd89-41d9-824b-9548c5660291_[0-9a-f-]+\.jpg$/);
    expect(fake.mock.calls[1]![0]).toMatch(/\/object\/marketing-images\/6aef296b-e839-42ab-9f20-0876eb3306c9\/instagram\//);
    expect(fake.mock.calls[1]![1]?.headers).toMatchObject({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' });
    const uploaded = Buffer.from(await (fake.mock.calls[1]![1]!.body as ArrayBuffer));
    const meta = await sharp(uploaded).metadata();
    expect(meta).toMatchObject({ width: 1080, height: 1920 });
  });

  it('allows only managed tenant covers and signs only a private saved MP4', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://media.example.com');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-only');
    vi.stubEnv('MARKETING_IMAGE_BUCKET', 'marketing-images');
    vi.stubEnv('ENGAGE_REEL_VIDEO_BUCKET', 'engage-reel-videos');
    expect(reelCoverUrl(org, image)).toBe(image);
    expect(() => reelCoverUrl(job, image)).toThrow('stored Reel cover');
    const fake = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fake);
    await expect(saveReelVideo(org, job, 'https://fal.media.example.com/clip.mp4')).rejects.toThrow('Unexpected');
    expect(fake).not.toHaveBeenCalled();
    fake.mockResolvedValueOnce(new Response(Buffer.from('0000ftypmp42')))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ signedURL: `/object/sign/engage-reel-videos/${org}/${job}.mp4?token=test` }));
    const key = await saveReelVideo(org, job, 'https://v3b.fal.media/clip.mp4');
    expect(key).toBe(`${org}/${job}.mp4`);
    expect(fake.mock.calls[0]![1]?.headers).toBeUndefined();
    expect(fake.mock.calls[1]![0]).toBe(`https://media.example.com/storage/v1/object/engage-reel-videos/${key}`);
    expect((await signReelVideo(key)).downloadUrl).toContain('download=messign-reel.mp4');
  });
});
