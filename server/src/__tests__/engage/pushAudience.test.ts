import { describe, expect, it } from 'vitest';
import {
  classifyDevice, compileAudienceRule, evaluateAudienceRuleForRequest, globMatches, parseAudienceRule,
  type PopupAudienceContext,
} from '../../engage/website/pushAudience.js';

describe('globMatches', () => {
  it('matches the whole address, with * for any run of characters and everything else literal', () => {
    for (const [pattern, value, expected] of [
      ['*', '', true], ['', '', true], ['', 'a', false], ['/a', '/a', true], ['/a', '/ab', false], ['/a*', '/a', true], ['*a', 'ba', true],
      ['*/cart*', 'https://s.co/cart?x=1', true], ['/a*a', '/a', false], ['/a*a', '/aa', true], ['a*b*c', 'a-b-b-c', true], ['a*b*c', 'a-c-b', false],
      ['*b*b', 'b', false], ['a**c', 'abc', true], ['/p.html', '/pxhtml', false], ['/q?a=(1)*', '/q?a=(1)&b', true],
    ] as const) expect(globMatches(pattern, value), `${pattern} against ${value}`).toBe(expected);
  });

  it('answers at once on many *s and a long address, which any caller can send', () => {
    const started = performance.now();
    expect(globMatches(`${'*a'.repeat(100)}*b`, 'a'.repeat(2000))).toBe(false);
    expect(performance.now() - started).toBeLessThan(200);
  });
});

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

  it('accepts the pop-up-only context leaves (current_page, referrer, device) by default', () => {
    expect(parseAudienceRule({ current_page: { pattern: '/checkout*' } })).toEqual({ current_page: { pattern: '/checkout*' } });
    expect(parseAudienceRule({ referrer: { pattern: '*google.com*' } })).toEqual({ referrer: { pattern: '*google.com*' } });
    expect(parseAudienceRule({ device: { type: 'mobile' } })).toEqual({ device: { type: 'mobile' } });
    expect(parseAudienceRule({ device: { type: 'smart_fridge' } })).toBeNull();
  });

  it('rejects the context leaves when allowContextLeaves is false (push sends)', () => {
    expect(parseAudienceRule({ current_page: { pattern: '/checkout*' } }, 0, { count: 0 }, false)).toBeNull();
    expect(parseAudienceRule({ referrer: { pattern: '*google.com*' } }, 0, { count: 0 }, false)).toBeNull();
    expect(parseAudienceRule({ device: { type: 'mobile' } }, 0, { count: 0 }, false)).toBeNull();
    // still accepts everything else
    expect(parseAudienceRule({ all: true }, 0, { count: 0 }, false)).toEqual({ all: true });
  });

  it('propagates allowContextLeaves into and/or children', () => {
    expect(parseAudienceRule({ and: [{ all: true }, { device: { type: 'mobile' } }] }, 0, { count: 0 }, false)).toBeNull();
  });
});

