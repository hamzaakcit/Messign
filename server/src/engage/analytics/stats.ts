/**
 * Treatment versus holdout (WP-21): the difference between two conversion rates with a 95% confidence interval
 * (normal approximation for a difference of two proportions). Pure. Holdout is the reference group: the uplift is
 * treatment minus holdout, so a positive number means the journey helped. Whether the difference is real is not read from the
 * interval but from the exact test below (ADR-051).
 */

export const Z_95 = 1.96;

export interface Arm { n: number; converted: number }
export interface Uplift {
  treatmentRate: number | null;
  holdoutRate: number | null;
  /** Percentage points, treatment minus holdout. Null when either group is empty. */
  difference: number | null;
  low: number | null;
  high: number | null;
  /** Relative uplift (difference over the holdout rate). Null when the holdout rate is zero or unknown. */
  relative: number | null;
  /**
   * True when chance is an unlikely reason for the difference: the exact test, with the bar for figures that are watched. The
   * interval is only information. With small groups it can exclude zero while this is false, and include zero while this is true.
   */
  significant: boolean;
}

export function rate(a: Arm): number | null {
  return a.n > 0 ? a.converted / a.n : null;
}

export function uplift(treatment: Arm, holdout: Arm): Uplift {
  const pt = rate(treatment);
  const ph = rate(holdout);
  if (pt === null || ph === null) {
    return { treatmentRate: pt, holdoutRate: ph, difference: null, low: null, high: null, relative: null, significant: false };
  }
  const difference = pt - ph;
  const se = Math.sqrt((pt * (1 - pt)) / treatment.n + (ph * (1 - ph)) / holdout.n);
  const low = difference - Z_95 * se;
  const high = difference + Z_95 * se;
  return {
    treatmentRate: pt,
    holdoutRate: ph,
    difference,
    low,
    high,
    relative: ph > 0 ? difference / ph : null,
    significant: clearlyBetter(treatment, holdout, 'watched') !== null,
  };
}

/**
 * Fisher's exact test for two groups: how often a difference at least this unlikely would come up if both were equally good.
 * Exact for every size. The interval in `uplift` is an approximation: with small groups it calls 3 of 10 against 0 of 10 a
 * difference, which chance alone brings one time in five.
 */
export function chanceOfDifference(a: Arm, b: Arm): number {
  const k = a.converted + b.converted;
  const low = Math.max(0, k - b.n);
  const high = Math.min(k, a.n);
  // The logarithm of each possible split's weight, each from the one before; only their proportions matter.
  const logs = [0];
  for (let x = low; x < high; x++) logs.push(logs[logs.length - 1]! + Math.log(((a.n - x) * (k - x)) / ((x + 1) * (b.n - k + x + 1))));
  const top = logs.reduce((m, l) => Math.max(m, l), -Infinity);
  const seen = logs[a.converted - low]!;
  let all = 0;
  let asUnlikely = 0;
  for (const l of logs) {
    const weight = Math.exp(l - top);
    all += weight;
    if (l <= seen + 1e-7) asUnlikely += weight;
  }
  return Math.min(1, asUnlikely / all);
}

/**
 * Which of two texts or designs is better, or null: not enough to tell. `once`: judged one time, at a moment that was fixed
 * before (1 in 20 by chance). `watched`: figures that people look at again and again until something shows, so the bar is
 * higher (1 in 100), and higher again when `comparisons` pairs are looked at.
 */
export function clearlyBetter(a: Arm, b: Arm, look: 'once' | 'watched', comparisons = 1): 'a' | 'b' | null {
  if (a.n === 0 || b.n === 0) return null;
  if (chanceOfDifference(a, b) >= (look === 'once' ? 0.05 : 0.01) / comparisons) return null;
  return a.converted / a.n > b.converted / b.n ? 'a' : 'b';
}
