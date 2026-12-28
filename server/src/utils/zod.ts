/**
 * The server's zod. Every server module takes `z` from here, not from 'zod' (engageValidationBehaviour checks it).
 *
 * Callers see validation messages (API clients, the screens, and the model when its own output or tool arguments are
 * refused), and zod 4 rewrote them all. This module keeps what zod 3.25 did (WP-31a):
 *
 *   - its wording, installed here as the global error map. A message a schema sets itself still wins.
 *   - which issues it reported: read them with `issuesOf`, never from `error.issues`.
 *   - which strings are a time or a web address: use `isoDatetime` and `webUrl`. For a uuid use `z.guid()` (zod 4's
 *     `z.uuid()` refuses ids that are not RFC 9562, which zod 3 accepted).
 */
import { z, ZodError } from 'zod';

type RawIssue = z.core.$ZodRawIssue;
/** Parsed JSON has no symbol keys, so a path is names and indexes. */
export interface Issue { code: string; path: Array<string | number>; message: string }

/** zod 3's name for the type of a value: the `received` in "Expected string, received number". */
function typeName(v: unknown): string {
  if (typeof v === 'number') return Number.isNaN(v) ? 'nan' : 'number';
  if (typeof v !== 'object') return typeof v;
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (v instanceof Promise) return 'promise';
  if (v instanceof Map) return 'map';
  if (v instanceof Set) return 'set';
  if (v instanceof Date) return 'date';
  return 'object';
}

const joinValues = (values: readonly unknown[], separator = ' | ') =>
  values.map((v) => (typeof v === 'string' ? `'${v}'` : String(v))).join(separator);

/** The discriminator values of a discriminated union, in the order its options were declared. */
function discriminatorValues(inst: unknown, key: string): unknown[] {
  type Option = { _zod: { propValues?: Record<string, Set<unknown>> } };
  const options = (inst as { _zod: { def: { options: Option[] } } })._zod.def.options;
  return options.flatMap((o) => [...(o._zod.propValues?.[key] ?? [])]);
}

function sizeMessage(kind: 'too_small' | 'too_big', origin: string, limit: number | bigint, inclusive: boolean, exact: boolean): string {
  const small = kind === 'too_small';
  if (origin === 'array' || origin === 'set') {
    return `Array must contain ${exact ? 'exactly' : inclusive ? (small ? 'at least' : 'at most') : small ? 'more than' : 'less than'} ${limit} element(s)`;
  }
  if (origin === 'string') {
    return `String must contain ${exact ? 'exactly' : inclusive ? (small ? 'at least' : 'at most') : small ? 'over' : 'under'} ${limit} character(s)`;
  }
  if (origin === 'number' || origin === 'int') {
    const than = small ? 'greater than' : 'less than';
    return `Number must be ${exact ? 'exactly equal to' : inclusive ? `${than} or equal to` : than} ${limit}`;
  }
  return 'Invalid input';
}

/** The message zod 3.25 gave for the equivalent issue. Undefined keeps zod 4's own (nothing here reaches that). */
function v3Message(issue: RawIssue): string | undefined {
  switch (issue.code) {
    case 'invalid_type': {
      const received = typeName(issue.input);
      if (received === 'undefined') return 'Required';
      // zod 3 reported .int() as a type of its own, and an invalid Date as "Invalid date".
      if (issue.expected === 'int' && received === 'number') return 'Expected integer, received float';
      if (issue.expected === 'date' && received === 'date') return 'Invalid date';
      // z.number() now refuses Infinity itself (zod 3 needed .finite()).
      if (issue.expected === 'number' && received === 'number') return 'Number must be finite';
      const expected = issue.expected === 'int' ? 'number' : issue.expected === 'record' ? 'object' : issue.expected;
      return `Expected ${expected}, received ${received}`;
    }
    case 'invalid_value': {
      if ((issue.inst as { _zod?: { def?: { type?: string } } } | undefined)?._zod?.def?.type === 'literal') {
        return `Invalid literal value, expected ${JSON.stringify(issue.values[0])}`;
      }
      // zod 3 checked an enum's type first: a value that is not a string was a type error naming the options.
      if (typeof issue.input !== 'string') {
        return issue.input === undefined ? 'Required' : `Expected ${joinValues(issue.values)}, received ${typeName(issue.input)}`;
      }
      return `Invalid enum value. Expected ${joinValues(issue.values)}, received '${issue.input}'`;
    }
    case 'invalid_union': {
      const { note, discriminator } = issue as { note?: string; discriminator?: string };
      if (note === 'No matching discriminator' && discriminator) {
        return `Invalid discriminator value. Expected ${joinValues(discriminatorValues(issue.inst, discriminator))}`;
      }
      return 'Invalid input';
    }
    case 'invalid_format': {
      const { format } = issue as { format: string };
      if (format === 'regex') return 'Invalid';
      return `Invalid ${format === 'guid' ? 'uuid' : format}`;
    }
    case 'too_small': return sizeMessage(issue.code, issue.origin, issue.minimum, issue.inclusive ?? false, issue.exact ?? false);
    case 'too_big': return sizeMessage(issue.code, issue.origin, issue.maximum, issue.inclusive ?? false, issue.exact ?? false);
    case 'unrecognized_keys': return `Unrecognized key(s) in object: ${joinValues(issue.keys, ', ')}`;
    case 'custom': return 'Invalid input';
    default: return undefined;
  }
}

