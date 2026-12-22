import type { PoolClient } from 'pg';
import { decryptSecrets, encryptSecrets } from '../crypto.js';
import { withEngageTenant } from '../db.js';
import { checkFalReel, FalReelError, submitFalReel } from './fal.js';
import { KLING_REEL_ENDPOINT, ReelError, reelInput, reelProfiles, type ReelProfile } from './profiles.js';
import { assertExtendedReelCover, assertPrivateReelBucket, prepareInstagramReelCover, reelCoverUrl, saveReelVideo, signReelVideo } from './storage.js';

type Status = 'submitting' | 'queued' | 'rendering' | 'ready' | 'failed' | 'unknown';
interface Job {
  id: string;
  content_id: string;
  profile: ReelProfile;
  motion: string;
  endpoint: string;
  seconds: number;
  cost_cents: number;
  status: Status;
  provider_id: string | null;
  object_key: string | null;
  error_code: string | null;
  created_at: Date;
}
interface Settings {
  monthly_limit_cents: number;
  secret_ciphertext: Buffer;
  wrapped_data_key: Buffer;
  key_id: string;
}

const active = new Set<Status>(['submitting', 'queued', 'rendering']);
const platformMonthlyLimitCents = 2500;
const rejectedSubmission = new Set([400, 401, 403, 404, 422, 429]);
const binding = (organizationId: string) => ({ organizationId, accountId: `reel-video:${organizationId}` });
const publicJob = (job: Job) => ({
  id: job.id, profile: job.profile, seconds: job.seconds, costCents: job.cost_cents,
  status: job.status, errorCode: job.error_code, createdAt: job.created_at.toISOString(),
});
const publicProfiles = Object.values(reelProfiles)
  .map(({ id, seconds, costCents, audioCostCents }) => ({ id, seconds, costCents, audioCostCents }));

async function settings(client: PoolClient, org: string, lock = false) {
  return (await client.query<Settings>(`SELECT monthly_limit_cents, secret_ciphertext, wrapped_data_key, key_id
    FROM engage.reel_video_settings WHERE organization_id = $1${lock ? ' FOR UPDATE' : ''}`, [org])).rows[0];
}

const noAccount = 'This workspace has no video account. Ask Messign to connect the workspace’s own Fal key.';

/**
 * Messign's own Fal key, for Messign's own organization only (named by PLATFORM_ORG_SLUG, as for platform admins).
 * Every other organization renders on the key saved in its reel_video_settings, never on this one.
 */
export function platformReelKey(orgSlug: string): string | undefined {
  if (orgSlug !== (process.env.PLATFORM_ORG_SLUG?.trim() || 'messign')) return undefined;
  return process.env.FAL_KEY?.trim() || process.env.FAL_AI_API_KEY?.trim() || process.env.FALAI_API_KEY?.trim() || undefined;
}

function falKey(org: string, row: Settings | undefined, platformKey?: string) {
  if (!row) {
    if (platformKey) return platformKey;
    throw new ReelError(409, noAccount);
  }
  const key = decryptSecrets({ secretCiphertext: row.secret_ciphertext, wrappedDataKey: row.wrapped_data_key, keyId: row.key_id }, binding(org)).api_key;
  if (!key) throw new ReelError(409, 'Set up the organization’s Fal account first.');
  return key;
}

async function reelSource(client: PoolClient, org: string, contentId: string) {
  const row = (await client.query<{ image_url: string | null; reference_image_url: string | null; status: string | null }>(`
    SELECT image_url, reference_image_url, status FROM public.marketing_content
    WHERE id = $1 AND organization_id = $2 AND channel = 'instagram' AND tags ? 'ig_format:reel'`, [contentId, org])).rows[0];
  if (!row) throw new ReelError(404, 'Reel draft not found.');
  return row;
}

export async function getReelOptions(org: string, platformKey?: string) {
  const account = await withEngageTenant(org, client => settings(client, org));
  return { configured: Boolean(account || platformKey), profiles: publicProfiles };
}

