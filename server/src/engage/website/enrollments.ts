import { withEngageTenant } from '../db.js';
import { WebsiteError } from './errors.js';
import { cleanLabel } from './installations.js';
import { generateBrowserId, sha256Hex } from './tokens.js';

export interface EnrollmentView {
  id: string;
  prefix: string;
  label: string | null;
  createdAt: string;
  revokedAt: string | null;
}

/** Server-generated id, stored as a hash, bound to one installation. The plaintext is returned once. */
export async function createEnrollment(orgId: string, userId: string, installationId: string, label: unknown): Promise<EnrollmentView & { browserId: string }> {
  const note = cleanLabel(label);
  const id = generateBrowserId();
  const row = await withEngageTenant(orgId, async (c) => {
    const inst = await c.query(`SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2`, [orgId, installationId]);
    if ((inst.rowCount ?? 0) === 0) return null;
    const r = await c.query<{ id: string; created_at: Date }>(
      `INSERT INTO engage.installation_test_enrollments
         (organization_id, installation_id, browser_prefix, browser_id_hash, label, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at`,
      [orgId, installationId, id.prefix, id.hash, note, userId],
    );
    return r.rows[0] ?? null;
  });
  if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
  return { id: row.id, prefix: id.prefix, label: note, createdAt: row.created_at.toISOString(), revokedAt: null, browserId: id.plaintext };
}

export async function listEnrollments(orgId: string, installationId: string): Promise<EnrollmentView[]> {
  return withEngageTenant(orgId, async (c) => {
    const inst = await c.query(`SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2`, [orgId, installationId]);
    if ((inst.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Installation not found', 'not_found');
    const r = await c.query<{ id: string; browser_prefix: string; label: string | null; created_at: Date; revoked_at: Date | null }>(
      `SELECT id, browser_prefix, label, created_at, revoked_at FROM engage.installation_test_enrollments
        WHERE organization_id = $1 AND installation_id = $2 ORDER BY created_at DESC`,
      [orgId, installationId],
    );
    return r.rows.map((e) => ({
      id: e.id, prefix: e.browser_prefix, label: e.label,
      createdAt: e.created_at.toISOString(), revokedAt: e.revoked_at ? e.revoked_at.toISOString() : null,
    }));
  });
}

export async function revokeEnrollment(orgId: string, installationId: string, enrollmentId: string): Promise<void> {
  const ok = await withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `UPDATE engage.installation_test_enrollments SET revoked_at = now()
        WHERE organization_id = $1 AND installation_id = $2 AND id = $3 AND revoked_at IS NULL`,
      [orgId, installationId, enrollmentId],
    );
    return (r.rowCount ?? 0) > 0;
  });
  if (!ok) throw new WebsiteError(404, 'Enrollment not found', 'not_found');
}

export async function enrollmentActive(orgId: string, installationId: string, browserId: string): Promise<boolean> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `SELECT 1 FROM engage.installation_test_enrollments
        WHERE organization_id = $1 AND installation_id = $2 AND browser_id_hash = $3 AND revoked_at IS NULL`,
      [orgId, installationId, sha256Hex(browserId)],
    );
    return (r.rowCount ?? 0) > 0;
  });
}
