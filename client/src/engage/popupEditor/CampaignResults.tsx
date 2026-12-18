import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  activatePopupCampaign, archivePopupCampaign, createPopupPreviewLink, getPopupCampaignStats, listPopupLeads,
  pausePopupCampaign, publishPopupDraft, schedulePopupCampaign, unschedulePopupCampaign,
  type PopupCampaign, type WebsiteInstallation,
} from '../websiteApi';
import { Button, Empty, ErrorLine, Field, formatTime, inputClass } from '../ui';

/**
 * Phase 8I — basic campaign results: impressions/clicks/leads/conversion-rate plus a simple list of
 * captured leads. Deliberately minimal for the MVP (a count and a list, not a full CRM view) — a
 * marketing-manager reviewing a campaign's results needs to see what it captured, not browse a leads
 * database. Lifetime totals, no date-range picker.
 *
 * Also folds in the campaign's publish/schedule/pause/archive lifecycle (steps the MVP journey calls
 * "publish" and "pause/edit/replace") — there was previously no UI for any of this at all, even going
 * live immediately; the server side (schedulePopupCampaign, the status-aware eligibility query, etc.) was
 * already built and tested, just never wired to a client control.
 */

function StatTile({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-lg border border-app-border bg-app-card p-3">
      <p className="text-xs text-app-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-app-text">{value}</p>
    </div>
  );
}

function fieldSummary(fields: Record<string, string | boolean>): string {
  const parts = Object.entries(fields)
    .filter(([key]) => !key.startsWith('consent_'))
    .map(([key, value]) => `${key}: ${typeof value === 'boolean' ? (value ? 'yes' : 'no') : value}`);
  return parts.length > 0 ? parts.join(' · ') : '(no fields collected)';
}

/** Always publishes the campaign's current draft first — there is always exactly one open draft row, so
 * this is safe even when nothing changed since the last publish — then activates immediately or schedules,
 * depending on whether a future start was given. Mirrors WebsitePush.tsx's own
 * empty-datetime-local-means-now convention for `push-scheduled-at`. */
function ScheduleForm({ installation, campaign, onDone }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; onDone: () => void;
}): JSX.Element {
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['engage', 'website', 'popup-campaigns', installation.id] });
  const isFuture = startsAt !== '' && new Date(startsAt).getTime() > Date.now();

  const goLive = useMutation({
    mutationFn: async () => {
      await publishPopupDraft(installation.id, campaign.id);
      if (isFuture) {
        return schedulePopupCampaign(installation.id, campaign.id, {
          scheduledAt: new Date(startsAt).toISOString(),
          endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
        });
      }
      return activatePopupCampaign(installation.id, campaign.id);
    },
    onSuccess: async () => { await invalidate(); onDone(); },
  });

  return (
    <div className="space-y-2 rounded-md border border-app-border p-3" data-testid="popup-schedule-form">
      <Field label="Starts" hint="Leave blank to go live immediately">
        <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={inputClass} data-testid="popup-schedule-starts" />
      </Field>
      <Field label="Ends" hint="Optional">
        <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={inputClass} data-testid="popup-schedule-ends" />
      </Field>
      <ErrorLine error={goLive.error} />
      <div className="flex gap-2">
        <Button kind="primary" onClick={() => goLive.mutate()} disabled={goLive.isPending} testId="popup-schedule-submit">
          {goLive.isPending ? 'Saving…' : isFuture ? 'Schedule' : 'Go live now'}
        </Button>
        <Button onClick={onDone} disabled={goLive.isPending} testId="popup-schedule-cancel">Cancel</Button>
      </div>
    </div>
  );
}

