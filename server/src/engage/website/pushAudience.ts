/**
 * Website push audience rules (Phase 7d). Not server/src/engage/segments/compile.ts: that compiler is
 * built entirely around engage.profiles and imported order history (WP-36) and has no visitor-id or
 * website_events awareness at all — a push audience is visitors, resolved against website_events, the same
 * distinction the architecture doc draws in §2 for why this whole track doesn't sit on the profile/segment
 * engine. Same safety discipline as compile.ts anyway: every value travels as a bound parameter, the only
 * literal text in the statement is fixed SQL this module writes itself.
 */

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;
const MAX_PATTERN_LEN = 200;
const MAX_RULE_NODES = 50;
const MAX_RULE_DEPTH = 6;
export const DEVICE_TYPES = ['desktop', 'mobile', 'tablet'] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export type AudienceRule =
  | { all: true }
  | { new_visitors: { sinceDays: number } }
  | { returning_visitors: true }
  | { viewed_page: { pattern: string; withinDays: number } }
  | { performed_event: { name: string; withinDays: number } }
  | { did_not_perform_event: { name: string; withinDays: number } }
  // Context-only leaves (Phase 8G): evaluated against the request that is asking "is this visitor
  // eligible right now" (the page currently loading a pop-up), never compiled to SQL against a resolved
  // visitor row, because a push send has no "current page" at send time. compileAudienceRule rejects
  // these; only evaluateAudienceRuleForRequest (popupPublic.ts) resolves them.
  | { current_page: { pattern: string } }
  | { referrer: { pattern: string } }
  | { device: { type: DeviceType } }
  | { and: AudienceRule[] }
  | { or: AudienceRule[] };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function isWithinDays(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 365;
}

/** Rejects anything not shaped exactly like one of the rule variants — no unknown keys, no silent coercion,
 * a depth/node-count cap so one admin's rule can never make the compiled statement unreasonably large.
 * `allowContextLeaves` (default true, for pop-up audiences) gates `current_page`/`referrer`/`device` —
 * pushCampaigns.ts passes `false`, since a push send has no "current page" at send time and silently
 * matching everyone (or no one) on a leaf it can't evaluate would be worse than rejecting it outright. */
export function parseAudienceRule(
  value: unknown,
  depth = 0,
  nodes = { count: 0 },
  allowContextLeaves = true,
): AudienceRule | null {
  nodes.count += 1;
  if (depth > MAX_RULE_DEPTH || nodes.count > MAX_RULE_NODES) return null;
  if (!isPlainObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1) return null;
  const [key] = keys;

  if (key === 'all') return value.all === true ? { all: true } : null;
  if (key === 'returning_visitors') return value.returning_visitors === true ? { returning_visitors: true } : null;

  if (key === 'new_visitors') {
    const v = value.new_visitors;
    if (!isPlainObject(v) || Object.keys(v).length !== 1 || !isWithinDays(v.sinceDays)) return null;
    return { new_visitors: { sinceDays: v.sinceDays } };
  }
  if (key === 'performed_event' || key === 'did_not_perform_event') {
    const v = value[key];
    if (!isPlainObject(v) || Object.keys(v).length !== 2) return null;
    if (typeof v.name !== 'string' || !EVENT_NAME_RE.test(v.name) || !isWithinDays(v.withinDays)) return null;
    return { [key]: { name: v.name, withinDays: v.withinDays } } as AudienceRule;
  }
  if (key === 'viewed_page') {
    const v = value.viewed_page;
    if (!isPlainObject(v) || Object.keys(v).length !== 2) return null;
    if (typeof v.pattern !== 'string' || v.pattern.length < 1 || v.pattern.length > MAX_PATTERN_LEN) return null;
    if (!isWithinDays(v.withinDays)) return null;
    return { viewed_page: { pattern: v.pattern, withinDays: v.withinDays } };
  }
  if (key === 'current_page' || key === 'referrer') {
    if (!allowContextLeaves) return null;
    const v = value[key];
    if (!isPlainObject(v) || Object.keys(v).length !== 1) return null;
    if (typeof v.pattern !== 'string' || v.pattern.length < 1 || v.pattern.length > MAX_PATTERN_LEN) return null;
    return { [key]: { pattern: v.pattern } } as AudienceRule;
  }
  if (key === 'device') {
    if (!allowContextLeaves) return null;
    const v = value.device;
    if (!isPlainObject(v) || Object.keys(v).length !== 1) return null;
    if (typeof v.type !== 'string' || !(DEVICE_TYPES as readonly string[]).includes(v.type)) return null;
    return { device: { type: v.type as DeviceType } };
  }
  if (key === 'and' || key === 'or') {
    const list = value[key];
    if (!Array.isArray(list) || list.length < 1 || list.length > 10) return null;
    const children: AudienceRule[] = [];
    for (const item of list) {
      const parsed = parseAudienceRule(item, depth + 1, nodes, allowContextLeaves);
      if (!parsed) return null;
      children.push(parsed);
    }
    return { [key]: children } as AudienceRule;
  }
  return null;
}

