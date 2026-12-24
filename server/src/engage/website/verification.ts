import { withEngageTenant } from '../db.js';
import { WebsiteError } from './errors.js';
import { VERIFICATION_FILE_PATH, fetchVerificationBody } from './filePin.js';
import { verificationDnsName, verificationDnsValue } from './dnsVerify.js';
import { CHALLENGE_MIN_INTERVAL_MS, CHALLENGE_TTL_MS, FILE_TIMEOUT_MS, VERIFICATION_TTL_MS, generateChallenge, hashEquals } from './tokens.js';
import type { AddressResolver } from './filePin.js';
import { systemTxtResolver, type TxtResolver } from './dnsVerify.js';
import { logInfo } from '../log.js';
import { processWebsiteEnvironment } from './environment.js';

export interface CheckView {
  id: string;
  method: 'dns' | 'file';
  passed: boolean;
  code: string;
  checkedAt: string;
  /** Made by the scheduled renewal (verificationRenewal.ts), not by a person. */
  automatic: boolean;
}

export const websiteVerifyDeps: {
  txt: TxtResolver;
  addresses: AddressResolver | undefined;
  fetchFile?: typeof fetchVerificationBody;
} = {
  txt: systemTxtResolver(),
  addresses: undefined,
};

export interface IssuedChallenge {
  challengeToken: string;
  expiresAt: string;
  /** Exactly what `checkVerification` will look for, so no client has to rebuild it. */
  dnsName: string;
  dnsValue: string;
  fileUrl: string;
}

export async function issueChallenge(orgId: string, userId: string, installationId: string, now = new Date()): Promise<IssuedChallenge> {
  const token = generateChallenge();
  const expires = new Date(now.getTime() + CHALLENGE_TTL_MS);
  const row = await withEngageTenant(orgId, async (c) => {
    const cur = await c.query<{ origin: string; verification_challenge_set_at: Date | null }>(
      `SELECT origin, verification_challenge_set_at FROM engage.website_installations WHERE organization_id = $1 AND id = $2 FOR UPDATE`,
      [orgId, installationId],
    );
    const existing = cur.rows[0];
    if (!existing) return 'missing' as const;
    if (existing.verification_challenge_set_at && now.getTime() - existing.verification_challenge_set_at.getTime() < CHALLENGE_MIN_INTERVAL_MS) {
      return 'throttled' as const;
    }
    await c.query(
      `UPDATE engage.website_installations
          SET verification_challenge_hash = $3, verification_challenge_expires_at = $4, verification_challenge_set_at = $5, updated_at = $5
        WHERE organization_id = $1 AND id = $2`,
      [orgId, installationId, token.hash, expires, now],
    );
    return { origin: existing.origin };
  });
  if (row === 'missing') throw new WebsiteError(404, 'Installation not found', 'not_found');
  if (row === 'throttled') throw new WebsiteError(429, 'A challenge was issued a moment ago', 'challenge_throttled');
  logInfo('website challenge issued', { installationId });
  return {
    challengeToken: token.plaintext,
    expiresAt: expires.toISOString(),
    dnsName: verificationDnsName(new URL(row.origin).hostname),
    dnsValue: verificationDnsValue(token.plaintext),
    fileUrl: `${row.origin}${VERIFICATION_FILE_PATH}`,
  };
}

