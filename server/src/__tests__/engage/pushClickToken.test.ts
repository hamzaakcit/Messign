import { describe, expect, it } from 'vitest';
import { issueClickToken, issueRenewToken, verifyClickToken, verifyRenewToken } from '../../engage/website/pushClickToken.js';

/** Pure unit coverage for the click endpoint's entire authentication — no database needed. The integration
 * test (engageWebsitePush71.integration.test.ts) covers what happens once a token verifies. */

const keyring = { currentId: 'k1', keys: new Map([['k1', Buffer.from('0'.repeat(64), 'hex')]]) };
const SEND = '11111111-1111-4111-8111-111111111111';
const ORG = '22222222-2222-4222-8222-222222222222';
const OTHER_ORG = '33333333-3333-4333-8333-333333333333';

describe('push click token', () => {
  it('round-trips: a freshly issued token verifies back to the same claims', () => {
    const token = issueClickToken(SEND, ORG, keyring);
    expect(verifyClickToken(token, keyring)).toEqual({ sendId: SEND, organizationId: ORG });
  });

  it('rejects a token signed under a key not in the current keyring (rotated out)', () => {
    const token = issueClickToken(SEND, ORG, keyring);
    const emptyKeyring = { currentId: 'k1', keys: new Map() };
    expect(verifyClickToken(token, emptyKeyring)).toBeNull();
  });

  it('rejects a forged cross-tenant token: the organizationId swapped after signing', () => {
    const token = issueClickToken(SEND, ORG, keyring);
    const [sendId, , keyId, sig] = token.split('.');
    const forged = `${sendId}.${OTHER_ORG}.${keyId}.${sig}`;
    expect(verifyClickToken(forged, keyring)).toBeNull();
  });

  it('rejects a forged send id: the sendId swapped after signing', () => {
    const token = issueClickToken(SEND, ORG, keyring);
    const [, organizationId, keyId, sig] = token.split('.');
    const otherSend = '44444444-4444-4444-8444-444444444444';
    const forged = `${otherSend}.${organizationId}.${keyId}.${sig}`;
    expect(verifyClickToken(forged, keyring)).toBeNull();
  });

  it('rejects a tampered signature', () => {
    const token = issueClickToken(SEND, ORG, keyring);
    const [sendId, organizationId, keyId, sig] = token.split('.');
    const flipped = sig!.slice(0, -1) + (sig!.endsWith('A') ? 'B' : 'A');
    expect(verifyClickToken(`${sendId}.${organizationId}.${keyId}.${flipped}`, keyring)).toBeNull();
  });

  it.each([
    ['empty string', ''],
    ['not a string', 42],
    ['missing parts', `${SEND}.${ORG}`],
    ['too many parts', `${SEND}.${ORG}.k1.sig.extra`],
    ['non-uuid sendId', `not-a-uuid.${ORG}.k1.${'a'.repeat(43)}`],
    ['non-uuid organizationId', `${SEND}.not-a-uuid.k1.${'a'.repeat(43)}`],
    ['oversized token', `${SEND}.${ORG}.k1.${'a'.repeat(400)}`],
  ])('rejects a malformed token: %s', (_label, value) => {
    expect(verifyClickToken(value, keyring)).toBeNull();
  });

  it('verifies under an old key once ENGAGE_MASTER_KEYS_OLD-style rotation adds a new current key', () => {
    const oldKeyring = { currentId: 'k1', keys: new Map([['k1', Buffer.from('1'.repeat(64), 'hex')]]) };
    const token = issueClickToken(SEND, ORG, oldKeyring);
    const rotated = { currentId: 'k2', keys: new Map([['k2', Buffer.from('2'.repeat(64), 'hex')], ['k1', oldKeyring.keys.get('k1')!]]) };
    expect(verifyClickToken(token, rotated)).toEqual({ sendId: SEND, organizationId: ORG });
  });

  it('is not a token for renewing a subscription, nor the other way round', () => {
    expect(verifyRenewToken(issueRenewToken(SEND, ORG, keyring), keyring)).toEqual({ subscriptionId: SEND, organizationId: ORG });
    expect(verifyRenewToken(issueClickToken(SEND, ORG, keyring), keyring)).toBeNull();
    expect(verifyClickToken(issueRenewToken(SEND, ORG, keyring), keyring)).toBeNull();
  });
});
