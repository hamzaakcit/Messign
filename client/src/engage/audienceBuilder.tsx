import { useId } from 'react';
import { Plus, Users, X } from 'lucide-react';
import type { AudienceRule } from './websiteApi';
import { Button, inputClass } from './ui';

/** Who a website campaign is for: the form that push campaigns and pop-ups share. */

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;
const MAX_WITHIN_DAYS = 365;

export type ConditionType =
  | 'new_visitors' | 'returning_visitors' | 'viewed_page' | 'performed_event' | 'did_not_perform_event'
  | 'current_page' | 'referrer' | 'device';
export interface Condition { key: string; type: ConditionType; days: string; text: string }
const VISITOR_TYPES: Array<{ value: ConditionType; label: string }> = [
  { value: 'new_visitors', label: 'New visitors' },
  { value: 'returning_visitors', label: 'Returning visitors' },
  { value: 'viewed_page', label: 'Viewed a page' },
  { value: 'performed_event', label: 'Performed an event' },
  { value: 'did_not_perform_event', label: 'Did not perform an event' },
];
/** About the page that is open now, so only a pop-up can use them. A push message has no current page. */
const PAGE_TYPES: Array<{ value: ConditionType; label: string }> = [
  { value: 'current_page', label: 'Is on a page' },
  { value: 'device', label: 'Uses a device' },
  { value: 'referrer', label: 'Came from' },
];
const HAS_DAYS = new Set<ConditionType>(['new_visitors', 'viewed_page', 'performed_event', 'did_not_perform_event']);
const TEXT: Partial<Record<ConditionType, { label: string; placeholder: string }>> = {
  viewed_page: { label: 'Page pattern', placeholder: '/collections/*' },
  current_page: { label: 'Page address', placeholder: 'https://www.shop.com/sale*' },
  referrer: { label: 'Previous address', placeholder: 'https://www.google.com/*' },
  performed_event: { label: 'Event name', placeholder: 'add_to_cart' },
  did_not_perform_event: { label: 'Event name', placeholder: 'add_to_cart' },
};
/** These need to recognise the visitor, which the site does only with a visitor token. */
export const NEEDS_VISITOR = new Set<ConditionType>(['returning_visitors', 'viewed_page', 'performed_event']);

function newCondition(key: string, type: ConditionType): Condition {
  return { key, type, days: '7', text: '' };
}

/** A condition's own validation message, or null when it is well formed. Shown inline, next to that row. */
export function conditionIssue(c: Condition): string | null {
  const days = Number(c.days);
  const daysOk = Number.isInteger(days) && days >= 1 && days <= MAX_WITHIN_DAYS;
  if (c.type === 'returning_visitors' || c.type === 'device') return null;
  if (c.type === 'current_page' || c.type === 'referrer') {
    return /^(https?:\/\/|\*)\S*$/.test(c.text.trim()) && c.text.length <= 200 ? null : 'Enter a full address starting with https://, or start with * to match any beginning.';
  }
  if (!daysOk) return `Enter a whole number of days from 1 to ${MAX_WITHIN_DAYS}.`;
  if (c.type === 'viewed_page') return c.text.trim().length >= 1 && c.text.length <= 200 ? null : 'Enter a page pattern, e.g. /collections/*.';
  if (c.type === 'performed_event' || c.type === 'did_not_perform_event') {
    return EVENT_NAME_RE.test(c.text) ? null : 'Enter a lowercase event name, e.g. add_to_cart.';
  }
  return null;
}

/** Who a rule is for, in a few words. */
export function audienceLabel(rule: AudienceRule): string {
  if ('all' in rule) return 'Everyone';
  if ('new_visitors' in rule) return 'New visitors';
  if ('returning_visitors' in rule) return 'Returning visitors your website recognises';
  return 'A chosen audience';
}

/** `undefined` means "all eligible subscribers" — the same meaning `buildInput` gives the server. */
export function audienceRuleFrom(allEligible: boolean, combinator: 'and' | 'or', conditions: Condition[]): AudienceRule | undefined {
  const rules = conditions.map(conditionToRule);
  if (allEligible || rules.length === 0) return undefined;
  return rules.length === 1 ? rules[0] : ({ [combinator]: rules } as AudienceRule);
}

function conditionToRule(c: Condition): AudienceRule {
  const days = Number(c.days);
  switch (c.type) {
    case 'new_visitors': return { new_visitors: { sinceDays: days } };
    case 'returning_visitors': return { returning_visitors: true };
    case 'viewed_page': return { viewed_page: { pattern: c.text.trim(), withinDays: days } };
    case 'performed_event': return { performed_event: { name: c.text.trim(), withinDays: days } };
    case 'did_not_perform_event': return { did_not_perform_event: { name: c.text.trim(), withinDays: days } };
    case 'current_page': return { current_page: { pattern: c.text.trim() } };
    case 'referrer': return { referrer: { pattern: c.text.trim() } };
    case 'device': return { device: { type: c.text === 'mobile' || c.text === 'tablet' ? c.text : 'desktop' } };
  }
}

function ruleToCondition(rule: AudienceRule, key: string): Condition | null {
  const c = (type: ConditionType, text = '', days = 7): Condition => ({ key, type, text, days: String(days) });
  if ('new_visitors' in rule) return c('new_visitors', '', rule.new_visitors.sinceDays);
  if ('returning_visitors' in rule) return c('returning_visitors');
  if ('viewed_page' in rule) return c('viewed_page', rule.viewed_page.pattern, rule.viewed_page.withinDays);
  if ('performed_event' in rule) return c('performed_event', rule.performed_event.name, rule.performed_event.withinDays);
  if ('did_not_perform_event' in rule) return c('did_not_perform_event', rule.did_not_perform_event.name, rule.did_not_perform_event.withinDays);
  if ('current_page' in rule) return c('current_page', rule.current_page.pattern);
  if ('referrer' in rule) return c('referrer', rule.referrer.pattern);
  if ('device' in rule) return c('device', rule.device.type);
  return null;
}