/** `*` matches any run of characters, everything else is literal: `globToLike` below for request context (current
 * URL / referrer), which never reaches a WHERE clause. The pieces between the `*`s are looked for left to right, so
 * the time grows with the length of the address. A `RegExp` of the same pattern backtracks: a few `*`s and a long
 * address, which any caller can send, would hold up the whole server. */
export function globMatches(pattern: string, value: string): boolean {
  const pieces = pattern.split('*');
  const first = pieces.shift()!;
  if (pieces.length === 0) return value === pattern;
  const last = pieces.pop()!;
  if (!value.startsWith(first)) return false;
  let from = first.length;
  for (const piece of pieces) {
    const at = value.indexOf(piece, from);
    if (at === -1) return false;
    from = at + piece.length;
  }
  return value.length - last.length >= from && value.endsWith(last);
}

export interface PopupAudienceContext {
  /** The page the fetch came from, as the client reports it — may be absent (older SDK, or blocked). */
  currentUrl: string | null;
  referrer: string | null;
  device: DeviceType;
  /** The resolved visitor row for this request's visitor token, or null for an anonymous/unrecognized one. */
  visitor: { createdAt: Date } | null;
  /** Resolves a historical-event leaf (`viewed_page` / `performed_event` / `did_not_perform_event`) for
   * the current visitor. Not called at all for a context-only leaf or when there is no visitor to check
   * history for (anonymous requests take the fail-closed/fail-open defaults documented on each branch
   * below, since there is no identity to query `engage.website_events` by). */
  checkHistory: (rule: { viewed_page: { pattern: string; withinDays: number } } | { performed_event: { name: string; withinDays: number } }) => Promise<boolean>;
}

/**
 * Evaluates an `AudienceRule` for one in-flight `/popup-campaigns` request — the popup-serving
 * counterpart to `compileAudienceRule` (which only push sends use). Async because the historical-event
 * leaves need a database round trip; everything else resolves synchronously from `ctx`.
 */
export async function evaluateAudienceRuleForRequest(rule: AudienceRule, ctx: PopupAudienceContext): Promise<boolean> {
  if ('all' in rule) return true;
  if ('and' in rule) {
    for (const child of rule.and) if (!(await evaluateAudienceRuleForRequest(child, ctx))) return false;
    return true;
  }
  if ('or' in rule) {
    for (const child of rule.or) if (await evaluateAudienceRuleForRequest(child, ctx)) return true;
    return false;
  }
  if ('new_visitors' in rule) {
    // No visitor resolved at all reads as "new" — an anonymous, never-before-identified visitor is the
    // least surprising interpretation of "new" when there is no identity to measure an age from.
    if (!ctx.visitor) return true;
    const sinceMs = rule.new_visitors.sinceDays * 24 * 60 * 60 * 1000;
    return ctx.visitor.createdAt.getTime() >= Date.now() - sinceMs;
  }
  if ('returning_visitors' in rule) {
    if (!ctx.visitor) return false;
    return ctx.visitor.createdAt.getTime() < Date.now() - 24 * 60 * 60 * 1000;
  }
  if ('viewed_page' in rule || 'performed_event' in rule) {
    // Can't prove history happened without an identity to check it against — fails closed.
    if (!ctx.visitor) return false;
    return ctx.checkHistory(rule);
  }
  if ('did_not_perform_event' in rule) {
    if (!ctx.visitor) return true; // nothing to have performed it
    return !(await ctx.checkHistory({ performed_event: rule.did_not_perform_event }));
  }
  if ('current_page' in rule) {
    if (!ctx.currentUrl) return false;
    return globMatches(rule.current_page.pattern, ctx.currentUrl);
  }
  if ('referrer' in rule) {
    if (!ctx.referrer) return false;
    return globMatches(rule.referrer.pattern, ctx.referrer);
  }
  return ctx.device === rule.device.type;
}

