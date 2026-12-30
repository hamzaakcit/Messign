import { pageAddress } from './pushForm';

/**
 * The journey builder's form model (WP-20). Pure: form state <-> journey definition (server schema v1,
 * server/src/engage/journeys/definition.ts). The form covers what a marketer needs day to day: one trigger, exit events,
 * re-entry, holdout, and steps whose conditions are single comparisons. Anything richer (all/any/not trees, exit
 * filters) is edited as JSON; definitionToForm says so instead of dropping it. The server validates either way.
 */

export const STEP_TYPES = ['delay', 'wait_until', 'branch', 'message', 'push', 'code', 'wait_code_end', 'exit'] as const;
export type StepType = (typeof STEP_TYPES)[number];
/** What a journey for a browser can do: it does not know the customer (PX-09, PX-10; ADR-049, ADR-059). */
const BROWSER_STEPS: readonly StepType[] = ['delay', 'push', 'exit'];
export const runsForBrowsers = (trigger: unknown): boolean => trigger === 'push_subscribed' || trigger === 'cart_left';
export const stepFits = (type: StepType, trigger: JourneyForm['trigger']['type']): boolean => (runsForBrowsers(trigger) ? BROWSER_STEPS.includes(type) : type !== 'push');
export const OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in', 'exists', 'not_exists'] as const;
export type Op = (typeof OPS)[number];

export interface LeafForm { field: string; op: Op; value: string }
export interface StepForm {
  id: string;
  type: StepType;
  /** '' = the following step (or the end after the last one). Not used by branch and exit. */
  next: string;
  minutes: string;
  event: string;
  filter: LeafForm | null;
  timeoutMinutes: string;
  onTimeout: 'next' | 'exit';
  branches: Array<{ when: LeafForm; next: string }>;
  otherwise: string;
  /** A message step's channel (WP-40b): its template must be a template of this channel. */
  channel: 'email' | 'whatsapp';
  template: string;
  templateVersion: string;
  purpose: 'marketing' | 'transactional';
  /** A push step (PX-09). `page` is as typed: an address on the website, or only its last part. */
  title: string; body: string; page: string; icon: string; image: string;
  /** A code step's list, and when a wait_code_end step continues (PX-11). */
  list: string; daysBefore: string; atLocalTime: string;
}
export interface JourneyForm {
  trigger: {
    type: 'event' | 'api' | 'segment' | 'date_attribute' | 'push_subscribed' | 'popup_answered' | 'cart_left';
    event: string; filter: LeafForm | null;
    segment: string; segmentVersion: string; everyDays: string; atLocalTime: string;
    /** date_attribute (WP-25): the customer attribute that holds a date, and the days from that date (negative = before). */
    attribute: string; offsetDays: string;
    /** push_subscribed, popup_answered and cart_left: the website's id. */
    website: string;
    /** popup_answered: the pop-up's id. */
    popup: string;
    /** cart_left: minutes after the visitor's last sign of life. */
    afterMinutes: string;
  };
  exitEvents: string[];
  reEntry: 'never' | 'after_exit';
  holdoutPercent: string;
  steps: StepForm[];
}

export const emptyLeaf = (): LeafForm => ({ field: 'attributes.', op: 'eq', value: '' });

export function newStep(type: StepType, existing: readonly StepForm[]): StepForm {
  let n = existing.length + 1;
  const ids = new Set(existing.map((s) => s.id));
  while (ids.has(`${type.replace(/_/g, '-')}-${n}`)) n++;
  return {
    id: `${type.replace(/_/g, '-')}-${n}`, type, next: '', minutes: '60', event: '', filter: null, timeoutMinutes: '1440', onTimeout: 'next',
    branches: type === 'branch' ? [{ when: emptyLeaf(), next: '' }] : [], otherwise: '', channel: 'email', template: '', templateVersion: '', purpose: 'marketing',
    title: '', body: '', page: '', icon: '', image: '', list: '', daysBefore: '2', atLocalTime: '10:00',
  };
}

/**
 * "WhatsApp if the customer can get it, otherwise email" (WP-40b): a branch on reachable.whatsapp, a WhatsApp step, an email
 * step, and an end both reach. Appended after the existing steps; the templates are chosen afterwards.
 */
