import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { loadKeyring, type Keyring } from '../crypto.js';

/**
 * Phase 8-journey-§12: the "preview on site" token, minted by an authenticated admin action
 * (popupCampaigns.ts's createPopupPreviewLink) and read back by the public, admin-session-free preview
 * endpoint (popupPublic.ts's handleFetchPopupPreview) — the installed SDK on the real customer page has
 * no admin JWT, only this token, carried in the URL the admin opens. Mirrors pushClickToken.ts's shape and
 * reasoning exactly: campaignId/organizationId/installationId are not secrets (the admin's own dashboard
 * already shows them), so they travel in the clear; the HMAC is what stops a third party from forging a
 * token for a campaign or tenant it was never issued for. Domain-separated from pushClickToken.ts's own
 * signing key (and from every other HMAC/AEAD use of the master key) by the fixed suffix below.
 *
 * Unlike a click token, this one carries its own expiry and is checked for it: a preview link is a "right
 * now" tool, not a permanent artifact, so it is deliberately short-lived (15 minutes) rather than living
 * as long as the row it names.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEY_ID_RE = /^[a-z0-9_-]{1,16}$/;
const SIG_RE = /^[A-Za-z0-9_-]{32,64}$/;
const MAX_TOKEN_LEN = 400;
export const PREVIEW_TOKEN_TTL_MS = 15 * 60_000;

function signingKey(masterKey: Buffer): Buffer {
  return createHash('sha256').update(Buffer.concat([masterKey, Buffer.from('engage:popup-preview-token:v1')])).digest();
}

function signaturePart(
  campaignId: string, organizationId: string, installationId: string, variantId: string, expiresAtMs: number, keyId: string, masterKey: Buffer,
): string {
  return createHmac('sha256', signingKey(masterKey)).update(`${campaignId}.${organizationId}.${installationId}.${variantId}.${expiresAtMs}.${keyId}`).digest('base64url');
}

/** Issued once per "Preview on site" click; never stored. `now` is injectable for tests only. `variantId`
 * (Phase 8J) scopes the preview to one specific variant's draft — the admin previewing campaign content
 * wants to see the exact variant they're editing, not whichever one a weighted visitor assignment would
 * land on. */
export function issuePreviewToken(
  campaignId: string, organizationId: string, installationId: string, variantId: string, now: () => number = Date.now, keyring: Keyring = loadKeyring(),
): string {
  const keyId = keyring.currentId;
  const masterKey = keyring.keys.get(keyId)!;
  const expiresAtMs = now() + PREVIEW_TOKEN_TTL_MS;
  const sig = signaturePart(campaignId, organizationId, installationId, variantId, expiresAtMs, keyId, masterKey);
  return `${campaignId}.${organizationId}.${installationId}.${variantId}.${expiresAtMs}.${keyId}.${sig}`;
}

export interface PreviewTokenClaims { campaignId: string; organizationId: string; installationId: string; variantId: string }

/**
 * Verifies shape, signature and expiry only — it does not look up the campaign row. The caller still has
 * to check that row exists, belongs to this organization/installation, and still has a draft; this just
 * stops a forged or expired token from reaching that far.
 */
export function verifyPreviewToken(token: unknown, keyring: Keyring = loadKeyring(), now: () => number = Date.now): PreviewTokenClaims | null {
  if (typeof token !== 'string' || token.length < 1 || token.length > MAX_TOKEN_LEN) return null;
  const parts = token.split('.');
  if (parts.length !== 7) return null;
  const [campaignId, organizationId, installationId, variantId, expiresAtRaw, keyId, sig] = parts as [string, string, string, string, string, string, string];
  if (!UUID_RE.test(campaignId) || !UUID_RE.test(organizationId) || !UUID_RE.test(installationId) || !UUID_RE.test(variantId)) return null;
  if (!/^[0-9]{1,20}$/.test(expiresAtRaw) || !KEY_ID_RE.test(keyId) || !SIG_RE.test(sig)) return null;
  const expiresAtMs = Number(expiresAtRaw);
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= now()) return null;
  const masterKey = keyring.keys.get(keyId);
  if (!masterKey) return null;
  const expected = Buffer.from(signaturePart(campaignId, organizationId, installationId, variantId, expiresAtMs, keyId, masterKey));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  return { campaignId, organizationId, installationId, variantId };
}
