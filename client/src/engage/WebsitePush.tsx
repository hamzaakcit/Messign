import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell, ChevronDown, Pause, Play, Plus, Send } from 'lucide-react';
import {
  cancelPushCampaign, createPushCampaign, getBrandLook, estimatePushAudience, getPushCampaign, listPushCampaigns, listPushTestSendCandidates,
  pausePushCampaign, resumePushCampaign, sendTestPushNotification,
  type CreatePushCampaignInput, type PushAction, type PushCampaign, type PushCampaignStatus,
  type SendTestPushInput, type WebsiteInstallation,
} from './websiteApi';
import { AudienceBuilder, audienceRuleFrom, conditionIssue, type Condition } from './audienceBuilder';
import { brandLookKey } from './WebsiteLook';
import { PushVisibilityHelp, TestFollowUp } from './pushVisibility';
import { Button, Empty, ErrorLine, Field, inputClass } from './ui';

/** Phase 7e: the campaign builder and reporting view for one installation's push notifications. Reuses
 * Phase 6d's visual language (framer-motion entrance/bar animations) for a feature that otherwise has no
 * chart of its own — a campaign's send counts are a snapshot, not a time series. */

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
      {send.data && send.data.status === 'failed' && (
        <p role="status" className="text-sm text-red-600" data-testid="push-test-result">Not delivered ({send.data.code ?? 'error'}).</p>
      )}
      {send.data && send.data.status === 'accepted' && (
        <TestFollowUp key={send.submittedAt} installation={installation} testId={send.data.testId} />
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
  // Until someone types here, the website's own icon.
  const [typedIcon, setIconUrl] = useState<string | null>(null);
  const brand = useQuery({ queryKey: brandLookKey(installation.id), queryFn: () => getBrandLook(installation.id) });
  const iconUrl = typedIcon ?? brand.data?.iconUrl ?? '';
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

/** One line per step a notification takes. "Sent" is all that the push service confirms; the rest is what browsers report
 * back (ADR-040), as a share of what was sent. None of it says that a person saw the notification, and the text says so. */
function Delivery({ counts, receipts }: { counts: PushCampaign['sendCounts']; receipts: PushCampaign['receipts'] }): JSX.Element {
  const reduce = useReducedMotion();
  const [help, setHelp] = useState(false);
  const total = totalSends(counts);
  if (total === 0) return <p className="text-sm text-app-muted">No recipients were eligible when this was created.</p>;
  const sent = counts.accepted + counts.clicked;
  const waiting = counts.queued + counts.sending;
  const rows = [
    ...(waiting > 0 ? [{ label: 'Waiting', n: waiting, of: total, color: '#94a3b8' }] : []),
    ...(counts.failed > 0 ? [{ label: 'Not sent', n: counts.failed, of: total, color: '#f43f5e' }] : []),
    ...(sent > 0 ? [
      { label: 'Sent', n: sent, of: total, color: '#3b82f6' },
      { label: 'Reached the browser', n: receipts.received, of: sent, color: '#10b981' },
      { label: 'Clicked', n: counts.clicked, of: sent, color: '#8b5cf6' },
      { label: 'Closed without a click', n: receipts.closed, of: sent, color: '#94a3b8' },
    ] : []),
  ];
  return (
    <div className="space-y-2">
      {rows.map((row) => {
        const pct = Math.round((row.n / row.of) * 100);
        return (
          <div key={row.label}>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-app-text">{row.label}</span>
              <span className="text-app-muted">{row.n} · {pct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-app-muted/15">
              <motion.div initial={reduce ? { width: `${pct}%` } : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5, ease: 'easeOut' }} className="h-full rounded-full" style={{ background: row.color }} />
            </div>
          </div>
        );
      })}
      {sent > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-xs text-app-muted" data-testid="push-delivery-note">
            {receipts.received === 0
              ? 'No browser has confirmed it yet: it may be closed or offline, or the site may still have an older notification file, which does not report back.'
              : 'A device can still hide a notification that reached its browser.'}
          </p>
          <button type="button" onClick={() => setHelp(!help)} aria-expanded={help} className="text-xs font-medium text-app-text underline" data-testid="push-help-toggle">
            Not seeing it?
          </button>
          {help && <PushVisibilityHelp />}
        </div>
      )}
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

/** Which of the notification's own buttons the clicks went through. */
function ActionClicks({ clicks }: { clicks: PushCampaign['clicks'] }): JSX.Element | null {
  const rows = Object.entries(clicks.byAction).sort(([, a], [, b]) => b - a);
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-0.5 text-xs text-app-muted" data-testid="push-click-metrics">
      {rows.map(([action, n]) => <li key={action}>Button &ldquo;{action}&rdquo;: {n} click{n === 1 ? '' : 's'}</li>)}
    </ul>
  );
}

function CampaignDetail({ installation, campaignId }: { installation: WebsiteInstallation; campaignId: string }): JSX.Element {
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-campaigns', installation.id, campaignId],
    queryFn: () => getPushCampaign(installation.id, campaignId),
    refetchInterval: (query) => (query.state.data && (query.state.data.status === 'scheduled' || query.state.data.status === 'sending') ? 4000 : 15_000),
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
          <Delivery counts={campaign.sendCounts} receipts={campaign.receipts} />
          {campaign.expiredSends > 0 && (
            <p className="mt-2 text-xs text-app-muted" data-testid="push-expired">
              {campaign.expiredSends} not sent: more than 24 hours overdue.
            </p>
          )}
          <div className="mt-3">
            <ActionClicks clicks={campaign.clicks} />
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
