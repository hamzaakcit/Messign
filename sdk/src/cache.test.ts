import {
  DENY_CACHE_MS,
  SUCCESS_CACHE_MS,
  consentStorageKey,
  parseCacheEntry,
  parseEnrollment,
  readConsentRecord,
  readVisitorRecord,
  serializeConsentRecord,
  serializeVisitorRecord,
  successRecord,
  VISITOR_DISABLED_MS,
  visitorStorageKey,
  type ConsentRecord,
} from './cache.js';
import type { ResolveBody } from './schema.js';

const body: ResolveBody = {
  installationId: '11111111-1111-4111-8111-111111111111',
  environment: 'production',
  mode: 'live',
  audience: 'live',
};

describe('bootstrap cache', () => {
  const now = 1_000_000;

  it('accepts a success record only inside 30 seconds', () => {
    expect(SUCCESS_CACHE_MS).toBe(30_000);
    const record = successRecord(body, now);
    expect(parseCacheEntry(JSON.stringify(record), now)).toEqual(record);
    expect(parseCacheEntry(JSON.stringify({ ...record, exp: now + SUCCESS_CACHE_MS + 1 }), now)).toBeNull();
    expect(parseCacheEntry(JSON.stringify({ ...record, exp: now }), now)).toBeNull();
  });

  it('accepts a 403 record only inside its shorter TTL and never a 401', () => {
    expect(DENY_CACHE_MS).toBeLessThan(SUCCESS_CACHE_MS);
    const deny = { v: 1, kind: 'deny', exp: now + DENY_CACHE_MS, status: 403, code: 'disabled' };
    expect(parseCacheEntry(JSON.stringify(deny), now)?.kind).toBe('deny');
    expect(parseCacheEntry(JSON.stringify({ ...deny, exp: now + DENY_CACHE_MS + 1 }), now)).toBeNull();
    expect(parseCacheEntry(JSON.stringify({ ...deny, status: 401 }), now)).toBeNull();
  });

  it('rejects a malformed success body and a malformed enrollment', () => {
    const record = successRecord(body, now);
    expect(parseCacheEntry(JSON.stringify({ ...record, body: { audience: 'live' } }), now)).toBeNull();
    expect(parseEnrollment(JSON.stringify({ v: 1, browserId: `mbt_${'b'.repeat(43)}` }))).toBe(`mbt_${'b'.repeat(43)}`);
    expect(parseEnrollment(JSON.stringify({ v: 1, browserId: 'mbt_short' }))).toBeNull();
    expect(parseEnrollment(`mbt_${'b'.repeat(43)}`)).toBeNull();
  });
});

describe('visitor storage', () => {
  const key = visitorStorageKey('v1', 'https://shop.example.com', 'msk_abcdefgh');
  const creationId = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
  const visitorToken = `mvi_${'a'.repeat(43)}`;

  it('namespaces the key by major, encoded origin, and site-key prefix', () => {
    expect(key).toBe('msdk:v1:visitor:https%3A%2F%2Fshop.example.com:msk_abcdefgh');
    expect(key).not.toContain('msk_abcdefgh_');
  });

  it('round-trips a pending record and rejects a corrupt one', () => {
    const pending = { v: 1 as const, state: 'pending' as const, creationId, reissues: 0 };
    expect(readVisitorRecord(null)).toEqual({ kind: 'empty' });
    expect(readVisitorRecord(serializeVisitorRecord(pending))).toEqual({ kind: 'record', record: pending });
    expect(readVisitorRecord('not-json')).toEqual({ kind: 'corrupt' });
    expect(readVisitorRecord(serializeVisitorRecord({ v: 1, state: 'stored', creationId, visitorToken, expiresAt: 'nope' }))).toEqual({
      kind: 'corrupt',
    });
    const stored = { v: 1 as const, state: 'stored' as const, creationId, visitorToken, expiresAt: '2099-01-01T00:00:00.000Z' };
    expect(readVisitorRecord(serializeVisitorRecord(stored)).kind).toBe('record');
  });

  it('keeps an issuance cooldown for one hour and treats a missing expiry as already elapsed', () => {
    expect(VISITOR_DISABLED_MS).toBe(60 * 60 * 1000);
    const disabled = { v: 1 as const, state: 'disabled' as const, until: 5_000, creationId, reissues: 0 as const };
    expect(readVisitorRecord(serializeVisitorRecord(disabled))).toEqual({ kind: 'record', record: disabled });
    expect(readVisitorRecord(JSON.stringify({ v: 1, state: 'disabled' }))).toEqual({
      kind: 'record',
      record: { v: 1, state: 'disabled', until: 0 },
    });
    expect(readVisitorRecord(serializeVisitorRecord({
      v: 1,
      state: 'stored',
      creationId,
      visitorToken,
      expiresAt: '2099-01-01T00:00:00.000Z',
    })).kind).toBe('record');
  });

  it('accepts a tokenless withdrawal marker and rejects one that still holds a token', () => {
    const marker = {
      v: 1 as const,
      state: 'withdrawn' as const,
      clientConsentId: creationId,
      requestId: creationId,
      policyVersion: 1,
    };
    expect(readVisitorRecord(serializeVisitorRecord(marker))).toEqual({ kind: 'record', record: marker });
    expect(readVisitorRecord(JSON.stringify({ ...marker, visitorToken }))).toEqual({ kind: 'corrupt' });
    expect(readVisitorRecord(JSON.stringify({ ...marker, creationId }))).toEqual({ kind: 'corrupt' });
  });
});

describe('consent storage', () => {
  const clientConsentId = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
  const record: ConsentRecord = {
    v: 1,
    clientConsentId,
    policyVersion: 1,
    decisions: { essential: 'granted' },
    pending: null,
    receiptId: clientConsentId,
    recordedAt: '2099-01-01T00:00:00.000Z',
    previous: null,
  };

  it('uses a consent key and refuses a record that carries a visitor token', () => {
    expect(consentStorageKey('v1', 'https://shop.example.com', 'msk_abcdefgh'))
      .toBe('msdk:v1:consent:https%3A%2F%2Fshop.example.com:msk_abcdefgh');
    expect(readConsentRecord(serializeConsentRecord(record))).toEqual(record);
    expect(readConsentRecord(JSON.stringify({ ...record, visitorToken: 'mvi_secret' }))).toBeNull();
    expect(readConsentRecord(JSON.stringify({ ...record, decisions: { essential: 'denied' } }))).toBeNull();
    expect(readConsentRecord('not-json')).toBeNull();
  });
});
