import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  updatePopupDisplaySettings, type PopupCampaign, type PopupFrequencyCaps, type PopupTrigger, type WebsiteInstallation,
} from '../websiteApi';
import { AudienceBuilder, audienceFormFrom, audienceRuleFrom, conditionIssue, NEEDS_VISITOR } from '../audienceBuilder';
import { Button, ErrorLine, Field, Select, inputClass } from '../ui';

/**
 * When a pop-up opens, who sees it and how often. The server has had these settings since Phase 8F/8G; without this
 * form every pop-up opened on every page load, for everyone, with no limit.
 *
 * Saving applies at once, also to a live campaign: these settings are not part of the design draft.
 */

type NumberKey = 'afterSeconds' | 'percent' | 'minPages' | 'inactivityMinutes';
interface TriggerOption {
  value: string; label: string; note?: string;
  number?: { key: NumberKey; label: string; min: number; max: number; start: number };
  text?: { key: 'pattern' | 'eventName'; label: string; placeholder: string };
}
const needsEvent = (name: string): string => `Your website has to report this: Messign('track', '${name}').`;
const TRIGGERS: TriggerOption[] = [
  { value: 'page_load', label: 'When the page opens' },
  { value: 'delay', label: 'After some time on the page', number: { key: 'afterSeconds', label: 'Seconds', min: 1, max: 600, start: 10 } },
  { value: 'scroll_percentage', label: 'After scrolling down', number: { key: 'percent', label: 'Percent of the page', min: 1, max: 100, start: 50 } },
  { value: 'exit_intent', label: 'When the visitor is about to leave', note: 'Works on computers only: it follows the mouse leaving the page at the top.' },
  { value: 'inactivity', label: 'After doing nothing for a while', number: { key: 'afterSeconds', label: 'Seconds', min: 5, max: 3600, start: 30 } },
  { value: 'page_count', label: 'After viewing several pages', number: { key: 'minPages', label: 'Pages', min: 2, max: 100, start: 3 } },
  { value: 'specific_url', label: 'On a specific page', text: { key: 'pattern', label: 'Page address', placeholder: 'https://www.shop.com/sale*' }, note: 'Use * for any text. The full address counts, including https://.' },
  { value: 'returning_visitor', label: 'When the visitor has been here before', note: 'Works only for visitors your website recognises, after they agreed to it.' },
  { value: 'product_viewed', label: 'When a product is viewed', note: needsEvent('product_viewed') },
  { value: 'cart_add', label: 'When something is added to the cart', note: needsEvent('cart_add') },
  { value: 'checkout_started', label: 'When checkout starts', note: needsEvent('checkout_started') },
  {
    value: 'cart_abandonment', label: 'When a cart is left waiting', number: { key: 'inactivityMinutes', label: 'Minutes without activity', min: 1, max: 180, start: 5 },
    note: `${needsEvent('cart_add')} Report 'checkout_started' as well, so that it stays closed for visitors who are paying.`,
  },
  { value: 'custom_event', label: 'When another event happens', text: { key: 'eventName', label: 'Event name', placeholder: 'wishlist_add' }, note: needsEvent('your_event_name') },
];

const CAPS = [
  { key: 'maxImpressionsPerSession', label: 'Times per visit' },
  { key: 'maxImpressionsPerDay', label: 'Times per day' },
  { key: 'maxImpressionsPerVisitor', label: 'Times in total' },
] as const;

/** Stays on the page while the visitor reads on, so a limit per visit would make it vanish on the next page. */
const STAYS_OPEN = new Set(['top_announcement_bar', 'bottom_announcement_bar', 'embedded_form', 'floating_button']);

/** What a new campaign starts with, so that nothing opens again and again unless somebody chooses that. */
export function startingFrequency(format: string): PopupFrequencyCaps {
  return STAYS_OPEN.has(format)
    ? { suppressAfterConversion: true, suppressAfterDismiss: true }
    : { maxImpressionsPerSession: 1, suppressAfterConversion: true };
}

