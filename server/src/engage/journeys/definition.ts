import { z, issuesOf, maxUnits } from '../../utils/zod.js';
import { isObject, listOf, measureCondition, MAX_CONDITION_LIST, MAX_CONDITION_NODES, MAX_IN_VALUES, TOO_DEEP } from '../nestedInput.js';

/**
 * Journey definition, schema version 1 (WP-15, target-state D). Pure: no database. The service checks what needs the
 * database (that referenced templates exist); everything else is checked here, before a version is stored.
 *
 *   trigger    event {event, filter?} | api | date_attribute {attribute, offset_days, at_local_time} |
 *              segment {segment, segment_version, every_days, at_local_time} (scheduled, WP-36) |
 *              push_subscribed {website} (a browser subscribed to push there, PX-09) |
 *              popup_answered {website, popup} (someone sent the form of that pop-up, PX-11) |
 *              cart_left {website, after_minutes} (a subscribed browser left its cart there for so long, PX-10)
 *   exit_when  events that end an enrollment early (for example order_completed for cart abandonment)
 *   re_entry   never (a profile enters once) | after_exit (again once its previous enrollment has ended); a date_attribute
 *              journey must use after_exit, because the same customer's occasion comes back every year (WP-25)
 *   holdout_percent  share of enrollments that run every step but get no message (default 10, D-11)
 *   steps      delay · wait_until {event, filter?, timeout, on_timeout} · branch {branches[], otherwise} ·
 *              message {channel email|whatsapp, template key, version?, purpose} · push {title, body?, url?, icon?, image?} ·
 *              code {list} · wait_code_end {days_before, at_local_time} · exit
 *
 * A push_subscribed journey runs for a browser, not for a customer (PX-09, ADR-049): nothing is known but the subscription.
 * So it has only delay, push and exit steps, no exit_when and no holdout (there are no orders to compare). The other journeys
 * run for a customer and cannot push: which browser is a customer's is known only from an address someone typed in a form.
 *
 * A cart_left journey runs for a browser too, with the same steps (PX-10, ADR-059, cartJourney.ts). An order or an emptied cart
 * ends it, always and by itself, so that is not in exit_when.
 *
 * A popup_answered journey runs for the customer that the answer belongs to (PX-11, ADR-050). It knows no more than that: what was
 * typed is not in the payload, because anybody can type anything next to somebody else's address. No holdout: whoever left an
 * address for something is waiting for it.
 *
 * code gives the customer a discount code of their own from a list; the messages after it can say it (payload.code) and its last
 * day (payload.code_ends). wait_code_end waits until so many days before that last day; when that moment is already over, the
 * journey ends, because a reminder would come together with the code.
 *
 * Branch conditions may also read the customer's channels at that moment (WP-40b), so a journey can say "WhatsApp if the
 * customer can get it, otherwise email":
 *   consent.<channel>    'granted' | 'revoked' (empty without a record), the marketing consent for email, sms or whatsapp
 *   reachable.<channel>  true when a marketing message on that channel could reach the customer: consent granted, an active
 *                        address (email) or number (sms, whatsapp), and not suppressed. The send gate still decides each message.
 *
 * Steps run in order: a step goes to `next`, or to the following step, or exits after the last one. Branches name their
 * targets. The graph must be acyclic (no loops that could message someone forever), every target must exist, and every
 * step must be reachable. Webhook steps are not in v1: no customer needs them yet, and calling arbitrary URLs from the
 * engine needs its own protection (SSRF).
 */

export const DEFINITION_SCHEMA_VERSION = 1;
export const MESSAGE_CHANNELS = ['email', 'whatsapp'] as const;
/** D-11: 10% of enrollments are a randomized holdout, so the uplift of a journey can be measured. */
export const DEFAULT_HOLDOUT_PERCENT = 10;
const MAX_STEPS = 50;
const MAX_BRANCHES = 10;
const MAX_EXIT_EVENTS = 10;
const MAX_ISSUES = 50;
const MINUTES_PER_YEAR = 365 * 24 * 60;

