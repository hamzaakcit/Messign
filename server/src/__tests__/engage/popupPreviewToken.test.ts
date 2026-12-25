import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { issuePreviewToken, PREVIEW_TOKEN_TTL_MS, verifyPreviewToken } from '../../engage/website/popupPreviewToken.js';

/** Pure unit coverage for the preview-on-site endpoint's entire authentication — no database needed.
 * Mirrors pushClickToken.test.ts's shape, plus the expiry cases this token has and a click token doesn't. */

const keyring = { currentId: 'k1', keys: new Map([['k1', Buffer.from('0'.repeat(64), 'hex')]]) };
const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
const ORG = '22222222-2222-4222-8222-222222222222';
const INSTALLATION = '33333333-3333-4333-8333-333333333333';
const VARIANT = '66666666-6666-4666-8666-666666666666';
const OTHER_ORG = '44444444-4444-4444-8444-444444444444';

describe('popup preview token', () => {
  it('round-trips: a freshly issued token verifies back to the same claims', () => {
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring);
    expect(verifyPreviewToken(token, keyring)).toEqual({ campaignId: CAMPAIGN, organizationId: ORG, installationId: INSTALLATION, variantId: VARIANT });
  });

  it('has the shape the site code accepts (it ignores any other link without a word)', () => {
    const runtime = readFileSync(new URL('../../../../sdk/src/runtime.ts', import.meta.url), 'utf8');
    const shape = /const PREVIEW_TOKEN_SHAPE_RE = \/(.+)\/i;/.exec(runtime)![1]!;
    expect(issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring)).toMatch(new RegExp(shape, 'i'));
  });

  it('rejects an expired token', () => {
    const past = () => Date.now() - PREVIEW_TOKEN_TTL_MS - 1000;
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, past, keyring);
    expect(verifyPreviewToken(token, keyring)).toBeNull();
  });

  it('accepts a token right up to its expiry, by injecting the verifying clock', () => {
    const now = Date.now();
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, () => now, keyring);
    const justBefore = () => now + PREVIEW_TOKEN_TTL_MS - 1;
    expect(verifyPreviewToken(token, keyring, justBefore)).toEqual({ campaignId: CAMPAIGN, organizationId: ORG, installationId: INSTALLATION, variantId: VARIANT });
    const justAfter = () => now + PREVIEW_TOKEN_TTL_MS + 1;
    expect(verifyPreviewToken(token, keyring, justAfter)).toBeNull();
  });

  it('rejects a token signed under a key not in the current keyring (rotated out)', () => {
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring);
    const emptyKeyring = { currentId: 'k1', keys: new Map() };
    expect(verifyPreviewToken(token, emptyKeyring)).toBeNull();
  });

  it('rejects a forged cross-tenant token: the organizationId swapped after signing', () => {
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring);
    const [campaignId, , installationId, variantId, expiresAt, keyId, sig] = token.split('.');
    const forged = `${campaignId}.${OTHER_ORG}.${installationId}.${variantId}.${expiresAt}.${keyId}.${sig}`;
    expect(verifyPreviewToken(forged, keyring)).toBeNull();
  });

  it('rejects a forged campaign id: the campaignId swapped after signing', () => {
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring);
    const [, organizationId, installationId, variantId, expiresAt, keyId, sig] = token.split('.');
    const otherCampaign = '55555555-5555-4555-8555-555555555555';
    const forged = `${otherCampaign}.${organizationId}.${installationId}.${variantId}.${expiresAt}.${keyId}.${sig}`;
    expect(verifyPreviewToken(forged, keyring)).toBeNull();
  });

  it('rejects a forged variant id: the variantId swapped after signing', () => {
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring);
    const [campaignId, organizationId, installationId, , expiresAt, keyId, sig] = token.split('.');
    const otherVariant = '77777777-7777-4777-8777-777777777777';
    const forged = `${campaignId}.${organizationId}.${installationId}.${otherVariant}.${expiresAt}.${keyId}.${sig}`;
    expect(verifyPreviewToken(forged, keyring)).toBeNull();
  });

  it('rejects a tampered expiry (extending a token past its real lifetime)', () => {
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring);
    const [campaignId, organizationId, installationId, variantId, expiresAt, keyId, sig] = token.split('.');
    const extended = `${campaignId}.${organizationId}.${installationId}.${variantId}.${Number(expiresAt) + 86_400_000}.${keyId}.${sig}`;
    expect(verifyPreviewToken(extended, keyring)).toBeNull();
  });

  it('rejects a tampered signature', () => {
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, keyring);
    const parts = token.split('.');
    const sig = parts.pop()!;
    const flipped = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A');
    expect(verifyPreviewToken(`${parts.join('.')}.${flipped}`, keyring)).toBeNull();
  });

  it.each([
    ['empty string', ''],
    ['not a string', 42],
    ['missing parts', `${CAMPAIGN}.${ORG}.${INSTALLATION}.${VARIANT}`],
    ['too many parts', `${CAMPAIGN}.${ORG}.${INSTALLATION}.${VARIANT}.9999999999999.k1.sig.extra`],
    ['non-uuid campaignId', `not-a-uuid.${ORG}.${INSTALLATION}.${VARIANT}.9999999999999.k1.${'a'.repeat(43)}`],
    ['non-uuid variantId', `${CAMPAIGN}.${ORG}.${INSTALLATION}.not-a-uuid.9999999999999.k1.${'a'.repeat(43)}`],
    ['non-numeric expiry', `${CAMPAIGN}.${ORG}.${INSTALLATION}.${VARIANT}.not-a-number.k1.${'a'.repeat(43)}`],
    ['oversized token', `${CAMPAIGN}.${ORG}.${INSTALLATION}.${VARIANT}.9999999999999.k1.${'a'.repeat(400)}`],
  ])('rejects a malformed token: %s', (_label, value) => {
    expect(verifyPreviewToken(value, keyring)).toBeNull();
  });

  it('verifies under an old key once ENGAGE_MASTER_KEYS_OLD-style rotation adds a new current key', () => {
    const oldKeyring = { currentId: 'k1', keys: new Map([['k1', Buffer.from('1'.repeat(64), 'hex')]]) };
    const token = issuePreviewToken(CAMPAIGN, ORG, INSTALLATION, VARIANT, Date.now, oldKeyring);
    const rotated = { currentId: 'k2', keys: new Map([['k2', Buffer.from('2'.repeat(64), 'hex')], ['k1', oldKeyring.keys.get('k1')!]]) };
    expect(verifyPreviewToken(token, rotated)).toEqual({ campaignId: CAMPAIGN, organizationId: ORG, installationId: INSTALLATION, variantId: VARIANT });
  });
});
