import { withEngageTenant, withSiteKeyLookup } from '../db.js';
import type { InstallationMode, InstallationStatus } from './installations.js';
import type { WebsiteEnvironment } from './environment.js';
import { hashEquals, looksLikeSiteKey, sha256Hex } from './tokens.js';

export interface ResolvedSite {
  organizationId: string;
  installationId: string;
  keyId: string;
  origin: string;
  environment: WebsiteEnvironment;
  mode: InstallationMode;
  status: InstallationStatus;
  verificationExpiresAt: Date | null;
}

/**
 * The tenant comes from the key row. A missing key, a revoked key and an origin that
 * does not exactly match the installation all look the same to the caller.
 */
export async function authenticateSiteKey(presented: string | undefined, originHeader: string | undefined): Promise<ResolvedSite | null> {
  const key = presented?.trim();
  if (!key || !looksLikeSiteKey(key) || !originHeader) return null;
  const hash = sha256Hex(key);
  const found = await withSiteKeyLookup(hash, async (c) => {
    const r = await c.query<{ id: string; organization_id: string; installation_id: string; revoked_at: Date | null; key_hash: string }>(
      `SELECT id, organization_id, installation_id, revoked_at, key_hash FROM engage.site_keys WHERE key_hash = $1`,
      [hash],
    );
    return r.rows[0] ?? null;
  });
  if (!found || found.revoked_at || !hashEquals(found.key_hash, key)) return null;
  const inst = await withEngageTenant(found.organization_id, async (c) => {
    const r = await c.query<{
      origin: string; environment: WebsiteEnvironment; mode: InstallationMode; status: InstallationStatus;
      verification_expires_at: Date | null;
    }>(
      `SELECT origin, environment, mode, status, verification_expires_at
         FROM engage.website_installations WHERE organization_id = $1 AND id = $2`,
      [found.organization_id, found.installation_id],
    );
    return r.rows[0] ?? null;
  });
  if (!inst || inst.origin !== originHeader) return null;
  const stale = await withEngageTenant(found.organization_id, async (c) => {
    const r = await c.query<{ last_used_at: Date | null }>(`SELECT last_used_at FROM engage.site_keys WHERE id = $1`, [found.id]);
    const last = r.rows[0]?.last_used_at;
    if (last && Date.now() - last.getTime() < 60_000) return false;
    await c.query(`UPDATE engage.site_keys SET last_used_at = now() WHERE id = $1`, [found.id]);
    return true;
  }).catch(() => false);
  void stale;
  return {
    organizationId: found.organization_id,
    installationId: found.installation_id,
    keyId: found.id,
    origin: inst.origin,
    environment: inst.environment,
    mode: inst.mode,
    status: inst.status,
    verificationExpiresAt: inst.verification_expires_at,
  };
}
