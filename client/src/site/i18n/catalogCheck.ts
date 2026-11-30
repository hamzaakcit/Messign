/**
 * Checks a locale catalog against the English reference. Used by the test suite for every catalog, and by the coverage
 * checklist for a new locale (docs/public-site/localization/README.md). It works on plain data, so it needs no build step.
 */

/** The dotted path of every string leaf, in order. Arrays use their index. */
export function leafPaths(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  if (Array.isArray(node)) return node.flatMap((item, index) => leafPaths(item, `${prefix}[${index}]`));
  if (node !== null && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, value]) => leafPaths(value, prefix ? `${prefix}.${key}` : key));
  }
  return [];
}

function valueAt(root: unknown, path: string): unknown {
  return path.split(/[.[\]]+/).filter(Boolean).reduce<unknown>((current, key) => {
    if (current === null || typeof current !== 'object') return undefined;
    return (current as Record<string, unknown>)[key];
  }, root);
}

/** Paths present in the reference and absent (or not a string) in the candidate. */
export function missingKeys(reference: unknown, candidate: unknown): string[] {
  return leafPaths(reference).filter((path) => typeof valueAt(candidate, path) !== 'string');
}

/** Paths present in the candidate and absent from the reference: keys nobody reads. */
export function extraKeys(reference: unknown, candidate: unknown): string[] {
  const known = new Set(leafPaths(reference));
  return leafPaths(candidate).filter((path) => !known.has(path));
}

/** Paths whose candidate string is empty or only whitespace. */
export function emptyValues(candidate: unknown): string[] {
  return leafPaths(candidate).filter((path) => {
    const value = valueAt(candidate, path);
    return typeof value === 'string' && value.trim().length === 0;
  });
}

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

function placeholdersOf(text: string): string[] {
  return Array.from(text.matchAll(PLACEHOLDER), (match) => match[1]!).sort();
}

/** Paths where the candidate uses different placeholders from the reference, for example "{total}" missing. */
export function placeholderMismatches(reference: unknown, candidate: unknown): string[] {
  return leafPaths(reference).filter((path) => {
    const expected = valueAt(reference, path);
    const actual = valueAt(candidate, path);
    if (typeof expected !== 'string' || typeof actual !== 'string') return false;
    return placeholdersOf(expected).join(',') !== placeholdersOf(actual).join(',');
  });
}

/** Deep copy of a catalog with every string replaced by `transform(value)`. Used for internal fixtures only. */
export function mapStrings<T>(node: T, transform: (value: string) => string): T {
  if (typeof node === 'string') return transform(node) as unknown as T;
  if (Array.isArray(node)) return node.map((item) => mapStrings(item, transform)) as unknown as T;
  if (node !== null && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, mapStrings(value, transform)])) as T;
  }
  return node;
}

/**
 * Every problem a locale catalog has against the English reference, as readable lines. An empty list means the catalog can
 * be published. Used by the registration test over every catalog in the codebase, so a catalog that is wrong fails the suite.
 */
export function catalogIssues(reference: unknown, candidate: unknown): string[] {
  return [
    ...missingKeys(reference, candidate).map((path) => `missing ${path}`),
    ...extraKeys(reference, candidate).map((path) => `unused ${path}`),
    ...emptyValues(candidate).map((path) => `empty ${path}`),
    ...placeholderMismatches(reference, candidate).map((path) => `placeholders differ at ${path}`),
  ];
}