export async function listChecks(orgId: string, installationId: string): Promise<CheckView[]> {
  return withEngageTenant(orgId, async (c) => {
    const inst = await c.query(`SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2`, [orgId, installationId]);
    if ((inst.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Installation not found', 'not_found');
    const r = await c.query<{ id: string; method: 'dns' | 'file'; passed: boolean; code: string; checked_at: Date; automatic: boolean }>(
      `SELECT id, method, passed, code, checked_at, checked_by IS NULL AS automatic FROM engage.website_verification_checks
        WHERE organization_id = $1 AND installation_id = $2 ORDER BY checked_at DESC LIMIT 50`,
      [orgId, installationId],
    );
    return r.rows.map((row) => ({ id: row.id, method: row.method, passed: row.passed, code: row.code, checkedAt: row.checked_at.toISOString(), automatic: row.automatic }));
  });
}

/**
 * Check the current challenge. A pass opens a 30-day verification window and does not activate or change mode.
 * A failure does not shorten a window that is still open. An expired challenge never passes.
 * A pass also remembers its proof, so that verificationRenewal.ts can look for it again after the challenge has expired.
 */
export async function checkVerification(orgId: string, userId: string, installationId: string, method: 'dns' | 'file', now = new Date()): Promise<CheckView> {
  const loaded = await withEngageTenant(orgId, async (c) => {
    const r = await c.query<{
      origin: string; hash: string | null; expires: Date | null; last: Date | null;
    }>(
      `SELECT i.origin, i.verification_challenge_hash AS hash, i.verification_challenge_expires_at AS expires,
              (SELECT checked_at FROM engage.website_verification_checks v
                WHERE v.organization_id = i.organization_id AND v.installation_id = i.id
                ORDER BY checked_at DESC LIMIT 1) AS last
         FROM engage.website_installations i WHERE i.organization_id = $1 AND i.id = $2`,
      [orgId, installationId],
    );
    return r.rows[0] ?? null;
  });
  if (!loaded) throw new WebsiteError(404, 'Installation not found', 'not_found');
  if (loaded.last && now.getTime() - loaded.last.getTime() < CHALLENGE_MIN_INTERVAL_MS) {
    throw new WebsiteError(429, 'A check just ran', 'check_throttled');
  }
  let code = 'mismatch';
  let passed = false;
  if (!loaded.hash || !loaded.expires) code = 'challenge_missing';
  else if (loaded.expires.getTime() <= now.getTime()) code = 'challenge_expired';
  else {
    code = await readProof(loaded.origin, loaded.hash, method);
    passed = code === 'match';
  }
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MS);
  const saved = await withEngageTenant(orgId, async (c) => {
    let recordedPassed = passed;
    let recordedCode = code;
    if (passed) {
      // The token that matched must still be the current, unexpired challenge. A replacement issued
      // while DNS or the file fetch was in flight does not open a window.
      const upd = await c.query(
        `UPDATE engage.website_installations
            SET verification_status = 'verified', verified_at = $3, verification_expires_at = $4, updated_at = $3,
                verification_proof_hash = $5, verification_proof_method = $6
          WHERE organization_id = $1 AND id = $2
            AND verification_challenge_hash = $5
            AND verification_challenge_expires_at > $3`,
        [orgId, installationId, now, expiresAt, loaded.hash, method],
      );
      if ((upd.rowCount ?? 0) === 0) {
        recordedPassed = false;
        recordedCode = 'challenge_replaced';
      }
    }
    const r = await c.query<{ id: string; checked_at: Date }>(
      `INSERT INTO engage.website_verification_checks (organization_id, installation_id, method, passed, code, checked_by, checked_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, checked_at`,
      [orgId, installationId, method, recordedPassed, recordedCode, userId, now],
    );
    return { id: r.rows[0]!.id, checkedAt: r.rows[0]!.checked_at, passed: recordedPassed, code: recordedCode };
  });
  logInfo('website verification checked', { installationId, method, code: saved.code, passed: saved.passed });
  if (saved.code === 'challenge_missing' || saved.code === 'challenge_expired') {
    throw new WebsiteError(409, 'The verification challenge is not current', saved.code);
  }
  return { id: saved.id, method, passed: saved.passed, code: saved.code, checkedAt: saved.checkedAt.toISOString(), automatic: false };
}

/** Looks for the token with this hash where the method says it is. `match`, or a code that says what was found instead. */
export function readProof(origin: string, hash: string, method: 'dns' | 'file'): Promise<string> {
  return method === 'dns' ? readDns(origin, hash) : readFile(origin, hash);
}

async function readDns(origin: string, hash: string): Promise<string> {
  const host = new URL(origin).hostname;
  const name = verificationDnsName(host);
  if (name === host || !name.startsWith('_messign-site.')) return 'lookup_failed';
  try {
    const records = await websiteVerifyDeps.txt.resolveTxt(name);
    return matchHashed(records, hash);
  } catch (err) {
    const c = (err as { code?: string }).code;
    return c === 'ENOTFOUND' || c === 'ENODATA' ? 'absent' : 'lookup_failed';
  }
}

function matchHashed(records: string[][], hash: string): string {
  const found = records.map((p) => p.join('').trim()).filter((r) => r.startsWith('messign-site-verify='));
  if (found.length === 0) return 'absent';
  if (found.length > 1) return 'ambiguous';
  const token = found[0]!.slice('messign-site-verify='.length);
  return hashEquals(hash, token) ? 'match' : 'mismatch';
}

async function readFile(origin: string, hash: string): Promise<string> {
  const allowLoopback = processWebsiteEnvironment() === 'development';
  const fetchFile = websiteVerifyDeps.fetchFile ?? fetchVerificationBody;
  const result = await fetchFile(origin, { timeoutMs: FILE_TIMEOUT_MS, resolver: websiteVerifyDeps.addresses, allowLoopback });
  if ('error' in result) return result.error;
  // Text editors end a file with a newline. The token itself never contains whitespace.
  const body = result.body.toString('utf8').trim();
  return hashEquals(hash, body) ? 'match' : 'mismatch';
}
