import type { NextFunction, Request, Response } from 'express';
import { getEngagePool, withApiKeyLookup, withEngageTenant } from '../db.js';
import { hashApiKey, looksLikeApiKey, type ApiKeyScope } from '../apiKeys.js';
import type { EngageUserContext } from '../types.js';
import { actorLabel, runAsActor } from '../actor.js';
import { engageUserRateLimit, platformAdminRateLimit } from '../rateLimit.js';
import { errorFields, logError } from '../log.js';

interface LookupRow {
  user_id: string;
  role: string;
  organization_id: string;
  org_slug: string;
  org_product: string;
}

type Failure = { status: number; error: string };

/**
 * Resolves the caller from the verified JWT (set upstream by optionalJwt). The organization comes from the
 * JWT claim and must equal the user row's organization. There is no default-organization fallback.
 */
async function resolveUser(req: Request): Promise<{ ok: true; user: EngageUserContext; product: string } | { ok: false; failure: Failure }> {
  const authUserId = req.userId;
  if (!authUserId) return { ok: false, failure: { status: 401, error: 'Authorization required' } };
  const claimOrg = req.jwtOrganizationId;
  if (!claimOrg) return { ok: false, failure: { status: 401, error: 'Token has no organization' } };

  const result = await getEngagePool().query<LookupRow>('SELECT * FROM engage.lookup_user($1)', [authUserId]);
  const row = result.rows[0];
  // 401, not 403: a person who was removed (LW-10) still holds a token for some minutes, and is signed out with this answer.
  if (!row) return { ok: false, failure: { status: 401, error: 'User not provisioned' } };
  if (row.organization_id !== claimOrg) return { ok: false, failure: { status: 403, error: 'Organization mismatch for this session' } };

  return {
    ok: true,
    product: row.org_product,
    user: {
      organizationId: row.organization_id,
      userId: row.user_id,
      authUserId,
      role: row.role,
      orgSlug: row.org_slug,
      product: row.org_product,
    },
  };
}

function fail(res: Response, failure: Failure): void {
  res.status(failure.status).json({ error: failure.error });
}

/**
 * The organization products that may use engage: a tenant (`engage`), and the platform organization once an operator
 * enabled it (`all`, ADR-016). A `workspace` organization never can, and an unknown value is refused.
 */
const ENGAGE_PRODUCTS: ReadonlySet<string> = new Set(['engage', 'all']);

export async function requireEngageUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const r = await resolveUser(req);
    if (!r.ok) return fail(res, r.failure);
    if (!ENGAGE_PRODUCTS.has(r.product)) return fail(res, { status: 403, error: 'Organization is not an engage tenant' });
    req.engageUser = r.user;
    // The audit log names who made each change (WP-31); a per-user limit follows the sign-in.
    runAsActor(actorLabel('user', r.user.userId), () => engageUserRateLimit(req, res, next));
  } catch (err) {
    logError('requireEngageUser failed', errorFields(err));
    res.status(500).json({ error: 'Authentication failed' });
  }
}

/** Use after requireEngageUser: only a tenant admin may continue. */
export function requireEngageAdmin(req: Request, res: Response, next: NextFunction): void {
  if (req.engageUser?.role !== 'admin') {
    res.status(403).json({ error: 'Admin role required' });
    return;
  }
  next();
}

/** Platform operators only: an admin of the platform organization. Used for tenant provisioning. */
export async function requirePlatformAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const r = await resolveUser(req);
    if (!r.ok) return fail(res, r.failure);
    const platformSlug = process.env.PLATFORM_ORG_SLUG?.trim() || 'messign';
    if (r.user.role !== 'admin' || r.user.orgSlug !== platformSlug) {
      return fail(res, { status: 403, error: 'Platform admin required' });
    }
    req.engageUser = r.user;
    runAsActor(actorLabel('platform_admin', r.user.userId), () => platformAdminRateLimit(req, res, next));
  } catch (err) {
    logError('requirePlatformAdmin failed', errorFields(err));
    res.status(500).json({ error: 'Authentication failed' });
  }
}

interface KeyRow {
  id: string;
  organization_id: string;
  scopes: string[];
  rate_limit_per_min: number;
  revoked_at: string | null;
  last_used_at: string | null;
}

/** Organization comes from the key record only, never from the request body or headers. */
export async function requireApiKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  const presented = req.header('x-api-key')?.trim();
  if (!presented || !looksLikeApiKey(presented)) {
    res.status(401).json({ error: 'API key required' });
    return;
  }
  try {
    const hash = hashApiKey(presented);
    const row = await withApiKeyLookup(hash, async (client) => {
      const r = await client.query<KeyRow>(
        'SELECT id, organization_id, scopes, rate_limit_per_min, revoked_at, last_used_at FROM engage.api_keys WHERE key_hash = $1',
        [hash],
      );
      return r.rows[0];
    });
    if (!row || row.revoked_at) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }
    const stale = !row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > 60_000;
    if (stale) {
      await withEngageTenant(row.organization_id, (client) =>
        client.query('UPDATE engage.api_keys SET last_used_at = now() WHERE id = $1', [row.id]),
      );
    }
    req.engageApiKey = { organizationId: row.organization_id, keyId: row.id, scopes: row.scopes as ApiKeyScope[], rateLimitPerMin: row.rate_limit_per_min };
    runAsActor(actorLabel('api_key', row.id), next);
  } catch (err) {
    logError('requireApiKey failed', errorFields(err));
    res.status(500).json({ error: 'Authentication failed' });
  }
}

export function requireScope(scope: ApiKeyScope) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.engageApiKey?.scopes.includes(scope)) {
      res.status(403).json({ error: `API key lacks scope ${scope}` });
      return;
    }
    next();
  };
}
