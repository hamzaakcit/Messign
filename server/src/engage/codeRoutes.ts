import { Router, type Response } from 'express';
import { requireEngageAdmin, requireEngageUser } from './middleware/auth.js';
import { errorFields, logError, logInfo } from './log.js';
import { addCodes, CodeInputError, CodeListNotFoundError, createCodeList, listCodeLists, removeFreeCodes } from './codes/codes.js';
import { requestJourneyTick } from './journeys/journeyJob.js';
import './types.js';

/** Lists of discount codes (PX-11). Only counts are ever answered: the codes themselves are worth money and stay on the server. */
export const codeRouter = Router();

function fail(res: Response, err: unknown): void {
  if (err instanceof CodeInputError) return void res.status(400).json({ error: err.message });
  if (err instanceof CodeListNotFoundError) return void res.status(404).json({ error: err.message });
  logError('code list request failed', errorFields(err));
  res.status(500).json({ error: 'Request failed' });
}
const body = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? b as Record<string, unknown> : {});

codeRouter.get('/', requireEngageUser, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ lists: await listCodeLists(req.engageUser!.organizationId) });
  } catch (err) { fail(res, err); }
});

codeRouter.post('/', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const out = await createCodeList(req.engageUser!.organizationId, req.engageUser!.userId, body(req.body));
    logInfo('code list created', { listId: out.list.id, added: out.added });
    res.status(201).json(out);
  } catch (err) { fail(res, err); }
});

codeRouter.post('/:id/codes', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const out = await addCodes(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!, body(req.body).codes);
    if (out.added) requestJourneyTick();
    logInfo('codes added', { listId: out.list.id, added: out.added });
    res.json(out);
  } catch (err) { fail(res, err); }
});

codeRouter.delete('/:id/unused', requireEngageUser, requireEngageAdmin, async (req, res) => {
  try {
    const out = await removeFreeCodes(req.engageUser!.organizationId, req.engageUser!.userId, req.params.id!);
    logInfo('unused codes removed', { listId: out.list.id, removed: out.removed });
    res.json(out);
  } catch (err) { fail(res, err); }
});