function CampaignLifecycle({ installation, campaign }: { installation: WebsiteInstallation; campaign: PopupCampaign }): JSX.Element {
  const qc = useQueryClient();
  const [scheduling, setScheduling] = useState(false);
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const invalidate = () => qc.invalidateQueries({ queryKey: ['engage', 'website', 'popup-campaigns', installation.id] });
  const activateNow = useMutation({ mutationFn: () => activatePopupCampaign(installation.id, campaign.id), onSuccess: invalidate });
  const pause = useMutation({ mutationFn: () => pausePopupCampaign(installation.id, campaign.id), onSuccess: invalidate });
  const cancelSchedule = useMutation({ mutationFn: () => unschedulePopupCampaign(installation.id, campaign.id), onSuccess: invalidate });
  const archive = useMutation({
    mutationFn: () => archivePopupCampaign(installation.id, campaign.id),
    onSuccess: async () => { setConfirmingArchive(false); await invalidate(); },
  });
  // Opens a blank tab synchronously, in the same click handler tick, so the browser's popup blocker sees a
  // direct user gesture rather than a tab opened after an awaited fetch resolves; the link URL is filled in
  // once the mutation returns.
  const preview = useMutation({
    mutationFn: async () => {
      const tab = window.open('', '_blank', 'noopener,noreferrer');
      try {
        const { url } = await createPopupPreviewLink(installation.id, campaign.id);
        if (tab) tab.location.href = url;
        return url;
      } catch (err) {
        tab?.close();
        throw err;
      }
    },
  });

  if (campaign.status === 'archived') {
    return <p className="text-sm text-app-muted" data-testid="popup-lifecycle">This campaign is archived.</p>;
  }

  return (
    <div className="space-y-2" data-testid="popup-lifecycle">
      {campaign.status === 'scheduled' && (
        <p className="text-sm text-app-text">
          Scheduled to start {formatTime(campaign.scheduledAt!)}{campaign.endsAt ? `, ends ${formatTime(campaign.endsAt)}` : ''}.
        </p>
      )}
      {campaign.status === 'active' && <p className="text-sm text-app-text">Live now.</p>}
      {campaign.status === 'paused' && <p className="text-sm text-app-text">Paused.</p>}

      <ErrorLine error={activateNow.error ?? pause.error ?? cancelSchedule.error ?? preview.error} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => preview.mutate()} disabled={preview.isPending} testId="popup-preview-on-site">
          {preview.isPending ? 'Opening…' : 'Preview on site'}
        </Button>
        {campaign.status === 'scheduled' && (
          <>
            <Button onClick={() => activateNow.mutate()} disabled={activateNow.isPending} testId="popup-activate-now">
              {activateNow.isPending ? 'Starting…' : 'Go live now'}
            </Button>
            <Button onClick={() => pause.mutate()} disabled={pause.isPending} testId="popup-pause">{pause.isPending ? 'Pausing…' : 'Pause'}</Button>
            <Button onClick={() => cancelSchedule.mutate()} disabled={cancelSchedule.isPending} testId="popup-unschedule">
              {cancelSchedule.isPending ? 'Canceling…' : 'Cancel schedule'}
            </Button>
          </>
        )}
        {campaign.status === 'active' && (
          <Button onClick={() => pause.mutate()} disabled={pause.isPending} testId="popup-pause">{pause.isPending ? 'Pausing…' : 'Pause'}</Button>
        )}
        {campaign.status === 'paused' && (
          <>
            <Button onClick={() => activateNow.mutate()} disabled={activateNow.isPending} testId="popup-resume">
              {activateNow.isPending ? 'Resuming…' : 'Resume now'}
            </Button>
            <Button onClick={() => setScheduling((s) => !s)} testId="popup-reschedule-toggle">{scheduling ? 'Cancel' : 'Reschedule…'}</Button>
          </>
        )}
        {campaign.status === 'draft' && (
          <Button kind="primary" onClick={() => setScheduling((s) => !s)} testId="popup-go-live-toggle">
            {scheduling ? 'Cancel' : 'Publish & go live…'}
          </Button>
        )}
        {!confirmingArchive && (
          <Button kind="danger" onClick={() => setConfirmingArchive(true)} testId="popup-archive-open">Archive</Button>
        )}
      </div>

      {scheduling && <ScheduleForm installation={installation} campaign={campaign} onDone={() => setScheduling(false)} />}

      {confirmingArchive && (
        <div role="group" aria-labelledby="popup-archive-title" className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3">
          <p id="popup-archive-title" className="text-sm font-medium text-app-text">Archive this campaign?</p>
          <p className="text-sm text-app-text">It will stop showing to visitors and cannot be un-archived.</p>
          <ErrorLine error={archive.error} />
          <div className="flex flex-wrap gap-2">
            <Button kind="danger" onClick={() => archive.mutate()} disabled={archive.isPending} testId="popup-archive-confirm">
              {archive.isPending ? 'Archiving…' : 'Yes, archive it'}
            </Button>
            <Button onClick={() => setConfirmingArchive(false)} disabled={archive.isPending}>Keep it</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function CampaignResults({ installation, campaign, onClose }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; onClose: () => void;
}): JSX.Element {
  const stats = useQuery({
    queryKey: ['engage', 'website', 'popup-campaigns', installation.id, campaign.id, 'stats'],
    queryFn: () => getPopupCampaignStats(installation.id, campaign.id),
  });
  const leads = useQuery({
    queryKey: ['engage', 'website', 'popup-campaigns', installation.id, campaign.id, 'leads'],
    queryFn: () => listPopupLeads(installation.id, campaign.id),
  });

  return (
    <div className="space-y-4 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-results">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-app-text">Results — {campaign.name}</p>
        <Button onClick={onClose} testId="popup-results-close">Close</Button>
      </div>

      <CampaignLifecycle installation={installation} campaign={campaign} />

      {stats.isPending && <div className="h-16 animate-pulse rounded-lg bg-app-muted/15" aria-busy="true" data-testid="popup-results-stats-loading" />}
      {stats.isError && <ErrorLine error={stats.error} />}
      {stats.data && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="popup-results-stats">
          <StatTile label="Impressions" value={stats.data.impressions.toLocaleString()} />
          <StatTile label="Clicks" value={stats.data.clicks.toLocaleString()} />
          <StatTile label="Leads" value={stats.data.leads.toLocaleString()} />
          <StatTile label="Conversion rate" value={`${(stats.data.conversionRate * 100).toFixed(1)}%`} />
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-medium text-app-muted">Captured leads</p>
        {leads.isPending && (
          <div className="space-y-2" aria-busy="true" data-testid="popup-results-leads-loading">
            {Array.from({ length: 2 }, (_, i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-app-muted/15" />)}
          </div>
        )}
        {leads.isError && <ErrorLine error={leads.error} />}
        {leads.data && leads.data.length === 0 && <Empty>No leads captured yet.</Empty>}
        {leads.data && leads.data.length > 0 && (
          <div className="max-h-80 space-y-1 overflow-y-auto" data-testid="popup-results-leads">
            {leads.data.map((lead) => (
              <div key={lead.id} className="flex items-center justify-between gap-3 rounded border border-app-border px-2 py-1.5 text-xs" data-testid={`popup-lead-${lead.id}`}>
                <span className="min-w-0 truncate text-app-text">{fieldSummary(lead.fields)}</span>
                <span className="shrink-0 text-app-muted">{formatTime(lead.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
