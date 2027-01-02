import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell, ChevronDown, Pause, Play, Plus } from 'lucide-react';
import {
  cancelPushCampaign, getPushCampaign, listPushCampaigns, pausePushCampaign, resumePushCampaign,
  type PushCampaign, type PushCampaignStatus, type WebsiteInstallation,
} from './websiteApi';
import { people, PushComposer, type SentPush } from './PushComposer';
import { HELD_NOTE } from './pushHeld';
import { PushLimits } from './PushLimits';
import { PushOptIn } from './PushOptIn';
import { formFromDraft, type PushForm } from './pushForm';
import { PushPreview } from './PushPreview';
import { TestOutcome, TextSwitch } from './PushTest';
import { PushVisibilityHelp } from './pushVisibility';
import { PushCart } from './PushCart';
import { PushWelcome } from './PushWelcome';
import { Button, Empty, ErrorLine } from './ui';

/** Phase 7e: the campaign list and reporting view for one installation's push notifications (writing one: PushComposer.tsx). Reuses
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
function StatusChip({ campaign: { status, test, sendCounts } }: { campaign: PushCampaign }): JSX.Element {
  // The test went out, and the rest waits for its result.
  const testing = status === 'scheduled' && (test?.rest.waiting ?? 0) > 0 && sendCounts.accepted + sendCounts.clicked > 0;
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{testing ? 'Test running' : STATUS_LABEL[status]}</span>;
}

function totalSends(counts: PushCampaign['sendCounts']): number {
  return counts.queued + counts.sending + counts.accepted + counts.failed + counts.clicked;
}

/** One line per step a notification takes. "Sent" is all that the push service confirms; the rest is what browsers report
 * back (ADR-040), as a share of what was sent. None of it says that a person saw the notification, and the text says so. */