function wholeNumber(text: string, min: number, max: number): number | null {
  const n = Number(text);
  return text.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** When it opens, in words. */
export function triggerLabel(trigger: PopupTrigger): string {
  const option = TRIGGERS.find((t) => t.value === trigger.type);
  const value = option?.number ? ` (${option.number.label.toLowerCase()}: ${trigger[option.number.key]})` : option?.text ? ` (${trigger[option.text.key]})` : '';
  return `${option?.label ?? 'Never by itself'}${value}`;
}

/** What the website has to do before this moment can happen, or where it does not. */
export const triggerNote = (trigger: PopupTrigger): string | undefined => TRIGGERS.find((t) => t.value === trigger.type)?.note;

/** How often one visitor sees it, in a sentence of its own. */
export function frequencyLabel(caps: PopupFrequencyCaps): string {
  const times = (n: number): string => (n === 1 ? 'once' : `${n} times`);
  const { maxImpressionsPerSession: visit, maxImpressionsPerDay: daily, maxImpressionsPerVisitor: all, cooldownMinutes: pause } = caps;
  const parts = [
    ...(visit ? [`${times(visit)} per visit`] : []), ...(daily ? [`${times(daily)} a day`] : []), ...(all ? [`${times(all)} in total`] : []),
    ...(pause ? [pause % 1440 === 0 ? `not again for ${pause === 1440 ? 'a day' : `${pause / 1440} days`}` : `${pause} minutes apart`] : []),
    ...(caps.suppressAfterDismiss ? ['until it is closed'] : []),
  ];
  const line = parts.join(', ') || (caps.suppressAfterConversion ? 'until the form is sent' : 'every time');
  return line[0]!.toUpperCase() + line.slice(1);
}

/** One line for the closed panel: what a visitor will notice. */
export function displaySummary(campaign: Pick<PopupCampaign, 'trigger' | 'audienceRule' | 'frequencyCaps'>): string {
  const { trigger, audienceRule, frequencyCaps: caps } = campaign;
  const limits = [
    ...CAPS.flatMap(({ key, label }) => (caps[key] === undefined ? [] : [`${label.toLowerCase()}: ${caps[key]}`])),
    ...(caps.cooldownMinutes ? [`${caps.cooldownMinutes} minutes apart`] : []),
  ];
  return [
    triggerLabel(trigger),
    'all' in audienceRule ? 'everyone' : 'a chosen audience',
    limits.length > 0 ? limits.join(', ') : 'every time, without a limit',
  ].join(' · ');
}

function SettingsForm({ installation, campaign, onDone }: { installation: WebsiteInstallation; campaign: PopupCampaign; onDone: () => void }): JSX.Element {
  const qc = useQueryClient();
  const [type, setType] = useState(campaign.trigger.type);
  const option = TRIGGERS.find((t) => t.value === type);
  const saved = TRIGGERS.find((t) => t.value === campaign.trigger.type);
  const [number, setNumber] = useState(saved?.number ? String(campaign.trigger[saved.number.key] ?? '') : '');
  const [text, setText] = useState(saved?.text ? campaign.trigger[saved.text.key] ?? '' : '');

  const savedAudience = audienceFormFrom(campaign.audienceRule);
  const [everyone, setEveryone] = useState(savedAudience?.allEligible ?? true);
  const [combinator, setCombinator] = useState(savedAudience?.combinator ?? 'and');
  const [conditions, setConditions] = useState(savedAudience?.conditions ?? []);

  const caps = campaign.frequencyCaps;
  const [limits, setLimits] = useState<Record<string, string>>(() => Object.fromEntries(CAPS.map(({ key }) => [key, caps[key] === undefined ? '' : String(caps[key])])));
  const [cooldown, setCooldown] = useState(caps.cooldownMinutes ? String(caps.cooldownMinutes) : '');
  const [afterClose, setAfterClose] = useState(caps.suppressAfterDismiss === true);
  const [afterAnswer, setAfterAnswer] = useState(caps.suppressAfterConversion === true);
  const [priority, setPriority] = useState(String(campaign.priority));

  function chooseTrigger(next: string): void {
    setType(next);
    setNumber(String(TRIGGERS.find((t) => t.value === next)?.number?.start ?? ''));
    setText('');
  }

  const issues: string[] = [];
  const trigger: PopupTrigger = { type };
  if (option?.number) {
    const { key, label, min, max } = option.number;
    const n = wholeNumber(number, min, max);
    if (n === null) issues.push(`${label}: enter a whole number from ${min} to ${max}.`);
    else trigger[key] = n;
  }
  if (option?.text) {
    const value = text.trim();
    const ok = option.text.key === 'eventName' ? /^[a-z][a-z0-9_]{0,63}$/.test(value) : /^(https?:\/\/|\*)\S*$/.test(value) && value.length <= 2048;
    if (!ok) issues.push(option.text.key === 'eventName' ? 'Event name: use lowercase letters, numbers and _.' : 'Page address: enter a full address starting with https://, or start with * to match any beginning.');
    trigger[option.text.key] = value;
  }
  const frequencyCaps: PopupFrequencyCaps = {
    ...(afterClose ? { suppressAfterDismiss: true } : {}), ...(afterAnswer ? { suppressAfterConversion: true } : {}),
  };
  for (const { key, label } of CAPS) {
    if (limits[key]!.trim() === '') continue;
    const n = wholeNumber(limits[key]!, 1, 1000);
    if (n === null) issues.push(`${label}: enter a whole number from 1 to 1000, or leave it empty.`);
    else frequencyCaps[key] = n;
  }
  if (cooldown.trim() !== '') {
    const n = wholeNumber(cooldown, 0, 525_600);
    if (n === null) issues.push('Minutes between two times: enter a whole number up to 525600 (a year), or leave it empty.');
    else if (n > 0) frequencyCaps.cooldownMinutes = n;
  }
  const order = wholeNumber(priority, 0, 1000);
  if (order === null) issues.push('Priority: enter a whole number from 0 to 1000.');
  if (!everyone && conditions.some((c) => conditionIssue(c) !== null)) issues.push('Fix the condition marked above.');

  const save = useMutation({
    mutationFn: () => updatePopupDisplaySettings(installation.id, campaign.id, {
      trigger, frequencyCaps, priority: order!,
      ...(savedAudience ? { audienceRule: audienceRuleFrom(everyone, combinator, conditions) ?? { all: true } } : {}),
    }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['engage', 'website', 'popup-campaigns', installation.id] });
      onDone();
    },
  });

  return (
    <div className="space-y-4" data-testid="popup-display-form">
      <div className="space-y-2">
        <Field label="When it opens">
          <Select value={type} onChange={chooseTrigger} ariaLabel="When it opens" testId="popup-display-trigger"
            options={option ? TRIGGERS : [{ value: type, label: 'Never by itself' }, ...TRIGGERS]} />
        </Field>
        {option?.number && (
          <Field label={option.number.label}>
            <input type="number" min={option.number.min} max={option.number.max} value={number} onChange={(e) => setNumber(e.target.value)} className={inputClass} data-testid="popup-display-number" />
          </Field>
        )}
        {option?.text && (
          <Field label={option.text.label}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={option.text.placeholder} className={inputClass} data-testid="popup-display-text" />
          </Field>
        )}
        {option?.note && <p className="text-xs text-app-muted">{option.note}</p>}
      </div>

      <div>
        <p className="mb-1 text-sm font-medium text-app-text">Who sees it</p>
        {savedAudience ? (
          <AudienceBuilder
            allEligible={everyone} setAllEligible={setEveryone} combinator={combinator} setCombinator={setCombinator}
            conditions={conditions} setConditions={setConditions} onPage everyone="Everyone"
          />
        ) : <p className="text-sm text-app-muted" data-testid="popup-display-audience-fixed">This campaign has grouped conditions that cannot be shown here. They stay as they are.</p>}
        {!everyone && conditions.some((c) => NEEDS_VISITOR.has(c.type)) && (
          <p className="mt-1 text-xs text-app-muted">Conditions about the past only match visitors your website recognises, after they agreed to it.</p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-app-text">How often one visitor sees it</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CAPS.map(({ key, label }) => (
            <Field key={key} label={label}>
              <input type="number" min={1} value={limits[key]} onChange={(e) => setLimits({ ...limits, [key]: e.target.value })} placeholder="No limit" className={inputClass} data-testid={`popup-display-${key}`} />
            </Field>
          ))}
          <Field label="Minutes between">
            <input type="number" min={0} value={cooldown} onChange={(e) => setCooldown(e.target.value)} placeholder="None" className={inputClass} data-testid="popup-display-cooldown" />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-app-text">
          <input type="checkbox" checked={afterAnswer} onChange={(e) => setAfterAnswer(e.target.checked)} data-testid="popup-display-after-answer" /> Never again after the form is sent
        </label>
        <label className="flex items-center gap-2 text-sm text-app-text">
          <input type="checkbox" checked={afterClose} onChange={(e) => setAfterClose(e.target.checked)} data-testid="popup-display-after-close" /> Never again after it is closed
        </label>
        <p className="text-xs text-app-muted">Remembered in the visitor's browser. Another device or cleared browser data starts again.</p>
      </div>

      <Field label="Priority" hint="Only one window opens at a time. The highest number goes first.">
        <input type="number" min={0} max={1000} value={priority} onChange={(e) => setPriority(e.target.value)} className={inputClass} data-testid="popup-display-priority" />
      </Field>

      {issues.map((issue) => <p key={issue} role="alert" className="text-sm text-red-600">{issue}</p>)}
      <ErrorLine error={save.error} />
      {campaign.status === 'active' && <p className="text-xs text-app-muted">This campaign is live, so changes reach visitors as soon as you save.</p>}
      <div className="flex gap-2">
        <Button kind="primary" onClick={() => save.mutate()} disabled={issues.length > 0 || save.isPending} testId="popup-display-save">{save.isPending ? 'Saving…' : 'Save'}</Button>
        <Button onClick={onDone} disabled={save.isPending} testId="popup-display-cancel">Cancel</Button>
      </div>
    </div>
  );
}

export function PopupDisplaySettings({ installation, campaign }: { installation: WebsiteInstallation; campaign: PopupCampaign }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3 rounded-md border border-app-border p-3" data-testid="popup-display">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-app-text">When, who and how often</p>
          <p className="text-xs text-app-muted" data-testid="popup-display-summary">{displaySummary(campaign)}</p>
        </div>
        {!open && campaign.status !== 'archived' && <Button onClick={() => setOpen(true)} testId="popup-display-edit">Change</Button>}
      </div>
      {campaign.draft.format === 'embedded_form' && (
        <div className="text-xs text-app-muted" data-testid="popup-display-embed">
          <p>Put this where the form belongs in your page. Without it, the form shows at the very end of the page.</p>
          <code className="mt-1 block overflow-x-auto rounded bg-app-muted/10 px-2 py-1 text-app-text">{`<div data-messign-popup-embed="${campaign.id}"></div>`}</code>
        </div>
      )}
      {open && <SettingsForm installation={installation} campaign={campaign} onDone={() => setOpen(false)} />}
    </div>
  );
}
