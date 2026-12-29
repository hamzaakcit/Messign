import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import {
  CredentialKeyError, decryptVisitorRecovery, encryptVisitorRecovery,
  VisitorRecoveryInvalidError, VisitorRecoveryKeyUnavailableError,
} from '../crypto.js';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { verificationOpen } from './audience.js';
import { processWebsiteEnvironment } from './environment.js';
import { markVerificationExpired } from './installations.js';
import {
  allowVisitorCreateInstall, allowVisitorCreateIp, allowVisitorValidateInstall, allowVisitorValidateIp,
  forSite, noteKeyFailure, visitorInstallDayLimit,
} from './limits.js';
import { consumeVisitorQuotaOn, utcDay } from './quota.js';
import { setWebsiteCors } from './publicCors.js';
import { authenticateSiteKey, type ResolvedSite } from './authenticate.js';
import { publishedConsentVersion } from './consent.js';
import { generateVisitorToken, hashEquals, looksLikeCreationId, looksLikeVisitorToken, sha256Hex } from './tokens.js';

/**
 * Public visitor credential. Production issuance stays off until WEBSITE_VISITOR_ISSUANCE=on,
 * which stays off until an operator sets it. A published consent policy also requires a receipt.
 *
 * Session B SDK, not built here, must treat the recovery codes differently:
 * - 409 creation_expired: the one-hour window is over and the ciphertext is cleared.
 *   Drop this creation id. Start at most one new creation. If that one also expires, stop.
 * - 503 recovery_temporarily_unavailable: the encryption key is missing, or sealing could not run.
 *   Keep this creation id and retry later. Do not create another visitor.
 * - 409 creation_unrecoverable: the ciphertext failed authentication, or the recovery copy was
 *   already wiped inside the hour. Do not retry this id. Start at most one new creation.
 *   If that attempt also returns creation_unrecoverable, stop and do not create again.
 * - 403 visitor_unknown: drop a stored token. Do not create a replacement.
 */
export const VISITOR_RECOVERY = {
  expired: 'creation_expired',
  temporary: 'recovery_temporarily_unavailable',
  permanent: 'creation_unrecoverable',
} as const;

interface LockedVisitor {
  id: string;
  creation_id: string;
  visitor_hash: string;
  recovery_ciphertext: Buffer | null;
  recovery_key_id: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  storage_withdrawn_at: Date | null;
  recovery_open: boolean;
  hour_elapsed: boolean;
  lifetime_open: boolean;
}

interface ReceiptBinding {
  clientConsentId: string;
  policyVersion: number;
  receiptId: string;
}

interface Reply {
  status: number;
  body: Record<string, unknown>;
}

interface Minted {
  id: string;
  plaintext: string;
  prefix: string;
  hash: string;
  ciphertext: Buffer;
  keyId: string;
}

class VisitorQuotaError extends Error {
  constructor() {
    super('visitor quota');
    this.name = 'VisitorQuotaError';
  }
}

class RecoveryUnavailable extends Error {
  constructor() {
    super('recovery unavailable');
    this.name = 'RecoveryUnavailable';
  }
}

class VisitorConsentError extends Error {
  constructor(readonly status: number, readonly error: string, readonly code: string) {
    super(code);
    this.name = 'VisitorConsentError';
  }
}

const RECEIPT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** True only for the exact value `on`. Any other value, including unset, keeps issuance closed. */
export function visitorIssuanceEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.WEBSITE_VISITOR_ISSUANCE === 'on';
}

/** Daily create cap. The production default is 5,000 per installation. */
export function visitorDailyCreateLimit(): number {
  return visitorInstallDayLimit();
}

function asBuffer(value: unknown): Buffer | null {
  return Buffer.isBuffer(value) ? value : null;
}

