import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { verificationOpen } from './audience.js';
import { authenticateSiteKey, type ResolvedSite } from './authenticate.js';
import { processWebsiteEnvironment } from './environment.js';
import { markVerificationExpired } from './installations.js';
import { allowConsentReadInstall, allowConsentReadIp, allowConsentWriteInstall, allowConsentWriteIp, noteKeyFailure } from './limits.js';
import { setWebsiteCors } from './publicCors.js';
import { sha256Hex } from './tokens.js';

export const CONSENT_CATEGORIES = ['essential', 'analytics', 'personalization', 'website_marketing'] as const;
export const CONSENT_DECISIONS = ['granted', 'denied', 'withdrawn'] as const;

export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];
type ConsentDecision = (typeof CONSENT_DECISIONS)[number];
type EffectiveDecision = ConsentDecision | 'unset';

interface Choice {
  category: ConsentCategory;
  decision: ConsentDecision;
}

interface Submission {
  requestId: string;
  clientConsentId: string;
  policyVersion: number;
  choices: Choice[];
}

interface Reply {
  status: number;
  body: Record<string, unknown>;
}

interface PublishedPolicy {
  version: number;
  categories: string[];
  textHash: string;
  policyText: string;
}

interface StoredRequest {
  payload_hash: string;
  receipt_id: string;
  recorded_at: Date;
}

class ConsentFailure extends Error {
  constructor(readonly status: number, readonly error: string, readonly code: string) {
    super(code);
    this.name = 'ConsentFailure';
  }
}

/** Tests replace this to prove a failure after the writes rolls the transaction back. */
export const consentDeps = {
  afterWrites: (): Promise<void> => Promise.resolve(),
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Same logical submission, independent of key order. Unchanged categories are included
 * so a retry still matches when those categories produced no event.
 */
export function consentPayloadHash(input: { clientConsentId: string; policyVersion: number; choices: Choice[] }): string {
  const choices = [...input.choices].sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  return sha256Hex(JSON.stringify({
    clientConsentId: input.clientConsentId,
    policyVersion: input.policyVersion,
    choices: choices.map((choice) => ({ category: choice.category, decision: choice.decision })),
  }));
}

/**
 * Identical decisions write nothing. A change follows the approved transitions:
 * withdrawn only from granted, denied only from unset, granted from unset, denied, or withdrawn.
 */
export function consentTransition(current: EffectiveDecision, next: ConsentDecision): 'noop' | 'write' | 'reject' {
  if (current === next) return 'noop';
  if (next === 'withdrawn') return current === 'granted' ? 'write' : 'reject';
  if (next === 'denied') return current === 'unset' ? 'write' : 'reject';
  return current === 'unset' || current === 'denied' || current === 'withdrawn' ? 'write' : 'reject';
}

function isoTime(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function codeReply(status: number, error: string, code: string): Reply {
  return { status, body: { error, code } };
}

function send(res: Response, reply: Reply): void {
  res.setHeader('Cache-Control', 'no-store');
  res.status(reply.status).json(reply.body);
}

function isCategory(value: string): value is ConsentCategory {
  return (CONSENT_CATEGORIES as readonly string[]).includes(value);
}

function isDecision(value: string): value is ConsentDecision {
  return (CONSENT_DECISIONS as readonly string[]).includes(value);
}

function parseSubmission(body: unknown): Submission | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 4 || !keys.includes('requestId') || !keys.includes('clientConsentId') || !keys.includes('policyVersion') || !keys.includes('choices')) {
    return null;
  }
  if (typeof record.requestId !== 'string' || typeof record.clientConsentId !== 'string') return null;
  const requestId = record.requestId.toLowerCase();
  const clientConsentId = record.clientConsentId.toLowerCase();
  if (!UUID_RE.test(requestId) || !UUID_RE.test(clientConsentId)) return null;
  if (typeof record.policyVersion !== 'number' || !Number.isInteger(record.policyVersion) || record.policyVersion < 1) return null;
  if (!Array.isArray(record.choices) || record.choices.length < 1 || record.choices.length > CONSENT_CATEGORIES.length) return null;
  const choices: Choice[] = [];
  const seen = new Set<string>();
  for (const item of record.choices) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const choice = item as Record<string, unknown>;
    if (Object.keys(choice).length !== 2 || typeof choice.category !== 'string' || typeof choice.decision !== 'string') return null;
    if (!isCategory(choice.category) || !isDecision(choice.decision) || seen.has(choice.category)) return null;
    seen.add(choice.category);
    choices.push({ category: choice.category, decision: choice.decision });
  }
  return { requestId, clientConsentId, policyVersion: record.policyVersion, choices };
}

