import type { Request, Response } from 'express';
import { z } from '../../utils/zod.js';
import { logInfo } from '../log.js';
import { verificationOpen } from './audience.js';
import { processWebsiteEnvironment } from './environment.js';
import { markVerificationExpired } from './installations.js';
import { allowInstallMinute, allowResolveIp, forSite, noteKeyFailure, resolveInstallDayLimit } from './limits.js';
import { consumeResolveQuota, utcDay } from './quota.js';
import { setWebsiteCors } from './publicCors.js';
import { authenticateSiteKey } from './authenticate.js';
import { siteAudience } from './siteAudience.js';
import { looksLikeBrowserId } from './tokens.js';

const bodySchema = z.object({
  browserId: z.string().refine(looksLikeBrowserId).optional(),
}).strict();

/** Tests replace the cache write to prove a failed update still denies the request. */
export const websiteResolveDeps = {
  markExpired: markVerificationExpired,
};

/**
 * Public resolve. The site key and the stored origin identify the installation.
 * CORS is applied only after that match. The body never includes an organization id.
 */
export async function handleWebsiteResolve(req: Request, res: Response): Promise<void> {
  try {
    await resolveWebsite(req, res);
  } catch (err) {
    logInfo('website resolve', { result: 'error', code: (err as { code?: string }).code ?? 'error' });
    if (!res.headersSent) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(500).json({ error: 'Request failed' });
    }
  }
}

async function resolveWebsite(req: Request, res: Response): Promise<void> {
  if (!await allowResolveIp(req, res)) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(429).json({ error: 'Rate limit exceeded' });
    return;
  }
  const parsed = bodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(400).json({ error: 'Invalid request' });
    return;
  }
  const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
  if (!site) {
    if (!await noteKeyFailure(req, res)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(429).json({ error: 'Rate limit exceeded' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(401).json({ error: 'Invalid site key' });
    return;
  }
  setWebsiteCors(res, site.origin);
  const now = new Date();
  const processEnv = processWebsiteEnvironment();
  if (!processEnv) {
    logInfo('website resolve', { installationId: site.installationId, result: 'environment_unset' });
    res.status(503).json({ error: 'Website environment is not configured', code: 'environment_unset' });
    return;
  }
  if (site.environment !== processEnv) {
    logInfo('website resolve', { installationId: site.installationId, result: 'environment_mismatch' });
    res.status(403).json({ error: 'This server does not serve that installation', code: 'environment_mismatch' });
    return;
  }
  if (site.status !== 'active') {
    const code = site.status === 'disabled' ? 'disabled' : 'not_active';
    logInfo('website resolve', { installationId: site.installationId, result: code });
    res.status(403).json({ error: 'Installation is not active', code });
    return;
  }
  if (!verificationOpen(site.verificationExpiresAt, now)) {
    try {
      await websiteResolveDeps.markExpired(site.organizationId, site.installationId, now);
    } catch {
      logInfo('website verification cache update failed', { installationId: site.installationId });
    }
    const code = site.verificationExpiresAt ? 'verification_expired' : 'verification_required';
    logInfo('website resolve', { installationId: site.installationId, result: code });
    res.status(403).json({ error: 'Domain verification is not current', code });
    return;
  }
  if (!await allowInstallMinute(site.installationId, res)) {
    res.status(429).json({ error: 'Rate limit exceeded', code: 'rate_limited' });
    return;
  }
  const allowed = await consumeResolveQuota(site.organizationId, site.installationId, utcDay(now), forSite(site.installationId, resolveInstallDayLimit()));
  if (!allowed) {
    logInfo('website resolve', { installationId: site.installationId, result: 'quota' });
    res.status(429).json({ error: 'Rate limit exceeded', code: 'quota_exceeded' });
    return;
  }
  const audience = await siteAudience(site, parsed.data.browserId, now);
  logInfo('website resolve', { installationId: site.installationId, result: audience });
  res.status(200).json({
    installationId: site.installationId,
    environment: site.environment,
    mode: site.mode,
    audience,
  });
}