describe('classifyDevice', () => {
  it('classifies desktop, mobile and tablet user agents', () => {
    expect(classifyDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36')).toBe('desktop');
    expect(classifyDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15')).toBe('mobile');
    expect(classifyDevice('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Mobile')).toBe('mobile');
    expect(classifyDevice('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15')).toBe('tablet');
    expect(classifyDevice(null)).toBe('desktop');
    expect(classifyDevice(undefined)).toBe('desktop');
  });
});

describe('evaluateAudienceRuleForRequest', () => {
  function ctx(overrides: Partial<PopupAudienceContext> = {}): PopupAudienceContext {
    return {
      currentUrl: 'https://shop.example.com/products/widget',
      referrer: 'https://www.google.com/search',
      device: 'desktop',
      visitor: null,
      checkHistory: async () => false,
      ...overrides,
    };
  }

  it('all always matches', async () => {
    expect(await evaluateAudienceRuleForRequest({ all: true }, ctx())).toBe(true);
  });

  it('new_visitors matches an anonymous (no-token) request, and a visitor newer than sinceDays', async () => {
    expect(await evaluateAudienceRuleForRequest({ new_visitors: { sinceDays: 7 } }, ctx({ visitor: null }))).toBe(true);
    expect(await evaluateAudienceRuleForRequest({ new_visitors: { sinceDays: 7 } }, ctx({ visitor: { createdAt: new Date() } }))).toBe(true);
    const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    expect(await evaluateAudienceRuleForRequest({ new_visitors: { sinceDays: 7 } }, ctx({ visitor: { createdAt: old } }))).toBe(false);
  });

  it('returning_visitors fails closed for an anonymous request, matches a visitor older than a day', async () => {
    expect(await evaluateAudienceRuleForRequest({ returning_visitors: true }, ctx({ visitor: null }))).toBe(false);
    const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    expect(await evaluateAudienceRuleForRequest({ returning_visitors: true }, ctx({ visitor: { createdAt: old } }))).toBe(true);
    const fresh = new Date();
    expect(await evaluateAudienceRuleForRequest({ returning_visitors: true }, ctx({ visitor: { createdAt: fresh } }))).toBe(false);
  });

  it('performed_event / viewed_page fail closed with no visitor, otherwise defer to checkHistory', async () => {
    expect(await evaluateAudienceRuleForRequest({ performed_event: { name: 'add_to_cart', withinDays: 7 } }, ctx({ visitor: null }))).toBe(false);
    const checkHistory = vi.fn().mockResolvedValue(true);
    const result = await evaluateAudienceRuleForRequest(
      { performed_event: { name: 'add_to_cart', withinDays: 7 } },
      ctx({ visitor: { createdAt: new Date() }, checkHistory }),
    );
    expect(result).toBe(true);
    expect(checkHistory).toHaveBeenCalledWith({ performed_event: { name: 'add_to_cart', withinDays: 7 } });
  });

  it('did_not_perform_event is vacuously true for an anonymous request, negates checkHistory otherwise', async () => {
    expect(await evaluateAudienceRuleForRequest({ did_not_perform_event: { name: 'purchase', withinDays: 7 } }, ctx({ visitor: null }))).toBe(true);
    const checkHistory = vi.fn().mockResolvedValue(true);
    const result = await evaluateAudienceRuleForRequest(
      { did_not_perform_event: { name: 'purchase', withinDays: 7 } },
      ctx({ visitor: { createdAt: new Date() }, checkHistory }),
    );
    expect(result).toBe(false);
  });

  it('current_page matches a glob against the reported URL, fails closed with none reported', async () => {
    expect(await evaluateAudienceRuleForRequest({ current_page: { pattern: '*/products/*' } }, ctx())).toBe(true);
    expect(await evaluateAudienceRuleForRequest({ current_page: { pattern: '*/checkout*' } }, ctx())).toBe(false);
    expect(await evaluateAudienceRuleForRequest({ current_page: { pattern: '*' } }, ctx({ currentUrl: null }))).toBe(false);
  });

  it('referrer matches a glob against the reported referrer, fails closed with none reported', async () => {
    expect(await evaluateAudienceRuleForRequest({ referrer: { pattern: '*google.com*' } }, ctx())).toBe(true);
    expect(await evaluateAudienceRuleForRequest({ referrer: { pattern: '*facebook.com*' } }, ctx())).toBe(false);
    expect(await evaluateAudienceRuleForRequest({ referrer: { pattern: '*' } }, ctx({ referrer: null }))).toBe(false);
  });

  it('device matches the classified device exactly', async () => {
    expect(await evaluateAudienceRuleForRequest({ device: { type: 'desktop' } }, ctx({ device: 'desktop' }))).toBe(true);
    expect(await evaluateAudienceRuleForRequest({ device: { type: 'mobile' } }, ctx({ device: 'desktop' }))).toBe(false);
  });

  it('and/or compose context and identity leaves together, short-circuiting', async () => {
    const checkHistory = vi.fn().mockResolvedValue(true);
    const rule = { and: [{ device: { type: 'desktop' as const } }, { performed_event: { name: 'add_to_cart', withinDays: 7 } }] };
    expect(await evaluateAudienceRuleForRequest(rule, ctx({ visitor: { createdAt: new Date() }, checkHistory }))).toBe(true);
    expect(await evaluateAudienceRuleForRequest(rule, ctx({ device: 'mobile', visitor: { createdAt: new Date() }, checkHistory }))).toBe(false);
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
