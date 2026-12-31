import { z, issuesOf, maxUnits } from '../../utils/zod.js';
import { isObject, measureCondition, MAX_CONDITION_LIST, MAX_CONDITION_NODES, MAX_IN_VALUES, TOO_DEEP } from '../nestedInput.js';

/**
 * Segment definition, schema version 1 (WP-36). Pure: no database. A segment is one condition tree over a customer's
 * attributes, order history, marketing consent and contact details; the compiler (compile.ts) turns it into SQL and nothing else evaluates it.
 *
 *   attributes.<name>   the customer's attributes (any operator; a missing value never matches a comparison)
 *   orders.<metric>     from the customer's order_completed events, counted up to the moment of evaluation:
 *                         count, count_30d, count_90d, count_180d, count_365d   number of orders (all time / in the window)
 *                         total_spent, total_spent_365d                    sum of the orders' `total` (orders without one add 0)
 *                         days_since_last, days_since_first                whole days; empty (no match) for a customer who never ordered
 *   consent.email, consent.whatsapp   'granted' | 'revoked' (empty for a customer without a record)
 *   contact.email, contact.phone      whether the customer has an active address / number (exists or not_exists; WP-40b)
 *
 * Operators: eq neq gt gte lt lte in contains exists not_exists, combined with all / any / not (nesting at most four
 * levels). Erased customers are never in a segment.
 */

export const SEGMENT_SCHEMA_VERSION = 1;

export const ORDER_METRICS = ['count', 'count_30d', 'count_90d', 'count_180d', 'count_365d', 'total_spent', 'total_spent_365d', 'days_since_last', 'days_since_first'] as const;
export type OrderMetric = (typeof ORDER_METRICS)[number];
export const CONSENT_FIELDS = ['email', 'whatsapp'] as const;
export const CONTACT_FIELDS = ['email', 'phone'] as const;

const scalar = z.union([z.string().check(maxUnits(200)), z.number().finite(), z.boolean()]);
// One pattern, not a union of four: zod 4 would explain a bad field name with another member of the condition union.
const anyField = z.string().regex(new RegExp(
  `^(attributes\\.[A-Za-z_][A-Za-z0-9_]{0,63}|orders\\.(${ORDER_METRICS.join('|')})|consent\\.(${CONSENT_FIELDS.join('|')})|contact\\.(${CONTACT_FIELDS.join('|')}))$`));

export type SegmentCondition =
  | { field: string; op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains'; value: string | number | boolean }
  | { field: string; op: 'exists' | 'not_exists' }
  | { field: string; op: 'in'; value: Array<string | number | boolean> }
  | { all: SegmentCondition[] }
  | { any: SegmentCondition[] }
  | { not: SegmentCondition };

const condition: z.ZodType<SegmentCondition> = z.lazy(() => z.union([
  z.object({ field: anyField, op: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains']), value: scalar }).strict(),
  z.object({ field: anyField, op: z.enum(['exists', 'not_exists']) }).strict(),
  z.object({ field: anyField, op: z.literal('in'), value: z.array(scalar).min(1).max(MAX_IN_VALUES) }).strict(),
  z.object({ all: z.array(condition).min(1).max(MAX_CONDITION_LIST) }).strict(),
  z.object({ any: z.array(condition).min(1).max(MAX_CONDITION_LIST) }).strict(),
  z.object({ not: condition }).strict(),
]));

const definitionSchema = z.object({ where: condition }).strict();
export type SegmentDefinition = z.infer<typeof definitionSchema>;
export interface SegmentIssue { path: string; message: string }
export type SegmentValidation = { ok: true; definition: SegmentDefinition } | { ok: false; errors: SegmentIssue[] };

const pathOf = (p: Array<string | number>) => p.map((x) => (typeof x === 'number' ? `[${x}]` : `.${x}`)).join('').replace(/^\./, '') || '(root)';

function problems(c: SegmentCondition, at: string, out: SegmentIssue[]): void {
  if ('all' in c) return c.all.forEach((x, i) => problems(x, `${at}.all[${i}]`, out));
  if ('any' in c) return c.any.forEach((x, i) => problems(x, `${at}.any[${i}]`, out));
  if ('not' in c) return problems(c.not, `${at}.not`, out);
  const scope = c.field.slice(0, c.field.indexOf('.'));
  if (scope === 'orders') {
    const numeric = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'exists', 'not_exists', 'in'];
    if (!numeric.includes(c.op)) out.push({ path: `${at}.op`, message: `${c.field} is a number: use eq, neq, gt, gte, lt, lte, in, exists or not_exists` });
    else if ('value' in c) {
      const values = Array.isArray(c.value) ? c.value : [c.value];
      if (values.some((v) => typeof v !== 'number')) out.push({ path: `${at}.value`, message: `${c.field} is compared with numbers` });
    }
  } else if (scope === 'consent') {
    if (!['eq', 'neq', 'in', 'exists', 'not_exists'].includes(c.op)) out.push({ path: `${at}.op`, message: `${c.field} supports eq, neq, in, exists and not_exists` });
    else if ('value' in c) {
      const values = Array.isArray(c.value) ? c.value : [c.value];
      if (values.some((v) => v !== 'granted' && v !== 'revoked')) out.push({ path: `${at}.value`, message: `${c.field} is "granted" or "revoked"` });
    }
  } else if (scope === 'contact') {
    if (c.op !== 'exists' && c.op !== 'not_exists') out.push({ path: `${at}.op`, message: `${c.field} supports exists and not_exists` });
  }
}

export function validateSegmentDefinition(input: unknown): SegmentValidation {
  // Before zod reads it (nestedInput.ts).
  const size = measureCondition(isObject(input) ? input.where : undefined);
  if (size.tooDeep !== null) return { ok: false, errors: [{ path: `where${size.tooDeep}`, message: TOO_DEEP }] };
  if (size.nodes > MAX_CONDITION_NODES) return { ok: false, errors: [{ path: 'where', message: 'Invalid input' }] };
  const parsed = definitionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: issuesOf(parsed.error).slice(0, 50).map((i) => ({ path: pathOf(i.path), message: i.message })) };
  const errors: SegmentIssue[] = [];
  problems(parsed.data.where, 'where', errors);
  return errors.length ? { ok: false, errors } : { ok: true, definition: parsed.data };
}
