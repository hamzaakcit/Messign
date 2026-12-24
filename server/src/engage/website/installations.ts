import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { assertSameEnvironment, type WebsiteEnvironment } from './environment.js';
import { WebsiteError } from './errors.js';
import { canonicalOrigin } from './origin.js';
import { verificationOpen } from './audience.js';

export type InstallationMode = 'test' | 'live';
export type InstallationStatus = 'pending' | 'active' | 'disabled';
export type VerificationStatus = 'unverified' | 'verified' | 'expired';

export interface KeyView {
  id: string;
  prefix: string;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

export interface InstallationView {
  id: string;
  origin: string;
  environment: WebsiteEnvironment;
  mode: InstallationMode;
  status: InstallationStatus;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  verificationExpiresAt: string | null;
  /** Where the proof that passed was found, and is looked for again. Null when none is remembered. */
  verificationMethod: 'dns' | 'file' | null;
  challengeExpiresAt: string | null;
  activatedAt: string | null;
  disabledAt: string | null;
  label: string | null;
  createdAt: string;
  updatedAt: string;
  keys: KeyView[];
}

interface InstRow {
  id: string;
  organization_id: string;
  origin: string;
  environment: WebsiteEnvironment;
  mode: InstallationMode;
  status: InstallationStatus;
  verification_status: VerificationStatus;
  verified_at: Date | null;
  verification_expires_at: Date | null;
  verification_proof_method: 'dns' | 'file' | null;
  verification_challenge_hash: string | null;
  verification_challenge_expires_at: Date | null;
  verification_challenge_set_at: Date | null;
  activated_at: Date | null;
  disabled_at: Date | null;
  label: string | null;
  created_at: Date;
  updated_at: Date;
}

const COLS = `id, organization_id, origin, environment, mode, status, verification_status, verified_at,
  verification_expires_at, verification_proof_method, verification_challenge_hash, verification_challenge_expires_at, verification_challenge_set_at,
  activated_at, disabled_at, label, created_at, updated_at`;

function iso(v: Date | null): string | null {
  return v ? v.toISOString() : null;
}

export function toView(row: InstRow, keys: KeyView[]): InstallationView {
  return {
    id: row.id, origin: row.origin, environment: row.environment, mode: row.mode, status: row.status,
    // The timestamp is what counts (audience.ts). The stored status can lag behind it, and always does for a live website.
    verificationStatus: row.verification_status === 'verified' && !verificationOpen(row.verification_expires_at, new Date()) ? 'expired' : row.verification_status, verifiedAt: iso(row.verified_at),
    verificationExpiresAt: iso(row.verification_expires_at), verificationMethod: row.verification_proof_method, challengeExpiresAt: iso(row.verification_challenge_expires_at),
    activatedAt: iso(row.activated_at), disabledAt: iso(row.disabled_at), label: row.label,
    createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), keys,
  };
}

async function keysFor(c: PoolClient, orgId: string, installationId: string): Promise<KeyView[]> {
  const r = await c.query<{ id: string; key_prefix: string; created_at: Date; revoked_at: Date | null; last_used_at: Date | null }>(
    `SELECT id, key_prefix, created_at, revoked_at, last_used_at FROM engage.site_keys
      WHERE organization_id = $1 AND installation_id = $2 ORDER BY created_at DESC`,
    [orgId, installationId],
  );
  return r.rows.map((k) => ({
    id: k.id, prefix: k.key_prefix, createdAt: k.created_at.toISOString(),
    revokedAt: iso(k.revoked_at), lastUsedAt: iso(k.last_used_at),
  }));
}

function pgConstraint(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string };
  return e.code === '23505' ? e.constraint ?? 'unique' : null;
}

export async function createInstallation(orgId: string, userId: string, input: { origin: unknown; environment: WebsiteEnvironment; label?: unknown }, now = new Date()): Promise<InstallationView> {
  assertSameEnvironment(input.environment);
  const origin = canonicalOrigin(input.origin, input.environment);
  const label = cleanLabel(input.label);
  try {
    return await withEngageTenant(orgId, async (c) => {
      const r = await c.query<InstRow>(
        `INSERT INTO engage.website_installations (organization_id, origin, environment, label, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING ${COLS}`,
        [orgId, origin, input.environment, label, userId, now],
      );
      return toView(r.rows[0]!, []);
    });
  } catch (err) {
    const constraint = pgConstraint(err);
    if (constraint) throw new WebsiteError(409, 'An installation for this origin and environment already exists', 'installation_exists');
    throw err;
  }
}

export async function listInstallations(orgId: string): Promise<InstallationView[]> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query<InstRow>(`SELECT ${COLS} FROM engage.website_installations WHERE organization_id = $1 ORDER BY created_at DESC`, [orgId]);
    const out: InstallationView[] = [];
    for (const row of r.rows) out.push(toView(row, await keysFor(c, orgId, row.id)));
    return out;
  });
}