const eventName = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, 'must be lower_snake_case, up to 64 characters');
const stepId = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,31}$/, 'must be 1-32 of a-z, 0-9, _ or -');
const templateKey = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/, 'must be a template key');
const attributeName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/, 'must be an attribute name');
const field = z.string().regex(
  /^((attributes|event|payload)\.[A-Za-z_][A-Za-z0-9_]{0,63}|(consent|reachable)\.(email|sms|whatsapp))$/,
  'must be attributes.<name>, event.<name>, payload.<name>, consent.<channel> or reachable.<channel>');
const scalar = z.union([z.string().check(maxUnits(200)), z.number().finite(), z.boolean()]);

export type Condition =
  | { field: string; op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains'; value: string | number | boolean }
  | { field: string; op: 'exists' | 'not_exists' }
  | { field: string; op: 'in'; value: Array<string | number | boolean> }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };

const condition: z.ZodType<Condition> = z.lazy(() => z.union([
  z.object({ field, op: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains']), value: scalar }).strict(),
  z.object({ field, op: z.enum(['exists', 'not_exists']) }).strict(),
  z.object({ field, op: z.literal('in'), value: z.array(scalar).min(1).max(MAX_IN_VALUES) }).strict(),
  z.object({ all: z.array(condition).min(1).max(MAX_CONDITION_LIST) }).strict(),
  z.object({ any: z.array(condition).min(1).max(MAX_CONDITION_LIST) }).strict(),
  z.object({ not: condition }).strict(),
]));

const trigger = z.discriminatedUnion('type', [
  z.object({ type: z.literal('event'), event: eventName, filter: condition.optional() }).strict(),
  z.object({ type: z.literal('api') }).strict(),
  // A scheduled run over a segment (WP-36): every N days at a local time of the tenant, the customers in the pinned
  // segment version are enrolled once per run. The version is pinned so the audience changes only with a new, approved
  // journey version.
  z.object({
    type: z.literal('segment'), segment: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/, 'must be a segment key'),
    segment_version: z.number().int().min(1).max(100000),
    every_days: z.number().int().min(1).max(365), at_local_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:MM'),
  }).strict(),
  z.object({
    type: z.literal('date_attribute'), attribute: attributeName,
    offset_days: z.number().int().min(-365).max(365),
    at_local_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:MM'),
  }).strict(),
  z.object({ type: z.literal('push_subscribed'), website: z.string().check(z.guid('must be the id of a website')) }).strict(),
  z.object({ type: z.literal('popup_answered'), website: z.string().check(z.guid('must be the id of a website')), popup: z.string().check(z.guid('must be the id of a pop-up')) }).strict(),
  z.object({ type: z.literal('cart_left'), website: z.string().check(z.guid('must be the id of a website')), after_minutes: z.number().int().min(15).max(24 * 60) }).strict(),
]);

const page = z.string().min(1).check(maxUnits(2000));
const next = stepId.optional();
const step = z.discriminatedUnion('type', [
  z.object({ id: stepId, type: z.literal('delay'), minutes: z.number().int().min(1).max(MINUTES_PER_YEAR), next }).strict(),
  z.object({
    id: stepId, type: z.literal('wait_until'), event: eventName, filter: condition.optional(),
    timeout_minutes: z.number().int().min(1).max(MINUTES_PER_YEAR), on_timeout: z.enum(['next', 'exit']), next,
  }).strict(),
  z.object({
    id: stepId, type: z.literal('branch'),
    branches: z.array(z.object({ when: condition, next: stepId }).strict()).min(1).max(MAX_BRANCHES), otherwise: stepId,
  }).strict(),
  z.object({
    id: stepId, type: z.literal('message'), channel: z.enum(MESSAGE_CHANNELS), template: templateKey,
    template_version: z.number().int().min(1).optional(), purpose: z.enum(['marketing', 'transactional']), next,
  }).strict(),
  // The text is in the definition, so what a person approved is what goes out. The same lengths as a push campaign's.
  z.object({
    id: stepId, type: z.literal('push'), title: z.string().trim().min(1).check(maxUnits(200)), body: z.string().trim().min(1).check(maxUnits(2000)).optional(),
    url: page.optional(), icon: page.optional(), image: page.optional(), next,
  }).strict(),
  z.object({ id: stepId, type: z.literal('code'), list: z.string().check(z.guid('must be the id of a code list')), next }).strict(),
  z.object({
    id: stepId, type: z.literal('wait_code_end'), days_before: z.number().int().min(0).max(60),
    at_local_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be HH:MM'), next,
  }).strict(),
  z.object({ id: stepId, type: z.literal('exit') }).strict(),
]);

const definitionSchema = z.object({
  trigger,
  exit_when: z.array(z.object({ event: eventName, filter: condition.optional() }).strict()).max(MAX_EXIT_EVENTS).default([]),
  re_entry: z.enum(['never', 'after_exit']).default('never'),
  holdout_percent: z.number().int().min(0).max(50).optional(),
  steps: z.array(step).min(1).max(MAX_STEPS),
}).strict();

export type JourneyDefinition = Omit<z.infer<typeof definitionSchema>, 'holdout_percent'> & { holdout_percent: number };
export type JourneyStep = JourneyDefinition['steps'][number];
export interface DefinitionIssue { path: string; message: string }
export interface TemplateRef { key: string; version: number | null; stepId: string; channel: (typeof MESSAGE_CHANNELS)[number] }
export interface SegmentRef { key: string; version: number }
export type DefinitionResult =
  | { ok: true; definition: JourneyDefinition; templates: TemplateRef[]; segments: SegmentRef[] }
  | { ok: false; errors: DefinitionIssue[] };

const pathOf = (p: Array<string | number>) => p.map((x) => (typeof x === 'number' ? `[${x}]` : `.${x}`)).join('').replace(/^\./, '') || '(root)';

function conditionProblems(c: Condition, at: string, allowEvent: boolean, out: DefinitionIssue[]): void {
  if ('all' in c) c.all.forEach((x, i) => conditionProblems(x, `${at}.all[${i}]`, allowEvent, out));
  else if ('any' in c) c.any.forEach((x, i) => conditionProblems(x, `${at}.any[${i}]`, allowEvent, out));
  else if ('not' in c) conditionProblems(c.not, `${at}.not`, allowEvent, out);
  else if (!allowEvent && c.field.startsWith('event.')) out.push({ path: `${at}.field`, message: 'event.* fields can only be used in event filters' });
  else if (allowEvent && (c.field.startsWith('consent.') || c.field.startsWith('reachable.'))) {
    out.push({ path: `${at}.field`, message: `${c.field.split('.')[0]}.* fields can only be used in branch conditions` });
  } else if (c.field.startsWith('consent.')) {
    if (!['eq', 'neq', 'in', 'exists', 'not_exists'].includes(c.op)) out.push({ path: `${at}.op`, message: `${c.field} supports eq, neq, in, exists and not_exists` });
    else if ('value' in c && (Array.isArray(c.value) ? c.value : [c.value]).some((v) => v !== 'granted' && v !== 'revoked')) out.push({ path: `${at}.value`, message: `${c.field} is "granted" or "revoked"` });
  } else if (c.field.startsWith('reachable.')) {
    if (c.op !== 'eq' && c.op !== 'neq') out.push({ path: `${at}.op`, message: `${c.field} is true or false: use eq or neq` });
    else if ('value' in c && typeof c.value !== 'boolean') out.push({ path: `${at}.value`, message: `${c.field} is true or false` });
  }
}

/** allowEvent: the condition filters an event, so it may read event.* and not the customer's channels. */
interface ConditionSlot { path: Array<string | number>; value: unknown; allowEvent: boolean }

/**
 * Every place where a journey holds a condition that zod reads. It takes a definition as it was sent (nothing is known
 * about it yet) as well as a checked one. A new place for a condition in the schema belongs here too: only what is listed
 * is looked at before zod.
 */
function conditionSlots(definition: unknown): ConditionSlot[] {
  const out: ConditionSlot[] = [];
  const object = (v: unknown): Record<string, unknown> => (isObject(v) ? v : {});
  const add = (path: ConditionSlot['path'], value: unknown, allowEvent = true) => { if (value !== undefined) out.push({ path, value, allowEvent }); };
  const d = object(definition);
  const t = object(d.trigger);
  if (t.type === 'event') add(['trigger', 'filter'], t.filter);
  listOf(d.exit_when, MAX_EXIT_EVENTS).forEach((e, i) => add(['exit_when', i, 'filter'], object(e).filter));
  listOf(d.steps, MAX_STEPS).forEach((raw, i) => {
    const s = object(raw);
    if (s.type === 'wait_until') add(['steps', i, 'filter'], s.filter);
    if (s.type === 'branch') listOf(s.branches, MAX_BRANCHES).forEach((b, j) => add(['steps', i, 'branches', j, 'when'], object(b).when, false));
  });
  return out;
}

/**
 * The conditions that zod must not read all at once (nestedInput.ts): the answer instead, or null to read the whole
 * definition. A journey has room for 511 conditions, and zod keeps what is wrong with each. So they are read one by one
 * first, and when more is wrong than one condition can hold, their issues are the answer.
 */
function refusedConditions(slots: ConditionSlot[]): DefinitionIssue[] | null {
  const measured = slots.map((slot) => ({ ...slot, ...measureCondition(slot.value) }));
  const deep = measured.find((m) => m.tooDeep !== null);
  if (deep) return [{ path: `${pathOf(deep.path)}${deep.tooDeep}`, message: TOO_DEEP }];
  const errors: DefinitionIssue[] = [];
  let wrong = 0;
  for (const m of measured) {
    const tooMany = m.nodes > MAX_CONDITION_NODES;
    const parsed = tooMany ? null : condition.safeParse(m.value);
    if (parsed?.success) continue;
    wrong += m.size;
    const found = parsed ? issuesOf(parsed.error) : [{ path: [], message: 'Invalid input' }];
    errors.push(...found.map((i) => ({ path: pathOf([...m.path, ...i.path]), message: i.message })));
    if (wrong > MAX_CONDITION_NODES) return errors.slice(0, MAX_ISSUES);
  }
  return null;
}

/** Its enrollments are for browsers, not for customers. */
export const runsForBrowsers = (d: Pick<JourneyDefinition, 'trigger'>): boolean => d.trigger.type === 'push_subscribed' || d.trigger.type === 'cart_left';

/** The step a step continues to by default: its `next`, else the following step, else the end of the journey. */
export function defaultNext(steps: readonly JourneyStep[], index: number): string | null {
  const s = steps[index]!;
  if (s.type === 'exit' || s.type === 'branch') return null;
  return s.next ?? steps[index + 1]?.id ?? null;
}

/** Every step a step can go to. */
export function successors(steps: readonly JourneyStep[], index: number): string[] {
  const s = steps[index]!;
  if (s.type === 'branch') return [...new Set([...s.branches.map((b) => b.next), s.otherwise])];
  const n = defaultNext(steps, index);
  return n ? [n] : [];
}

export function validateDefinition(input: unknown): DefinitionResult {
  const refused = refusedConditions(conditionSlots(input));
  if (refused) return { ok: false, errors: refused };
  const parsed = definitionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: issuesOf(parsed.error).slice(0, MAX_ISSUES).map((i) => ({ path: pathOf(i.path), message: i.message })) };
  }
  const forBrowser = runsForBrowsers(parsed.data);
  const forCart = parsed.data.trigger.type === 'cart_left';
  const forAnswer = parsed.data.trigger.type === 'popup_answered';
  const d: JourneyDefinition = { ...parsed.data, holdout_percent: parsed.data.holdout_percent ?? (forBrowser || forAnswer ? 0 : DEFAULT_HOLDOUT_PERCENT) };
  const errors: DefinitionIssue[] = [];

  if (forBrowser) {
    if (d.exit_when.length) errors.push({ path: 'exit_when', message: forCart ? 'a journey for a cart left on the website ends on an order by itself, so it has no other events to stop on' : 'a journey for new push subscribers knows no customer events, so it cannot stop on one' });
    if (d.holdout_percent > 0) errors.push({ path: 'holdout_percent', message: `a journey for ${forCart ? 'a cart left on the website' : 'new push subscribers'} has no orders to compare, so the holdout must be 0` });
  }
  if (forAnswer && d.holdout_percent > 0) errors.push({ path: 'holdout_percent', message: 'whoever answers a pop-up waits for what it promised, so the holdout must be 0' });
  d.steps.forEach((s, i) => {
    if (forBrowser && !['delay', 'push', 'exit'].includes(s.type)) {
      errors.push({ path: `steps[${i}]`, message: `a journey for ${forCart ? 'a cart left on the website' : 'new push subscribers'} knows the browser, not the customer: it can wait, send a push and end` });
    } else if (!forBrowser && s.type === 'push') {
      errors.push({ path: `steps[${i}]`, message: 'a push needs a journey that starts when someone subscribes to notifications or leaves a cart on the website' });
    }
  });

  // A date-attribute journey starts again every year for the same customer (WP-25); with re_entry "never" the second
  // year's occasion would be refused without a word, so it is refused here instead.
  if (d.trigger.type === 'date_attribute' && d.re_entry !== 'after_exit') {
    errors.push({ path: 're_entry', message: 'a date-attribute journey repeats every year, so re_entry must be "after_exit"' });
  }

  // Conditions: event.* only where an event is being evaluated, and what each field can be compared with.
  for (const slot of conditionSlots(d)) conditionProblems(slot.value as Condition, pathOf(slot.path), slot.allowEvent, errors);

  // Graph: unique ids, existing targets, no self-reference.
  const index = new Map<string, number>();
  d.steps.forEach((s, i) => {
    if (index.has(s.id)) errors.push({ path: `steps[${i}].id`, message: `duplicate step id "${s.id}"` });
    else index.set(s.id, i);
  });
  d.steps.forEach((s, i) => {
    for (const t of successors(d.steps, i)) {
      if (!index.has(t)) errors.push({ path: `steps[${i}]`, message: `goes to unknown step "${t}"` });
      else if (t === s.id) errors.push({ path: `steps[${i}]`, message: 'a step cannot go to itself' });
    }
  });
  if (errors.length) return { ok: false, errors };

  // No cycles (depth-first search with colours), and every step reachable from the first.
  const colour = new Map<string, 0 | 1 | 2>();
  let cycleAt: string | null = null;
  const visit = (id: string) => {
    if (cycleAt) return;
    colour.set(id, 1);
    for (const t of successors(d.steps, index.get(id)!)) {
      const c = colour.get(t) ?? 0;
      if (c === 1) { cycleAt = t; return; }
      if (c === 0) visit(t);
    }
    colour.set(id, 2);
  };
  visit(d.steps[0]!.id);
  if (cycleAt) return { ok: false, errors: [{ path: 'steps', message: `the steps loop back to "${cycleAt}"; journeys must not loop` }] };
  d.steps.forEach((s, i) => { if (!colour.has(s.id)) errors.push({ path: `steps[${i}]`, message: `step "${s.id}" can never be reached` }); });
  // A reminder needs a code to remind of, on every way that leads to it.
  d.steps.forEach((s, i) => {
    if (s.type === 'wait_code_end' && codeListsBefore(d.steps, s.id).includes(null)) errors.push({ path: `steps[${i}]`, message: 'needs a step before it that gives a code' });
  });
  if (errors.length) return { ok: false, errors };

  const templates = d.steps.flatMap((s) => (s.type === 'message' ? [{ key: s.template, version: s.template_version ?? null, stepId: s.id, channel: s.channel }] : []));
  const segments = d.trigger.type === 'segment' ? [{ key: d.trigger.segment, version: d.trigger.segment_version }] : [];
  return { ok: true, definition: d, templates, segments };
}

/**
 * The code list that is in force when a step begins: that of the last code step before it, for each way that leads there. Null
 * stands for a way without one.
 */
export function codeListsBefore(steps: readonly JourneyStep[], stepId: string): Array<string | null> {
  const out = new Set<string | null>();
  const seen = new Set<string>();
  const visit = (i: number, list: string | null): void => {
    const s = steps[i]!;
    if (s.id === stepId) { out.add(list); return; }
    if (seen.has(`${s.id}:${list}`)) return;
    seen.add(`${s.id}:${list}`);
    for (const next of successors(steps, i)) visit(steps.findIndex((x) => x.id === next), s.type === 'code' ? s.list : list);
  };
  visit(0, null);
  return [...out];
}

/** Does a condition read the customer's channels (consent.* or reachable.*)? Only then does the engine look them up. */
export function readsChannels(c: Condition): boolean {
  if ('all' in c) return c.all.some(readsChannels);
  if ('any' in c) return c.any.some(readsChannels);
  if ('not' in c) return readsChannels(c.not);
  return c.field.startsWith('consent.') || c.field.startsWith('reachable.');
}
