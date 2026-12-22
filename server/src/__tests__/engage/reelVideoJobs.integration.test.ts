import { randomUUID } from 'crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';

describe.skipIf(!adminUrl)('Reel video generation with tenant storage and mocked providers', () => {
  let f: TenancyFixture;
  let api: typeof import('../../engage/reels/jobs.js');

  beforeAll(async () => {
    const db = new URL(adminUrl!);
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname)) throw new Error('Reel integration requires loopback Postgres.');
    f = await setupTenancyFixture();
    vi.stubEnv('ENGAGE_MASTER_KEY', '0123456789abcdef'.repeat(4));
    vi.stubEnv('ENGAGE_MASTER_KEY_ID', 'reels-test');
    vi.stubEnv('ENGAGE_MASTER_KEYS_OLD', '');
    vi.stubEnv('SUPABASE_URL', 'https://media.example.com');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-storage-key-only');
    vi.stubEnv('MARKETING_IMAGE_BUCKET', 'marketing-images');
    vi.stubEnv('ENGAGE_REEL_VIDEO_BUCKET', 'engage-reel-videos');
    api = await import('../../engage/reels/jobs.js');
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await f?.teardown();
  });

  it('queues once, saves a private video, isolates organizations and retains the reservation in the monthly cap', async () => {
    const orgA = f.A.organization.id;
    const orgB = f.B.organization.id;
    const draft = randomUUID();
    const another = randomUUID();
    const owner = randomUUID();
    const providerId = randomUUID();
    const requestKey = randomUUID();
    const keySetup = { apiKey: 'fake-fal-key-always-mocked', monthlyLimitCents: 160 };
    // No saved key and no platform key (every organization but Messign's own): nothing is sent to the provider.
    const untouched = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', untouched);
    const unconnected = { requestKey: randomUUID(), profile: 'studio', motion: 'push_in', costCents: 160, withAudio: false };
    expect(await api.getReelOptions(orgA)).toMatchObject({ configured: false });
    await expect(api.startReelVideo(orgA, owner, draft, unconnected)).rejects.toMatchObject({
      status: 409, message: expect.stringContaining('no video account'),
    });
    expect(untouched).not.toHaveBeenCalled();
    expect(await api.getReelOptions(orgA, 'platform-fixture-key')).toMatchObject({ configured: true });
    await api.setReelSettings(orgA, keySetup);
    await api.setReelSettings(orgB, keySetup);
    for (const id of [draft, another]) {
      await f.admin.query(`INSERT INTO public.marketing_content
        (id, organization_id, tenant_id, title, content_type, channel, status, tags, image_url)
        VALUES ($1, $2, $2, 'Test Reel', 'social', 'instagram', 'draft', '["ig_format:reel"]', $3)`,
      [id, orgA, `https://media.example.com/storage/v1/object/public/marketing-images/${orgA}/instagram/cover.jpg`]);
    }
    let submitted = 0;
    const response = vi.fn<typeof fetch>(async raw => {
      const url = String(raw);
      if (url.endsWith('/bucket/engage-reel-videos')) return Response.json({ public: false });
      if (url.endsWith('/veo3.1/image-to-video')) { submitted++; return Response.json({ request_id: providerId }); }
      if (url.endsWith(`/requests/${providerId}/status`)) return Response.json({ status: 'COMPLETED' });
      if (url.endsWith(`/requests/${providerId}`)) return Response.json({ video: { url: 'https://v3b.fal.media/clip.mp4' } });
      if (url === 'https://v3b.fal.media/clip.mp4') return new Response(Buffer.from('0000ftypmp42'));
      if (url.includes('/object/engage-reel-videos/')) return Response.json({});
      if (url.includes('/object/sign/engage-reel-videos/')) return Response.json({ signedURL: `${new URL(url).pathname.slice('/storage/v1'.length)}?token=fixture` });
      throw new Error('Unexpected provider request in test');
    });
    vi.stubGlobal('fetch', response);
    const input = { requestKey, profile: 'studio', motion: 'push_in', costCents: 160, withAudio: false };
    await expect(api.startReelVideo(orgB, owner, draft, input)).rejects.toMatchObject({ status: 404 });
    expect(response).not.toHaveBeenCalled();
    const [first, repeated] = await Promise.all([
      api.startReelVideo(orgA, owner, draft, input), api.startReelVideo(orgA, owner, draft, input),
    ]);
    expect(first.id).toBe(repeated.id);
    expect(submitted).toBe(1);
    expect((await api.listReelVideos(orgA, draft)).jobs[0]).toMatchObject({ id: first.id, status: 'queued' });
    await f.admin.query('UPDATE engage.reel_video_jobs SET check_after = now() WHERE id = $1', [first.id]);
    // Reopening Lucy lists jobs and persists the Fal MP4 without a separate refresh click.
    expect((await api.listReelVideos(orgA, draft)).jobs[0]).toMatchObject({ id: first.id, status: 'ready' });
    response.mockClear();
    expect((await api.listSavedReels(orgA)).items).toEqual([
      expect.objectContaining({ id: first.id, contentId: draft, status: 'ready' }),
    ]);
    expect(await api.listSavedReels(orgB)).toEqual({ items: [], nextCursor: null });
    expect(await api.listSavedReels(orgA, first.id)).toEqual({ items: [], nextCursor: null });
    expect(response).not.toHaveBeenCalled();
    expect((await api.accessReelVideo(orgA, draft, first.id)).previewUrl).toContain(`${orgA}/${first.id}.mp4?token=fixture`);
    await expect(api.accessReelVideo(orgB, draft, first.id)).rejects.toMatchObject({ status: 404 });
    await f.admin.query('DELETE FROM public.marketing_content WHERE id = $1', [draft]);
    expect(await api.listSavedReels(orgA)).toEqual({ items: [], nextCursor: null });
    await expect(api.startReelVideo(orgA, owner, another, { ...input, requestKey: randomUUID() })).rejects.toThrow('monthly video budget');
    expect(submitted).toBe(1);
    await f.admin.query('DELETE FROM public.marketing_content WHERE id = $1', [another]);
  });
});