async function expireStalledJobs(client: PoolClient, org: string) {
  await client.query(`UPDATE engage.reel_video_jobs SET status = 'unknown', error_code = 'needs_review'
    WHERE organization_id = $1 AND ((status = 'submitting' AND created_at < now() - interval '90 seconds')
      OR (status IN ('queued', 'rendering') AND created_at < now() - interval '1 day'))`, [org]);
}

export async function setReelSettings(org: string, body: Record<string, unknown> | undefined) {
  const { apiKey, monthlyLimitCents } = body ?? {};
  if (typeof apiKey !== 'string' || !/^[!-~]{12,512}$/.test(apiKey.trim()) || typeof monthlyLimitCents !== 'number'
      || !Number.isInteger(monthlyLimitCents) || monthlyLimitCents < 160 || monthlyLimitCents > 100000) {
    throw new ReelError(400, 'Enter a Fal API key and a monthly limit between $1.60 and $1,000.');
  }
  const encrypted = encryptSecrets({ api_key: apiKey.trim() }, binding(org));
  await withEngageTenant(org, async client => {
    const row = await settings(client, org, true);
    if (row) {
      await expireStalledJobs(client, org);
      const result = await client.query(`SELECT 1 FROM engage.reel_video_jobs
        WHERE organization_id = $1 AND status IN ('submitting', 'queued', 'rendering')`, [org]);
      if (result.rowCount) throw new ReelError(409, 'Wait for the current Reel before changing the Fal account.');
    }
    const values = [org, monthlyLimitCents, encrypted.secretCiphertext, encrypted.wrappedDataKey, encrypted.keyId];
    const result = row
      ? await client.query(`UPDATE engage.reel_video_settings SET monthly_limit_cents = $2, secret_ciphertext = $3,
          wrapped_data_key = $4, key_id = $5 WHERE organization_id = $1`, values)
      : await client.query(`INSERT INTO engage.reel_video_settings
          (organization_id, monthly_limit_cents, secret_ciphertext, wrapped_data_key, key_id)
          VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`, values);
    if (!result.rowCount) throw new ReelError(409, 'The Fal account changed. Refresh and try again.');
  });
}

export async function listReelVideos(org: string, contentId: string, platformKey?: string) {
  const view = await withEngageTenant(org, async client => {
    const source = await reelSource(client, org, contentId);
    const account = await settings(client, org);
    const jobs = (await client.query<Job>(`SELECT * FROM engage.reel_video_jobs
      WHERE organization_id = $1 AND content_id = $2 ORDER BY created_at DESC, id DESC LIMIT 8`, [org, contentId])).rows;
    return {
      enabled: true, configured: Boolean(account || platformKey), monthlyLimitCents: account?.monthly_limit_cents ?? null,
      canGenerate: ['idea', 'draft', 'in_review', 'approved'].includes(source.status ?? '') && Boolean(source.image_url || source.reference_image_url),
      profiles: publicProfiles,
      jobs: jobs.map(publicJob),
    };
  });
  // Persist Fal results when the creator reopens Lucy — do not wait for the panel poll loop.
  const due = view.jobs.find(job => active.has(job.status));
  if (!due) return view;
  try {
    const job = await refreshReelVideo(org, contentId, due.id, platformKey);
    return { ...view, jobs: view.jobs.map(existing => (existing.id === job.id ? { ...existing, ...job } : existing)) };
  } catch {
    return view;
  }
}

