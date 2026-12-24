import { useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell, ChevronDown, Pause, Play, Plus, Send, Users, X } from 'lucide-react';
import {
  cancelPushCampaign, createPushCampaign, estimatePushAudience, getPushCampaign, listPushCampaigns, listPushTestSendCandidates,
  pausePushCampaign, resumePushCampaign, sendTestPushNotification,
  type AudienceRule, type CreatePushCampaignInput, type PushAction, type PushCampaign, type PushCampaignStatus,
  type SendTestPushInput, type WebsiteInstallation,
} from './websiteApi';
import { Button, Empty, ErrorLine, Field, inputClass } from './ui';

/** Phase 7e: the campaign builder and reporting view for one installation's push notifications. Reuses
 * Phase 6d's visual language (framer-motion entrance/bar animations) for a feature that otherwise has no
 * chart of its own — a campaign's send counts are a snapshot, not a time series. */

const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;
const MAX_WITHIN_DAYS = 365;

const STATUS_LABEL: Record<PushCampaignStatus, string> = {
  draft: 'Draft', scheduled: 'Scheduled', sending: 'Sending', paused: 'Paused', completed: 'Completed', canceled: 'Canceled',
};
const STATUS_STYLE: Record<PushCampaignStatus, string> = {
  draft: 'bg-app-muted/15 text-app-muted',
  scheduled: 'bg-blue-500/15 text-blue-700',
  sending: 'bg-violet-500/15 text-violet-700',
  paused: 'bg-amber-500/15 text-amber-700',
  completed: 'bg-emerald-500/15 text-emerald-700',
  canceled: 'bg-app-muted/15 text-app-muted line-through',
};
const SEND_COLOR: Record<keyof PushCampaign['sendCounts'], string> = {
  queued: '#94a3b8', sending: '#3b82f6', accepted: '#10b981', failed: '#f43f5e', clicked: '#8b5cf6',
};