function parseBody(body: unknown): { kind: 'create'; creationId: string; receiptId: string | null } | { kind: 'validate'; visitorToken: string } | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 1 && keys[0] === 'creationId' && typeof record.creationId === 'string' && looksLikeCreationId(record.creationId)) {
    return { kind: 'create', creationId: record.creationId.toLowerCase(), receiptId: null };
  }
  if (
    keys.length === 2 && keys.includes('creationId') && keys.includes('receiptId')
    && typeof record.creationId === 'string' && looksLikeCreationId(record.creationId)
    && typeof record.receiptId === 'string' && RECEIPT_RE.test(record.receiptId.toLowerCase())
  ) {
    return { kind: 'create', creationId: record.creationId.toLowerCase(), receiptId: record.receiptId.toLowerCase() };
  }
  if (keys.length === 1 && keys[0] === 'visitorToken' && typeof record.visitorToken === 'string' && looksLikeVisitorToken(record.visitorToken)) {
    return { kind: 'validate', visitorToken: record.visitorToken };
  }
  return null;
}

function send(res: Response, reply: Reply): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(reply.status).json(reply.body);
}

function codeReply(status: number, error: string, code: string): Reply {
  return { status, body: { error, code } };
}

function resultOf(reply: Reply): string {
  if (reply.status === 201) return 'created';
  if (reply.status === 200 && reply.body.status === 'active') return 'active';
  if (reply.status === 200) return 'recovered';
  return typeof reply.body.code === 'string' ? reply.body.code : 'error';
}

/**
 * POST /api/engage/website/v1/visitors
 * The site key and Origin choose the installation. The body cannot name a tenant.
 */
