import { BROWSER_ID_RE, CREATION_ID_RE, VISITOR_TOKEN_RE } from './ids.js';
import { parseResolveBody, type ResolveBody } from './schema.js';

/** Successful resolve responses are reused for at most this long. */
export const SUCCESS_CACHE_MS = 30_000;

/**
 * A 403 is remembered only briefly so a refresh storm does not hammer a
 * disabled installation. It must expire on its own. A later resolve after
 * activation or verification calls the server again.
 */
export const DENY_CACHE_MS = 5_000;

export interface OkCache {
  v: 1;
  kind: 'ok';
  exp: number;
  body: ResolveBody;
}

export interface DenyCache {
  v: 1;
  kind: 'deny';
  exp: number;
  status: 403;
  code: string | null;
}

export type CacheEntry = OkCache | DenyCache;

/**
 * Cache namespace. The site-key prefix is not the full key. The origin is
 * the page origin, not a value from the cached body. Major version keeps a
 * future v2 from reading v1 entries.
 */
export function cacheStorageKey(major: string, origin: string, prefix: string): string {
  return `msdk:${major}:cache:${encodeURIComponent(origin)}:${prefix}`;
}

/** Enrollment namespace. Same origin and prefix rules as the resolve cache. */
export function enrollmentStorageKey(major: string, origin: string, prefix: string): string {
  return `msdk:${major}:enroll:${encodeURIComponent(origin)}:${prefix}`;
}

/**
 * Reads one cache record. Local storage is untrusted: the expiry has to be
 * finite, in the future, and no further away than the TTL for that kind.
 * A success record is run through the same schema parser as a live response.
 * This value is a bootstrap hint only. It is not authorization for a later
 * server operation.
 */
export function parseCacheEntry(raw: string | null, now: number): CacheEntry | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (record.v !== 1 || typeof record.exp !== 'number' || !Number.isFinite(record.exp)) return null;
  if (record.kind === 'ok') {
    if (!fresh(record.exp, now, SUCCESS_CACHE_MS)) return null;
    const body = parseResolveBody(record.body);
    if (!body) return null;
    return { v: 1, kind: 'ok', exp: record.exp, body };
  }
  if (record.kind === 'deny') {
    if (record.status !== 403) return null;
    if (!fresh(record.exp, now, DENY_CACHE_MS)) return null;
    const code = typeof record.code === 'string' && /^[a-z0-9_]{1,64}$/.test(record.code) ? record.code : null;
    return { v: 1, kind: 'deny', exp: record.exp, status: 403, code };
  }
  return null;
}

/** Builds a success record. The caller still has to write it; storage errors are ignored. */
export function successRecord(body: ResolveBody, now: number): OkCache {
  return { v: 1, kind: 'ok', exp: now + SUCCESS_CACHE_MS, body };
}

/** Builds a 403 record. 401 is never given a record. */
export function denyRecord(code: string | null, now: number): DenyCache {
  return { v: 1, kind: 'deny', exp: now + DENY_CACHE_MS, status: 403, code };
}

/**
 * Reads a stored enrollment. A bare string, a wrong prefix, or the wrong
 * length is discarded. The SDK never invents an id.
 */
export function parseEnrollment(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== 'object') return null;
    const browserId = (value as { browserId?: unknown }).browserId;
    if (typeof browserId !== 'string' || !BROWSER_ID_RE.test(browserId)) return null;
    return browserId;
  } catch {
    return null;
  }
}

/** Serializes an enrollment that has already passed `BROWSER_ID_RE`. */
export function enrollmentRecord(browserId: string): string {
  return JSON.stringify({ v: 1, browserId });
}

/**
 * Visitor namespace. Distinct from the enrollment key. The origin is encoded
 * the same way as the cache and enrollment keys so a colon in `https://`
 * is not a delimiter. The last segment is the site-key prefix, not the secret.
 */
export function visitorStorageKey(major: string, origin: string, prefix: string): string {
  return `msdk:${major}:visitor:${encodeURIComponent(origin)}:${prefix}`;
}

/** Consent namespace. Separate from the visitor key. The site key itself is not stored. */
export function consentStorageKey(major: string, origin: string, prefix: string): string {
  return `msdk:${major}:consent:${encodeURIComponent(origin)}:${prefix}`;
}