export async function getInstallation(orgId: string, id: string): Promise<InstallationView> {
  return withEngageTenant(orgId, async (c) => {
    const row = await load(c, orgId, id, false);
    if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
    return toView(row, await keysFor(c, orgId, row.id));
  });
}

export async function loadInstallation(orgId: string, id: string, lock: boolean): Promise<InstRow | null> {
  return withEngageTenant(orgId, (c) => load(c, orgId, id, lock));
}

async function load(c: PoolClient, orgId: string, id: string, lock: boolean): Promise<InstRow | null> {
  const r = await c.query<InstRow>(`SELECT ${COLS} FROM engage.website_installations WHERE organization_id = $1 AND id = $2${lock ? ' FOR UPDATE' : ''}`, [orgId, id]);
  return r.rows[0] ?? null;
}

/**
 * pending or disabled → active when the verification window is still open.
 * Does not change mode. Active + open window is idempotent.
 */
export async function activateInstallation(orgId: string, id: string, now = new Date()): Promise<InstallationView> {
  return withEngageTenant(orgId, async (c) => {
    const row = await load(c, orgId, id, true);
    if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
    if (!verificationOpen(row.verification_expires_at, now)) {
      throw new WebsiteError(409, 'Domain verification is not current', 'verification_required');
    }
    if (row.status === 'active') return toView(row, await keysFor(c, orgId, id));
    try {
      const r = await c.query<InstRow>(
        `UPDATE engage.website_installations
            SET status = 'active', activated_at = $3, updated_at = $3
          WHERE organization_id = $1 AND id = $2
          RETURNING ${COLS}`,
        [orgId, id, now],
      );
      return toView(r.rows[0]!, await keysFor(c, orgId, id));
    } catch (err) {
      if (pgConstraint(err) === 'website_installations_one_active_origin') {
        throw new WebsiteError(409, 'Another installation is already active for this origin', 'origin_active_elsewhere');
      }
      throw err;
    }
  });
}

/** Disabled installations cannot deliver. Live mode is cleared so a later activation cannot resume it. */
export async function disableInstallation(orgId: string, id: string, now = new Date()): Promise<InstallationView> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query<InstRow>(
      `UPDATE engage.website_installations
          SET status = 'disabled', mode = 'test', disabled_at = $3, updated_at = $3
        WHERE organization_id = $1 AND id = $2
        RETURNING ${COLS}`,
      [orgId, id, now],
    );
    const row = r.rows[0];
    if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
    return toView(row, await keysFor(c, orgId, id));
  });
}

export async function setInstallationMode(orgId: string, id: string, mode: InstallationMode, now = new Date()): Promise<InstallationView> {
  return withEngageTenant(orgId, async (c) => {
    const row = await load(c, orgId, id, true);
    if (!row) throw new WebsiteError(404, 'Installation not found', 'not_found');
    if (row.status === 'disabled') throw new WebsiteError(409, 'Installation is disabled', 'disabled');
    if (mode === 'live') {
      if (row.status !== 'active') throw new WebsiteError(409, 'Installation is not active', 'not_active');
      if (!verificationOpen(row.verification_expires_at, now)) {
        throw new WebsiteError(409, 'Domain verification is not current', 'verification_required');
      }
    }
    const r = await c.query<InstRow>(
      `UPDATE engage.website_installations SET mode = $3, updated_at = $4 WHERE organization_id = $1 AND id = $2 RETURNING ${COLS}`,
      [orgId, id, mode, now],
    );
    return toView(r.rows[0]!, await keysFor(c, orgId, id));
  });
}

/**
 * Best-effort cache update. Callers still deny when the timestamp is past if this throws. A live website is left as it
 * is: the table does not allow `live` with an expired status, and it goes back to live once the domain is proven again.
 */
export async function markVerificationExpired(orgId: string, id: string, now = new Date()): Promise<void> {
  await withEngageTenant(orgId, (c) => c.query(
    `UPDATE engage.website_installations
        SET verification_status = 'expired', updated_at = $3
      WHERE organization_id = $1 AND id = $2
        AND verification_status = 'verified'
        AND mode <> 'live'
        AND verification_expires_at IS NOT NULL
        AND verification_expires_at <= $3`,
    [orgId, id, now],
  ));
}

export function cleanLabel(label: unknown): string | null {
  if (label === undefined || label === null) return null;
  if (typeof label !== 'string') throw new WebsiteError(400, 'Label is invalid', 'label_invalid');
  const v = label.trim();
  if (v.length < 1 || v.length > 100) throw new WebsiteError(400, 'Label is invalid', 'label_invalid');
  return v;
}

export type { InstRow };