/** A saved rule as this form shows it, or null for one it cannot show (nested groups, made through the API). */
export function audienceFormFrom(rule: AudienceRule): { allEligible: boolean; combinator: 'and' | 'or'; conditions: Condition[] } | null {
  if ('all' in rule) return { allEligible: true, combinator: 'and', conditions: [] };
  const combinator = 'or' in rule ? 'or' : 'and';
  const list = 'and' in rule ? rule.and : 'or' in rule ? rule.or : [rule];
  const conditions = list.map((r, i) => ruleToCondition(r, `saved-${i}`));
  return conditions.every((c): c is Condition => c !== null) ? { allEligible: false, combinator, conditions } : null;
}

/** One level of and/or over a flat list of conditions — not a full rule tree. Covers every documented rule
 * shape (architecture doc §6) without asking an admin to build nested logic for a first dashboard. */
export function AudienceBuilder({ allEligible, setAllEligible, combinator, setCombinator, conditions, setConditions, onPage = false, everyone = 'All eligible subscribers' }: {
  allEligible: boolean; setAllEligible: (v: boolean) => void;
  combinator: 'and' | 'or'; setCombinator: (v: 'and' | 'or') => void;
  conditions: Condition[]; setConditions: (v: Condition[]) => void;
  /** Also offer the conditions about the open page (pop-ups). */
  onPage?: boolean;
  everyone?: string;
}): JSX.Element {
  const types = onPage ? [...PAGE_TYPES, ...VISITOR_TYPES] : VISITOR_TYPES;
  const keyId = useId();
  let nextKey = 0;

  function addCondition(): void {
    setConditions([...conditions, newCondition(`${keyId}-${nextKey++}-${conditions.length}`, types[0]!.value)]);
  }
  function updateCondition(key: string, patch: Partial<Condition>): void {
    setConditions(conditions.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  }
  function removeCondition(key: string): void {
    setConditions(conditions.filter((c) => c.key !== key));
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Audience">
        <button type="button" role="radio" aria-checked={allEligible} onClick={() => setAllEligible(true)} data-testid="audience-all"
          className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm ${allEligible ? 'border-violet-400/60 bg-violet-500/10 text-app-text' : 'border-app-border text-app-muted'}`}>
          <Users className="h-3.5 w-3.5" aria-hidden="true" /> {everyone}
        </button>
        <button type="button" role="radio" aria-checked={!allEligible} onClick={() => setAllEligible(false)} data-testid="audience-custom"
          className={`rounded-md border px-3 py-1.5 text-sm ${!allEligible ? 'border-violet-400/60 bg-violet-500/10 text-app-text' : 'border-app-border text-app-muted'}`}>
          Custom audience
        </button>
      </div>

      {!allEligible && (
        <div className="mt-3 space-y-2.5">
          {conditions.length > 1 && (
            <div className="flex items-center gap-2 text-sm text-app-muted">
              Match
              <select value={combinator} onChange={(e) => setCombinator(e.target.value as 'and' | 'or')} className={`${inputClass} w-auto`} data-testid="audience-combinator" aria-label="Match all or any condition">
                <option value="and">all</option>
                <option value="or">any</option>
              </select>
              of these conditions
            </div>
          )}
          {conditions.map((c) => {
            const issue = conditionIssue(c);
            return (
              <div key={c.key} className="rounded-md border border-app-border p-2.5" data-testid="audience-condition">
                <div className="flex flex-wrap items-center gap-2">
                  <select value={c.type} onChange={(e) => updateCondition(c.key, { type: e.target.value as ConditionType, text: '' })} className={`${inputClass} w-auto`} aria-label="Condition type">
                    {types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                  {TEXT[c.type] && (
                    <input
                      value={c.text}
                      onChange={(e) => updateCondition(c.key, { text: e.target.value })}
                      placeholder={TEXT[c.type]!.placeholder}
                      aria-label={TEXT[c.type]!.label}
                      className={`${inputClass} ${c.type === 'current_page' || c.type === 'referrer' ? 'w-72' : 'w-40'}`}
                    />
                  )}
                  {c.type === 'device' && (
                    <select value={c.text || 'desktop'} onChange={(e) => updateCondition(c.key, { text: e.target.value })} aria-label="Device" className={`${inputClass} w-auto`}>
                      <option value="desktop">Computer</option>
                      <option value="mobile">Phone</option>
                      <option value="tablet">Tablet</option>
                    </select>
                  )}
                  {HAS_DAYS.has(c.type) && (
                    <span className="flex items-center gap-1.5 text-sm text-app-muted">
                      within
                      <input
                        type="number" min={1} max={MAX_WITHIN_DAYS} value={c.days}
                        onChange={(e) => updateCondition(c.key, { days: e.target.value })}
                        aria-label="Days" className={`${inputClass} w-16`}
                      />
                      days
                    </span>
                  )}
                  <button type="button" onClick={() => removeCondition(c.key)} aria-label="Remove condition" className="ml-auto rounded p-1 text-app-muted hover:bg-app-muted/10 hover:text-app-text">
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                {issue && <p role="alert" className="mt-1.5 text-xs text-red-600">{issue}</p>}
              </div>
            );
          })}
          <Button onClick={addCondition} testId="audience-add-condition">
            <span className="flex items-center gap-1"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add condition</span>
          </Button>
          {conditions.length === 0 && <p className="text-xs text-app-muted">No conditions yet, so this matches everyone.</p>}
        </div>
      )}
    </div>
  );
}
