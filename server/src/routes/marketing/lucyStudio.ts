import { Router } from 'express';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import type { ReimbursementRequest } from '../../middleware/reimbursementAuth.js';
import { buildCtx } from './common.js';
import { buildCallLLM } from '../../services/marketing/batchService.js';
import { buildLucyChatCall } from '../../services/marketing/lucyChatModel.js';
import {
  draftLucyStudioContent, draftLucyStudioTurn, LucyStudioError, lucyDraftBriefText, lucyDraftSchema, lucyTurnSchema,
} from '../../services/marketing/lucyStudio.js';
import { CaptionDraftError } from '../../services/marketing/offerCaption.js';
import { createLucyDraft, getLucyDraft } from '../../dal/marketing/content.js';

const router = Router();

function reportError(res: Response, error: unknown) {
  if (error instanceof LucyStudioError || error instanceof CaptionDraftError) {
    res.status(error.status).json({ error: error.message });
    return;
  }

  const detail = error instanceof Error ? error.message : '';
  // Surface Email Studio / engage cutover failures instead of a generic 502.
  if (/ENGAGE_DATABASE_URL/i.test(detail)) {
    res.status(502).json({
      error: 'Email Studio needs a local ENGAGE_DATABASE_URL (loopback). Remote engage credentials are blocked in this process.',
    });
    return;
  }
  if (/ai_email_projects|ai_email_generations|relation .* does not exist/i.test(detail)) {
    res.status(502).json({
      error: 'Email Studio tables are missing. Apply migration 161 on this database via the release path, then try again.',
    });
    return;
  }
  if (/ECONNREFUSED|Redis|ENOENT.*redis/i.test(detail)) {
    res.status(502).json({
      error: 'Email Studio could not reach Redis. Start Redis locally, then try again.',
    });
    return;
  }

  console.error(
    '[lucy-studio] request failed',
    error instanceof Error ? `${error.name}: ${error.message}` : 'unknown',
  );
  res.status(502).json({ error: 'Lucy could not complete the request. Try again.' });
}

router.post('/turn', async (req: ReimbursementRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const org = buildCtx(req).organizationId;
  if (!org) { res.status(403).json({ error: 'Organization required.' }); return; }
  const input = lucyTurnSchema.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: 'Enter a short brief or start a new conversation.' }); return; }
  try {
    res.json(await draftLucyStudioTurn(input.data, buildLucyChatCall(org)));
  } catch (error) { reportError(res, error); }
});

router.post('/draft', async (req: ReimbursementRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const ctx = buildCtx(req);
  const org = ctx.organizationId;
  if (!org) { res.status(403).json({ error: 'Organization required.' }); return; }
  const input = lucyDraftSchema.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: 'Lucy needs a complete brief before creating a draft.' }); return; }
  try {
    const { requestId, shop, brief } = input.data;
    lucyDraftBriefText(shop, brief);
    const fingerprint = `lucy-brief:${createHash('sha256').update(JSON.stringify({ shop, brief })).digest('hex')}`;
    const existing = await getLucyDraft(ctx, requestId);
    if (existing && !existing.offer.tags.includes(fingerprint)) {
      res.status(409).json({ error: 'That draft request was already used. Confirm the updated brief again.' });
      return;
    }
    if (existing) { res.json(existing); return; }
    const { offer, draft } = await draftLucyStudioContent({ ...ctx, organizationId: org }, input.data, buildCallLLM(org));
    const result = await createLucyDraft(ctx, requestId, { ...offer, tags: [...(offer.tags ?? []), fingerprint] }, draft);
    if (!result.offer.tags.includes(fingerprint)) {
      res.status(409).json({ error: 'That draft request was already used. Confirm the updated brief again.' });
      return;
    }
    res.status(201).json(result);
  } catch (error) { reportError(res, error); }
});

export default router;