async function installationGate(site: ResolvedSite): Promise<Reply | null> {
  const processEnv = processWebsiteEnvironment();
  if (!processEnv) return codeReply(503, 'Website environment is not configured', 'environment_unset');
  if (site.environment !== processEnv) return codeReply(403, 'This server does not serve that installation', 'environment_mismatch');
  if (site.status !== 'active') {
    const code = site.status === 'disabled' ? 'disabled' : 'not_active';
    return codeReply(403, 'Installation is not active', code);
  }
  if (!verificationOpen(site.verificationExpiresAt, new Date())) {
    try { await markVerificationExpired(site.organizationId, site.installationId, new Date()); } catch { /* deny either way */ }
    const code = site.verificationExpiresAt ? 'verification_expired' : 'verification_required';
    return codeReply(403, 'Domain verification is not current', code);
  }
  return null;
}

async function openSite(req: Request, res: Response, write: boolean): Promise<ResolvedSite | null> {
  const ipAllowed = write ? await allowConsentWriteIp(req, res) : await allowConsentReadIp(req, res);
  if (!ipAllowed) {
    send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    return null;
  }
  const site = await authenticateSiteKey(req.header('x-site-key'), req.header('origin'));
  if (!site) {
    if (!await noteKeyFailure(req, res)) send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    else send(res, codeReply(401, 'Invalid site key', 'invalid_site_key'));
    return null;
  }
  setWebsiteCors(res, site.origin);
  const gate = await installationGate(site);
  if (gate) {
    send(res, gate);
    return null;
  }
  const installAllowed = write ? await allowConsentWriteInstall(site.installationId, res) : await allowConsentReadInstall(site.installationId, res);
  if (!installAllowed) {
    send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    return null;
  }
  return site;
}

/**
 * GET /api/engage/website/v1/consent/policy
 * Reads the published policy for the site key's installation. Writes nothing.
 */
