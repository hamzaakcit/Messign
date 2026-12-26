import * as webpush from 'web-push';
import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { decryptSecrets, encryptSecrets, loadKeyring, type Binding } from '../crypto.js';

/**
 * One VAPID key pair per installation (Phase 7 architecture doc, decided 2026-11-30), generated the first
 * time it's needed and stored encrypted the same way as channel credentials (ADR-006) — the `Binding` here
 * is generic (organization + an id), so the installation id stands in for an account id with no new crypto.
 * The VAPID subject (RFC 8292) is only needed to actually send a push, so it belongs to Phase 7c, not here.
 */

function bindingFor(organizationId: string, installationId: string): Binding {
  return { organizationId, accountId: installationId };
}

export class VapidSubjectUnsetError extends Error {
  constructor() {
    super('ENGAGE_VAPID_SUBJECT is not set.');
    this.name = 'VapidSubjectUnsetError';
  }
}

/** A `mailto:` or `https:` URL, as the Web Push subject (RFC 8292). Used by Phase 7c's dispatch job to
 * identify this deployment to push services — never per-tenant, since it's the sender of the protocol
 * message, not the tenant's own brand. */
export function vapidSubject(env: NodeJS.ProcessEnv = process.env): string {
  const subject = env.ENGAGE_VAPID_SUBJECT?.trim();
  if (!subject || !/^(mailto:|https:)/.test(subject)) throw new VapidSubjectUnsetError();
  return subject;
}

/**
 * The installation's VAPID public key, generating the pair on first use. The insert runs under a savepoint
 * (same idempotency pattern as events.ts's insertOne): a concurrent caller losing the primary-key race rolls
 * back to the savepoint, not the whole transaction, and reads back what the winner just created. Takes an
 * existing client so a caller already inside its own withEngageTenant transaction (Phase 7d's campaign
 * readiness check) composes with it instead of opening a second, unrelated transaction.
 */
export async function ensureVapidKeysOn(c: PoolClient, organizationId: string, installationId: string): Promise<string> {
  const existing = await c.query<{ public_key: string }>(
    `SELECT public_key FROM engage.website_push_vapid_keys WHERE organization_id = $1 AND installation_id = $2`,
    [organizationId, installationId],
  );
  if (existing.rows[0]) return existing.rows[0].public_key;

  const pair = webpush.generateVAPIDKeys();
  const sealed = encryptSecrets({ privateKey: pair.privateKey }, bindingFor(organizationId, installationId));
  await c.query('SAVEPOINT vapid_key_insert');
  try {
    await c.query(
      `INSERT INTO engage.website_push_vapid_keys
         (organization_id, installation_id, public_key, secret_ciphertext, wrapped_data_key, key_id, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [organizationId, installationId, pair.publicKey, sealed.secretCiphertext, sealed.wrappedDataKey, sealed.keyId, sealed.fingerprint],
    );
    await c.query('RELEASE SAVEPOINT vapid_key_insert');
    return pair.publicKey;
  } catch (err) {
    if ((err as { code?: string }).code !== '23505') throw err;
    await c.query('ROLLBACK TO SAVEPOINT vapid_key_insert');
    const retry = await c.query<{ public_key: string }>(
      `SELECT public_key FROM engage.website_push_vapid_keys WHERE organization_id = $1 AND installation_id = $2`,
      [organizationId, installationId],
    );
    if (!retry.rows[0]) throw err;
    return retry.rows[0].public_key;
  }
}

export async function getOrCreateVapidPublicKey(organizationId: string, installationId: string): Promise<string> {
  return withEngageTenant(organizationId, (c) => ensureVapidKeysOn(c, organizationId, installationId));
}

export interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

/** The full pair for sending (Phase 7c). Never exposed to a dashboard API or the SDK. */
export async function loadVapidKeys(organizationId: string, installationId: string): Promise<VapidKeyPair | null> {
  return withEngageTenant(organizationId, (c) => loadVapidKeysOn(c, organizationId, installationId));
}

export async function loadVapidKeysOn(c: PoolClient, organizationId: string, installationId: string): Promise<VapidKeyPair | null> {
  const r = await c.query<{ public_key: string; secret_ciphertext: Buffer; wrapped_data_key: Buffer; key_id: string }>(
    `SELECT public_key, secret_ciphertext, wrapped_data_key, key_id
       FROM engage.website_push_vapid_keys WHERE organization_id = $1 AND installation_id = $2`,
    [organizationId, installationId],
  );
  const row = r.rows[0];
  if (!row) return null;
  const secrets = decryptSecrets(
    { secretCiphertext: row.secret_ciphertext, wrappedDataKey: row.wrapped_data_key, keyId: row.key_id },
    bindingFor(organizationId, installationId),
    loadKeyring(),
  );
  return { publicKey: row.public_key, privateKey: secrets.privateKey! };
}
