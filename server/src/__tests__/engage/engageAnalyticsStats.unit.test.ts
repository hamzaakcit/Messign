import { describe, expect, it } from 'vitest';
import { chanceOfDifference, clearlyBetter, rate, uplift } from '../../engage/analytics/stats.js';

describe('treatment versus holdout statistics (WP-21)', () => {
  it('computes the difference and its 95% interval from the normal approximation', () => {
    // 12.0% of 1000 against 10.0% of 1000: difference 2.0 points, se = sqrt(.12*.88/1000 + .10*.90/1000) ≈ 0.013985
    const u = uplift({ n: 1000, converted: 120 }, { n: 1000, converted: 100 });
    expect(u.treatmentRate).toBeCloseTo(0.12, 10);
    expect(u.holdoutRate).toBeCloseTo(0.10, 10);
    expect(u.difference).toBeCloseTo(0.02, 10);
    expect(u.low).toBeCloseTo(0.02 - 1.96 * Math.sqrt(0.12 * 0.88 / 1000 + 0.1 * 0.9 / 1000), 10);
    expect(u.high).toBeCloseTo(0.02 + 1.96 * Math.sqrt(0.12 * 0.88 / 1000 + 0.1 * 0.9 / 1000), 10);
    expect(u.relative).toBeCloseTo(0.2, 10);
    // The interval contains zero here, and the exact test agrees: chance brings this about one time in six.
    expect(u.low! < 0 && u.high! > 0).toBe(true);
    expect(u.significant).toBe(false);
  });

  it('is significant, in both directions, when the groups are large enough', () => {
    const up = uplift({ n: 10_000, converted: 1_200 }, { n: 10_000, converted: 1_000 });
    expect(up.significant).toBe(true);
    expect(up.low!).toBeGreaterThan(0);
    const down = uplift({ n: 10_000, converted: 1_000 }, { n: 10_000, converted: 1_200 });
    expect(down.significant).toBe(true);
    expect(down.high!).toBeLessThan(0);
  });

  it('follows the exact test and not the interval when the groups are small (ADR-051)', () => {
    // The interval excludes zero, but chance alone brings this one time in five.
    const few = uplift({ n: 10, converted: 3 }, { n: 10, converted: 0 });
    expect(few.low!).toBeGreaterThan(0);
    expect(few.significant).toBe(false);
    const rare = uplift({ n: 100, converted: 5 }, { n: 100, converted: 0 });
    expect(rare.low!).toBeGreaterThan(0);
    expect(rare.significant).toBe(false);
    // A small holdout beside a large journey: the interval includes zero, but chance brings this one time in 9,000.
    const smallHoldout = uplift({ n: 900, converted: 0 }, { n: 10, converted: 2 });
    expect(smallHoldout.low! < 0 && smallHoldout.high! > 0).toBe(true);
    expect(smallHoldout.significant).toBe(true);
    // Small groups are not always unclear.
    expect(uplift({ n: 10, converted: 9 }, { n: 10, converted: 1 }).significant).toBe(true);
    // The smallest groups never are, whatever they show.
    expect(uplift({ n: 3, converted: 3 }, { n: 3, converted: 0 }).significant).toBe(false);
    expect(uplift({ n: 1, converted: 0 }, { n: 1, converted: 1 }).significant).toBe(false);
  });

  it('asks for 1 in 100, because a journey report is looked at again and again', () => {
    const between = uplift({ n: 1000, converted: 60 }, { n: 1000, converted: 38 }); // about 1 in 34 by chance
    expect(between.low!).toBeGreaterThan(0);
    expect(between.significant).toBe(false);
    expect(uplift({ n: 1000, converted: 70 }, { n: 1000, converted: 38 }).significant).toBe(true);
  });

  it('is undefined for an empty group, and the relative uplift is undefined for a zero holdout rate', () => {
    expect(rate({ n: 0, converted: 0 })).toBeNull();
    expect(uplift({ n: 0, converted: 0 }, { n: 100, converted: 10 })).toMatchObject({ difference: null, low: null, high: null, significant: false });
    expect(uplift({ n: 100, converted: 5 }, { n: 100, converted: 0 })).toMatchObject({ relative: null, difference: 0.05 });
  });

  it('a no-effect comparison centres on zero', () => {
    const u = uplift({ n: 500, converted: 50 }, { n: 500, converted: 50 });
    expect(u.difference).toBe(0);
    expect(u.low).toBeLessThan(0);
    expect(u.high).toBeGreaterThan(0);
    expect(u.significant).toBe(false);
  });
});

