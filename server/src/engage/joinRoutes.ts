import { Router, type NextFunction, type Request, type Response } from 'express';
import { clientAddress } from './clientAddress.js';
import { errorFields, logError } from './log.js';
import { createKeyRateLimiter } from './rateLimit.js';
import { invitationHash, invitationOf, join, TeamError } from './settings/team.js';

/**
 * Joining a shop with an invitation (LW-10, ADR-069): /api/engage/join. No user and no API key: the secret of the link is the
 * credential. It comes in the body, never in an address, so that no log and no proxy on the way keeps it.
 *   POST /look  what the page shows: the shop, the address, the role and who invites. Changes nothing.
 *   POST /      makes the account with the name and the password this person chose, and uses the invitation up.
 * A link that was used, taken back, replaced, made up or is too old gets the same answer.
 */

declare module 'express-serve-static-core' {
  interface Request { invitationHash?: string }
}

export const joinRouter = Router();

const perClient = createKeyRateLimiter({
  limit: Number(process.env.ENGAGE_JOIN_RATE_LIMIT) > 0 ? Number(process.env.ENGAGE_JOIN_RATE_LIMIT) : 30,
  windowMs: 60_000, key: clientAddress, message: 'Too many requests',
});

function fail(res: Response, err: unknown): void {
  if (err instanceof TeamError) return void res.status(err.status).json({ error: err.message, code: err.code });
  logError('joining failed', errorFields(err));
  res.status(500).json({ error: 'Request failed' });
}

const bodyOf = (req: Request): Record<string, unknown> => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body as Record<string, unknown> : {});

/** The stand-in for authentication on these routes: only something that can be one of our links gets further. */
export function requireInvitationLink(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  const hash = invitationHash(bodyOf(req).token);
  if (!hash) return fail(res, new TeamError('link_gone'));
  req.invitationHash = hash;
  next();
}

joinRouter.post('/look', requireInvitationLink, perClient, async (req, res) => {
  try {
    res.json(await invitationOf(req.invitationHash!));
  } catch (err) { fail(res, err); }
});

joinRouter.post('/', requireInvitationLink, perClient, async (req, res) => {
  try {
    res.status(201).json(await join(req.invitationHash!, bodyOf(req)));
  } catch (err) { fail(res, err); }
});
