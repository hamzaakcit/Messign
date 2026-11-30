import { describe, expect, it } from 'vitest';
import { compileAudienceRule, parseAudienceRule } from '../../engage/website/pushAudience.js';

describe('parseAudienceRule', () => {
  it('accepts every documented rule shape', () => {
    expect(parseAudienceRule({ all: true })).toEqual({ all: true });
    expect(parseAudienceRule({ new_visitors: { sinceDays: 7 } })).toEqual({ new_visitors: { sinceDays: 7 } });
    expect(parseAudienceRule({ returning_visitors: true })).toEqual({ returning_visitors: true });
    expect(parseAudienceRule({ viewed_page: { pattern: '/collections/*', withinDays: 30 } }))
      .toEqual({ viewed_page: { pattern: '/collections/*', withinDays: 30 } });
    expect(parseAudienceRule({ performed_event: { name: 'add_to_cart', withinDays: 14 } }))
      .toEqual({ performed_event: { name: 'add_to_cart', withinDays: 14 } });
    expect(parseAudienceRule({ did_not_perform_event: { name: 'purchase', withinDays: 14 } }))
      .toEqual({ did_not_perform_event: { name: 'purchase', withinDays: 14 } });
    expect(parseAudienceRule({ and: [{ all: true }, { returning_visitors: true }] }))
      .toEqual({ and: [{ all: true }, { returning_visitors: true }] });
    expect(parseAudienceRule({ or: [{ all: true }, { returning_visitors: true }] }))
      .toEqual({ or: [{ all: true }, { returning_visitors: true }] });
  });

  it('rejects unknown keys, wrong types, and out-of-range bounds', () => {
    expect(parseAudienceRule(null)).toBeNull();
    expect(parseAudienceRule({})).toBeNull();
    expect(parseAudienceRule({ all: false })).toBeNull();
    expect(parseAudienceRule({ all: true, extra: 1 })).toBeNull();
    expect(parseAudienceRule({ new_visitors: { sinceDays: 0 } })).toBeNull(); // must be >= 1
    expect(parseAudienceRule({ new_visitors: { sinceDays: 366 } })).toBeNull(); // must be <= 365
    expect(parseAudienceRule({ new_visitors: { sinceDays: 7, extra: 1 } })).toBeNull();
    expect(parseAudienceRule({ performed_event: { name: 'Not Valid!', withinDays: 7 } })).toBeNull();
    expect(parseAudienceRule({ performed_event: { name: 'ok', withinDays: 'soon' } })).toBeNull();
    expect(parseAudienceRule({ viewed_page: { pattern: '', withinDays: 7 } })).toBeNull();
    expect(parseAudienceRule({ and: [] })).toBeNull(); // at least one child
    expect(parseAudienceRule({ and: 'nope' })).toBeNull();
    expect(parseAudienceRule('all')).toBeNull();
  });

  it('caps nesting depth and the total number of rule nodes', () => {
    let deep: unknown = { all: true };
    for (let i = 0; i < 10; i += 1) deep = { and: [deep] };
    expect(parseAudienceRule(deep)).toBeNull();

    const wide = { or: Array.from({ length: 60 }, () => ({ all: true })) };
    expect(parseAudienceRule(wide)).toBeNull();
  });
});

describe('compileAudienceRule', () => {
  it('binds every value as a parameter and never inlines a rule-supplied string into the SQL text', () => {
    const rule = parseAudienceRule({ performed_event: { name: 'add_to_cart', withinDays: 14 } })!;
    const { where, params } = compileAudienceRule(rule, 5);
    expect(where).not.toContain('add_to_cart');
    expect(where).not.toContain('14');
    expect(params).toEqual(['add_to_cart', 14]);
    expect(where).toContain('$5');
    expect(where).toContain('$6');
  });

  it('escapes LIKE-special characters in a viewed_page pattern before turning * into a wildcard', () => {
    const rule = parseAudienceRule({ viewed_page: { pattern: '/sale_50%/*', withinDays: 7 } })!;
    const { params } = compileAudienceRule(rule, 1);
    expect(params[0]).toBe('/sale\\_50\\%/%');
  });

  it('composes and/or without ever string-concatenating a child\'s own parameters out of order', () => {
    const rule = parseAudienceRule({
      and: [{ performed_event: { name: 'add_to_cart', withinDays: 14 } }, { did_not_perform_event: { name: 'purchase', withinDays: 14 } }],
    })!;
    const { where, params } = compileAudienceRule(rule, 1);
    expect(where).toContain('EXISTS');
    expect(where).toContain('NOT EXISTS');
    expect(params).toEqual(['add_to_cart', 14, 'purchase', 14]);
  });
});
