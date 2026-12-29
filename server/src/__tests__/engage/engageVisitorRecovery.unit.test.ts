import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import {
  CredentialDecryptError, decryptSecrets, encryptSecrets, loadKeyring, type Keyring,
} from '../../engage/crypto.js';
import {
  decryptVisitorRecovery, encryptVisitorRecovery,
  VisitorRecoveryInvalidError, VisitorRecoveryKeyUnavailableError,
} from '../../engage/crypto.js';
import { generateVisitorToken } from '../../engage/website/tokens.js';
import { visitorDailyCreateLimit, visitorIssuanceEnabled } from '../../engage/website/visitors.js';

const hex = (): string => randomBytes(32).toString('hex');
const ring = (id = 'k1', key = hex()): Keyring => loadKeyring({ ENGAGE_MASTER_KEY: key, ENGAGE_MASTER_KEY_ID: id } as NodeJS.ProcessEnv);
const binding = {
  organizationId: '11111111-1111-4111-8111-111111111111',
  installationId: '22222222-2222-4222-8222-222222222222',
  visitorId: '33333333-3333-4333-8333-333333333333',
};

describe('visitor token', () => {
  it('is 32 bytes of entropy, prefixed mvi_, and stored only as a sha256', () => {
    const a = generateVisitorToken();
    const b = generateVisitorToken();
    expect(a.plaintext).toMatch(/^mvi_[A-Za-z0-9_-]{43}$/);
    expect(a.prefix).toMatch(/^mvi_[A-Za-z0-9_-]{8}$/);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.hash).not.toBe(a.plaintext);
    expect(a.plaintext).not.toBe(b.plaintext);
  });
});

describe('visitor recovery encryption', () => {
  it('round-trips with AES-256-GCM and does not embed the raw token', () => {
    const token = generateVisitorToken().plaintext;
    const k = ring();
    const sealed = encryptVisitorRecovery(token, binding, k);
    expect(sealed.keyId).toBe('k1');
    expect(sealed.ciphertext.length).toBe(1 + 12 + 16 + Buffer.from(token).length);
    expect(sealed.ciphertext.includes(Buffer.from(token))).toBe(false);
    expect(decryptVisitorRecovery(sealed.ciphertext, sealed.keyId, binding, k)).toBe(token);
  });

  it('refuses a ciphertext under another visitor, installation, or organization', () => {
    const token = generateVisitorToken().plaintext;
    const k = ring();
    const sealed = encryptVisitorRecovery(token, binding, k);
    const other = '44444444-4444-4444-8444-444444444444';
    for (const moved of [
      { ...binding, visitorId: other },
      { ...binding, installationId: other },
      { ...binding, organizationId: other },
    ]) {
      expect(() => decryptVisitorRecovery(sealed.ciphertext, sealed.keyId, moved, k)).toThrow(VisitorRecoveryInvalidError);
    }
  });

  it('opens a blob sealed under the previous master key and fails closed when that key is gone', () => {
    const token = generateVisitorToken().plaintext;
    const k1 = hex();
    const k2 = hex();
    const old = ring('k1', k1);
    const sealed = encryptVisitorRecovery(token, binding, old);
    const rotated = loadKeyring({
      ENGAGE_MASTER_KEY: k2, ENGAGE_MASTER_KEY_ID: 'k2', ENGAGE_MASTER_KEYS_OLD: `k1:${k1}`,
    } as NodeJS.ProcessEnv);
    expect(decryptVisitorRecovery(sealed.ciphertext, sealed.keyId, binding, rotated)).toBe(token);
    const onlyNew = ring('k2', k2);
    expect(() => decryptVisitorRecovery(sealed.ciphertext, sealed.keyId, binding, onlyNew)).toThrow(VisitorRecoveryKeyUnavailableError);
  });

  it('treats a missing key as temporary and a tampered blob as permanent', () => {
    const token = generateVisitorToken().plaintext;
    const k = ring();
    const sealed = encryptVisitorRecovery(token, binding, k);
    expect(() => decryptVisitorRecovery(sealed.ciphertext, 'k9', binding, k)).toThrow(VisitorRecoveryKeyUnavailableError);
    const flipped = Buffer.from(sealed.ciphertext);
    flipped[flipped.length - 1] ^= 0xff;
    expect(() => decryptVisitorRecovery(flipped, sealed.keyId, binding, k)).toThrow(VisitorRecoveryInvalidError);
    expect(() => decryptVisitorRecovery(Buffer.alloc(4), sealed.keyId, binding, k)).toThrow(VisitorRecoveryInvalidError);
  });

  it('does not open a credential envelope or the reverse', () => {
    const token = generateVisitorToken().plaintext;
    const k = ring();
    const sealed = encryptVisitorRecovery(token, binding, k);
    const cred = encryptSecrets({ token }, { organizationId: binding.organizationId, accountId: binding.visitorId }, k);
    expect(() => decryptVisitorRecovery(cred.secretCiphertext, k.currentId, binding, k)).toThrow(VisitorRecoveryInvalidError);
    expect(() => decryptSecrets({
      secretCiphertext: sealed.ciphertext, wrappedDataKey: cred.wrappedDataKey, keyId: k.currentId,
    }, { organizationId: binding.organizationId, accountId: binding.visitorId }, k)).toThrow(CredentialDecryptError);
  });
});

describe('visitor issuance switch', () => {
  it('stays off unless the value is exactly on, and the daily cap defaults to 50000 in production', () => {
    expect(visitorIssuanceEnabled({} as NodeJS.ProcessEnv)).toBe(false);
    expect(visitorIssuanceEnabled({ WEBSITE_VISITOR_ISSUANCE: 'true' } as NodeJS.ProcessEnv)).toBe(false);
    expect(visitorIssuanceEnabled({ WEBSITE_VISITOR_ISSUANCE: 'ON' } as NodeJS.ProcessEnv)).toBe(false);
    expect(visitorIssuanceEnabled({ WEBSITE_VISITOR_ISSUANCE: 'on' } as NodeJS.ProcessEnv)).toBe(true);
    const prev = process.env.NODE_ENV;
    const cap = process.env.ENGAGE_WEBSITE_VISITOR_PER_INSTALL_DAY;
    process.env.NODE_ENV = 'production';
    delete process.env.ENGAGE_WEBSITE_VISITOR_PER_INSTALL_DAY;
    try {
      expect(visitorDailyCreateLimit()).toBe(50_000);
    } finally {
      process.env.NODE_ENV = prev;
      if (cap === undefined) delete process.env.ENGAGE_WEBSITE_VISITOR_PER_INSTALL_DAY;
      else process.env.ENGAGE_WEBSITE_VISITOR_PER_INSTALL_DAY = cap;
    }
  });
});
