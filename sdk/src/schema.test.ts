import {
  parseConsentCommand, parseConsentPolicy, parseConsentReceipt, parsePopupCampaignsBody, parseResolveBody, parseVisitorActive,
  parseVisitorIssued,
} from './schema.js';

const valid = {
  installationId: '11111111-1111-4111-8111-111111111111',
  environment: 'production' as const,
  mode: 'test' as const,
  audience: 'none' as const,
};

describe('resolve schema', () => {
  it('keeps the four published fields and drops an organization id', () => {
    const parsed = parseResolveBody({ ...valid, organizationId: 'org_1', extra: true });
    expect(parsed).toEqual(valid);
    expect(parsed).not.toHaveProperty('organizationId');
  });

  it('rejects a body that does not match the server response', () => {
    expect(parseResolveBody(null)).toBeNull();
    expect(parseResolveBody({ audience: 'live' })).toBeNull();
    expect(parseResolveBody({ ...valid, audience: 'all' })).toBeNull();
    expect(parseResolveBody({ ...valid, mode: 'preview' })).toBeNull();
    expect(parseResolveBody({ ...valid, environment: 'local' })).toBeNull();
    expect(parseResolveBody({ ...valid, installationId: 'not-a-uuid' })).toBeNull();
  });
});

const issued = {
  visitorToken: `mvi_${'a'.repeat(43)}`,
  expiresAt: '2099-01-01T00:00:00.000Z',
  creationId: '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f',
};

describe('visitor response schema', () => {
  it('accepts a create or recovery body and a validate body without a token', () => {
    expect(parseVisitorIssued(issued)).toEqual(issued);
    expect(parseVisitorActive({ status: 'active', expiresAt: issued.expiresAt })).toEqual({
      status: 'active',
      expiresAt: issued.expiresAt,
    });
    expect(parseVisitorActive({ ...issued, status: 'active' })).toBeNull();
    expect(parseVisitorIssued({ status: 'active', expiresAt: issued.expiresAt })).toBeNull();
    expect(parseVisitorIssued({ ...issued, visitorToken: `mbt_${'a'.repeat(43)}` })).toBeNull();
    expect(parseVisitorIssued({ ...issued, creationId: 'not-a-uuid' })).toBeNull();
  });
});

describe('consent command', () => {
  const policy = {
    version: 1,
    categories: ['essential', 'analytics'],
    textHash: 'a'.repeat(64),
    policyText: 'Store a visitor identifier on this browser.',
  };

  it('accepts get, set, and withdraw, and rejects unknown fields', () => {
    expect(parseConsentCommand({ action: 'get' })).toEqual({ action: 'get' });
    expect(parseConsentCommand({ action: 'withdraw' })).toEqual({ action: 'withdraw', policyVersion: null });
    expect(parseConsentCommand({
      action: 'set',
      choices: [{ category: 'essential', decision: 'granted' }],
    })).toEqual({
      action: 'set',
      choices: [{ category: 'essential', decision: 'granted' }],
      policyVersion: null,
    });
    expect(parseConsentCommand({ action: 'get', siteKey: 'msk_abcdefgh_secret' })).toBeNull();
    expect(parseConsentCommand({ action: 'set', choices: [{ category: 'essential', decision: 'withdrawn' }] })).toBeNull();
    expect(parseConsentCommand({ action: 'set', choices: [{ category: 'unknown', decision: 'granted' }] })).toBeNull();
    expect(parseConsentCommand({ action: 'withdraw', choices: [] })).toBeNull();
    expect(parseConsentPolicy({ ...policy, organizationId: 'org' })).toEqual(policy);
    expect(parseConsentPolicy({ ...policy, policyText: '  ' })).toBeNull();
    expect(parseConsentReceipt({
      receiptId: '6F1C2C2E-7B1A-4E3A-9C2D-1A2B3C4D5E6F',
      recordedAt: '2099-01-01T00:00:00.000Z',
      visitorToken: 'mvi_secret',
    })?.receiptId).toBe('6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f');
  });
});

describe('popup campaigns wire schema', () => {
  const variant = { variantId: 'var1', trafficWeight: 100, versionId: 'v1', format: 'centered_modal', designDocument: {} };
  const base = { campaignId: 'c1', variants: [variant] };

  it('keeps a trigger\'s extra params whole, not narrowed to { type } (regression for the Phase 8F bug)', () => {
    const parsed = parsePopupCampaignsBody({ campaigns: [{ ...base, trigger: { type: 'delay', afterSeconds: 5 } }] });
    expect(parsed?.campaigns[0]?.trigger).toEqual({ type: 'delay', afterSeconds: 5 });
  });

  it('passes frequencyCaps through whole and defaults priority to 0 when absent', () => {
    const parsed = parsePopupCampaignsBody({ campaigns: [{ ...base, trigger: null }] });
    expect(parsed?.campaigns[0]?.frequencyCaps).toEqual({});
    expect(parsed?.campaigns[0]?.priority).toBe(0);
  });

  it('passes a fully populated frequencyCaps and priority through unchanged', () => {
    const parsed = parsePopupCampaignsBody({
      campaigns: [{
        ...base, trigger: null, priority: 750,
        frequencyCaps: { maxImpressionsPerSession: 1, cooldownMinutes: 30, suppressAfterDismiss: true },
      }],
    });
    expect(parsed?.campaigns[0]?.frequencyCaps).toEqual({ maxImpressionsPerSession: 1, cooldownMinutes: 30, suppressAfterDismiss: true });
    expect(parsed?.campaigns[0]?.priority).toBe(750);
  });

  it('defaults frequencyCaps to {} and priority to 0 when the server sends a malformed value for either', () => {
    const parsed = parsePopupCampaignsBody({ campaigns: [{ ...base, trigger: null, frequencyCaps: 'nope', priority: 'nope' }] });
    expect(parsed?.campaigns[0]?.frequencyCaps).toEqual({});
    expect(parsed?.campaigns[0]?.priority).toBe(0);
  });

  it('parses every variant of a multi-variant A/B experiment, each with its own weight/version/format/document', () => {
    const second = { variantId: 'var2', trafficWeight: 50, versionId: 'v2', format: 'slide_in', designDocument: { a: 1 } };
    const parsed = parsePopupCampaignsBody({ campaigns: [{ ...base, trigger: null, variants: [variant, second] }] });
    expect(parsed?.campaigns[0]?.variants).toEqual([variant, second]);
  });

  it('rejects a campaign with no variants at all', () => {
    expect(parsePopupCampaignsBody({ campaigns: [{ campaignId: 'c1', trigger: null, variants: [] }] })).toBeNull();
  });

  it('rejects a campaign whose variants array is missing', () => {
    expect(parsePopupCampaignsBody({ campaigns: [{ campaignId: 'c1', trigger: null }] })).toBeNull();
  });

  it('rejects the whole body when one variant is malformed (missing versionId)', () => {
    const broken = { variantId: 'var1', trafficWeight: 100, format: 'centered_modal', designDocument: {} };
    expect(parsePopupCampaignsBody({ campaigns: [{ campaignId: 'c1', trigger: null, variants: [broken] }] })).toBeNull();
  });

  it('rejects a variant with a non-numeric or negative trafficWeight', () => {
    expect(parsePopupCampaignsBody({ campaigns: [{ ...base, trigger: null, variants: [{ ...variant, trafficWeight: 'lots' }] }] })).toBeNull();
    expect(parsePopupCampaignsBody({ campaigns: [{ ...base, trigger: null, variants: [{ ...variant, trafficWeight: -1 }] }] })).toBeNull();
  });
});
