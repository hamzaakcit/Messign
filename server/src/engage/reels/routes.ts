import { Router, type Request, type Response } from 'express';
import { logError } from '../log.js';
import { requireEngageAdmin, requireEngageUser } from '../middleware/auth.js';
import { accessReelVideo, getReelOptions, listReelVideos, listSavedReels, platformReelKey, refreshReelVideo, setReelSettings, startReelVideo } from './jobs.js';
import { ReelError, uuid } from './profiles.js';

export const reelVideoRouter = Router();
reelVideoRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      for (const field of ['contentId', 'jobId'] as const) {
        const value = req.params[field];
        if (value !== undefined && !uuid.test(value)) throw new ReelError(404, 'Reel video not found.');
      }
      await fn(req, res);
    } catch (error) {
      if (error instanceof ReelError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      logError('reel video operation failed', { errorName: error instanceof Error ? error.name : 'unknown' });
      res.status(500).json({ error: 'The Reel video operation could not be completed.' });
    }
  };
}

reelVideoRouter.get('/library', requireEngageUser, handle(async (req, res) => {
  const { before } = req.query;
  if (before !== undefined && (typeof before !== 'string' || !uuid.test(before))) {
    throw new ReelError(400, 'Invalid Reel library cursor.');
  }
  res.json(await listSavedReels(req.engageUser!.organizationId, before));
}));

reelVideoRouter.get('/:contentId/:jobId/access', requireEngageUser, handle(async (req, res) => {
  res.json(await accessReelVideo(req.engageUser!.organizationId, req.params.contentId!, req.params.jobId!));
}));

reelVideoRouter.use((_req, res, next) => {
  if (process.env.ENGAGE_REELS_ENABLED !== 'true') {
    res.status(404).json({ error: 'Reel video generation is unavailable.' });
    return;
  }
  next();
});

reelVideoRouter.put('/settings', requireEngageUser, requireEngageAdmin, handle(async (req, res) => {
  await setReelSettings(req.engageUser!.organizationId, req.body);
  res.json({ configured: true });
}));

reelVideoRouter.get('/options', requireEngageUser, handle(async (req, res) => {
  const user = req.engageUser!;
  res.json({ ...await getReelOptions(user.organizationId, platformReelKey(user.orgSlug)), canConfigure: user.role === 'admin' });
}));

reelVideoRouter.get('/:contentId', requireEngageUser, handle(async (req, res) => {
  const user = req.engageUser!;
  const view = await listReelVideos(user.organizationId, req.params.contentId!, platformReelKey(user.orgSlug));
  res.json({ ...view, canConfigure: user.role === 'admin' });
}));

reelVideoRouter.post('/:contentId', requireEngageUser, requireEngageAdmin, handle(async (req, res) => {
  const user = req.engageUser!;
  const job = await startReelVideo(user.organizationId, user.userId, req.params.contentId!, req.body, platformReelKey(user.orgSlug));
  res.status(202).json({ job });
}));

reelVideoRouter.post('/:contentId/:jobId/refresh', requireEngageUser, handle(async (req, res) => {
  const job = await refreshReelVideo(req.engageUser!.organizationId, req.params.contentId!, req.params.jobId!, platformReelKey(req.engageUser!.orgSlug));
  res.json({ job });
}));
