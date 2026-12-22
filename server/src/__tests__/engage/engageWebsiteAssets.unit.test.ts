/**
 * Phase 8D.6C: website asset upload/listing (server/src/engage/website/assets.ts) in isolation — no real
 * Postgres and no real Supabase Storage. Installation ownership (getInstallation) is mocked so these run
 * fast and everywhere; the only thing under test here is assets.ts's own logic: storage configuration,
 * format/size/dimension validation, path scoping, and the shape of what it sends to / reads from storage.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';

const { getInstallation } = vi.hoisted(() => ({ getInstallation: vi.fn() }));
vi.mock('../../engage/website/installations.js', () => ({ getInstallation }));

import { listWebsiteAssets, uploadWebsiteAsset } from '../../engage/website/assets.js';
import { WebsiteError } from '../../engage/website/errors.js';

const ORG = '11111111-1111-1111-1111-111111111111';
const INST = '22222222-2222-2222-2222-222222222222';

async function pngBuffer(width = 10, height = 10): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } } }).png().toBuffer();
}

describe('website assets', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getInstallation.mockReset();
    getInstallation.mockResolvedValue({ id: INST });
    process.env.SUPABASE_URL = 'https://project.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-key';
    delete process.env.ENGAGE_WEBSITE_ASSET_BUCKET;
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.ENGAGE_WEBSITE_ASSET_BUCKET;
  });

  describe('storage configuration', () => {
    it('refuses with a 503 when SUPABASE_URL is unset', async () => {
      delete process.env.SUPABASE_URL;
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: await pngBuffer() })).rejects.toMatchObject({
        status: 503, code: 'storage_unconfigured',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('refuses with a 503 when SUPABASE_SERVICE_ROLE_KEY is unset', async () => {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      await expect(listWebsiteAssets(ORG, INST)).rejects.toMatchObject({ status: 503, code: 'storage_unconfigured' });
    });
  });

  describe('installation/organization id validation', () => {
    // CodeQL js/request-forgery alert #154 on this file's fetch calls: the storage request path is built
    // from organizationId/installationId, both ultimately caller-supplied. The route handler already
    // rejects a non-UUID :id before either function below is ever called, but that guard lives in a
    // different file and isn't visible to a static analyzer (or to some future, differently-guarded
    // caller) from here — so it's re-asserted right here, right before either id reaches the request path.
    const evil = '../../../etc/passwd';

    it('rejects a non-UUID installationId before ever calling storage', async () => {
      await expect(uploadWebsiteAsset(ORG, evil, { buffer: await pngBuffer() })).rejects.toMatchObject({ status: 400, code: 'invalid' });
      await expect(listWebsiteAssets(ORG, evil)).rejects.toMatchObject({ status: 400, code: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(getInstallation).not.toHaveBeenCalled();
    });

    it('rejects a non-UUID organizationId before ever calling storage', async () => {
      await expect(uploadWebsiteAsset(evil, INST, { buffer: await pngBuffer() })).rejects.toMatchObject({ status: 400, code: 'invalid' });
      await expect(listWebsiteAssets(evil, INST)).rejects.toMatchObject({ status: 400, code: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(getInstallation).not.toHaveBeenCalled();
    });
  });

  describe('uploadWebsiteAsset', () => {
    it('propagates a 404 when the installation is not this organization\'s', async () => {
      getInstallation.mockRejectedValueOnce(new WebsiteError(404, 'Installation not found', 'not_found'));
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: await pngBuffer() })).rejects.toMatchObject({ status: 404 });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects an empty upload before touching storage', async () => {
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: Buffer.alloc(0) })).rejects.toMatchObject({ status: 400, code: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects a file over the size cap before touching storage', async () => {
      const big = Buffer.alloc(5 * 1024 * 1024 + 1);
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: big })).rejects.toMatchObject({ status: 400, code: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects bytes that are not a decodable image', async () => {
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: Buffer.from('not an image') })).rejects.toMatchObject({
        status: 400, code: 'invalid',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects a disallowed format (gif)', async () => {
      const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: 'red' } }).gif().toBuffer();
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: gif })).rejects.toMatchObject({ status: 400, code: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects an image over the max dimension', async () => {
      const oversized = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'blue' } }).png().toBuffer();
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: oversized })).rejects.toMatchObject({ status: 400, code: 'invalid' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('uploads a valid PNG to the tenant- and installation-scoped path and returns its public URL', async () => {
      fetchMock.mockResolvedValueOnce({ ok: true });
      const buffer = await pngBuffer(12, 8);
      const asset = await uploadWebsiteAsset(ORG, INST, { buffer });

      expect(getInstallation).toHaveBeenCalledWith(ORG, INST);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`https://project.supabase.co/storage/v1/object/engage-website-assets/${ORG}/${INST}/${asset.name}`);
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>)['Content-Type']).toBe('image/png');
      expect((init.headers as Record<string, string>)['x-upsert']).toBe('true');
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer service-role-test-key');
      expect(init.body).toBe(buffer);

      expect(asset.name).toMatch(/^[0-9a-f-]{36}\.png$/);
      expect(asset.url).toBe(`https://project.supabase.co/storage/v1/object/public/engage-website-assets/${ORG}/${INST}/${asset.name}`);
      expect(asset.sizeBytes).toBe(buffer.length);
    });

    it('maps jpeg to a .jpg extension and webp to .webp', async () => {
      fetchMock.mockResolvedValue({ ok: true });
      const jpeg = await sharp({ create: { width: 4, height: 4, channels: 3, background: 'green' } }).jpeg().toBuffer();
      const webp = await sharp({ create: { width: 4, height: 4, channels: 3, background: 'green' } }).webp().toBuffer();
      expect((await uploadWebsiteAsset(ORG, INST, { buffer: jpeg })).name).toMatch(/\.jpg$/);
      expect((await uploadWebsiteAsset(ORG, INST, { buffer: webp })).name).toMatch(/\.webp$/);
    });

    it('surfaces a 503 when the storage upload itself fails', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false, status: 500 });
      await expect(uploadWebsiteAsset(ORG, INST, { buffer: await pngBuffer() })).rejects.toMatchObject({
        status: 503, code: 'storage_unavailable',
      });
    });

    it('uses an apikey header, not Authorization, for a publishable (sb_) service key', async () => {
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test';
      fetchMock.mockResolvedValueOnce({ ok: true });
      await uploadWebsiteAsset(ORG, INST, { buffer: await pngBuffer() });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>).apikey).toBe('sb_secret_test');
      expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    });
  });

  describe('listWebsiteAssets', () => {
    it('propagates a 404 when the installation is not this organization\'s', async () => {
      getInstallation.mockRejectedValueOnce(new WebsiteError(404, 'Installation not found', 'not_found'));
      await expect(listWebsiteAssets(ORG, INST)).rejects.toMatchObject({ status: 404 });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('lists only this installation\'s prefix, filters non-image entries, and maps fields', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ([
          { name: 'a.png', created_at: '2026-01-02T00:00:00.000Z', metadata: { size: 123 } },
          { name: 'b.jpg', created_at: '2026-01-01T00:00:00.000Z', metadata: { size: 456 } },
          { name: '.keep' },
          { name: 'notes.txt', metadata: { size: 9 } },
        ]),
      });

      const assets = await listWebsiteAssets(ORG, INST);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://project.supabase.co/storage/v1/object/list/engage-website-assets');
      const body = JSON.parse(init.body as string) as { prefix: string };
      expect(body.prefix).toBe(`${ORG}/${INST}/`);

      expect(assets).toEqual([
        { url: `https://project.supabase.co/storage/v1/object/public/engage-website-assets/${ORG}/${INST}/a.png`, name: 'a.png', sizeBytes: 123, createdAt: '2026-01-02T00:00:00.000Z' },
        { url: `https://project.supabase.co/storage/v1/object/public/engage-website-assets/${ORG}/${INST}/b.jpg`, name: 'b.jpg', sizeBytes: 456, createdAt: '2026-01-01T00:00:00.000Z' },
      ]);
    });

    it('surfaces a 503 when the storage listing call itself fails', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false, status: 500 });
      await expect(listWebsiteAssets(ORG, INST)).rejects.toMatchObject({ status: 503, code: 'storage_unavailable' });
    });

    it('respects a custom ENGAGE_WEBSITE_ASSET_BUCKET', async () => {
      process.env.ENGAGE_WEBSITE_ASSET_BUCKET = 'custom-bucket';
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => [] });
      await listWebsiteAssets(ORG, INST);
      const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://project.supabase.co/storage/v1/object/list/custom-bucket');
    });
  });
});
