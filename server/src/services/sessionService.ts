import * as authSessionsDb from '../db/authSessionsDb.js';
import { getPasswordPolicy } from '../db/settingsDb.js';

/**
 * A revoked session's already-issued access token stays valid (JWTs aren't checked against the DB on every
 * request) unless it is also blacklisted (WP-31): without this, logout, admin force-logout, revoke-session,
 * revoke-all-sessions and password-change all ended sessions in the database but left any access token issued
 * before the call usable for the rest of its lifetime. Dynamic import avoids a cycle (authMiddleware -> authService
 * -> sessionService).
 */
async function blacklistEach(sessionIds: string[]): Promise<void> {
  if (!sessionIds.length) return;
  const { blacklistSession } = await import('../middleware/authMiddleware.js');
  await Promise.all(sessionIds.map((id) => blacklistSession(id)));
}

export async function createSession(params: {
  auth_user_id: string;
  refreshToken: string;
  device_name?: string | null;
  device_type?: string | null;
  browser?: string | null;
  ip_address?: string | null;
  location?: string | null;
}): Promise<{ sessionId: string; expiresAt: Date }> {
  const policy = await getPasswordPolicy();
  const expiresAt = new Date(Date.now() + policy.sessionTimeoutMinutes * 60 * 1000);
  const refreshTokenHash = authSessionsDb.hashToken(params.refreshToken);
  const session = await authSessionsDb.create({
    auth_user_id: params.auth_user_id,
    refresh_token_hash: refreshTokenHash,
    expires_at: expiresAt,
    device_name: params.device_name,
    device_type: params.device_type,
    browser: params.browser,
    ip_address: params.ip_address,
    location: params.location,
  });
  return { sessionId: session.id, expiresAt };
}

export async function revokeSession(sessionId: string): Promise<boolean> {
  const revoked = await authSessionsDb.revokeById(sessionId);
  if (revoked) await blacklistEach([sessionId]);
  return revoked;
}

export async function revokeAllForUser(authUserId: string, exceptSessionId?: string): Promise<number> {
  const ids = await authSessionsDb.revokeAllForUser(authUserId, exceptSessionId);
  await blacklistEach(ids);
  return ids.length;
}

export async function getSessionsForUser(authUserId: string) {
  return authSessionsDb.getByAuthUserId(authUserId);
}

export async function updateRefreshTokenHash(sessionId: string, newToken: string): Promise<void> {
  const hash = authSessionsDb.hashToken(newToken);
  await authSessionsDb.updateRefreshTokenHash(sessionId, hash);
}

export async function findSessionByRefreshToken(refreshToken: string) {
  const hash = authSessionsDb.hashToken(refreshToken);
  return authSessionsDb.getByRefreshTokenHash(hash);
}
