import { randomUUID } from 'node:crypto';
import sharp, { type Metadata } from 'sharp';
import { WebsiteError } from './errors.js';
import { getInstallation } from './installations.js';

/**
 * Phase 8D.6C: asset management for the popup editor's Image control. Reuses the Supabase-Storage +
 * tenant-path + sharp-validation pattern already proven in reels/storage.ts (tenant-scoped storage paths,
 * strict URL pinning, format/dimension validation via sharp, graceful 503 when storage isn't configured) —
 * not the disk-based pattern in routes/knowledge-hub/upload.ts, which has no tenant isolation, no
 * format/dimension validation, and is Company-OS surface an engage tenant's token cannot reach anyway
 * (tenantGuard only allows /api/auth, /api/engage and /api/health — ADR-017).
 *
 * Deliberately no new database table or migration: an asset is just an object in tenant- and
 * installation-scoped storage. "Reuse across campaigns" is answered by listing that prefix, not by a row
 * that would need its own lifecycle (and its own migration) to stay in sync with storage.
 */

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 4096;
const ALLOWED_FORMATS = ['png', 'jpeg', 'webp'] as const;
type AllowedFormat = (typeof ALLOWED_FORMATS)[number];
const EXT_FOR_FORMAT: Record<AllowedFormat, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' };

// websiteRoutes.ts already rejects a non-UUID :id before either exported function below is ever called,
// and getInstallation's own parameterized query would reject one too — but both of those guards live in a
// different file (and the second is a DB round-trip, not a static check), so a static analyzer can't see
// either one from here, and a future caller of these exported functions might not have the route's guard at
// all. Re-validated right here, immediately before organizationId/installationId are interpolated into the
// storage request path below, so this file's own safety doesn't depend on a caller elsewhere getting it
// right: a malformed value can only ever select a non-existent object path, never redirect the request's
// host or escape the path segment (slashes, "..", "@", etc. all fail this pattern).
//
// The check is inlined at each call site (not behind a shared helper): CodeQL's taint tracker only
// recognises a `RegExp#test` guard as a sanitizer within the same function as the fetch it protects, so a
// guard hidden behind a function call left the js/request-forgery alert open even though the value was
// already being validated.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface WebsiteAsset {
  url: string;
  name: string;
  sizeBytes: number;
  createdAt: string;
}

function storageConfig() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.ENGAGE_WEBSITE_ASSET_BUCKET?.trim() || 'engage-website-assets';
  if (!url || !key || !/^[a-z0-9_-]+$/.test(bucket)) throw new WebsiteError(503, 'Asset storage is not configured.', 'storage_unconfigured');
  const base = new URL(url);
  if (base.protocol !== 'https:' || base.username || base.password) throw new WebsiteError(503, 'Asset storage is not configured.', 'storage_unconfigured');
  const auth: Record<string, string> = key.startsWith('sb_') ? { apikey: key } : { Authorization: `Bearer ${key}` };
  return { base: `${base.origin}/storage/v1`, origin: base.origin, bucket, auth };
}

/** Tenant- and installation-scoped, mirroring reelCoverUrl's `{organizationId}/...` convention — never a
 * flat bucket shared across organizations. */
function assetPrefix(organizationId: string, installationId: string): string {
  return `${organizationId}/${installationId}/`;
}

function publicUrl(origin: string, bucket: string, objectPath: string): string {
  return `${origin}/storage/v1/object/public/${bucket}/${objectPath}`;
}

/** Every asset reused across campaigns for one installation — newest first, so a recently uploaded image is
 * easy to find in the picker. Supabase's own `created_at`/`metadata.size` are relayed as-is; nothing here
 * re-downloads or re-decodes a listed object (that cost is paid once, at upload time, by sharp below). */
export async function listWebsiteAssets(organizationId: string, installationId: string): Promise<WebsiteAsset[]> {
  if (!UUID_RE.test(organizationId)) throw new WebsiteError(400, 'Invalid organization.', 'invalid');
  if (!UUID_RE.test(installationId)) throw new WebsiteError(400, 'Invalid installation.', 'invalid');
  await getInstallation(organizationId, installationId); // 404s if this installation isn't this org's
  const { base, origin, bucket, auth } = storageConfig();
  const prefix = assetPrefix(organizationId, installationId);
  const response = await fetch(`${base}/object/list/${bucket}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix, limit: 200, sortBy: { column: 'created_at', order: 'desc' } }),
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new WebsiteError(503, 'Could not list assets.', 'storage_unavailable');
  const rows = (await response.json()) as Array<{ name?: string; created_at?: string; metadata?: { size?: number } }>;
  return rows
    .filter((row): row is { name: string; created_at?: string; metadata?: { size?: number } } => typeof row.name === 'string' && /\.(?:png|jpe?g|webp)$/i.test(row.name))
    .map((row) => ({
      url: publicUrl(origin, bucket, `${prefix}${row.name}`),
      name: row.name,
      sizeBytes: row.metadata?.size ?? 0,
      createdAt: row.created_at ?? new Date(0).toISOString(),
    }));
}

/** Validates the upload (byte size, decodable as an image, an allowed format, within the max dimension)
 * before it ever reaches storage — the same "fail the request, not clean up after the fact" posture
 * popupSchema.ts documents for the design document itself. */
export async function uploadWebsiteAsset(
  organizationId: string, installationId: string, file: { buffer: Buffer },
): Promise<WebsiteAsset> {
  if (!UUID_RE.test(organizationId)) throw new WebsiteError(400, 'Invalid organization.', 'invalid');
  if (!UUID_RE.test(installationId)) throw new WebsiteError(400, 'Invalid installation.', 'invalid');
  await getInstallation(organizationId, installationId);
  if (file.buffer.length === 0) throw new WebsiteError(400, 'The uploaded file is empty.', 'invalid');
  if (file.buffer.length > MAX_UPLOAD_BYTES) {
    throw new WebsiteError(400, `Images must be ${Math.floor(MAX_UPLOAD_BYTES / (1024 * 1024))}MB or smaller.`, 'invalid');
  }
  let meta: Metadata;
  try {
    meta = await sharp(file.buffer, { limitInputPixels: 40_000_000 }).metadata();
  } catch {
    throw new WebsiteError(400, 'Could not read this file as an image.', 'invalid');
  }
  const format = meta.format;
  if (!format || !(ALLOWED_FORMATS as readonly string[]).includes(format)) {
    throw new WebsiteError(400, 'Only PNG, JPEG or WebP images are supported.', 'invalid');
  }
  if (!meta.width || !meta.height || meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION) {
    throw new WebsiteError(400, `Images must be ${MAX_DIMENSION}x${MAX_DIMENSION} pixels or smaller.`, 'invalid');
  }
  const { base, origin, bucket, auth } = storageConfig();
  const objectName = `${randomUUID()}.${EXT_FOR_FORMAT[format as AllowedFormat]}`;
  const objectPath = `${assetPrefix(organizationId, installationId)}${objectName}`;
  const uploaded = await fetch(`${base}/object/${bucket}/${objectPath}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': `image/${format}`, 'x-upsert': 'true' },
    body: file.buffer,
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (!uploaded.ok) throw new WebsiteError(503, 'Could not save the asset.', 'storage_unavailable');
  return { url: publicUrl(origin, bucket, objectPath), name: objectName, sizeBytes: file.buffer.length, createdAt: new Date().toISOString() };
}
