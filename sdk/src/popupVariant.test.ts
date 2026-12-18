import { pickVariant } from './popup.js';

/**
 * Phase 8J A/B testing: `pickVariant`'s cumulative-weight bucketing, in isolation from any host or DOM —
 * the one piece of new client-side logic this phase adds beyond wiring (the rest is existing mount/
 * arbitration/frequency-cap code, now fed whichever variant this function picks).
 */

interface V { trafficWeight: number; label: string }
function v(label: string, trafficWeight: number): V {
  return { label, trafficWeight };
}

describe('pickVariant', () => {
  it('always returns the only variant, regardless of fraction', () => {
    const only = [v('a', 100)];
    expect(pickVariant(only, 0).label).toBe('a');
    expect(pickVariant(only, 0.5).label).toBe('a');
    expect(pickVariant(only, 0.999).label).toBe('a');
  });

  it('splits two equally-weighted variants at the midpoint fraction', () => {
    const variants = [v('a', 50), v('b', 50)];
    expect(pickVariant(variants, 0).label).toBe('a');
    expect(pickVariant(variants, 0.49).label).toBe('a');
    expect(pickVariant(variants, 0.5).label).toBe('b');
    expect(pickVariant(variants, 0.99).label).toBe('b');
  });

  it('normalizes relative weights that do not sum to 100', () => {
    // 1:3 split regardless of the absolute numbers.
    const variants = [v('a', 1), v('b', 3)];
    expect(pickVariant(variants, 0.1).label).toBe('a');
    expect(pickVariant(variants, 0.3).label).toBe('b');
  });

  it('gives a zero-weight variant no share: a fraction that would land on it falls through to the next', () => {
    const variants = [v('a', 0), v('b', 100)];
    expect(pickVariant(variants, 0).label).toBe('b');
    expect(pickVariant(variants, 0.99).label).toBe('b');
  });

  it('treats a negative weight as zero rather than letting it skew the total', () => {
    const variants = [v('a', -10), v('b', 100)];
    expect(pickVariant(variants, 0).label).toBe('b');
  });

  it('falls back to the first variant when every weight is zero, instead of crashing', () => {
    const variants = [v('a', 0), v('b', 0)];
    expect(pickVariant(variants, 0.5).label).toBe('a');
  });

  it('picks the right bucket across three unevenly-weighted variants', () => {
    const variants = [v('a', 10), v('b', 20), v('c', 70)];
    expect(pickVariant(variants, 0.05).label).toBe('a');
    expect(pickVariant(variants, 0.2).label).toBe('b');
    expect(pickVariant(variants, 0.5).label).toBe('c');
    expect(pickVariant(variants, 0.99).label).toBe('c');
  });

  it('clamps an out-of-range fraction instead of picking outside the array', () => {
    const variants = [v('a', 50), v('b', 50)];
    expect(pickVariant(variants, -1).label).toBe('a');
    expect(pickVariant(variants, 2).label).toBe('b');
  });
});