export function whatsappOrEmailSteps(existing: readonly StepForm[]): StepForm[] {
  const ids = new Set(existing.map((s) => s.id));
  let n = 1;
  while (['choose', 'whatsapp', 'email', 'done'].some((p) => ids.has(`${p}-${n}`))) n++;
  const done = { ...newStep('exit', []), id: `done-${n}` };
  const wa = { ...newStep('message', []), id: `whatsapp-${n}`, channel: 'whatsapp' as const, next: done.id };
  const email = { ...newStep('message', []), id: `email-${n}`, channel: 'email' as const, next: done.id };
  const branch = { ...newStep('branch', []), id: `choose-${n}`, branches: [{ when: { field: 'reachable.whatsapp', op: 'eq' as Op, value: 'true' }, next: wa.id }], otherwise: email.id };
  return [branch, wa, email, done];
}

export function emptyForm(): JourneyForm {
  return {
    trigger: { type: 'event', event: 'cart_updated', filter: null, segment: '', segmentVersion: '1', everyDays: '7', atLocalTime: '10:00', attribute: '', offsetDays: '-7', website: '', popup: '', afterMinutes: '60' },
    exitEvents: [], reEntry: 'never', holdoutPercent: '10',
    steps: [{ ...newStep('delay', []), id: 'wait' }],
  };
}

/** Text from an input to a JSON scalar: true/false, a number, or a string ("quotes" keep text that looks like a number). */
export function parseValue(text: string): string | number | boolean {
  const t = text.trim();
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1);
  return text;
}
const valueText = (v: unknown): string => (typeof v === 'string' && (/^-?\d+(\.\d+)?$/.test(v.trim()) || v === 'true' || v === 'false') ? `"${v}"` : String(v));

export function leafToCondition(l: LeafForm): Record<string, unknown> {
  if (l.op === 'exists' || l.op === 'not_exists') return { field: l.field.trim(), op: l.op };
  if (l.op === 'in') return { field: l.field.trim(), op: 'in', value: l.value.split(',').map((x) => parseValue(x.trim())).filter((x) => x !== '') };
  return { field: l.field.trim(), op: l.op, value: parseValue(l.value) };
}

export function conditionToLeaf(c: unknown): LeafForm | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  if (typeof o.field !== 'string' || typeof o.op !== 'string' || !(OPS as readonly string[]).includes(o.op)) return null;
  if (o.op === 'exists' || o.op === 'not_exists') return { field: o.field, op: o.op as Op, value: '' };
  if (o.op === 'in') return Array.isArray(o.value) ? { field: o.field, op: 'in', value: o.value.map(valueText).join(', ') } : null;
  return { field: o.field, op: o.op as Op, value: valueText(o.value) };
}

const int = (s: string): number => (/^-?\d+$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);