function StatusChip({ status }: { status: PushCampaignStatus }): JSX.Element {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

function totalSends(counts: PushCampaign['sendCounts']): number {
  return counts.queued + counts.sending + counts.accepted + counts.failed + counts.clicked;
}

function errorCode(err: unknown): string | undefined {
  return (err as { body?: { code?: string } } | null)?.body?.code;
}

const FRIENDLY_ERROR: Record<string, string> = {
  policy_unpublished: 'Publish a consent policy for this installation before sending a campaign.',
  category_not_published: 'The published consent policy does not include website_marketing. Add it in Consent policies first.',
  cross_origin_destination: "The destination URL must be on this installation's own origin.",
  not_active: 'This installation is not active.',
  verification_required: 'This installation needs current domain verification.',
  send_mode_off: 'Sending is switched off on this server, so no push notification can go out.',
  send_mode_sandbox: 'This server is in sandbox mode, so push campaigns cannot be sent to visitors. You can still send a test.',
  tenant_send_disabled: 'Sending is off for your organization. Turn it on in Settings first.',
  website_test_mode: 'This website is in test mode, so push campaigns cannot be sent to visitors. Go live in Setup first. You can still send a test.',
};

const HELD_NOTE: Record<NonNullable<PushCampaign['heldReason']>, string> = {
  send_mode_off: 'Sending is switched off on this server.',
  send_mode_sandbox: 'This server is in sandbox mode, so campaigns are not delivered to visitors.',
  tenant_send_disabled: 'Sending is off for your organization. You can turn it on in Settings.',
  website_off: 'This website is turned off. You can turn it on in Setup.',
  website_unverified: 'The domain proof of this website has expired. Verify the domain again in Setup.',
  website_test_mode: 'This website is in test mode. Push campaigns go out once it is live, which you can do in Setup.',
};

function CampaignFormError({ error }: { error: unknown }): JSX.Element | null {
  if (!error) return null;
  const code = errorCode(error);
  const friendly = code ? FRIENDLY_ERROR[code] : undefined;
  if (friendly) return <p role="alert" className="text-sm text-red-600">{friendly}</p>;
  return <ErrorLine error={error} />;
}

/** A visual mockup only — no two browsers render a push notification identically, so this is a guide for
 * the admin, not a promise of exact appearance. */
function NotificationPreview({ title, body, iconUrl, imageUrl }: { title: string; body: string; iconUrl: string; imageUrl: string }): JSX.Element {
  return (
    <div className="w-full max-w-sm rounded-lg border border-app-border bg-app-card p-3 shadow-sm" data-testid="push-preview">
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-app-muted/15">
          {iconUrl ? <img src={iconUrl} alt="" className="h-full w-full object-cover" /> : <Bell className="h-4 w-4 text-app-muted" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-app-text">{title || 'Notification title'}</p>
          {body && <p className="mt-0.5 line-clamp-2 text-xs text-app-muted">{body}</p>}
        </div>
      </div>
      {imageUrl && (
        <div className="mt-2 overflow-hidden rounded-md bg-app-muted/10">
          <img src={imageUrl} alt="" className="h-28 w-full object-cover" />
        </div>
      )}
    </div>
  );
}

type ConditionType = 'new_visitors' | 'returning_visitors' | 'viewed_page' | 'performed_event' | 'did_not_perform_event';
interface Condition { key: string; type: ConditionType; days: string; text: string }
const CONDITION_TYPES: Array<{ value: ConditionType; label: string }> = [
  { value: 'new_visitors', label: 'New visitors' },
  { value: 'returning_visitors', label: 'Returning visitors' },
  { value: 'viewed_page', label: 'Viewed a page' },
  { value: 'performed_event', label: 'Performed an event' },
  { value: 'did_not_perform_event', label: 'Did not perform an event' },
];

function newCondition(key: string): Condition {
  return { key, type: 'new_visitors', days: '7', text: '' };
}

/** A condition's own validation message, or null when it is well formed. Shown inline, next to that row. */
function conditionIssue(c: Condition): string | null {
  const days = Number(c.days);
  const daysOk = Number.isInteger(days) && days >= 1 && days <= MAX_WITHIN_DAYS;
  if (c.type === 'returning_visitors') return null;
  if (!daysOk) return `Enter a whole number of days from 1 to ${MAX_WITHIN_DAYS}.`;
  if (c.type === 'viewed_page') return c.text.trim().length >= 1 && c.text.length <= 200 ? null : 'Enter a page pattern, e.g. /collections/*.';
  if (c.type === 'performed_event' || c.type === 'did_not_perform_event') {
    return EVENT_NAME_RE.test(c.text) ? null : 'Enter a lowercase event name, e.g. add_to_cart.';
  }
  return null;
}

/** `undefined` means "all eligible subscribers" — the same meaning `buildInput` gives the server. */
function audienceRuleFrom(allEligible: boolean, combinator: 'and' | 'or', conditions: Condition[]): AudienceRule | undefined {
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
  }
}

/** One level of and/or over a flat list of conditions — not a full rule tree. Covers every documented rule
 * shape (architecture doc §6) without asking an admin to build nested logic for a first dashboard. */
function AudienceBuilder({ allEligible, setAllEligible, combinator, setCombinator, conditions, setConditions }: {
  allEligible: boolean; setAllEligible: (v: boolean) => void;
  combinator: 'and' | 'or'; setCombinator: (v: 'and' | 'or') => void;
  conditions: Condition[]; setConditions: (v: Condition[]) => void;
}): JSX.Element {
  const keyId = useId();
  let nextKey = 0;

  function addCondition(): void {
    setConditions([...conditions, newCondition(`${keyId}-${nextKey++}-${conditions.length}`)]);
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
          <Users className="h-3.5 w-3.5" aria-hidden="true" /> All eligible subscribers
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
                  <select value={c.type} onChange={(e) => updateCondition(c.key, { type: e.target.value as ConditionType })} className={`${inputClass} w-auto`} aria-label="Condition type">
                    {CONDITION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                  {(c.type === 'viewed_page' || c.type === 'performed_event' || c.type === 'did_not_perform_event') && (
                    <input
                      value={c.text}
                      onChange={(e) => updateCondition(c.key, { text: e.target.value })}
                      placeholder={c.type === 'viewed_page' ? '/collections/*' : 'add_to_cart'}
                      aria-label={c.type === 'viewed_page' ? 'Page pattern' : 'Event name'}
                      className={`${inputClass} w-40`}
                    />
                  )}
                  {c.type !== 'returning_visitors' && (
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
          {conditions.length === 0 && <p className="text-xs text-app-muted">No conditions yet — this would match every eligible subscriber, same as "All eligible subscribers".</p>}
        </div>
      )}
    </div>
  );
}

/** A live count of how many active subscriptions the current audience selection matches, shown before the
 * admin commits to creating (and, for an unscheduled campaign, immediately sending) the campaign. Debounced
 * so typing a days value or an event name doesn't fire a request per keystroke. */
function AudienceEstimate({ installationId, allEligible, combinator, conditions }: {
  installationId: string; allEligible: boolean; combinator: 'and' | 'or'; conditions: Condition[];
}): JSX.Element {
  const invalid = !allEligible && conditions.some((c) => conditionIssue(c) !== null);
  const rule = audienceRuleFrom(allEligible, combinator, conditions);
  const key = JSON.stringify(rule ?? { all: true });
  const [debouncedRule, setDebouncedRule] = useState(rule);
  const [debouncedKey, setDebouncedKey] = useState(key);
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedRule(rule); setDebouncedKey(key); }, 400);
    return () => clearTimeout(t);
  }, [key, rule]);
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-audience-estimate', installationId, debouncedKey],
    queryFn: () => estimatePushAudience(installationId, debouncedRule),
    enabled: !invalid,
    staleTime: 10_000,
  });
  if (invalid) return <p className="text-xs text-app-muted">Fix the condition above to see an estimate.</p>;
  return (
    <p className="text-xs text-app-muted" data-testid="push-audience-estimate" aria-live="polite">
      {q.isPending ? 'Estimating audience…'
        : q.isError ? 'Could not estimate the audience.'
        : `~${q.data} eligible subscriber${q.data === 1 ? '' : 's'} right now`}
    </p>
  );
}