z.config({ customError: v3Message });

/** Failures of a value that had the right shape. zod 3 reported such a member of a union, instead of "Invalid input". */
const CHECK_CODES = new Set(['too_small', 'too_big', 'invalid_format', 'custom', 'unrecognized_keys']);
const MEASURED = new Set(['too_small', 'too_big', 'invalid_format']);

/**
 * The issues of a failed parse, as zod 3 reported them. zod 4 differs in two ways:
 *
 *   - it still measures a value of the wrong type (`external_id: []` also gives "at least 1 character(s)");
 *   - for a union with several members of the right shape it says only "Invalid input", where zod 3 gave the issues of
 *     the first of them. A bad field in a journey condition would lose its explanation.
 */
export function issuesOf(error: z.ZodError): Issue[] {
  return narrow(error.issues);
}

function narrow(issues: readonly z.core.$ZodIssue[]): Issue[] {
  const expanded = issues.flatMap((issue): Issue[] => {
    if (issue.code === 'invalid_union') {
      for (const member of issue.errors) {
        const inner = narrow(member);
        if (inner.length > 0 && inner.every((i) => CHECK_CODES.has(i.code))) {
          return inner.map((i) => ({ ...i, path: [...(issue.path as Issue['path']), ...i.path] }));
        }
      }
    }
    return [issue as Issue];
  });
  const at = (path: Issue['path']) => JSON.stringify(path.map(String));
  const wrongType = new Set(expanded.filter((i) => i.code === 'invalid_type' || i.code === 'invalid_value').map((i) => at(i.path)));
  return expanded.filter((i) => !(MEASURED.has(i.code) && wrongType.has(at(i.path))));
}

/** `error.flatten()` over `issuesOf`. */
export function flattenIssues(error: z.ZodError) {
  return new z.ZodError(issuesOf(error) as z.core.$ZodIssue[]).flatten();
}

/** A `new URL()`-able string, kept as it was sent. `z.url()` of zod 4 trims it first and returns the trimmed one. */
export const webUrl = () => z.stringFormat('url', (value) => {
  try { new URL(value); return true; } catch { return false; }
});

// zod 3.25's pattern for .datetime(). zod 4's demands seconds, and a colon in the offset.
const DATE = '((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))';
const TIME = '([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d(\\.\\d+)?)?';
const UTC_TIME = new RegExp(`^${DATE}T${TIME}(Z)$`);
const OFFSET_TIME = new RegExp(`^${DATE}T${TIME}(Z|([+-]\\d{2}:?\\d{2}))$`);

export const isoDatetime = ({ offset = false }: { offset?: boolean } = {}) => z.stringFormat('datetime', offset ? OFFSET_TIME : UTC_TIME);

/**
 * A string's longest length in UTF-16 units, as zod 3 counted it and as `.length` does in the rest of the code. zod 4's
 * `.max()` counts code points, so text with emoji would pass at up to twice the length.
 */
export const maxUnits = (max: number) => z.check<string>((ctx) => {
  if (ctx.value.length > max) ctx.issues.push({ code: 'too_big', origin: 'string', maximum: max, inclusive: true, input: ctx.value, continue: true });
});

export { z, ZodError };
