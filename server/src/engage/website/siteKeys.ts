import { withEngageTenant } from '../db.js';
import { WebsiteError } from './errors.js';
import { generateSiteKey } from './tokens.js';
import type { KeyView } from './installations.js';

export async function createSiteKey(orgId: string, userId: string, installationId: string, replacesId: string | null = null): Promise<{ view: KeyView; plaintext: string }> {
  const key = generateSiteKey();
  const row = await withEngageTenant(orgId, async (c) => {
    const inst = await c.query(`SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2`, [orgId, installationId]);
    if ((inst.rowCount ?? 0) === 0) return null;
    const r = await c.query<{ id: string; created_at: Date }>(
      `INSERT INTO engage.site_keys (organization_id, installation_id, key_prefix, key_hash, replaces_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at`,
      [orgId, installationId, key.prefix, key.hash, replacesId, userId],
    );
    return r.rows[0] ?? null;
  });
  if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
  return {
    plaintext: key.plaintext,
    view: { id: row.id, prefix: key.prefix, createdAt: row.created_at.toISOString(), revokedAt: null, lastUsedAt: null },
  };
}

/** Revoke every unrevoked key, then issue one replacement. One transaction. */
export async function rotateSiteKey(orgId: string, userId: string, installationId: string): Promise<{ view: KeyView; plaintext: string; revokedIds: string[] }> {
  const key = generateSiteKey();
  const row = await withEngageTenant(orgId, async (c) => {
    const inst = await c.query(`SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2 FOR UPDATE`, [orgId, installationId]);
    if ((inst.rowCount ?? 0) === 0) return null;
    const revoked = await c.query<{ id: string }>(
      `UPDATE engage.site_keys SET revoked_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND revoked_at IS NULL
        RETURNING id`,
      [orgId, installationId],
    );
    const replaces = revoked.rows[0]?.id ?? null;
    const r = await c.query<{ id: string; created_at: Date }>(
      `INSERT INTO engage.site_keys (organization_id, installation_id, key_prefix, key_hash, replaces_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at`,
      [orgId, installationId, key.prefix, key.hash, replaces, userId],
    );
    return { id: r.rows[0]!.id, createdAt: r.rows[0]!.created_at, revokedIds: revoked.rows.map((x) => x.id) };
  });
  if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
  return {
    plaintext: key.plaintext,
    revokedIds: row.revokedIds,
    view: { id: row.id, prefix: key.prefix, createdAt: row.createdAt.toISOString(), revokedAt: null, lastUsedAt: null },
  };
}

export async function revokeSiteKey(orgId: string, installationId: string, keyId: string): Promise<void> {
  const ok = await withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `UPDATE engage.site_keys SET revoked_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND revoked_at IS NULL`,
      [orgId, installationId, keyId],
    );
    return (r.rowCount ?? 0) > 0;
  });
  if (!ok) throw new WebsiteError(404, 'Site key not found', 'not_found');
}