export async function handleWebsiteVisitor(req: Request, res: Response): Promise<void> {
  try {
    await serveVisitor(req, res);
  } catch {
    logInfo('website visitor', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

async function serveVisitor(req: Request, res: Response): Promise<void> {
  const parsed = parseBody(req.body ?? {});
  if (!parsed) {
    if (!await allowVisitorCreateIp(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    return void send(res, codeReply(400, 'Invalid request', 'invalid'));
  }
  const ipAllowed = parsed.kind === 'create' ? await allowVisitorCreateIp(req, res) : await allowVisitorValidateIp(req, res);
  if (!ipAllowed) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

  const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
  if (!site) {
    if (!await noteKeyFailure(req, res)) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    return void send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
  }
  setWebsiteCors(res, site.origin);

  const gate = await installationGate(site);
  if (gate) return void send(res, gate);

  const minuteOk = parsed.kind === 'create'
    ? await allowVisitorCreateInstall(site.installationId, res)
    : await allowVisitorValidateInstall(site.installationId, res);
  if (!minuteOk) return void send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));

  try {
    const reply = parsed.kind === 'create'
      ? await createOrRecover(site, parsed.creationId, parsed.receiptId)
      : await validateVisitor(site, parsed.visitorToken);
    logInfo('website visitor', { installationId: site.installationId, result: resultOf(reply) });
    send(res, reply);
  } catch (err) {
    if (err instanceof VisitorQuotaError) {
      logInfo('website visitor', { installationId: site.installationId, result: 'quota_exceeded' });
      send(res, codeReply(429, 'Rate limit exceeded', 'quota_exceeded'));
      return;
    }
    if (err instanceof RecoveryUnavailable) {
      logInfo('website visitor', { installationId: site.installationId, result: VISITOR_RECOVERY.temporary });
      send(res, codeReply(503, 'Visitor recovery is temporarily unavailable', VISITOR_RECOVERY.temporary));
      return;
    }
    if (err instanceof VisitorConsentError) {
      logInfo('website visitor', { installationId: site.installationId, result: err.code });
      send(res, codeReply(err.status, err.error, err.code));
      return;
    }
    throw err;
  }
}

async function installationGate(site: ResolvedSite): Promise<Reply | null> {
  const now = new Date();
  const processEnv = processWebsiteEnvironment();
  if (!processEnv) return codeReply(503, 'Website environment is not configured', 'environment_unset');
  if (site.environment !== processEnv) return codeReply(403, 'This server does not serve that installation', 'environment_mismatch');
  if (site.status !== 'active') {
    const code = site.status === 'disabled' ? 'disabled' : 'not_active';
    return codeReply(403, 'Installation is not active', code);
  }
  if (!verificationOpen(site.verificationExpiresAt, now)) {
    try { await markVerificationExpired(site.organizationId, site.installationId, now); } catch { /* deny either way */ }
    const code = site.verificationExpiresAt ? 'verification_expired' : 'verification_required';
    return codeReply(403, 'Domain verification is not current', code);
  }
  return null;
}

async function createOrRecover(site: ResolvedSite, creationId: string, receiptId: string | null): Promise<Reply> {
  return withEngageTenant(site.organizationId, async (c) => {
    // NO KEY: one at a time with a publish, a withdrawal and another visitor, but not with an insert that only points at the
    // website. A plain FOR UPDATE waits for a subscribe that waits for the quota row taken here: a deadlock.
    await c.query(
      `SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2 FOR NO KEY UPDATE`,
      [site.organizationId, site.installationId],
    );
    const existing = await lockByCreation(c, site, creationId);
    if (existing) return recoverLocked(c, site, existing);
    if (!visitorIssuanceEnabled()) return codeReply(403, 'Visitor issuance is disabled', 'issuance_disabled');
    const published = await publishedConsentVersion(c, site.organizationId, site.installationId);
    const binding = published == null ? null : await authorizeReceipt(c, site, published, receiptId);
    if (published == null && receiptId) return codeReply(400, 'Invalid request', 'invalid');
    for (let attempt = 0; attempt < 2; attempt++) {
      const minted = mint(site);
      const inserted = await tryInsert(c, site, creationId, minted, binding);
      if (inserted === 'inserted') {
        const allowed = await consumeVisitorQuotaOn(c, site.organizationId, site.installationId, utcDay(), forSite(site.installationId, visitorDailyCreateLimit()));
        if (!allowed) throw new VisitorQuotaError();
        const stored = await lockByCreation(c, site, creationId);
        if (!stored) return codeReply(500, 'Request failed', 'error');
        return { status: 201, body: { visitorToken: minted.plaintext, expiresAt: stored.expires_at.toISOString(), creationId } };
      }
      if (inserted === 'receipt_bound') throw new VisitorConsentError(409, 'Consent receipt is already linked', 'receipt_already_bound');
      if (inserted === 'subject_bound') throw new VisitorConsentError(409, 'Consent subject is already linked', 'subject_already_bound');
      const raced = await lockByCreation(c, site, creationId);
      if (raced) return recoverLocked(c, site, raced);
    }
    return codeReply(500, 'Request failed', 'error');
  });
}

/**
 * The installation lock is already held, so this read cannot race a publish or a withdrawal.
 * The receipt itself must contain essential granted. A later receipt for another category
 * does not borrow that grant. A missing receipt and a withdrawn subject are the same refusal.
 */
async function authorizeReceipt(c: PoolClient, site: ResolvedSite, published: number, receiptId: string | null): Promise<ReceiptBinding> {
  if (!receiptId) throw new VisitorConsentError(403, 'Consent is required', 'consent_required');
  const request = await c.query<{ client_consent_id: string; policy_version: number }>(
    `SELECT client_consent_id, policy_version
       FROM engage.website_consent_requests
      WHERE organization_id = $1 AND installation_id = $2 AND receipt_id = $3`,
    [site.organizationId, site.installationId, receiptId],
  );
  const receipt = request.rows[0];
  if (!receipt) throw new VisitorConsentError(403, 'Consent is required', 'consent_required');
  if (receipt.policy_version !== published) throw new VisitorConsentError(409, 'Policy version is not current', 'policy_stale');
  const links = await c.query<{ client_consent_id: string; receipt_id: string }>(
    `SELECT client_consent_id, receipt_id
       FROM engage.website_consent_links
      WHERE organization_id = $1 AND installation_id = $2
        AND (receipt_id = $3 OR client_consent_id = $4)`,
    [site.organizationId, site.installationId, receiptId, receipt.client_consent_id],
  );
  if (links.rows.some((row) => row.receipt_id === receiptId)) {
    throw new VisitorConsentError(409, 'Consent receipt is already linked', 'receipt_already_bound');
  }
  if (links.rows.some((row) => row.client_consent_id === receipt.client_consent_id)) {
    throw new VisitorConsentError(409, 'Consent subject is already linked', 'subject_already_bound');
  }
  const granted = await c.query(
    `SELECT 1 FROM engage.website_consent_events
      WHERE organization_id = $1 AND installation_id = $2 AND receipt_id = $3
        AND category = 'essential' AND decision = 'granted'
      LIMIT 1`,
    [site.organizationId, site.installationId, receiptId],
  );
  if ((granted.rowCount ?? 0) === 0) throw new VisitorConsentError(403, 'Consent is required', 'consent_required');
  const withdrawn = await c.query(
    `SELECT 1 FROM engage.website_consent_events
      WHERE organization_id = $1 AND installation_id = $2 AND client_consent_id = $3
        AND category = 'essential' AND decision = 'withdrawn'
      LIMIT 1`,
    [site.organizationId, site.installationId, receipt.client_consent_id],
  );
  if ((withdrawn.rowCount ?? 0) > 0) throw new VisitorConsentError(403, 'Consent is required', 'consent_required');
  const state = await c.query<{ decision: string }>(
    `SELECT decision FROM engage.website_consent_state
      WHERE organization_id = $1 AND installation_id = $2 AND client_consent_id = $3
        AND policy_version = $4 AND category = 'essential'`,
    [site.organizationId, site.installationId, receipt.client_consent_id, published],
  );
  if (state.rows[0]?.decision !== 'granted') throw new VisitorConsentError(403, 'Consent is required', 'consent_required');
  return { clientConsentId: receipt.client_consent_id, policyVersion: published, receiptId };
}

function mint(site: ResolvedSite): Minted {
  const id = randomUUID();
  const token = generateVisitorToken();
  let sealed: { ciphertext: Buffer; keyId: string };
  try {
    sealed = encryptVisitorRecovery(token.plaintext, {
      organizationId: site.organizationId,
      installationId: site.installationId,
      visitorId: id,
    });
  } catch (err) {
    if (err instanceof VisitorRecoveryKeyUnavailableError || err instanceof CredentialKeyError) throw new RecoveryUnavailable();
    throw err;
  }
  return { id, plaintext: token.plaintext, prefix: token.prefix, hash: token.hash, ciphertext: sealed.ciphertext, keyId: sealed.keyId };
}

async function tryInsert(
  c: PoolClient, site: ResolvedSite, creationId: string, minted: Minted, binding: ReceiptBinding | null,
): Promise<'inserted' | 'conflict' | 'receipt_bound' | 'subject_bound'> {
  await c.query('SAVEPOINT visitor_insert');
  try {
    await c.query(
      `INSERT INTO engage.website_visitors (
         id, organization_id, installation_id, token_prefix, visitor_hash, environment,
         expires_at, creation_id, recovery_ciphertext, recovery_key_id, recovery_expires_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         now() + interval '180 days', $7, $8, $9, now() + interval '1 hour'
       )`,
      [minted.id, site.organizationId, site.installationId, minted.prefix, minted.hash, site.environment,
        creationId, minted.ciphertext, minted.keyId],
    );
    if (binding) {
      await c.query(
        `INSERT INTO engage.website_consent_links (
           organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version
         ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [site.organizationId, site.installationId, binding.clientConsentId, minted.id, binding.receiptId, binding.policyVersion],
      );
    }
    await c.query('RELEASE SAVEPOINT visitor_insert');
    return 'inserted';
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT visitor_insert');
    if ((err as { code?: string }).code === '23505') {
      const constraint = (err as { constraint?: string }).constraint ?? '';
      if (constraint.includes('receipt')) return 'receipt_bound';
      if (constraint.startsWith('website_consent_links')) return 'subject_bound';
      return 'conflict';
    }
    throw err;
  }
}

async function lockByCreation(c: PoolClient, site: ResolvedSite, creationId: string): Promise<LockedVisitor | null> {
  const r = await c.query<LockedVisitor>(
    `SELECT id, creation_id, visitor_hash, recovery_ciphertext, recovery_key_id, expires_at, revoked_at,
            storage_withdrawn_at,
            (recovery_expires_at IS NOT NULL AND recovery_expires_at > now()) AS recovery_open,
            (created_at + interval '1 hour' <= now()) AS hour_elapsed,
            (expires_at > now()) AS lifetime_open
       FROM engage.website_visitors
      WHERE organization_id = $1 AND installation_id = $2 AND creation_id = $3
      FOR UPDATE`,
    [site.organizationId, site.installationId, creationId],
  );
  const row = r.rows[0];
  if (!row) return null;
  return {
    ...row,
    recovery_ciphertext: asBuffer(row.recovery_ciphertext),
    recovery_open: flag(row.recovery_open),
    hour_elapsed: flag(row.hour_elapsed),
    lifetime_open: flag(row.lifetime_open),
  };
}

function flag(value: unknown): boolean {
  return value === true || value === 't' || value === 'true';
}

/**
 * Recovery under the row lock. now() is the transaction clock, so the expiry check and the
 * ciphertext clear cannot disagree. Decrypt runs only when that clock says the window is open.
 */
async function recoverLocked(c: PoolClient, site: ResolvedSite, row: LockedVisitor): Promise<Reply> {
  if (row.revoked_at || row.storage_withdrawn_at) return codeReply(403, 'Visitor is not active', 'visitor_unknown');
  const wiped = await c.query(
    `UPDATE engage.website_visitors
        SET recovery_ciphertext = NULL, recovery_key_id = NULL, recovery_expires_at = NULL
      WHERE organization_id = $1 AND id = $2
        AND recovery_ciphertext IS NOT NULL
        AND recovery_expires_at IS NOT NULL
        AND recovery_expires_at <= now()
      RETURNING id`,
    [site.organizationId, row.id],
  );
  if ((wiped.rowCount ?? 0) > 0 || row.hour_elapsed) {
    return codeReply(409, 'Visitor recovery window has ended', VISITOR_RECOVERY.expired);
  }
  if (!row.lifetime_open) return codeReply(403, 'Visitor is not active', 'visitor_unknown');
  if (!row.recovery_open || row.recovery_ciphertext == null || row.recovery_key_id == null) {
    return codeReply(409, 'Visitor recovery is not available', VISITOR_RECOVERY.permanent);
  }
  try {
    const token = decryptVisitorRecovery(row.recovery_ciphertext, row.recovery_key_id, {
      organizationId: site.organizationId,
      installationId: site.installationId,
      visitorId: row.id,
    });
    if (!hashEquals(row.visitor_hash, token)) return codeReply(409, 'Visitor recovery is not available', VISITOR_RECOVERY.permanent);
    return { status: 200, body: { visitorToken: token, expiresAt: row.expires_at.toISOString(), creationId: row.creation_id } };
  } catch (err) {
    if (err instanceof VisitorRecoveryKeyUnavailableError || err instanceof CredentialKeyError) {
      return codeReply(503, 'Visitor recovery is temporarily unavailable', VISITOR_RECOVERY.temporary);
    }
    if (err instanceof VisitorRecoveryInvalidError) {
      return codeReply(409, 'Visitor recovery is not available', VISITOR_RECOVERY.permanent);
    }
    throw err;
  }
}

async function validateVisitor(site: ResolvedSite, visitorToken: string): Promise<Reply> {
  const hash = sha256Hex(visitorToken);
  return withEngageTenant(site.organizationId, async (c) => {
    const r = await c.query<{ id: string; visitor_hash: string }>(
      `SELECT id, visitor_hash
         FROM engage.website_visitors
        WHERE organization_id = $1 AND installation_id = $2 AND visitor_hash = $3
          AND revoked_at IS NULL AND storage_withdrawn_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [site.organizationId, site.installationId, hash],
    );
    const row = r.rows[0];
    if (!row || !hashEquals(row.visitor_hash, visitorToken)) return codeReply(403, 'Visitor is not active', 'visitor_unknown');
    const updated = await c.query<{ expires_at: Date }>(
      `UPDATE engage.website_visitors
          SET recovery_ciphertext = NULL, recovery_key_id = NULL, recovery_expires_at = NULL,
              last_seen_at = CASE WHEN last_seen_at <= now() - interval '1 hour' THEN now() ELSE last_seen_at END
        WHERE organization_id = $1 AND id = $2 AND revoked_at IS NULL AND storage_withdrawn_at IS NULL AND expires_at > now()
        RETURNING expires_at`,
      [site.organizationId, row.id],
    );
    const expires = updated.rows[0]?.expires_at;
    if (!expires) return codeReply(403, 'Visitor is not active', 'visitor_unknown');
    return { status: 200, body: { status: 'active', expiresAt: expires.toISOString() } };
  });
}
