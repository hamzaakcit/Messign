import { Router, type Response } from 'express';
import { errorFields, logError } from './log.js';
import { requireEngageUser } from './middleware/auth.js';
import { WebsiteError } from './website/errors.js';
import { listWork, type WorkKind } from './work/list.js';
import { numberOf } from './work/numbers.js';
import { pictureOf } from './work/pictures.js';
import './types.js';

/**
 * The one list of everything a shop makes (LW-11, ADR-070). Everybody in the shop reads it; what is done about a thing goes
 * through the routes that thing already has. No customer is in any of the answers.
 */
export const workRouter = Router();

const KINDS: readonly WorkKind[] = ['design', 'email', 'automatic', 'popup', 'notification'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(res: Response, err: unknown): void {
  if (err instanceof WebsiteError) return void res.status(err.status).json({ error: err.message, code: err.code });
  logError('work request failed', errorFields(err));
  res.status(500).json({ error: 'Request failed' });
}
/** The kind comes out of our own list and not out of the address: it chooses which function runs. */
function thing(params: { kind?: string; id?: string }): [WorkKind, string] {
  const kind = KINDS.find((k) => k === params.kind);
  if (!kind || !UUID_RE.test(params.id ?? '')) throw new WebsiteError(404, 'There is nothing with this id', 'not_found');
  return [kind, params.id!];
}

workRouter.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

workRouter.get('/', requireEngageUser, async (req, res) => {
  try { res.json(await listWork(req.engageUser!.organizationId)); } catch (err) { fail(res, err); }
});

workRouter.get('/:kind/:id/picture', requireEngageUser, async (req, res) => {
  try { res.json({ picture: await pictureOf(req.engageUser!.organizationId, ...thing(req.params)) }); } catch (err) { fail(res, err); }
});

workRouter.get('/:kind/:id/number', requireEngageUser, async (req, res) => {
  try { res.json(await numberOf(req.engageUser!.organizationId, ...thing(req.params))); } catch (err) { fail(res, err); }
});
