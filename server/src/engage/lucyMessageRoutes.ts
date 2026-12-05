import { Router, type Response } from 'express';
import { AiBudgetExceededError, generateText } from '../services/ai/gateway.js';
import { requireEngageAdmin, requireEngageUser } from './middleware/auth.js';
import { draftLucyMessages, lucyMessageRevision, lucyMessageTurn, LucyMessageError, reviseLucyMessage } from './copy/lucyMessages.js';
import './types.js';

export const lucyMessageRouter = Router();
lucyMessageRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function modelFor(tenantId: string) {
  return (systemPrompt: string, prompt: string) => generateText({ tier: 'fast', tenantId, systemPrompt, prompt, maxTokens: 3000, temperature: 0.4 });
}

function fail(res: Response, err: unknown): void {
  if (err instanceof LucyMessageError) { res.status(err.status).json({ error: err.message }); return; }
  if (err instanceof AiBudgetExceededError) { res.status(402).json({ error: 'The workspace AI budget is used up.' }); return; }
  res.status(502).json({ error: 'Lucy is temporarily unavailable. Try again.' });
}

lucyMessageRouter.post('/turn', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const input = lucyMessageTurn.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: 'Enter a campaign brief or an answer.' }); return; }
  try {
    res.json(await draftLucyMessages(input.data, modelFor(req.engageUser!.organizationId)));
  } catch (err) { fail(res, err); }
});

lucyMessageRouter.post('/revise', requireEngageUser, requireEngageAdmin, async (req, res) => {
  const input = lucyMessageRevision.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: 'Choose a draft and enter a revision instruction.' }); return; }
  try {
    res.json({ draft: await reviseLucyMessage(input.data, modelFor(req.engageUser!.organizationId)) });
  } catch (err) { fail(res, err); }
});
