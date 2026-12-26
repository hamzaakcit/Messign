import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { loadKeyring, type Keyring } from '../crypto.js';

/**
 * Phase 7.1: the click-attribution token embedded in a push payload's `clickToken` field, read back by
 * the public, site-key-free click endpoint (pushClick.ts). The service worker that calls that endpoint has
 * no site key and no tenant session (architecture doc §16, carried over from the 7c note this closes) — so
 * the token itself has to prove, on its own, which send it belongs to and which tenant to open RLS tenant
 * context for, without a database round trip first. sendId and organizationId are not secrets (both are
 * opaque row ids a tenant's own dashboard already shows), so they travel in the clear; the HMAC is what stops
 * a third party from forging a token for a send or org it was never issued for. Domain-separated from every
 * other HMAC/AEAD use of the master key by the fixed suffix below, so this token's signing key is never the
 * same bytes as the envelope-encryption key used elsewhere in crypto.ts.
 *
 * PX-08 (ADR-048): the same kind of token, with a signing key of its own, lets a browser renew its push subscription.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY_ID_RE = /^[a-z0-9_-]{1,16}$/;
const SIG_RE = /^[A-Za-z0-9_-]{32,64}$/;
const MAX_TOKEN_LEN = 300;

type Purpose = 'push-click-token' | 'push-renew-token';

function signaturePart(purpose: Purpose, rowId: string, organizationId: string, keyId: string, masterKey: Buffer): string {
  const signingKey = createHash('sha256').update(Buffer.concat([masterKey, Buffer.from(`engage:${purpose}:v1`)])).digest();
  return createHmac('sha256', signingKey).update(`${rowId}.${organizationId}.${keyId}`).digest('base64url');
}

function issue(purpose: Purpose, rowId: string, organizationId: string, keyring: Keyring): string {
  const keyId = keyring.currentId;
  return `${rowId}.${organizationId}.${keyId}.${signaturePart(purpose, rowId, organizationId, keyId, keyring.keys.get(keyId)!)}`;
}

function verify(purpose: Purpose, token: unknown, keyring: Keyring): { rowId: string; organizationId: string } | null {
  if (typeof token !== 'string' || token.length < 1 || token.length > MAX_TOKEN_LEN) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [rowId, organizationId, keyId, sig] = parts as [string, string, string, string];
  if (!UUID_RE.test(rowId) || !UUID_RE.test(organizationId) || !KEY_ID_RE.test(keyId) || !SIG_RE.test(sig)) return null;
  const masterKey = keyring.keys.get(keyId);
  if (!masterKey) return null;
  const expected = Buffer.from(signaturePart(purpose, rowId, organizationId, keyId, masterKey));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  return { rowId, organizationId };
}

/** Issued once, at send time, into the payload a push service delivers — never stored. */
export function issueClickToken(sendId: string, organizationId: string, keyring: Keyring = loadKeyring()): string {
  return issue('push-click-token', sendId, organizationId, keyring);
}

export interface ClickTokenClaims { sendId: string; organizationId: string }

/**
 * Verifies the token's shape and signature only — it does not look up the send row. The caller still has to
 * check that row exists, belongs to this organization, and is in a clickable state; this just stops a request
 * that was never legitimately issued from reaching that far. A key rotated out of ENGAGE_MASTER_KEYS_OLD makes
 * tokens signed under it permanently unverifiable, same tradeoff as any other rotation in crypto.ts.
 */
export function verifyClickToken(token: unknown, keyring: Keyring = loadKeyring()): ClickTokenClaims | null {
  const claims = verify('push-click-token', token, keyring);
  return claims && { sendId: claims.rowId, organizationId: claims.organizationId };
}

/** Given to the browser that owns the subscription. It allows one thing: a new address for this subscription. */
export function issueRenewToken(subscriptionId: string, organizationId: string, keyring: Keyring = loadKeyring()): string {
  return issue('push-renew-token', subscriptionId, organizationId, keyring);
}

export function verifyRenewToken(token: unknown, keyring: Keyring = loadKeyring()): { subscriptionId: string; organizationId: string } | null {
  const claims = verify('push-renew-token', token, keyring);
  return claims && { subscriptionId: claims.rowId, organizationId: claims.organizationId };
}