describe('which of two is better (PX-13)', () => {
  const arm = (converted: number, n: number) => ({ n, converted });
  it('gives the published values of the exact test', () => {
    expect(chanceOfDifference(arm(3, 10), arm(0, 10))).toBeCloseTo(0.2105, 4);
    expect(chanceOfDifference(arm(1, 10), arm(8, 10))).toBeCloseTo(0.0055, 4);
    expect(chanceOfDifference(arm(8, 10), arm(1, 6))).toBeCloseTo(0.0350, 4);
    expect(chanceOfDifference(arm(5, 100), arm(5, 100))).toBeCloseTo(1, 6);
    for (const [a, b] of [[arm(0, 5), arm(0, 7)], [arm(5, 5), arm(7, 7)], [arm(0, 0), arm(1, 3)]] as const) expect(chanceOfDifference(a, b)).toBeCloseTo(1, 6);
    expect(chanceOfDifference(arm(3, 10), arm(2, 30))).toBeCloseTo(chanceOfDifference(arm(2, 30), arm(3, 10)), 10);
  });
  it('names the better one only when chance is an unlikely reason', () => {
    expect(clearlyBetter(arm(3, 10), arm(0, 10), 'once')).toBeNull(); // the interval above would say yes
    expect(uplift(arm(3, 10), arm(0, 10)).significant).toBe(false); // the journey report uses the same test
    expect(clearlyBetter(arm(40, 1000), arm(70, 1000), 'once')).toBe('b');
    expect(clearlyBetter(arm(70, 1000), arm(40, 1000), 'once')).toBe('a');
    expect(clearlyBetter(arm(0, 0), arm(40, 40), 'once')).toBeNull();
  });
  it('asks for more when the figures are watched, and more again with several designs', () => {
    const [a, b] = [arm(60, 1000), arm(38, 1000)]; // about 1 in 40 by chance
    expect(clearlyBetter(a, b, 'once')).toBe('a');
    expect(clearlyBetter(a, b, 'watched')).toBeNull();
    expect(clearlyBetter(arm(70, 1000), arm(38, 1000), 'watched')).toBe('a');
    expect(clearlyBetter(arm(70, 1000), arm(38, 1000), 'watched', 10)).toBeNull();
  });
  it('stays quick and finite for a very large shop', () => {
    expect(clearlyBetter(arm(30_000, 500_000), arm(31_500, 500_000), 'once')).toBe('b');
    expect(clearlyBetter(arm(30_000, 500_000), arm(30_100, 500_000), 'once')).toBeNull();
  });
  it('names a winner between two equal texts at most one time in twenty', () => {
    let seed = 20261227; // a fixed sequence, so that the test always says the same
    const draw = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
    const clicks = (n: number, p: number) => { let k = 0; for (let i = 0; i < n; i++) if (draw() < p) k += 1; return k; };
    for (const [n, p] of [[20, 0.2], [200, 0.05], [1000, 0.03]] as const) {
      let named = 0;
      for (let i = 0; i < 2000; i++) if (clearlyBetter(arm(clicks(n, p), n), arm(clicks(n, p), n), 'once')) named += 1;
      expect(named / 2000).toBeLessThanOrEqual(0.05);
    }
  });
});
