import { describe, expect, it } from 'vitest';
import { WebsiteError } from '../../engage/website/errors.js';
import {
  isPopupCampaignEffectivelyActive, parsePopupFrequencyCaps, parsePopupPriority, parsePopupTrigger, validateExpectedDraftId,
  validateExpectedRevision,
} from '../../engage/website/popupCampaigns.js';

/** Pure unit coverage for the campaign-level (not design-document) validators and the SDK eligibility
 * function — no database needed. The integration test covers the lifecycle these feed into. */

describe('parsePopupTrigger', () => {
  it('defaults to page_load when omitted', () => {
    expect(parsePopupTrigger(undefined)).toEqual({ type: 'page_load' });
  });
  it('accepts manual', () => {
    expect(parsePopupTrigger({ type: 'manual' })).toEqual({ type: 'manual' });
  });
  it('rejects a trigger type no phase has built, by name, not silently', () => {
    expect(() => parsePopupTrigger({ type: 'teleports_the_visitor' })).toThrow(WebsiteError);
  });
  it('rejects extra keys on a no-param type', () => {
    expect(() => parsePopupTrigger({ type: 'page_load', seconds: 5 })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'exit_intent', foo: 1 })).toThrow(WebsiteError);
  });

  it('accepts the Phase 8F client-evaluated types with their own params', () => {
    expect(parsePopupTrigger({ type: 'exit_intent' })).toEqual({ type: 'exit_intent' });
    expect(parsePopupTrigger({ type: 'returning_visitor' })).toEqual({ type: 'returning_visitor' });
    expect(parsePopupTrigger({ type: 'delay', afterSeconds: 5 })).toEqual({ type: 'delay', afterSeconds: 5 });
    expect(parsePopupTrigger({ type: 'scroll_percentage', percent: 50 })).toEqual({ type: 'scroll_percentage', percent: 50 });
    expect(parsePopupTrigger({ type: 'page_count', minPages: 3 })).toEqual({ type: 'page_count', minPages: 3 });
    expect(parsePopupTrigger({ type: 'specific_url', pattern: '/checkout*' })).toEqual({ type: 'specific_url', pattern: '/checkout*' });
    expect(parsePopupTrigger({ type: 'custom_event', eventName: 'wishlist_add' })).toEqual({ type: 'custom_event', eventName: 'wishlist_add' });
    expect(parsePopupTrigger({ type: 'inactivity', afterSeconds: 30 })).toEqual({ type: 'inactivity', afterSeconds: 30 });
  });

  it('accepts the "reuses existing event infra" sugar types with no params of their own', () => {
    expect(parsePopupTrigger({ type: 'product_viewed' })).toEqual({ type: 'product_viewed' });
    expect(parsePopupTrigger({ type: 'cart_add' })).toEqual({ type: 'cart_add' });
    expect(parsePopupTrigger({ type: 'checkout_started' })).toEqual({ type: 'checkout_started' });
  });

  it('accepts cart_abandonment with its own inactivityMinutes', () => {
    expect(parsePopupTrigger({ type: 'cart_abandonment', inactivityMinutes: 15 })).toEqual({ type: 'cart_abandonment', inactivityMinutes: 15 });
  });

  it('rejects a type-specific param when missing, out of range, or the wrong shape', () => {
    expect(() => parsePopupTrigger({ type: 'delay' })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'delay', afterSeconds: 0 })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'delay', afterSeconds: 601 })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'delay', afterSeconds: '5' })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'scroll_percentage', percent: 0 })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'scroll_percentage', percent: 101 })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'custom_event', eventName: 'Not Valid' })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'custom_event' })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'specific_url', pattern: '' })).toThrow(WebsiteError);
    expect(() => parsePopupTrigger({ type: 'cart_abandonment', inactivityMinutes: 181 })).toThrow(WebsiteError);
  });

  it('rejects extra keys beyond the type-specific param it already consumed', () => {
    expect(() => parsePopupTrigger({ type: 'delay', afterSeconds: 5, extra: true })).toThrow(WebsiteError);
  });
});

describe('parsePopupFrequencyCaps', () => {
  it('defaults to an empty object', () => {
    expect(parsePopupFrequencyCaps(undefined)).toEqual({});
  });
  it('accepts a fully populated, valid config', () => {
    expect(parsePopupFrequencyCaps({
      maxImpressionsPerSession: 1, maxImpressionsPerDay: 3, maxImpressionsPerVisitor: 10,
      cooldownMinutes: 60, suppressAfterConversion: true, suppressAfterDismiss: false,
    })).toEqual({
      maxImpressionsPerSession: 1, maxImpressionsPerDay: 3, maxImpressionsPerVisitor: 10,
      cooldownMinutes: 60, suppressAfterConversion: true, suppressAfterDismiss: false,
    });
  });
  it('rejects an unknown field rather than ignoring it', () => {
    expect(() => parsePopupFrequencyCaps({ maxPerHour: 5 })).toThrow(WebsiteError);
  });
  it('rejects a non-integer cap', () => {
    expect(() => parsePopupFrequencyCaps({ maxImpressionsPerDay: 1.5 })).toThrow(WebsiteError);
  });
  it('rejects a boolean field given as a string', () => {
    expect(() => parsePopupFrequencyCaps({ suppressAfterDismiss: 'true' })).toThrow(WebsiteError);
  });
});

