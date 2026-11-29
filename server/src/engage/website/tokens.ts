import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Compare two strings without leaking which one was longer through an early return on the hash length. */
export function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

export function hashEquals(hexHash: string, plaintext: string): boolean {
  const got = createHash('sha256').update(plaintext).digest();
  const want = Buffer.from(hexHash, 'hex');
  return want.length === got.length && timingSafeEqual(want, got);
}

const SITE_KEY_RE = /^msk_[A-Za-z0-9_-]{8}_[A-Za-z0-9_-]{32,}$/;
const BROWSER_ID_RE = /^mbt_[A-Za-z0-9_-]{43}$/;
const VISITOR_TOKEN_RE = /^mvi_[A-Za-z0-9_-]{43}$/;

/** Client attempt key. A UUID version 4, not a visitor identity. */
export const CREATION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function looksLikeSiteKey(value: string): boolean {
  return SITE_KEY_RE.test(value);
}

export function looksLikeBrowserId(value: string): boolean {
  return BROWSER_ID_RE.test(value);
}

/** Server-issued visitor credential. The SDK must not generate one. */
export function looksLikeVisitorToken(value: string): boolean {
  return VISITOR_TOKEN_RE.test(value);
}

export function looksLikeCreationId(value: string): boolean {
  return CREATION_ID_RE.test(value);
}

/** Publishable installation credential. The plaintext is shown once; only the hash is stored. */
export function generateSiteKey(): { plaintext: string; prefix: string; hash: string } {
  const body = randomBytes(6).toString('base64url').slice(0, 8);
  const prefix = `msk_${body}`;
  const plaintext = `${prefix}_${randomBytes(32).toString('base64url')}`;
  return { plaintext, prefix, hash: sha256Hex(plaintext) };
}

/**
 * Test-browser enrollment id. Random, no personal data, shown once.
 * Possession of the id is a testing control, not authentication of a person.
 */
export function generateBrowserId(): { plaintext: string; prefix: string; hash: string } {
  const body = randomBytes(32).toString('base64url');
  const plaintext = `mbt_${body}`;
  return { plaintext, prefix: `mbt_${body.slice(0, 8)}`, hash: sha256Hex(plaintext) };
}

/**
 * Anonymous visitor credential. 32 random bytes, shown to the caller on create and on a recovery
 * inside the hour. Only the hash is kept after that. Not an msv_ challenge and not an mbt_ enrollment.
 */
export function generateVisitorToken(): { plaintext: string; prefix: string; hash: string } {
  const body = randomBytes(32).toString('base64url');
  const plaintext = `mvi_${body}`;
  return { plaintext, prefix: `mvi_${body.slice(0, 8)}`, hash: sha256Hex(plaintext) };
}

/** One-time domain-verification challenge. A new issue replaces the stored hash. */
export function generateChallenge(): { plaintext: string; hash: string } {
  const plaintext = `msv_${randomBytes(32).toString('base64url')}`;
  return { plaintext, hash: sha256Hex(plaintext) };
}

export const CHALLENGE_TTL_MS = 24 * 60 * 60 * 1000;
export const VERIFICATION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const CHALLENGE_MIN_INTERVAL_MS = 10_000;
export const FILE_BODY_MAX = 256;
export const FILE_TIMEOUT_MS = 3_000;
export const RESOLVE_BODY_MAX = 4096;