/** Browse stored MP4s across drafts without checking or submitting any Fal job. */
export async function listSavedReels(org: string, before?: string) {
  const pageSize = 24;
  return withEngageTenant(org, async (client) => {
    const { rows } = await client.query<Job & { cover_url: string | null }>(`
      SELECT j.*, COALESCE(c.image_url, c.reference_image_url) AS cover_url
      FROM engage.reel_video_jobs j
      JOIN public.marketing_content c ON c.id = j.content_id AND c.organization_id = j.organization_id
      WHERE j.organization_id = $1 AND j.status = 'ready'
        AND c.channel = 'instagram' AND c.tags ? 'ig_format:reel'
        AND ($2::uuid IS NULL OR (j.created_at, j.id) < (
          SELECT created_at, id FROM engage.reel_video_jobs WHERE organization_id = $1 AND id = $2
        ))
      ORDER BY j.created_at DESC, j.id DESC LIMIT $3`, [org, before ?? null, pageSize + 1]);
    const items = rows.slice(0, pageSize).map((job) => ({
      ...publicJob(job), contentId: job.content_id, coverUrl: job.cover_url,
    }));
    return { items, nextCursor: rows.length > pageSize ? items.at(-1)!.id : null };
  });
}

export async function startReelVideo(org: string, userId: string, contentId: string, body: Record<string, unknown> | undefined, platformKey?: string) {
  const input = reelInput(body);
  const reserved = await withEngageTenant(org, async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`reel-video:${org}`]);
    const account = await settings(client, org, true);
    const key = falKey(org, account, platformKey);
    const existing = (await client.query<Job>(`SELECT * FROM engage.reel_video_jobs
      WHERE organization_id = $1 AND request_key = $2`, [org, input.requestKey])).rows[0];
    if (existing) {
      if (existing.content_id !== contentId || existing.profile !== input.quality.id || existing.motion !== input.motion) {
        throw new ReelError(409, 'This video request was already used.');
      }
      await reelSource(client, org, contentId);
      return { job: existing } as const;
    }
    const source = await reelSource(client, org, contentId);
    if (!['idea', 'draft', 'in_review', 'approved'].includes(source.status ?? '')) {
      throw new ReelError(409, 'Open an unscheduled Reel draft to generate video.');
    }
    const image = reelCoverUrl(org, source.image_url || source.reference_image_url);
    await expireStalledJobs(client, org);
    const usage = (await client.query<{ units: number; busy: boolean }>(`
      SELECT COALESCE(SUM(cost_cents) FILTER (WHERE status <> 'failed' AND created_at >= date_trunc('month', now(), 'UTC')), 0)::integer AS units,
        COALESCE(bool_or(status IN ('submitting', 'queued', 'rendering')), false) AS busy
      FROM engage.reel_video_jobs WHERE organization_id = $1`, [org])).rows[0]!;
    if (usage.busy) throw new ReelError(409, 'This organization already has a Reel in progress.');
    if (usage.units + input.reserveCents > (account?.monthly_limit_cents ?? platformMonthlyLimitCents)) throw new ReelError(409, 'The workspace monthly video budget has been reached.');
    const job = (await client.query<Job>(`INSERT INTO engage.reel_video_jobs
      (organization_id, content_id, request_key, created_by, profile, motion, endpoint, seconds, cost_cents)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [org, contentId, input.requestKey, userId, input.quality.id, input.motion, input.quality.endpoint, input.quality.seconds, input.reserveCents])).rows[0]!;
    return { job, key, image } as const;
  });
  if (!reserved.key) return publicJob(reserved.job);
  const { job, key } = reserved;
  let { image } = reserved;
  try {
    await assertPrivateReelBucket();
  } catch {
    return updateReel(org, job, 'failed', { code: 'storage_unavailable' });
  }
  if (job.endpoint === KLING_REEL_ENDPOINT) {
    // Kling follows the opening frame’s proportions. Lucy/Flux stills often look 9:16 in the UI
    // but are not exact (e.g. 1056×1440). Normalize when needed — then trust local sharp output.
    // Re-downloading for a second assert caused false `extended_cover_required` when CDN lagged.
    try {
      try {
        await assertExtendedReelCover(org, image);
      } catch {
        image = await prepareInstagramReelCover(org, contentId, image);
      }
    } catch {
      return updateReel(org, job, 'failed', { code: 'extended_cover_required' });
    }
  }
  let providerId: string;
  try {
    providerId = await submitFalReel(key, job.endpoint, job.seconds, image, input.motion, {
      scene: input.scene,
      withAudio: input.withAudio,
      negativePrompt: input.negativePrompt,
      resolution: input.resolution,
      seed: input.seed,
    });
  } catch (error) {
    if (error instanceof FalReelError && rejectedSubmission.has(error.status)) {
      return updateReel(org, job, 'failed', { code: 'provider_rejected' });
    }
    return updateReel(org, job, 'unknown', { code: 'needs_review' });
  }
  return updateReel(org, job, 'queued', { providerId });
}

async function updateReel(org: string, job: Job, status: Status, options: { providerId?: string; objectKey?: string; code?: string } = {}) {
  return withEngageTenant(org, async client => {
    const row = (await client.query<Job>(`UPDATE engage.reel_video_jobs
      SET status = $3, provider_id = COALESCE($4, provider_id), object_key = $5, error_code = $6,
          check_after = now() + interval '6 seconds'
      WHERE organization_id = $1 AND id = $2 AND status = $7 RETURNING *`,
    [org, job.id, status, options.providerId ?? null, options.objectKey ?? null, options.code ?? null, job.status])).rows[0];
    if (row) return publicJob(row);
    const current = (await client.query<Job>('SELECT * FROM engage.reel_video_jobs WHERE organization_id = $1 AND id = $2', [org, job.id])).rows[0];
    if (!current) throw new ReelError(404, 'Reel video not found.');
    return publicJob(current);
  });
}

export async function refreshReelVideo(org: string, contentId: string, jobId: string, platformKey?: string) {
  const claimed = await withEngageTenant(org, async client => {
    await reelSource(client, org, contentId);
    await expireStalledJobs(client, org);
    const params = [org, contentId, jobId];
    const select = 'SELECT * FROM engage.reel_video_jobs WHERE organization_id = $1 AND content_id = $2 AND id = $3';
    const job = (await client.query<Job>(select, params)).rows[0];
    if (!job) throw new ReelError(404, 'Reel video not found.');
    if (!active.has(job.status) || !job.provider_id) return { job } as const;
    const lease = await client.query(`UPDATE engage.reel_video_jobs SET check_after = now() + interval '100 seconds'
      WHERE organization_id = $1 AND content_id = $2 AND id = $3 AND status IN ('queued', 'rendering') AND check_after <= now()`, params);
    if (!lease.rowCount) return { job } as const;
    return { job, key: falKey(org, await settings(client, org), platformKey) } as const;
  });
  const { job, key } = claimed;
  if (!key || !job.provider_id) return publicJob(job);
  try {
    const result = await checkFalReel(key, job.endpoint, job.provider_id);
    if (result.status !== 'ready') return await updateReel(org, job, result.status);
    await assertPrivateReelBucket();
    const objectKey = await saveReelVideo(org, job.id, result.url);
    return await updateReel(org, job, 'ready', { objectKey });
  } catch (error) {
    // A provider result error can follow a paid run. Keep its reservation until an operator reconciles it.
    if (error instanceof FalReelError && [400, 401, 403, 404, 422].includes(error.status)) {
      return updateReel(org, job, 'unknown', { code: 'needs_review' });
    }
    return publicJob(job);
  }
}

export async function accessReelVideo(org: string, contentId: string, jobId: string, expiresInSeconds?: number) {
  const key = await withEngageTenant(org, async client => {
    await reelSource(client, org, contentId);
    return (await client.query<{ object_key: string }>(`SELECT object_key FROM engage.reel_video_jobs
      WHERE organization_id = $1 AND content_id = $2 AND id = $3 AND status = 'ready'`, [org, contentId, jobId])).rows[0]?.object_key;
  });
  if (key !== `${org}/${jobId}.mp4`) throw new ReelError(404, 'Reel video not found.');
  return signReelVideo(key, expiresInSeconds);
}