export const CONSENT_CATEGORIES = ['essential', 'analytics', 'personalization', 'website_marketing'] as const;
export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];
export type StoredDecision = 'granted' | 'denied' | 'withdrawn';

export interface ConsentChoice {
  category: ConsentCategory;
  decision: StoredDecision;
}

export interface ConsentDecisions {
  essential?: 'granted' | 'withdrawn';
  analytics?: StoredDecision;
  personalization?: StoredDecision;
  website_marketing?: StoredDecision;
}

export interface ConsentPending {
  requestId: string;
  policyVersion: number;
  choices: ConsentChoice[];
}

export interface ConsentSnapshot {
  policyVersion: number;
  decisions: ConsentDecisions;
}

/** Local consent subject. A token, a creation id, and the site key are not fields of this record. */
export interface ConsentRecord {
  v: 1;
  clientConsentId: string;
  policyVersion: number;
  decisions: ConsentDecisions;
  pending: ConsentPending | null;
  receiptId: string | null;
  recordedAt: string | null;
  previous: ConsentSnapshot | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function isCategory(value: string): value is ConsentCategory {
  return (CONSENT_CATEGORIES as readonly string[]).includes(value);
}

function decisionsOf(value: unknown, allowWithdrawnEssential: boolean): ConsentDecisions | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const decisions: ConsentDecisions = {};
  for (const key of Object.keys(record)) {
    if (!isCategory(key)) return null;
    const decision = record[key];
    if (decision !== 'granted' && decision !== 'denied' && decision !== 'withdrawn') return null;
    if (key === 'essential' && decision === 'denied') return null;
    if (key === 'essential' && decision === 'withdrawn' && !allowWithdrawnEssential) return null;
    if (key === 'essential') {
      if (decision === 'granted' || decision === 'withdrawn') decisions.essential = decision;
    } else {
      decisions[key] = decision;
    }
  }
  return decisions;
}

function choicesOf(value: unknown): ConsentChoice[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > CONSENT_CATEGORIES.length) return null;
  const choices: ConsentChoice[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const choice = item as Record<string, unknown>;
    if (Object.keys(choice).length !== 2 || typeof choice.category !== 'string' || typeof choice.decision !== 'string') return null;
    if (!isCategory(choice.category) || seen.has(choice.category)) return null;
    if (choice.decision !== 'granted' && choice.decision !== 'denied' && choice.decision !== 'withdrawn') return null;
    if (choice.category === 'essential' && choice.decision === 'denied') return null;
    seen.add(choice.category);
    choices.push({ category: choice.category, decision: choice.decision });
  }
  return choices;
}

function pendingOf(value: unknown): ConsentPending | null {
  if (value == null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.requestId !== 'string' || !UUID_RE.test(record.requestId)) return null;
  if (typeof record.policyVersion !== 'number' || !Number.isInteger(record.policyVersion) || record.policyVersion < 1) return null;
  const choices = choicesOf(record.choices);
  if (!choices) return null;
  return { requestId: record.requestId, policyVersion: record.policyVersion, choices };
}

function snapshotOf(value: unknown): ConsentSnapshot | null {
  if (value == null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.policyVersion !== 'number' || !Number.isInteger(record.policyVersion) || record.policyVersion < 1) return null;
  const decisions = decisionsOf(record.decisions, true);
  if (!decisions) return null;
  return { policyVersion: record.policyVersion, decisions };
}

/**
 * Reads a consent record. Malformed JSON, a foreign version, a denied essential
 * choice, or any visitor credential makes the record unusable.
 */
export function readConsentRecord(raw: string | null): ConsentRecord | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.v !== 1) return null;
  if ('visitorToken' in record || 'creationId' in record || 'siteKey' in record || 'policyText' in record) return null;
  if (typeof record.clientConsentId !== 'string' || !UUID_RE.test(record.clientConsentId)) return null;
  if (typeof record.policyVersion !== 'number' || !Number.isInteger(record.policyVersion) || record.policyVersion < 1) return null;
  const decisions = decisionsOf(record.decisions, true);
  if (!decisions) return null;
  const pending = pendingOf(record.pending === undefined ? null : record.pending);
  if (record.pending != null && !pending) return null;
  if (record.receiptId != null && (typeof record.receiptId !== 'string' || !UUID_RE.test(record.receiptId))) return null;
  if (record.recordedAt != null && (typeof record.recordedAt !== 'string' || !Number.isFinite(Date.parse(record.recordedAt)))) return null;
  const previous = snapshotOf(record.previous === undefined ? null : record.previous);
  if (record.previous != null && !previous) return null;
  return {
    v: 1,
    clientConsentId: record.clientConsentId,
    policyVersion: record.policyVersion,
    decisions: decisions ?? {},
    pending,
    receiptId: typeof record.receiptId === 'string' ? record.receiptId : null,
    recordedAt: typeof record.recordedAt === 'string' ? record.recordedAt : null,
    previous,
  };
}

