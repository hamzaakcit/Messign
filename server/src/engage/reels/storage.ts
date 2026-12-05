import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { ReelError } from './profiles.js';

const MAX_VIDEO_BYTES = 64 * 1024 * 1024;
const MAX_KLING_COVER_BYTES = 30_000_000;

function storageConfig() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.ENGAGE_REEL_VIDEO_BUCKET?.trim() || 'engage-reel-videos';
  const images = process.env.MARKETING_IMAGE_BUCKET?.trim() || 'marketing-images';
  if (!url || !key || !/^[a-z0-9_-]+$/.test(bucket) || bucket === images) {
    throw new ReelError(503, 'Reel video storage is not configured.');
  }
  const base = new URL(url);
  if (base.protocol !== 'https:' || base.username || base.password) throw new ReelError(503, 'Reel video storage is not configured.');
  const auth: Record<string, string> = key.startsWith('sb_') ? { apikey: key } : { Authorization: `Bearer ${key}` };
  return { base: `${base.origin}/storage/v1`, origin: base.origin, bucket, images, auth };
}

export function reelCoverUrl(organizationId: string, raw: string | null): string {
  const { origin, images } = storageConfig();
  const prefix = `/storage/v1/object/public/${images}/${organizationId}/`;
  let url: URL | undefined;
  try { if (raw) url = new URL(raw); } catch { /* The caller needs a stored cover. */ }
  if (!url || url.origin !== origin || url.username || url.password || url.search || url.hash
      || !url.pathname.startsWith(prefix) || !/^[\w/-]+\.(?:png|jpe?g|webp)$/i.test(url.pathname.slice(prefix.length))) {
    throw new ReelError(422, 'Create a stored Reel cover before generating a video.');
  }
  return url.href;
}

export async function assertPrivateReelBucket() {
  const { base, bucket, auth } = storageConfig();
  const response = await fetch(`${base}/bucket/${bucket}`, { headers: auth, redirect: 'error', signal: AbortSignal.timeout(8_000) });
  const result = response.ok ? await response.json() as { public?: boolean } : null;
  if (result?.public !== false) throw new ReelError(503, 'A private Reel video bucket is required.');
}

async function readMedia(url: string | URL, maxBytes: number, timeoutMs: number): Promise<Buffer> {
  const source = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
  if (!source.ok || !source.body || Number(source.headers.get('content-length')) > maxBytes) {
    await source.body?.cancel().catch(() => undefined);
    throw new Error('Media could not be downloaded within the size limit');
  }
  const reader = source.body.getReader();
  const parts: Buffer[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) throw new Error('Media is too large');
      parts.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(parts, length);
}

/** Kling uses the proportions of the opening frame. Inspect only the same tenant's managed public image. */
export async function assertExtendedReelCover(organizationId: string, imageUrl: string) {
  const url = reelCoverUrl(organizationId, imageUrl);
  const bytes = await readMedia(url, MAX_KLING_COVER_BYTES, 12_000);
  const { format, width, height, orientation = 1, pages = 1 } = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata();
  if (!format || !['png', 'jpeg', 'webp'].includes(format) || !width || !height || width < 300 || height < 300
      || width * 16 !== height * 9 || orientation !== 1 || pages !== 1) {
    throw new ReelError(422, 'Extended Reels require a stored 9:16 Reel cover.');
  }
}

/**
 * Crop any stored Reel still to exact 1080×1920 so Kling accepts the opening frame.
 * Returns the public URL of the normalized JPEG.
 */
export async function prepareInstagramReelCover(org: string, contentId: string, imageUrl: string): Promise<string> {
  const bytes = await readMedia(reelCoverUrl(org, imageUrl), MAX_KLING_COVER_BYTES, 12_000);
  const jpeg = await sharp(bytes, { limitInputPixels: 40_000_000 }).rotate()
    .resize(1080, 1920, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 88, mozjpeg: true }).toBuffer();
  const { width, height, orientation = 1 } = await sharp(jpeg).metadata();
  if (width !== 1080 || height !== 1920 || orientation !== 1) {
    throw new ReelError(502, 'Could not normalize the Instagram Reel cover to 9:16.');
  }
  const { base, images, auth } = storageConfig();
  const objectPath = `${org}/instagram/${contentId}_${randomUUID()}.jpg`;
  const uploaded = await fetch(`${base}/object/${images}/${objectPath}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
    body: jpeg,
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (!uploaded.ok) throw new ReelError(502, 'Could not save the Instagram Reel cover.');
  return reelCoverUrl(org, `${base}/object/public/${images}/${objectPath}`);
}

export async function saveReelVideo(organizationId: string, jobId: string, remote: string): Promise<string> {
  const { base, bucket, auth } = storageConfig();
  const url = new URL(remote);
  if (url.protocol !== 'https:' || !/^(?:[a-z0-9-]+\.)*fal\.media$/i.test(url.hostname)
      || url.port || url.username || url.password) throw new Error('Unexpected Fal video host');
  const bytes = await readMedia(url, MAX_VIDEO_BYTES, 25_000);
  if (bytes.length < 12 || bytes.toString('ascii', 4, 8) !== 'ftyp') throw new Error('Fal returned an invalid MP4');
  const objectKey = `${organizationId}/${jobId}.mp4`;
  const upload = await fetch(`${base}/object/${bucket}/${objectKey}`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'video/mp4', 'x-upsert': 'true' },
    body: bytes, signal: AbortSignal.timeout(30_000), redirect: 'error',
  });
  if (!upload.ok) throw new Error('Reel video could not be saved');
  return objectKey;
}

export async function signReelVideo(objectKey: string, expiresInSeconds = 600) {
  const { base, origin, bucket, auth } = storageConfig();
  const path = `/object/sign/${bucket}/${objectKey}`;
  const response = await fetch(`${base}${path}`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: expiresInSeconds }), signal: AbortSignal.timeout(8_000), redirect: 'error',
  });
  const result = response.ok ? await response.json() as { signedURL?: string } : null;
  if (!result?.signedURL?.startsWith(`${path}?`)) throw new ReelError(502, 'Could not open the saved Reel video.');
  const previewUrl = new URL(`/storage/v1${result.signedURL}`, origin);
  const downloadUrl = new URL(previewUrl);
  downloadUrl.searchParams.set('download', 'messign-reel.mp4');
  return { previewUrl: previewUrl.href, downloadUrl: downloadUrl.href };
}
