import { createHmac, randomBytes } from 'crypto';
import type { PoolClient } from 'pg';
import { decryptSecrets, encryptSecrets, loadKeyring, rewrapDataKey, type Keyring } from './crypto.js';

/**
 * What stays of an erased customer's addresses and customer ID (WP-35, ADR-034): a keyed hash, so an address that comes
 * back is still never messaged and the store's next export does not bring the customer back. One random key per tenant,
 * made at the first erasure and stored encrypted under the master key like the channel credentials. A tenant without one
 * has never erased anybody. When the key cannot be read these functions throw, and callers must not go on: the send gate
 * then denies, and a profile write fails.
 */

export type ErasableType = 'email' | 'phone' | 'external';

/** The channels an address type is used on. */
export const ERASED_CHANNELS = { email: ['email'], phone: ['sms', 'whatsapp', 'call'] } as const;

const binding = (organizationId: string) => ({ organizationId, accountId: 'erased-identifiers' });

interface KeyRow { secret_ciphertext: Buffer; wrapped_data_key: Buffer; key_id: string }

async function keyRowOn(c: PoolClient, orgId: string): Promise<KeyRow | undefined> {
  return (await c.query<KeyRow>(
    `SELECT secret_ciphertext, wrapped_data_key, key_id FROM engage.erasure_keys WHERE organization_id = $1`, [orgId])).rows[0];
}

const stored = (row: KeyRow) => ({ secretCiphertext: row.secret_ciphertext, wrappedDataKey: row.wrapped_data_key, keyId: row.key_id });
const open = (orgId: string, row: KeyRow): Buffer => Buffer.from(decryptSecrets(stored(row), binding(orgId)).key!, 'hex');

/** The tenant's key, made on first use. Call it only under lockErasures, so two first erasures cannot race. */
export async function ensureErasureKeyOn(c: PoolClient, orgId: string): Promise<Buffer> {
  const row = await keyRowOn(c, orgId);
  if (row) return open(orgId, row);
  const key = randomBytes(32);
  const sealed = encryptSecrets({ key: key.toString('hex') }, binding(orgId));
  await c.query(
    `INSERT INTO engage.erasure_keys (organization_id, secret_ciphertext, wrapped_data_key, key_id) VALUES ($1, $2, $3, $4)`,
    [orgId, sealed.secretCiphertext, sealed.wrappedDataKey, sealed.keyId]);
  return key;
}

export const hashIdentifier = (key: Buffer, type: ErasableType, value: string): string =>
  createHmac('sha256', key).update(`${type}:${value}`).digest('hex');

/** The given values (normalized) that belonged to an erased customer. */
export async function erasedAmong(c: PoolClient, orgId: string, type: ErasableType, values: string[]): Promise<Set<string>> {
  if (values.length === 0) return new Set();
  const row = await keyRowOn(c, orgId);
  if (!row) return new Set();
  const key = open(orgId, row);
  const byHash = new Map(values.map((v) => [hashIdentifier(key, type, v), v]));
  const r = await c.query<{ value_hash: string }>(
    `SELECT DISTINCT value_hash FROM engage.erased_identifiers WHERE organization_id = $1 AND type = $2 AND value_hash = ANY($3::text[])`,
    [orgId, type, [...byHash.keys()]]);
  return new Set(r.rows.map((x) => byHash.get(x.value_hash)!));
}

export async function isErasedOn(c: PoolClient, orgId: string, type: ErasableType, value: string): Promise<boolean> {
  return (await erasedAmong(c, orgId, type, [value])).size > 0;
}

const LOCK = `hashtextextended('engage.erasure:' || $1::text, 0)`;

/**
 * Creating a profile and erasing one do not overlap: a writer that looked the customer ID up just before an erasure would
 * otherwise create the customer again just after it. Writers share the lock; an erasure takes it alone, for a moment.
 */
export async function holdErasures(c: PoolClient, orgId: string): Promise<void> {
  await c.query(`SELECT pg_advisory_xact_lock_shared(${LOCK})`, [orgId]);
}

export async function lockErasures(c: PoolClient, orgId: string): Promise<void> {
  await c.query(`SELECT pg_advisory_xact_lock(${LOCK})`, [orgId]);
}

/** Master-key rotation (credentials.ts rewrapTenant): the key itself stays, or every kept hash would stop matching. */
export async function rewrapErasureKeyOn(c: PoolClient, orgId: string, keyring: Keyring = loadKeyring()): Promise<number> {
  const row = await keyRowOn(c, orgId);
  if (!row || row.key_id === keyring.currentId) return 0;
  const next = rewrapDataKey(stored(row), binding(orgId), keyring);
  await c.query(`UPDATE engage.erasure_keys SET wrapped_data_key = $2, key_id = $3, rewrapped_at = now() WHERE organization_id = $1`,
    [orgId, next.wrappedDataKey, next.keyId]);
  return 1;
}