/** Device-type classification from a User-Agent string — the same three buckets `device` rules target.
 * Deliberately coarse (tablet/mobile/desktop only, no browser/OS detection): enough to target "mobile
 * visitors" without maintaining a UA-parsing library for a single three-way split. */
export function classifyDevice(userAgent: string | null | undefined): DeviceType {
  const ua = userAgent ?? '';
  if (/iPad|Android(?!.*Mobile)|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** `*` becomes a LIKE wildcard; every other LIKE-special character in the admin's own pattern is escaped
 * first, so only the `*` they typed can ever behave as a wildcard. */
export function globToLike(pattern: string): string {
  const escaped = pattern.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return escaped.replace(/\*/g, '%');
}

export interface Compiled { where: string; params: unknown[] }

/**
 * Compiles against a base relation aliased `v` (engage.website_visitors), the same shape
 * segments/compile.ts uses for `p` (engage.profiles) — event-based rules are correlated subqueries against
 * engage.website_events keyed by `v.id`/`v.installation_id`, never a join that could multiply rows.
 */
export function compileAudienceRule(root: AudienceRule, firstParam: number): Compiled {
  const params: unknown[] = [];
  const bind = (value: unknown): string => {
    params.push(value);
    return `$${firstParam + params.length - 1}`;
  };
  const sinceDaysExpr = (days: number): string => `now() - (${bind(days)}::text || ' days')::interval`;

  const walk = (rule: AudienceRule): string => {
    if ('all' in rule) return 'true';
    if ('and' in rule) return `(${rule.and.map(walk).join(' AND ')})`;
    if ('or' in rule) return `(${rule.or.map(walk).join(' OR ')})`;
    if ('new_visitors' in rule) return `(v.created_at >= ${sinceDaysExpr(rule.new_visitors.sinceDays)})`;
    // A visitor identity created more than a day ago: a deliberately simple definition of "has been seen
    // before", documented here rather than inferred from session-level data this table doesn't carry.
    if ('returning_visitors' in rule) return `(v.created_at < now() - interval '1 day')`;
    if ('viewed_page' in rule) {
      const like = bind(globToLike(rule.viewed_page.pattern));
      const since = sinceDaysExpr(rule.viewed_page.withinDays);
      return `EXISTS (SELECT 1 FROM engage.website_events e WHERE e.installation_id = v.installation_id AND e.visitor_id = v.id
                 AND e.name = 'page_view' AND (e.properties ->> 'url') LIKE ${like} ESCAPE '\\' AND e.occurred_at >= ${since})`;
    }
    if ('performed_event' in rule) {
      const name = bind(rule.performed_event.name);
      const since = sinceDaysExpr(rule.performed_event.withinDays);
      return `EXISTS (SELECT 1 FROM engage.website_events e WHERE e.installation_id = v.installation_id AND e.visitor_id = v.id
                 AND e.name = ${name}::text AND e.occurred_at >= ${since})`;
    }
    if ('did_not_perform_event' in rule) {
      const name = bind(rule.did_not_perform_event.name);
      const since = sinceDaysExpr(rule.did_not_perform_event.withinDays);
      return `NOT EXISTS (SELECT 1 FROM engage.website_events e WHERE e.installation_id = v.installation_id AND e.visitor_id = v.id
                 AND e.name = ${name}::text AND e.occurred_at >= ${since})`;
    }
    // current_page / referrer / device: a push send has no "current page" at send time, so these can
    // never mean anything as a SQL predicate against a resolved visitor row. parseAudienceRule already
    // refuses to parse them with allowContextLeaves=false (pushCampaigns.ts's call), so reaching here
    // would mean that guard was bypassed - fail loudly rather than silently matching every recipient.
    throw new Error(`audience rule leaf "${Object.keys(rule)[0]}" has no SQL compilation (pop-up-only context leaf)`);
  };

  return { where: walk(root), params };
}
