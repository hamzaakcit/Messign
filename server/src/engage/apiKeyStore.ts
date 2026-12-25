import type { PoolClient } from 'pg';
import { generateApiKey, type ApiKeyScope } from './apiKeys.js';
import { withEngageTenant } from './db.js';

/**
 * Create, list and revoke a shop's API keys (WP-41). Shared by the platform-admin route and `npm run engage:api-key`.
 * The audit entry is written by the database itself (trigger `audit_api_keys`, migration 158), in the same transaction.
 * Every function returns null when the organization is not an engage tenant, so a mistyped id is not read as "no keys".
 */
export interface CreatedApiKey {
  id: string;
  name: string;
  scopes: ApiKeyScope[];
  prefix: string;
  /** Shown to the operator once. Never stored and never logged. */
  plaintext: string;
}

export interface ApiKeyListing {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
}

export type RevokeResult = 'revoked' | 'already_revoked' | 'not_found';

/** The trimmed name, or null when it is not 1-100 characters. */
export function parseApiKeyName(input: unknown): string | null {
  const name = typeof input === 'string' ? input.trim() : '';
  return name.length >= 1 && name.length <= 100 ? name : null;
}

async function isTenant(client: PoolClient, orgId: string): Promise<boolean> {
  const r = await client.query('SELECT 1 FROM engage.tenant_settings WHERE organization_id = $1', [orgId]);
  return (r.rowCount ?? 0) > 0;
}

/** `createdBy` is the signed-in user, or null for the operator script (the audit log then names the script). */
export async function createApiKey(orgId: string, input: { name: string; scopes: ApiKeyScope[]; createdBy: string | null }): Promise<CreatedApiKey | null> {
  const key = generateApiKey();
  return withEngageTenant(orgId, async (client) => {
    if (!(await isTenant(client, orgId))) return null;
    const r = await client.query<{ id: string }>(
      `INSERT INTO engage.api_keys (organization_id, name, key_prefix, key_hash, scopes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [orgId, input.name, key.prefix, key.hash, input.scopes, input.createdBy],
    );
    return { id: r.rows[0]!.id, name: input.name, scopes: input.scopes, prefix: key.prefix, plaintext: key.plaintext };
  });
}

/** Newest first, revoked ones included. Never selects the hash. */
export async function listApiKeys(orgId: string): Promise<ApiKeyListing[] | null> {
  return withEngageTenant(orgId, async (client) => {
    if (!(await isTenant(client, orgId))) return null;
    const r = await client.query<ApiKeyListing>(
      `SELECT id, name, key_prefix AS prefix, scopes, created_at AS "createdAt", last_used_at AS "lastUsedAt", revoked_at AS "revokedAt"
         FROM engage.api_keys WHERE organization_id = $1 ORDER BY created_at DESC, id`,
      [orgId],
    );
    return r.rows;
  });
}

/** Takes effect on the key's next request. There is no way back: create a new key instead. */
export async function revokeApiKey(orgId: string, id: string): Promise<RevokeResult | null> {
  return withEngageTenant(orgId, async (client) => {
    if (!(await isTenant(client, orgId))) return null;
    const done = await client.query('UPDATE engage.api_keys SET revoked_at = now() WHERE organization_id = $1 AND id = $2 AND revoked_at IS NULL', [orgId, id]);
    if ((done.rowCount ?? 0) > 0) return 'revoked';
    const known = await client.query('SELECT 1 FROM engage.api_keys WHERE organization_id = $1 AND id = $2', [orgId, id]);
    return (known.rowCount ?? 0) > 0 ? 'already_revoked' : 'not_found';
  });
}