export async function handleWebsiteConsentPolicy(req: Request, res: Response): Promise<void> {
  try {
    const site = await openSite(req, res, false);
    if (!site) return;
    const policy = await withEngageTenant(site.organizationId, (c) => readPublished(c, site));
    if (!policy) {
      logInfo('website consent', { installationId: site.installationId, result: 'policy_unpublished' });
      send(res, codeReply(404, 'No published policy', 'policy_unpublished'));
      return;
    }
    logInfo('website consent', { installationId: site.installationId, result: 'policy' });
    send(res, {
      status: 200,
      body: { version: policy.version, categories: policy.categories, textHash: policy.textHash, policyText: policy.policyText },
    });
  } catch {
    logInfo('website consent', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

/**
 * POST /api/engage/website/v1/consent
 * One transaction. The installation row lock is the same lock publish_website_consent_policy
 * takes before it retires a version, and it is taken first, so the two cannot deadlock.
 * A second submission waits, then sees the committed policy and the committed state.
 * Request and state rows are not locked with FOR UPDATE: that requires UPDATE privilege,
 * which this role does not have. The installation lock already serializes those writes.
 */
export async function handleWebsiteConsent(req: Request, res: Response): Promise<void> {
  const parsed = parseSubmission(req.body ?? {});
  if (!parsed) {
    if (!await allowConsentWriteIp(req, res)) send(res, codeReply(429, 'Rate limit exceeded', 'rate_limited'));
    else send(res, codeReply(400, 'Invalid request', 'invalid'));
    return;
  }
  try {
    const site = await openSite(req, res, true);
    if (!site) return;
    const reply = await withEngageTenant(site.organizationId, (c) => recordSubmission(c, site, parsed));
    logInfo('website consent', { installationId: site.installationId, result: reply.status === 200 ? 'recorded' : 'rejected' });
    send(res, reply);
  } catch (err) {
    if (err instanceof ConsentFailure) {
      logInfo('website consent', { result: err.code });
      send(res, codeReply(err.status, err.error, err.code));
      return;
    }
    logInfo('website consent', { result: 'error' });
    if (!res.headersSent) send(res, codeReply(500, 'Request failed', 'error'));
  }
}

/**
 * True only when both `category` and `essential` are currently `granted` for this subject at this
 * policy version. Essential is checked too: withdrawing it is "stop remembering anything about this
 * browser for this site," and a category's own row in website_consent_state is a historical ledger
 * entry, not a live authorization cache that withdrawal retroactively clears. Used by the events gate
 * (server/src/engage/website/events.ts); not by visitor creation, which has its own receipt-bound path.
 */
export async function categoryGranted(
  c: PoolClient, organizationId: string, installationId: string, clientConsentId: string,
  category: Exclude<ConsentCategory, 'essential'>, policyVersion: number,
): Promise<boolean> {
  const r = await c.query<{ category: ConsentCategory }>(
    `SELECT category FROM engage.website_consent_state
      WHERE organization_id = $1 AND installation_id = $2 AND client_consent_id = $3
        AND policy_version = $4 AND category = ANY($5::text[]) AND decision = 'granted'`,
    [organizationId, installationId, clientConsentId, policyVersion, ['essential', category]],
  );
  const granted = new Set(r.rows.map((row) => row.category));
  return granted.has('essential') && granted.has(category);
}

/** SQL: `categoryGranted` for website_marketing and many subscriptions at once. `sub` is the alias of website_push_subscriptions. */
export const consentGrantedSql = (sub: string, version: string): string =>
  `((SELECT count(*) FROM engage.website_consent_state cs
      WHERE cs.organization_id = ${sub}.organization_id AND cs.installation_id = ${sub}.installation_id AND cs.client_consent_id = ${sub}.client_consent_id
        AND cs.policy_version = ${version} AND cs.category IN ('essential', 'website_marketing') AND cs.decision = 'granted') = 2)`;

/** The installation's published version, or null when visitors keep today's create contract. */
export async function publishedConsentVersion(c: PoolClient, organizationId: string, installationId: string): Promise<number | null> {
  const row = await c.query<{ version_number: number }>(
    `SELECT version_number
       FROM engage.website_consent_policies
      WHERE organization_id = $1 AND installation_id = $2 AND status = 'published'`,
    [organizationId, installationId],
  );
  return row.rows[0]?.version_number ?? null;
}

async function readPublished(c: PoolClient, site: ResolvedSite): Promise<PublishedPolicy | null> {
  const row = await c.query<{ version_number: number; categories: string[]; text_hash: string; policy_text: string }>(
    `SELECT version_number, categories, text_hash, policy_text
       FROM engage.website_consent_policies
      WHERE organization_id = $1 AND installation_id = $2 AND status = 'published'`,
    [site.organizationId, site.installationId],
  );
  const policy = row.rows[0];
  if (!policy) return null;
  return {
    version: policy.version_number,
    categories: policy.categories,
    textHash: policy.text_hash,
    policyText: policy.policy_text,
  };
}

async function recordSubmission(c: PoolClient, site: ResolvedSite, submission: Submission): Promise<Reply> {
  await c.query(
    `SELECT 1 FROM engage.website_installations WHERE organization_id = $1 AND id = $2 FOR NO KEY UPDATE`,
    [site.organizationId, site.installationId],
  );
  const hash = consentPayloadHash(submission);
  const existing = await c.query<StoredRequest>(
    `SELECT payload_hash, receipt_id, recorded_at
       FROM engage.website_consent_requests
      WHERE organization_id = $1 AND installation_id = $2 AND request_id = $3`,
    [site.organizationId, site.installationId, submission.requestId],
  );
  const prior = existing.rows[0];
  if (prior) {
    if (prior.payload_hash !== hash) throw new ConsentFailure(409, 'Request id was already used', 'request_mismatch');
    return { status: 200, body: { receiptId: prior.receipt_id, recordedAt: isoTime(prior.recorded_at) } };
  }

  const policy = await readPublished(c, site);
  if (!policy) throw new ConsentFailure(404, 'No published policy', 'policy_unpublished');
  if (policy.version !== submission.policyVersion) throw new ConsentFailure(409, 'Policy version is not current', 'stale_policy');
  const enabled = new Set(policy.categories);
  if (submission.choices.some((choice) => !enabled.has(choice.category))) {
    throw new ConsentFailure(400, 'Category is not enabled', 'category_not_enabled');
  }

  const state = await c.query<{ category: ConsentCategory; decision: ConsentDecision }>(
    `SELECT category, decision
       FROM engage.website_consent_state
      WHERE organization_id = $1 AND installation_id = $2
        AND client_consent_id = $3 AND policy_version = $4`,
    [site.organizationId, site.installationId, submission.clientConsentId, policy.version],
  );
  const current = new Map<string, ConsentDecision>(state.rows.map((row) => [row.category, row.decision]));
  const writes: Choice[] = [];
  for (const choice of submission.choices) {
    const effect = consentTransition(current.get(choice.category) ?? 'unset', choice.decision);
    if (effect === 'reject') throw new ConsentFailure(409, 'Decision is not allowed', 'invalid_transition');
    if (effect === 'write') writes.push(choice);
  }

  const receiptId = randomUUID();
  let recordedAt: Date | null = null;
  for (const choice of writes) {
    const inserted = await c.query<{ recorded_at: Date }>(
      `INSERT INTO engage.website_consent_events (
         organization_id, installation_id, client_consent_id, request_id, receipt_id,
         policy_version, category, decision, source
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'api')
       RETURNING recorded_at`,
      [site.organizationId, site.installationId, submission.clientConsentId, submission.requestId, receiptId,
        policy.version, choice.category, choice.decision],
    );
    recordedAt = inserted.rows[0]!.recorded_at;
  }
  if (writes.some((choice) => choice.category === 'essential' && choice.decision === 'withdrawn')) {
    await c.query(
      `UPDATE engage.website_visitors AS v
          SET storage_withdrawn_at = now()
         FROM engage.website_consent_links AS l
        WHERE l.organization_id = $1 AND l.installation_id = $2 AND l.client_consent_id = $3
          AND v.id = l.visitor_id AND v.organization_id = l.organization_id
          AND v.storage_withdrawn_at IS NULL`,
      [site.organizationId, site.installationId, submission.clientConsentId],
    );
  }
  await consentDeps.afterWrites();
  const stored = await c.query<{ recorded_at: Date }>(
    `INSERT INTO engage.website_consent_requests (
       organization_id, installation_id, request_id, client_consent_id, policy_version,
       payload_hash, receipt_id, recorded_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, now()))
     RETURNING recorded_at`,
    [site.organizationId, site.installationId, submission.requestId, submission.clientConsentId, policy.version,
      hash, receiptId, recordedAt],
  );
  return { status: 200, body: { receiptId, recordedAt: isoTime(stored.rows[0]!.recorded_at) } };
}