/** `origin`: the address of the chosen website, for the pages a push opens. A page that is not on it goes as typed, and the server says so. */
export function formToDefinition(f: JourneyForm, origin?: string): Record<string, unknown> {
  const t = f.trigger;
  const forBrowser = runsForBrowsers(t.type);
  const noHoldout = forBrowser || t.type === 'popup_answered';
  const trigger =
    t.type === 'api' ? { type: 'api' }
      : t.type === 'segment' ? { type: 'segment', segment: t.segment.trim(), segment_version: int(t.segmentVersion), every_days: int(t.everyDays), at_local_time: t.atLocalTime.trim() }
        : t.type === 'date_attribute' ? { type: 'date_attribute', attribute: t.attribute.trim(), offset_days: int(t.offsetDays), at_local_time: t.atLocalTime.trim() }
          : t.type === 'push_subscribed' ? { type: 'push_subscribed', website: t.website }
          : t.type === 'cart_left' ? { type: 'cart_left', website: t.website, after_minutes: int(t.afterMinutes) }
          : t.type === 'popup_answered' ? { type: 'popup_answered', website: t.website, popup: t.popup }
          : { type: 'event', event: t.event.trim(), ...(t.filter ? { filter: leafToCondition(t.filter) } : {}) };
  const next = (s: StepForm) => (s.next ? { next: s.next } : {});
  const steps = f.steps.map((s) => {
    switch (s.type) {
      case 'delay': return { id: s.id, type: 'delay', minutes: int(s.minutes), ...next(s) };
      case 'wait_until': return {
        id: s.id, type: 'wait_until', event: s.event.trim(), ...(s.filter ? { filter: leafToCondition(s.filter) } : {}),
        timeout_minutes: int(s.timeoutMinutes), on_timeout: s.onTimeout, ...next(s),
      };
      case 'branch': return { id: s.id, type: 'branch', branches: s.branches.map((b) => ({ when: leafToCondition(b.when), next: b.next })), otherwise: s.otherwise };
      case 'message': return {
        id: s.id, type: 'message', channel: s.channel, template: s.template, ...(s.templateVersion.trim() ? { template_version: int(s.templateVersion) } : {}),
        purpose: s.purpose, ...next(s),
      };
      case 'push': return {
        id: s.id, type: 'push', title: s.title.trim(), ...(s.body.trim() ? { body: s.body.trim() } : {}),
        ...(s.page.trim() ? { url: (origin && pageAddress(s.page, origin)) || s.page.trim() } : {}), ...(s.icon ? { icon: s.icon } : {}), ...(s.image ? { image: s.image } : {}), ...next(s),
      };
      case 'code': return { id: s.id, type: 'code', list: s.list, ...next(s) };
      case 'wait_code_end': return { id: s.id, type: 'wait_code_end', days_before: int(s.daysBefore), at_local_time: s.atLocalTime.trim(), ...next(s) };
      case 'exit': return { id: s.id, type: 'exit' };
    }
  });
  return {
    trigger,
    // Nothing is known but the browser: no events to choose from (an order ends a cart_left journey by itself), no orders to compare.
    exit_when: forBrowser ? [] : f.exitEvents.map((e) => e.trim()).filter(Boolean).map((event) => ({ event })),
    // A date-attribute journey comes round every year for the same customer, so the server requires re-entry (WP-25).
    re_entry: t.type === 'date_attribute' ? 'after_exit' : f.reEntry,
    holdout_percent: noHoldout ? 0 : int(f.holdoutPercent),
    steps,
  };
}

export type FormConversion = { ok: true; form: JourneyForm } | { ok: false; reason: string };