function Delivery({ campaign: { sendCounts: counts, receipts, limitedSends = 0, test } }: { campaign: PushCampaign }): JSX.Element {
  const reduce = useReducedMotion();
  const [help, setHelp] = useState(false);
  const total = totalSends(counts);
  if (total === 0) return <p className="text-sm text-app-muted">No recipients were eligible when this was created.</p>;
  const sent = counts.accepted + counts.clicked;
  const forResult = test?.rest.waiting ?? 0;
  const waiting = counts.queued + counts.sending - forResult;
  const rows = [
    ...(forResult > 0 ? [{ label: 'Waiting for the test result', n: forResult, of: total, color: '#c4b5fd' }] : []),
    ...(waiting > 0 ? [{ label: 'Waiting', n: waiting, of: total, color: '#94a3b8' }] : []),
    ...(limitedSends > 0 ? [{ label: 'Left out by the weekly limit', n: limitedSends, of: total, color: '#f59e0b' }] : []),
    ...(counts.failed > limitedSends ? [{ label: 'Not sent', n: counts.failed - limitedSends, of: total, color: '#f43f5e' }] : []),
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
function ActionClicks({ campaign: { clicks, actions } }: { campaign: PushCampaign }): JSX.Element | null {
  const rows = Object.entries(clicks.byAction).sort(([, a], [, b]) => b - a);
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-0.5 text-xs text-app-muted" data-testid="push-click-metrics">
      {rows.map(([action, n]) => <li key={action}>Button &ldquo;{actions.find((a) => a.action === action)?.title ?? action}&rdquo;: {n} click{n === 1 ? '' : 's'}</li>)}
    </ul>
  );
}

function CampaignDetail({ installation, campaignId }: { installation: WebsiteInstallation; campaignId: string }): JSX.Element {
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-campaigns', installation.id, campaignId],
    queryFn: () => getPushCampaign(installation.id, campaignId),
    refetchInterval: (query) => (query.state.data && (query.state.data.status === 'scheduled' || query.state.data.status === 'sending') ? 4000 : 15_000),
  });
  const [shown, setShown] = useState<'a' | 'b'>('a');
  if (q.isPending) return <div className="h-24 animate-pulse rounded-md bg-app-muted/15" />;
  if (q.isError || !q.data) return <ErrorLine error={q.error ?? new Error('Not found')} />;
  const campaign = q.data;
  const text = campaign.test && shown === 'b' ? campaign.test : campaign;
  return (
    <div className="space-y-3 border-t border-app-border pt-3" data-testid="push-detail">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-app-muted">Notification</p>
            {campaign.test && <TextSwitch shown={shown} onShow={setShown} />}
          </div>
          <PushPreview
            look={{ title: text.title, body: text.body ?? '', iconUrl: campaign.iconUrl ?? '', imageUrl: campaign.imageUrl ?? '', buttons: campaign.actions.map((a) => a.title) }}
            site={new URL(installation.origin).host}
          />
          {campaign.destinationUrl && <p className="text-xs text-app-muted">Opens {campaign.destinationUrl}</p>}
        </div>
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-app-muted">Delivery</p>
          {campaign.heldReason && (
            <p role="status" className="mb-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-app-text" data-testid="push-held">
              <span className="font-medium">On hold.</span> {HELD_NOTE[campaign.heldReason]} Notifications more than 24 hours overdue when sending resumes are not sent.
            </p>
          )}
          <Delivery campaign={campaign} />
          {campaign.quietSends > 0 && (
            <p className="mt-2 text-xs text-app-text" data-testid="push-quiet-sends">
              {people(campaign.quietSends)} in quiet hours: {campaign.quietSends === 1 ? 'this one gets' : 'they get'} it when those end.
            </p>
          )}
          {campaign.expiredSends > 0 && (
            <p className="mt-2 text-xs text-app-muted" data-testid="push-expired">
              {campaign.expiredSends} not sent: more than 24 hours overdue.
            </p>
          )}
          <div className="mt-3">
            <ActionClicks campaign={campaign} />
          </div>
          <TestOutcome campaign={campaign} />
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
  const draft = campaign.status === 'draft';
  return (
    <div className="rounded-lg border border-app-border bg-app-card" data-testid={`push-campaign-${campaign.id}`}>
      <button type="button" onClick={onToggle} {...(draft ? {} : { 'aria-expanded': expanded })} className="flex w-full items-center gap-3 p-3 text-left">
        <Bell className="h-4 w-4 shrink-0 text-app-muted" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-app-text">{campaign.name}</p>
          <p className="truncate text-xs text-app-muted">{campaign.title}</p>
        </div>
        {!draft && <span className="hidden text-xs text-app-muted sm:inline">{campaign.status === 'scheduled' && campaign.scheduledAt && Date.parse(campaign.scheduledAt) > Date.now() && `Goes out ${new Date(campaign.scheduledAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}${campaign.visitorTime ? ', on each visitor’s clock' : ''} · `}{total} recipient{total === 1 ? '' : 's'}</span>}
        {campaign.heldReason && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700">On hold</span>}
        {!campaign.heldReason && campaign.quietSends > 0 && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700">Quiet hours</span>}
        {campaign.test && <span className="rounded bg-violet-500/15 px-2 py-0.5 text-xs font-medium text-violet-700">Two texts</span>}
        <StatusChip campaign={campaign} />
        <ChevronDown className={`h-4 w-4 shrink-0 text-app-muted transition-transform ${draft ? '-rotate-90' : expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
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

type Writing = { draftId?: string; start?: PushForm };

/** Opened from the list of everything (LW-11): a new one, one that is there, a new one that starts like one that is there, or one of the ready ones. */
export interface PushStart { id?: string; again?: boolean; ready?: 'welcome' | 'cart' }

/** The Push area for one installation: the composer, or the list of campaigns with their figures. */
export function WebsitePush({ installation, onDirtyChange, start, onDone }: {
  installation: WebsiteInstallation; onDirtyChange?: (dirty: boolean) => void; start?: PushStart; onDone?: () => void;
}): JSX.Element {
  const [writing, setWriting] = useState<Writing | null>(start && !start.id && !start.ready ? {} : null);
  const [note, setNote] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['engage', 'website', 'push-campaigns', installation.id],
    queryFn: () => listPushCampaigns(installation.id),
  });

  function open(campaign: PushCampaign, again = false): void {
    setNote(null);
    if (campaign.status !== 'draft' && !again) { setExpandedId(expandedId === campaign.id ? null : campaign.id); return; }
    const form = formFromDraft(campaign, installation.origin);
    if (!form) setNote(`${again ? 'This notification' : 'This draft'} has an audience that this screen cannot show, so it can only be changed where it was made.`);
    else if (again) setWriting({ start: { ...form, later: false, at: '', visitorTime: false } });
    else setWriting({ draftId: campaign.id, start: form });
  }
  const asked = useQuery({
    queryKey: ['engage', 'website', 'push-campaigns', installation.id, start?.id], queryFn: () => getPushCampaign(installation.id, start!.id!),
    enabled: start?.id !== undefined, refetchOnMount: 'always', refetchOnWindowFocus: false,
  });
  /** Once: from then on the page is the person's. */
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !asked.data || asked.isFetching) return;
    opened.current = true;
    open(asked.data, start?.again);
  }, [asked.data, asked.isFetching]); // eslint-disable-line react-hooks/exhaustive-deps
  function sent({ recipients, quiet, at, visitorTime, testFirst }: SentPush): void {
    setWriting(null);
    const rest = testFirst ? ' The test goes first, and the others get it after the result.' : '';
    const wait = quiet === 0 ? '' : quiet >= recipients ? ' It arrives when their quiet hours end.' : ` For ${quiet.toLocaleString('en')} of them it arrives when their quiet hours end.`;
    setNote(recipients === 0 ? 'Nobody got it: no subscriber fits the audience any more.'
      : at ? `Scheduled for ${new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}${visitorTime ? ' on each visitor’s own clock' : ''}, to ${people(recipients)}.${wait}${rest}`
      : `On its way to ${people(recipients)}.${wait}${rest}`);
  }

  if (writing) {
    return (
      <div data-testid="website-push">
        <PushComposer installation={installation} {...writing} onClose={onDone ?? (() => setWriting(null))} onSent={sent} onDirtyChange={onDirtyChange} />
      </div>
    );
  }
  if (start?.id && asked.isPending) return <p className="text-sm text-app-muted" aria-busy="true" data-testid="push-opening">Loading…</p>;
  return (
    <div className="space-y-4" data-testid="website-push">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-app-muted">Browser push notifications for this installation's subscribers.</p>
        <Button kind="primary" onClick={() => { setNote(null); setWriting({}); }} testId="push-new">
          <span className="flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> New notification</span>
        </Button>
      </div>
      {note && <p role="status" className="rounded-md border border-app-border bg-app-card p-3 text-sm text-app-text" data-testid="push-note">{note}</p>}

      <PushOptIn installation={installation} />
      <PushWelcome installation={installation} start={start?.ready === 'welcome'} />
      <PushCart installation={installation} start={start?.ready === 'cart'} />
      <PushLimits installation={installation} />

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
      {!q.isPending && !q.isError && q.data!.length === 0 && (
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
              onToggle={() => open(campaign)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