function validActions(actions: Array<{ action: string; title: string }>): PushAction[] {
  return actions.filter((a) => a.action.trim() && a.title.trim()).map((a) => ({ action: a.action.trim(), title: a.title.trim() }));
}

/** Sends whatever the compose form currently holds to one chosen subscription, bypassing the audience and
 * the queue entirely — never counted toward a real campaign, so it's safe to use while still drafting. */
function TestSendPanel({ installation, buildTestInput }: { installation: WebsiteInstallation; buildTestInput: (subscriptionId: string) => SendTestPushInput }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [subscriptionId, setSubscriptionId] = useState('');
  const candidates = useQuery({
    queryKey: ['engage', 'website', 'push-test-candidates', installation.id],
    queryFn: () => listPushTestSendCandidates(installation.id),
    enabled: open,
  });
  const send = useMutation({ mutationFn: () => sendTestPushNotification(installation.id, buildTestInput(subscriptionId)) });

  if (!open) {
    return <Button onClick={() => setOpen(true)} testId="push-test-open">Send test</Button>;
  }
  return (
    <div role="group" aria-labelledby="push-test-title" className="space-y-2 rounded-md border border-app-border bg-app-card p-3">
      <p id="push-test-title" className="text-sm font-medium text-app-text">Send a test notification</p>
      {candidates.isPending && <p className="text-sm text-app-muted">Loading your subscribed browsers…</p>}
      {candidates.isError && <ErrorLine error={candidates.error} />}
      {candidates.data && candidates.data.length === 0 && (
        <p className="text-sm text-app-muted">No active subscriptions yet on this installation. Subscribe your own browser on the live site first.</p>
      )}
      {candidates.data && candidates.data.length > 0 && (
        <Field label="Send to">
          <select value={subscriptionId} onChange={(e) => setSubscriptionId(e.target.value)} className={inputClass} data-testid="push-test-subscription">
            <option value="">Choose a subscription…</option>
            {candidates.data.map((c) => (
              <option key={c.id} value={c.id}>{c.browserHint ?? 'Unknown browser'} · subscribed {new Date(c.createdAt).toLocaleDateString()}</option>
            ))}
          </select>
        </Field>
      )}
      <ErrorLine error={send.error} />
      {send.data && (
        <p role="status" className={`text-sm ${send.data.status === 'accepted' ? 'text-emerald-700' : 'text-red-600'}`} data-testid="push-test-result">
          {send.data.status === 'accepted' ? 'Sent — check the subscribed browser.' : `Not delivered (${send.data.code ?? 'error'}).`}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button kind="primary" onClick={() => send.mutate()} disabled={!subscriptionId || send.isPending} testId="push-test-send">
          {send.isPending ? 'Sending…' : 'Send test'}
        </Button>
        <Button onClick={() => setOpen(false)} disabled={send.isPending}>Close</Button>
      </div>
    </div>
  );
}

interface NewCampaignFormProps {
  installation: WebsiteInstallation;
  onCreated: () => void;
  onCancel: () => void;
}

function NewCampaignForm({ installation, onCreated, onCancel }: NewCampaignFormProps): JSX.Element {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [iconUrl, setIconUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [actions, setActions] = useState([{ action: '', title: '' }, { action: '', title: '' }]);
  const [allEligible, setAllEligible] = useState(true);
  const [combinator, setCombinator] = useState<'and' | 'or'>('and');
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [scheduledAt, setScheduledAt] = useState('');
  const [validation, setValidation] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => createPushCampaign(installation.id, buildInput()),
    onSuccess: onCreated,
  });

  function buildInput(): CreatePushCampaignInput {
    const audienceRule = audienceRuleFrom(allEligible, combinator, conditions);
    return {
      name: name.trim(),
      title: title.trim(),
      body: body.trim() || undefined,
      iconUrl: iconUrl.trim() || undefined,
      imageUrl: imageUrl.trim() || undefined,
      destinationUrl: destinationUrl.trim() || undefined,
      actions: validActions(actions),
      audienceRule,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
    };
  }

  function buildTestInput(subscriptionId: string): SendTestPushInput {
    return {
      subscriptionId,
      title: title.trim() || 'Untitled notification',
      body: body.trim() || undefined,
      iconUrl: iconUrl.trim() || undefined,
      imageUrl: imageUrl.trim() || undefined,
      destinationUrl: destinationUrl.trim() || undefined,
      actions: validActions(actions),
    };
  }

  function submit(): void {
    if (!name.trim() || !title.trim()) { setValidation('Name and title are required.'); return; }
    if (!allEligible) {
      const bad = conditions.find((c) => conditionIssue(c));
      if (bad) { setValidation('Fix the audience condition above before sending.'); return; }
    }
    setValidation(null);
    create.mutate();
  }

  return (
    <div className="rounded-lg border border-app-border bg-app-card p-4" data-testid="push-new-campaign">
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          <Field label="Internal name" hint="Not shown to visitors"><input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} data-testid="push-name" /></Field>
          <Field label="Notification title"><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className={inputClass} data-testid="push-title" /></Field>
          <Field label="Message" hint="Optional"><textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={2} className={`${inputClass} resize-y`} data-testid="push-body" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Icon URL" hint="Optional"><input value={iconUrl} onChange={(e) => setIconUrl(e.target.value)} className={inputClass} data-testid="push-icon-url" /></Field>
            <Field label="Image URL" hint="Optional"><input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className={inputClass} data-testid="push-image-url" /></Field>
          </div>
          <Field label="Destination URL" hint={`Optional · must be on ${installation.origin}`}>
            <input value={destinationUrl} onChange={(e) => setDestinationUrl(e.target.value)} placeholder={`${installation.origin}/...`} className={inputClass} data-testid="push-destination-url" />
          </Field>
          <fieldset>
            <legend className="text-sm font-medium text-app-text">Action buttons <span className="font-normal text-app-muted">(optional, up to 2)</span></legend>
            <div className="mt-1.5 space-y-2">
              {actions.map((a, i) => (
                <div key={i} className="flex gap-2">
                  <input value={a.title} onChange={(e) => setActions(actions.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} placeholder="Button label" className={inputClass} aria-label={`Action ${i + 1} label`} />
                  <input value={a.action} onChange={(e) => setActions(actions.map((x, j) => (j === i ? { ...x, action: e.target.value } : x)))} placeholder="Action id" className={inputClass} aria-label={`Action ${i + 1} id`} />
                </div>
              ))}
            </div>
          </fieldset>
          <Field label="Audience">
            <AudienceBuilder allEligible={allEligible} setAllEligible={setAllEligible} combinator={combinator} setCombinator={setCombinator} conditions={conditions} setConditions={setConditions} />
            <div className="mt-2">
              <AudienceEstimate installationId={installation.id} allEligible={allEligible} combinator={combinator} conditions={conditions} />
            </div>
          </Field>
          <Field label="Send" hint="Leave blank to send as soon as this is created">
            <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={inputClass} data-testid="push-scheduled-at" />
          </Field>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-app-muted">Preview</p>
          <NotificationPreview title={title} body={body} iconUrl={iconUrl} imageUrl={imageUrl} />
        </div>
      </div>

      {validation && <p role="alert" className="mt-3 text-sm text-red-600">{validation}</p>}
      <CampaignFormError error={create.error} />

      <div className="mt-4 flex flex-wrap gap-2">
        <Button kind="primary" onClick={submit} disabled={create.isPending} testId="push-submit">
          <span className="flex items-center gap-1.5"><Send className="h-3.5 w-3.5" aria-hidden="true" /> {create.isPending ? 'Sending…' : (scheduledAt ? 'Schedule' : 'Send now')}</span>
        </Button>
        <Button onClick={onCancel} disabled={create.isPending}>Cancel</Button>
      </div>

      <div className="mt-3 border-t border-app-border pt-3">
        <TestSendPanel installation={installation} buildTestInput={buildTestInput} />
      </div>
    </div>
  );
}

function SendBreakdown({ counts }: { counts: PushCampaign['sendCounts'] }): JSX.Element {
  const reduce = useReducedMotion();
  const total = totalSends(counts);
  const rows = (Object.keys(counts) as Array<keyof PushCampaign['sendCounts']>).filter((key) => counts[key] > 0);
  if (total === 0) return <p className="text-sm text-app-muted">No recipients were eligible when this was created.</p>;
  return (
    <div className="space-y-2">
      {rows.map((key) => {
        const pct = Math.round((counts[key] / total) * 100);
        return (
          <div key={key}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="capitalize text-app-text">{key}</span>
              <span className="text-app-muted">{counts[key]} · {pct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-app-muted/15">
              <motion.div initial={reduce ? { width: `${pct}%` } : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5, ease: 'easeOut' }} className="h-full rounded-full" style={{ background: SEND_COLOR[key] }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Pause/resume/cancel together — all three act on the same campaign row, so one invalidation covers them. */
function LifecycleControls({ installation, campaign }: { installation: WebsiteInstallation; campaign: PushCampaign }): JSX.Element | null {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const invalidate = () => qc.invalidateQueries({ queryKey: ['engage', 'website', 'push-campaigns'] });
  const pause = useMutation({ mutationFn: () => pausePushCampaign(installation.id, campaign.id), onSuccess: invalidate });
  const resume = useMutation({ mutationFn: () => resumePushCampaign(installation.id, campaign.id), onSuccess: invalidate });
  const cancel = useMutation({
    mutationFn: () => cancelPushCampaign(installation.id, campaign.id),
    onSuccess: async () => { setConfirming(false); await invalidate(); },
  });

  const cancelable = campaign.status === 'scheduled' || campaign.status === 'sending' || campaign.status === 'paused';
  if (!cancelable) return null;

  if (confirming) {
    return (
      <div role="group" aria-labelledby="push-cancel-title" className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
        <p id="push-cancel-title" className="text-sm font-medium text-app-text">Cancel this campaign?</p>
        <p className="text-sm text-app-text">Every send still queued will not go out. Anything already sent is unaffected.</p>
        <ErrorLine error={cancel.error} />
        <div className="flex flex-wrap gap-2">
          <Button kind="danger" onClick={() => cancel.mutate()} disabled={cancel.isPending} testId="push-cancel-confirm">
            {cancel.isPending ? 'Canceling…' : 'Yes, cancel it'}
          </Button>
          <Button onClick={() => setConfirming(false)} disabled={cancel.isPending}>Keep it</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {(campaign.status === 'scheduled' || campaign.status === 'sending') && (
        <Button onClick={() => pause.mutate()} disabled={pause.isPending} testId="push-pause">
          <span className="flex items-center gap-1.5"><Pause className="h-3.5 w-3.5" aria-hidden="true" /> {pause.isPending ? 'Pausing…' : 'Pause'}</span>
        </Button>
      )}
      {campaign.status === 'paused' && (
        <Button onClick={() => resume.mutate()} disabled={resume.isPending} testId="push-resume">
          <span className="flex items-center gap-1.5"><Play className="h-3.5 w-3.5" aria-hidden="true" /> {resume.isPending ? 'Resuming…' : 'Resume'}</span>
        </Button>
      )}
      {cancelable && (
        <Button kind="danger" onClick={() => setConfirming(true)} testId="push-cancel">Cancel campaign</Button>
      )}
      <ErrorLine error={pause.error ?? resume.error} />
    </div>
  );
}

/** Clicks, CTR (over sends the push service accepted — see websiteApi.ts's PushClickMetrics), and which
 * action button (if any) each click went through. Hidden entirely once nothing has been accepted yet. */
function ClickMetricsPanel({ clicks, accepted }: { clicks: PushCampaign['clicks']; accepted: number }): JSX.Element | null {
  if (accepted + clicks.totalClicks === 0) return null;
  const actionRows = Object.entries(clicks.byAction).sort(([, a], [, b]) => b - a);
  return (
    <div className="space-y-1.5" data-testid="push-click-metrics">
      <div className="flex items-center gap-3 text-sm">
        <span className="text-app-text">{clicks.totalClicks} click{clicks.totalClicks === 1 ? '' : 's'}</span>
        <span className="text-app-muted">
          {clicks.clickThroughRate == null ? 'CTR —' : `CTR ${Math.round(clicks.clickThroughRate * 1000) / 10}%`}
        </span>
      </div>
      {actionRows.length > 0 && (
        <ul className="space-y-0.5 text-xs text-app-muted">
          {actionRows.map(([action, n]) => <li key={action}>{action}: {n} click{n === 1 ? '' : 's'}</li>)}
        </ul>
      )}
    </div>
  );
}

function CampaignDetail({ installation, campaignId }: { installation: WebsiteInstallation; campaignId: string }): JSX.Element {
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-campaigns', installation.id, campaignId],
    queryFn: () => getPushCampaign(installation.id, campaignId),
    refetchInterval: (query) => (query.state.data && (query.state.data.status === 'scheduled' || query.state.data.status === 'sending') ? 4000 : false),
  });
  if (q.isPending) return <div className="h-24 animate-pulse rounded-md bg-app-muted/15" />;
  if (q.isError || !q.data) return <ErrorLine error={q.error ?? new Error('Not found')} />;
  const campaign = q.data;
  return (
    <div className="space-y-3 border-t border-app-border pt-3" data-testid="push-detail">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-app-muted">Notification</p>
          <NotificationPreview title={campaign.title} body={campaign.body ?? ''} iconUrl={campaign.iconUrl ?? ''} imageUrl={campaign.imageUrl ?? ''} />
          {campaign.destinationUrl && <p className="text-xs text-app-muted">Opens {campaign.destinationUrl}</p>}
        </div>
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-app-muted">Delivery</p>
          {campaign.heldReason && (
            <p role="status" className="mb-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-app-text" data-testid="push-held">
              <span className="font-medium">On hold.</span> {HELD_NOTE[campaign.heldReason]} Notifications more than 24 hours overdue when sending resumes are not sent.
            </p>
          )}
          <SendBreakdown counts={campaign.sendCounts} />
          {campaign.expiredSends > 0 && (
            <p className="mt-2 text-xs text-app-muted" data-testid="push-expired">
              {campaign.expiredSends} not sent: more than 24 hours overdue.
            </p>
          )}
          <div className="mt-3">
            <ClickMetricsPanel clicks={campaign.clicks} accepted={campaign.sendCounts.accepted} />
          </div>
        </div>
      </div>
      <LifecycleControls installation={installation} campaign={campaign} />
    </div>
  );
}

function CampaignRow({ installation, campaign, expanded, onToggle }: {
  installation: WebsiteInstallation; campaign: PushCampaign; expanded: boolean; onToggle: () => void;
}): JSX.Element {
  const total = totalSends(campaign.sendCounts);
  return (
    <div className="rounded-lg border border-app-border bg-app-card" data-testid={`push-campaign-${campaign.id}`}>
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex w-full items-center gap-3 p-3 text-left">
        <Bell className="h-4 w-4 shrink-0 text-app-muted" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-app-text">{campaign.name}</p>
          <p className="truncate text-xs text-app-muted">{campaign.title}</p>
        </div>
        <span className="hidden text-xs text-app-muted sm:inline">{total} recipient{total === 1 ? '' : 's'}</span>
        {campaign.heldReason && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700">On hold</span>}
        <StatusChip status={campaign.status} />
        <ChevronDown className={`h-4 w-4 shrink-0 text-app-muted transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden px-3 pb-3">
            <CampaignDetail installation={installation} campaignId={campaign.id} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The Push area for one installation: campaign list, a creation form, and reporting — the architecture
 * doc's 7e. Mounted the same way Analytics (6d) is: per-installation, inline, no slide-over panel. */
export function WebsitePush({ installation }: { installation: WebsiteInstallation }): JSX.Element {
  const [creating, setCreating] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-campaigns', installation.id],
    queryFn: () => listPushCampaigns(installation.id),
  });
  const qc = useQueryClient();

  function afterCreate(): void {
    setCreating(false);
    void qc.invalidateQueries({ queryKey: ['engage', 'website', 'push-campaigns', installation.id] });
  }

  return (
    <div className="space-y-4" data-testid="website-push">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-app-muted">Browser push notifications for this installation's subscribers.</p>
        {!creating && <Button kind="primary" onClick={() => setCreating(true)} testId="push-new">
          <span className="flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> New campaign</span>
        </Button>}
      </div>

      {creating && <NewCampaignForm installation={installation} onCreated={afterCreate} onCancel={() => setCreating(false)} />}

      {q.isPending && (
        <div className="space-y-2" aria-busy="true" aria-label="Loading campaigns" data-testid="push-loading">
          {Array.from({ length: 3 }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-app-muted/15" />)}
        </div>
      )}
      {q.isError && (
        <div className="space-y-2">
          <ErrorLine error={q.error} />
          <Button onClick={() => void q.refetch()} testId="push-retry">Try again</Button>
        </div>
      )}
      {!q.isPending && !q.isError && q.data!.length === 0 && !creating && (
        <Empty>No push campaigns yet. Create one to notify this installation's subscribers.</Empty>
      )}
      {!q.isPending && !q.isError && q.data!.length > 0 && (
        <div className="space-y-2">
          {q.data!.map((campaign) => (
            <CampaignRow
              key={campaign.id}
              installation={installation}
              campaign={campaign}
              expanded={expandedId === campaign.id}
              onToggle={() => setExpandedId(expandedId === campaign.id ? null : campaign.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