/** Serializes a consent record the caller has already validated. */
export function serializeConsentRecord(record: ConsentRecord): string {
  return JSON.stringify(record);
}

/** How long an `issuance_disabled` answer suppresses another explicit check. */
export const VISITOR_DISABLED_MS = 60 * 60 * 1000;

export type VisitorRecord =
  | { v: 1; state: 'pending'; creationId: string; reissues: number }
  | { v: 1; state: 'stored'; creationId: string; visitorToken: string; expiresAt: string }
  | { v: 1; state: 'disabled'; until: number; creationId?: string; reissues?: number }
  | { v: 1; state: 'blocked' }
  | { v: 1; state: 'withdrawn'; clientConsentId: string; requestId: string; policyVersion: number };

export type VisitorRead =
  | { kind: 'empty' }
  | { kind: 'corrupt' }
  | { kind: 'record'; record: VisitorRecord };

/** Reads a visitor record. An empty slot is not the same as a corrupt one. */
export function readVisitorRecord(raw: string | null): VisitorRead {
  if (raw == null || raw === '') return { kind: 'empty' };
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch {
    return { kind: 'corrupt' };
  }
  const record = visitorRecord(value);
  return record ? { kind: 'record', record } : { kind: 'corrupt' };
}

function visitorRecord(value: unknown): VisitorRecord | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (record.v !== 1) return null;
  if (record.state === 'blocked') return { v: 1, state: 'blocked' };
  if (record.state === 'withdrawn') {
    if (typeof record.clientConsentId !== 'string' || !CREATION_ID_RE.test(record.clientConsentId)) return null;
    if (typeof record.requestId !== 'string' || !CREATION_ID_RE.test(record.requestId)) return null;
    if (typeof record.policyVersion !== 'number' || !Number.isInteger(record.policyVersion) || record.policyVersion < 1) return null;
    if ('visitorToken' in record || 'creationId' in record) return null;
    return {
      v: 1,
      state: 'withdrawn',
      clientConsentId: record.clientConsentId,
      requestId: record.requestId,
      policyVersion: record.policyVersion,
    };
  }
  if (record.state === 'disabled') {
    const until = typeof record.until === 'number' && Number.isFinite(record.until) ? record.until : 0;
    if (typeof record.creationId === 'string' && CREATION_ID_RE.test(record.creationId)) {
      return {
        v: 1,
        state: 'disabled',
        until,
        creationId: record.creationId,
        reissues: record.reissues === 1 ? 1 : 0,
      };
    }
    return { v: 1, state: 'disabled', until };
  }
  if (record.state === 'pending') {
    if (typeof record.creationId !== 'string' || !CREATION_ID_RE.test(record.creationId)) return null;
    if (record.reissues !== 0 && record.reissues !== 1) return null;
    return { v: 1, state: 'pending', creationId: record.creationId, reissues: record.reissues };
  }
  if (record.state === 'stored') {
    if (typeof record.creationId !== 'string' || !CREATION_ID_RE.test(record.creationId)) return null;
    if (typeof record.visitorToken !== 'string' || !VISITOR_TOKEN_RE.test(record.visitorToken)) return null;
    if (typeof record.expiresAt !== 'string' || !Number.isFinite(Date.parse(record.expiresAt))) return null;
    return { v: 1, state: 'stored', creationId: record.creationId, visitorToken: record.visitorToken, expiresAt: record.expiresAt };
  }
  return null;
}

/** Serializes a record the caller has already validated. */
export function serializeVisitorRecord(record: VisitorRecord): string {
  return JSON.stringify(record);
}

function fresh(exp: number, now: number, ttl: number): boolean {
  return exp > now && exp - now <= ttl;
}