describe('parsePopupPriority', () => {
  it('defaults to 0 when omitted', () => {
    expect(parsePopupPriority(undefined)).toBe(0);
    expect(parsePopupPriority(null)).toBe(0);
  });
  it('accepts an in-range integer', () => {
    expect(parsePopupPriority(0)).toBe(0);
    expect(parsePopupPriority(500)).toBe(500);
    expect(parsePopupPriority(1000)).toBe(1000);
  });
  it('rejects a non-integer, out-of-range, or non-number value', () => {
    expect(() => parsePopupPriority(1.5)).toThrow(WebsiteError);
    expect(() => parsePopupPriority(-1)).toThrow(WebsiteError);
    expect(() => parsePopupPriority(1001)).toThrow(WebsiteError);
    expect(() => parsePopupPriority('5')).toThrow(WebsiteError);
  });
});

describe('validateExpectedRevision', () => {
  it('omitted (undefined or null) means "save unconditionally" — the pre-existing behavior', () => {
    expect(validateExpectedRevision(undefined)).toBeUndefined();
    expect(validateExpectedRevision(null)).toBeUndefined();
  });
  it('a positive integer passes through unchanged', () => {
    expect(validateExpectedRevision(1)).toBe(1);
    expect(validateExpectedRevision(42)).toBe(42);
  });
  it('rejects a non-number', () => {
    expect(() => validateExpectedRevision('1')).toThrow(WebsiteError);
    expect(() => validateExpectedRevision('2026-06-01T12:00:00.000Z')).toThrow(WebsiteError);
  });
  it('rejects a non-integer', () => {
    expect(() => validateExpectedRevision(1.5)).toThrow(WebsiteError);
  });
  it('rejects zero or a negative number — revision starts at 1 and only increases', () => {
    expect(() => validateExpectedRevision(0)).toThrow(WebsiteError);
    expect(() => validateExpectedRevision(-1)).toThrow(WebsiteError);
  });
});

describe('validateExpectedDraftId', () => {
  it('omitted (undefined or null) passes through as undefined', () => {
    expect(validateExpectedDraftId(undefined)).toBeUndefined();
    expect(validateExpectedDraftId(null)).toBeUndefined();
  });
  it('a non-empty string passes through unchanged', () => {
    expect(validateExpectedDraftId('d1a2b3c4-0000-0000-0000-000000000000')).toBe('d1a2b3c4-0000-0000-0000-000000000000');
  });
  it('rejects a non-string', () => {
    expect(() => validateExpectedDraftId(42)).toThrow(WebsiteError);
  });
  it('rejects an empty string', () => {
    expect(() => validateExpectedDraftId('')).toThrow(WebsiteError);
  });
});

describe('isPopupCampaignEffectivelyActive', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  it('active status is always effectively active', () => {
    expect(isPopupCampaignEffectivelyActive({ status: 'active', scheduledAt: null, endsAt: null }, now)).toBe(true);
  });
  it('draft/paused/archived are never effectively active', () => {
    for (const status of ['draft', 'paused', 'archived']) {
      expect(isPopupCampaignEffectivelyActive({ status, scheduledAt: null, endsAt: null }, now)).toBe(false);
    }
  });
  it('scheduled is active once scheduledAt has passed, with no endsAt', () => {
    expect(isPopupCampaignEffectivelyActive({ status: 'scheduled', scheduledAt: '2026-05-01T00:00:00Z', endsAt: null }, now)).toBe(true);
  });
  it('scheduled is not yet active before scheduledAt', () => {
    expect(isPopupCampaignEffectivelyActive({ status: 'scheduled', scheduledAt: '2026-07-01T00:00:00Z', endsAt: null }, now)).toBe(false);
  });
  it('scheduled stops being active once past endsAt', () => {
    expect(isPopupCampaignEffectivelyActive({ status: 'scheduled', scheduledAt: '2026-01-01T00:00:00Z', endsAt: '2026-05-01T00:00:00Z' }, now)).toBe(false);
  });
  it('scheduled is active strictly inside its window', () => {
    expect(isPopupCampaignEffectivelyActive({ status: 'scheduled', scheduledAt: '2026-01-01T00:00:00Z', endsAt: '2026-12-01T00:00:00Z' }, now)).toBe(true);
  });
});