/** The form for a stored definition, or why it can only be edited as JSON. */
export function definitionToForm(def: unknown): FormConversion {
  if (!def || typeof def !== 'object') return { ok: false, reason: 'The definition is not an object.' };
  const d = def as Record<string, unknown>;
  const t = (d.trigger ?? {}) as Record<string, unknown>;
  const f = emptyForm();
  if (t.type === 'api') f.trigger.type = 'api';
  else if (t.type === 'segment') {
    f.trigger = { ...f.trigger, type: 'segment', segment: String(t.segment ?? ''), segmentVersion: String(t.segment_version ?? ''), everyDays: String(t.every_days ?? ''), atLocalTime: String(t.at_local_time ?? '') };
  } else if (t.type === 'date_attribute') {
    f.trigger = { ...f.trigger, type: 'date_attribute', attribute: String(t.attribute ?? ''), offsetDays: String(t.offset_days ?? ''), atLocalTime: String(t.at_local_time ?? '') };
  } else if (t.type === 'push_subscribed') {
    f.trigger = { ...f.trigger, type: 'push_subscribed', website: String(t.website ?? '') };
  } else if (t.type === 'cart_left') {
    f.trigger = { ...f.trigger, type: 'cart_left', website: String(t.website ?? ''), afterMinutes: String(t.after_minutes ?? '') };
  } else if (t.type === 'popup_answered') {
    f.trigger = { ...f.trigger, type: 'popup_answered', website: String(t.website ?? ''), popup: String(t.popup ?? '') };
  } else if (t.type === 'event') {
    f.trigger = { ...f.trigger, type: 'event', event: String(t.event ?? ''), filter: null };
    if (t.filter !== undefined) {
      const leaf = conditionToLeaf(t.filter);
      if (!leaf) return { ok: false, reason: 'The trigger filter combines several conditions.' };
      f.trigger.filter = leaf;
    }
  } else return { ok: false, reason: `The trigger type "${String(t.type)}" has no form yet.` };

  const exits = Array.isArray(d.exit_when) ? d.exit_when as Array<Record<string, unknown>> : [];
  if (exits.some((x) => x.filter !== undefined)) return { ok: false, reason: 'An exit condition has a filter.' };
  f.exitEvents = exits.map((x) => String(x.event ?? ''));
  f.reEntry = d.re_entry === 'after_exit' ? 'after_exit' : 'never';
  f.holdoutPercent = d.holdout_percent === undefined ? '10' : String(d.holdout_percent);

  const steps = Array.isArray(d.steps) ? d.steps as Array<Record<string, unknown>> : [];
  const out: StepForm[] = [];
  for (const s of steps) {
    const type = s.type as StepType;
    if (!(STEP_TYPES as readonly string[]).includes(type)) return { ok: false, reason: `The step type "${String(s.type)}" has no form.` };
    const base = { ...newStep(type, []), id: String(s.id ?? ''), next: typeof s.next === 'string' ? s.next : '' };
    if (type === 'delay') base.minutes = String(s.minutes ?? '');
    if (type === 'wait_until') {
      base.event = String(s.event ?? ''); base.timeoutMinutes = String(s.timeout_minutes ?? ''); base.onTimeout = s.on_timeout === 'exit' ? 'exit' : 'next';
      if (s.filter !== undefined) {
        const leaf = conditionToLeaf(s.filter);
        if (!leaf) return { ok: false, reason: `Step "${base.id}" waits with a combined condition.` };
        base.filter = leaf;
      }
    }
    if (type === 'branch') {
      const bs = Array.isArray(s.branches) ? s.branches as Array<Record<string, unknown>> : [];
      base.branches = [];
      for (const b of bs) {
        const leaf = conditionToLeaf(b.when);
        if (!leaf) return { ok: false, reason: `Step "${base.id}" branches on a combined condition.` };
        base.branches.push({ when: leaf, next: String(b.next ?? '') });
      }
      base.otherwise = String(s.otherwise ?? '');
    }
    if (type === 'message') {
      base.channel = s.channel === 'whatsapp' ? 'whatsapp' : 'email';
      base.template = String(s.template ?? ''); base.templateVersion = s.template_version === undefined ? '' : String(s.template_version);
      base.purpose = s.purpose === 'transactional' ? 'transactional' : 'marketing';
    }
    if (type === 'push') {
      const text = (v: unknown): string => (typeof v === 'string' ? v : '');
      Object.assign(base, { title: text(s.title), body: text(s.body), page: text(s.url), icon: text(s.icon), image: text(s.image) });
    }
    if (type === 'code') base.list = String(s.list ?? '');
    if (type === 'wait_code_end') { base.daysBefore = String(s.days_before ?? ''); base.atLocalTime = String(s.at_local_time ?? ''); }
    out.push(base);
  }
  f.steps = out;
  return { ok: true, form: f };
}

/** A short line describing a step, for lists and summaries. */
export function describeStep(s: StepForm): string {
  switch (s.type) {
    case 'delay': return `Wait ${s.minutes} minutes`;
    case 'wait_until': return `Wait up to ${s.timeoutMinutes} minutes for ${s.event || '(event)'}, then ${s.onTimeout === 'exit' ? 'end' : 'continue'}`;
    case 'branch': return `Branch: ${s.branches.length} rule(s), otherwise ${s.otherwise || '(step)'}`;
    case 'message': return `Send ${s.channel === 'whatsapp' ? 'WhatsApp' : 'email'} "${s.template || '(template)'}"${s.templateVersion ? ` v${s.templateVersion}` : ''} (${s.purpose})`;
    case 'push': return `Send push "${s.title || '(title)'}"${s.page ? `, opens ${s.page}` : ''}`;
    case 'code': return 'Give a discount code from a list';
    case 'wait_code_end': return `Wait until ${s.daysBefore === '0' ? 'the last day of the code' : `${s.daysBefore} day(s) before the code ends`}, ${s.atLocalTime}`;
    case 'exit': return 'End the journey';
  }
}
