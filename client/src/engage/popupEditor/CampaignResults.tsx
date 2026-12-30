import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  activatePopupCampaign, archivePopupCampaign, createPopupPreviewLink, createPopupVariant, getPopupCampaignStats,
  getPopupCampaignTimeseries, listPopupLeads,
  pausePopupCampaign, pausePopupVariant, publishPopupDraft, resumePopupVariant, schedulePopupCampaign, selectPopupVariantWinner,
  unschedulePopupCampaign, updatePopupVariant,
  type EmailPermission, type PopupCampaign, type PopupVariant, type PopupVariantStats, type WebsiteInstallation,
} from '../websiteApi';
import { DesignAdvice, LiveProblems } from './DesignAdvice';
import { PUBLISHED_TEXT, hasChanges, shownWhen, waitingText, waitingToPublish } from './liveChanges';
import { PopupDisplaySettings } from './PopupDisplaySettings';
import { SignupCodeCard } from './SignupCodeCard';
import { Button, Empty, ErrorLine, Field, formatTime, inputClass } from '../ui';

/**
 * Phase 8I — basic campaign results: impressions/clicks/leads/conversion-rate plus a simple list of
 * captured leads. Deliberately minimal for the MVP (a count and a list, not a full CRM view) — a
 * marketing-manager reviewing a campaign's results needs to see what it captured, not browse a leads
 * database. The headline stat tiles are lifetime totals; the daily trend (Phase 8J) is a lazy-loaded,
 * collapsed-by-default table rather than a chart, for the same "basic MVP" reason.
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

/** No rate without an impression to divide by. */
export function conversionText(stats: { impressions: number; conversionRate: number }): string {
  return stats.impressions > 0 ? `${(stats.conversionRate * 100).toFixed(1)}%` : '—';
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
      <DesignAdvice document={campaign.draft.designDocument} format={campaign.draft.format} />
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

/** Saved changes visitors do not get yet, at the top of Results, where the state of the campaign is (PX-19, A5). */
function WaitingChanges({ installation, campaign }: { installation: WebsiteInstallation; campaign: PopupCampaign }): JSX.Element | null {
  const qc = useQueryClient();
  const publish = useMutation({
    mutationFn: (variantId: string) => publishPopupDraft(installation.id, campaign.id, variantId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['engage', 'website', 'popup-campaigns', installation.id] }),
  });
  const shown = shownWhen(campaign);
  const waiting = waitingToPublish(campaign);
  if (shown === null) return null;
  return (
    <>
      <p role="status" className="text-sm text-app-text" data-testid="popup-published">{publish.isSuccess && waiting.length === 0 && PUBLISHED_TEXT[shown]}</p>
      {waiting.map((v) => (
        <div key={v.id} className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3" data-testid={`popup-waiting-changes-${v.id}`}>
          <p className="text-sm text-app-text">{waitingText(shown, v.current!.publishedAt, campaign.variants.length > 1 ? v.name : undefined)}</p>
          <DesignAdvice document={v.draft.designDocument} format={v.draft.format} />
          <Button kind="primary" onClick={() => publish.mutate(v.id)} disabled={publish.isPending} testId={`popup-publish-changes-${v.id}`}>
            {publish.isPending && publish.variables === v.id ? 'Publishing…' : 'Publish changes'}
          </Button>
        </div>
      ))}
      <ErrorLine error={publish.error} />
    </>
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
  // once the mutation returns. Not with 'noopener': the browser then returns null, and the tab stays blank for ever.
  // The link back to this page is cut by hand instead.
  const preview = useMutation({
    mutationFn: async () => {
      const tab = window.open('', '_blank');
      if (!tab) throw new Error('Your browser blocked the new tab. Allow pop-ups for this page, then try again.');
      try {
        tab.opener = null;
        const { url } = await createPopupPreviewLink(installation.id, campaign.id);
        tab.location.href = url;
        return url;
      } catch (err) {
        tab.close();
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
      {campaign.status === 'active' && campaign.variants.filter((v) => v.status === 'running' && v.current).map((v) => (
        <LiveProblems key={v.id} document={v.current!.designDocument} format={v.current!.format} variant={campaign.variants.length > 1 ? v.name : undefined} />
      ))}
      {campaign.status === 'paused' && <p className="text-sm text-app-text">Paused.</p>}
      <WaitingChanges installation={installation} campaign={campaign} />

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

const VARIANT_STATUS_LABEL: Record<PopupVariant['status'], string> = { running: 'Running', paused: 'Paused', completed: 'Completed' };
const VARIANT_STATUS_STYLE: Record<PopupVariant['status'], string> = {
  running: 'bg-emerald-500/15 text-emerald-700',
  paused: 'bg-amber-500/15 text-amber-700',
  completed: 'bg-app-muted/15 text-app-muted',
};

/** One row of the A/B experiment (Phase 8J): this variant's own design-edit entry point, traffic-weight
 * editor, pause/resume, "declare winner", and its own slice of the campaign's stats, if any have come in
 * yet (a brand-new variant has none). */
function VariantRow({ installation, campaign, variant, stats, better, onEditDesign }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; variant: PopupVariant; stats: PopupVariantStats | undefined;
  /** Whether the figures show that this one is better than the others. Undefined: not known. */
  better: boolean | undefined;
  onEditDesign: () => void;
}): JSX.Element {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['engage', 'website', 'popup-campaigns', installation.id] });
  const [weight, setWeight] = useState(String(variant.trafficWeight));
  const [confirmingWinner, setConfirmingWinner] = useState(false);

  const saveWeight = useMutation({
    mutationFn: () => updatePopupVariant(installation.id, campaign.id, variant.id, { trafficWeight: Number(weight) }),
    onSuccess: invalidate,
  });
  const pause = useMutation({ mutationFn: () => pausePopupVariant(installation.id, campaign.id, variant.id), onSuccess: invalidate });
  const resume = useMutation({ mutationFn: () => resumePopupVariant(installation.id, campaign.id, variant.id), onSuccess: invalidate });
  const publish = useMutation({ mutationFn: () => publishPopupDraft(installation.id, campaign.id, variant.id), onSuccess: invalidate });
  const selectWinner = useMutation({
    mutationFn: () => selectPopupVariantWinner(installation.id, campaign.id, variant.id),
    onSuccess: async () => { setConfirmingWinner(false); await invalidate(); },
  });

  const weightChanged = weight !== String(variant.trafficWeight);
  // What visitors get has its own notice at the top (WaitingChanges). This one is for a variant nobody gets at the moment.
  const canPublish = variant.current === null || (hasChanges(variant) && !waitingToPublish(campaign).includes(variant));

  return (
    <div className="space-y-2 rounded-md border border-app-border p-3" data-testid={`popup-variant-${variant.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-app-text">{variant.name}</p>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${VARIANT_STATUS_STYLE[variant.status]}`}>{VARIANT_STATUS_LABEL[variant.status]}</span>
          {variant.isWinner && <span className="rounded bg-primary-500/15 px-2 py-0.5 text-xs font-medium text-primary-600">Winner</span>}
        </div>
        <Button onClick={onEditDesign} testId={`popup-variant-edit-${variant.id}`}>Edit design</Button>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid={`popup-variant-stats-${variant.id}`}>
          <StatTile label="Impressions" value={stats.impressions.toLocaleString()} />
          <StatTile label="Unique" value={stats.uniqueImpressions.toLocaleString()} />
          <StatTile label="Clicks" value={stats.clicks.toLocaleString()} />
          <StatTile label="Leads" value={stats.leads.toLocaleString()} />
          <StatTile label="Conversion rate" value={conversionText(stats)} />
        </div>
      )}

      <ErrorLine error={saveWeight.error ?? pause.error ?? resume.error ?? publish.error ?? selectWinner.error} />

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Traffic weight" hint="Relative share among running variants">
          <input
            type="number" min={0} step={1} value={weight} onChange={(e) => setWeight(e.target.value)}
            className={`${inputClass} w-24`} data-testid={`popup-variant-weight-${variant.id}`}
          />
        </Field>
        <Button onClick={() => saveWeight.mutate()} disabled={!weightChanged || saveWeight.isPending} testId={`popup-variant-weight-save-${variant.id}`}>
          {saveWeight.isPending ? 'Saving…' : 'Save weight'}
        </Button>
        {canPublish && (
          <Button onClick={() => publish.mutate()} disabled={publish.isPending} testId={`popup-variant-publish-${variant.id}`}>
            {publish.isPending ? 'Publishing…' : variant.current === null ? 'Publish' : 'Publish changes'}
          </Button>
        )}
        {variant.status === 'running' && !variant.isWinner && (
          <Button onClick={() => pause.mutate()} disabled={pause.isPending} testId={`popup-variant-pause-${variant.id}`}>
            {pause.isPending ? 'Pausing…' : 'Pause'}
          </Button>
        )}
        {variant.status === 'paused' && (
          <Button onClick={() => resume.mutate()} disabled={resume.isPending} testId={`popup-variant-resume-${variant.id}`}>
            {resume.isPending ? 'Resuming…' : 'Resume'}
          </Button>
        )}
        {!variant.isWinner && variant.status !== 'completed' && campaign.variants.length > 1 && !confirmingWinner && (
          <Button kind="primary" onClick={() => setConfirmingWinner(true)} testId={`popup-variant-select-winner-open-${variant.id}`}>
            Declare winner
          </Button>
        )}
      </div>
      {canPublish && campaign.variants.length > 1 && <DesignAdvice document={variant.draft.designDocument} format={variant.draft.format} />}

      {confirmingWinner && (
        <div role="group" aria-labelledby={`winner-title-${variant.id}`} className="space-y-2 rounded-md border border-primary-500/40 bg-primary-500/5 p-3">
          <p id={`winner-title-${variant.id}`} className="text-sm font-medium text-app-text">Make "{variant.name}" the sole winner?</p>
          <p className="text-sm text-app-text">It will receive all traffic going forward; every other variant stops serving (its own stats stay on record).</p>
          {better === false && <p className="text-sm text-app-text" data-testid={`popup-variant-not-clear-${variant.id}`}>The figures do not show that this one is better. You can still choose it.</p>}
          <div className="flex flex-wrap gap-2">
            <Button kind="primary" onClick={() => selectWinner.mutate()} disabled={selectWinner.isPending} testId={`popup-variant-select-winner-confirm-${variant.id}`}>
              {selectWinner.isPending ? 'Confirming…' : 'Yes, declare winner'}
            </Button>
            <Button onClick={() => setConfirmingWinner(false)} disabled={selectWinner.isPending}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Phase 8J — a compact, lazy-loaded daily trend for the campaign's last 30 days. Collapsed by default:
 * most reviews of a campaign care about the lifetime totals above, not a day-by-day table, so this only
 * fetches once the reader asks to see it. */
function TimeseriesPanel({ installation, campaign }: { installation: WebsiteInstallation; campaign: PopupCampaign }): JSX.Element {
  const [open, setOpen] = useState(false);
  const series = useQuery({
    queryKey: ['engage', 'website', 'popup-campaigns', installation.id, campaign.id, 'stats', 'timeseries'],
    queryFn: () => getPopupCampaignTimeseries(installation.id, campaign.id),
    enabled: open,
  });

  return (
    <div className="space-y-2">
      <Button onClick={() => setOpen((o) => !o)} testId="popup-results-timeseries-toggle">
        {open ? 'Hide daily trend' : 'Show daily trend (last 30 days)'}
      </Button>
      {open && (
        <>
          {series.isPending && <div className="h-24 animate-pulse rounded-lg bg-app-muted/15" aria-busy="true" data-testid="popup-results-timeseries-loading" />}
          {series.isError && <ErrorLine error={series.error} />}
          {series.data && (
            <div className="max-h-64 overflow-y-auto rounded-md border border-app-border" data-testid="popup-results-timeseries">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-app-card">
                  <tr className="text-left text-app-muted">
                    <th className="px-2 py-1 font-medium">Day</th>
                    <th className="px-2 py-1 font-medium">Impressions</th>
                    <th className="px-2 py-1 font-medium">Unique</th>
                    <th className="px-2 py-1 font-medium">Clicks</th>
                    <th className="px-2 py-1 font-medium">Leads</th>
                  </tr>
                </thead>
                <tbody>
                  {series.data.map((day) => (
                    <tr key={day.date} className="border-t border-app-border text-app-text" data-testid={`popup-results-timeseries-day-${day.date}`}>
                      <td className="px-2 py-1">{day.date}</td>
                      <td className="px-2 py-1">{day.impressions.toLocaleString()}</td>
                      <td className="px-2 py-1">{day.uniqueImpressions.toLocaleString()}</td>
                      <td className="px-2 py-1">{day.clicks.toLocaleString()}</td>
                      <td className="px-2 py-1">{day.leads.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function AddVariantForm({ installation, campaign, onDone }: { installation: WebsiteInstallation; campaign: PopupCampaign; onDone: () => void }): JSX.Element {
  const [name, setName] = useState('');
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: () => createPopupVariant(installation.id, campaign.id, { name: name.trim() }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['engage', 'website', 'popup-campaigns', installation.id] }); onDone(); },
  });
  return (
    <div className="space-y-2 rounded-md border border-app-border p-3" data-testid="popup-variant-new-form">
      <Field label="Variant name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Challenger" data-testid="popup-variant-new-name" />
      </Field>
      <ErrorLine error={create.error} />
      <div className="flex gap-2">
        <Button kind="primary" onClick={() => create.mutate()} disabled={!name.trim() || create.isPending} testId="popup-variant-new-create">
          {create.isPending ? 'Creating…' : 'Create variant'}
        </Button>
        <Button onClick={onDone} disabled={create.isPending}>Cancel</Button>
      </div>
    </div>
  );
}

/** Phase 8J — the A/B experiment's arms: one row per variant (design, traffic weight, status, its own
 * stats slice), plus a way to add a new one. Always rendered, even for a single-variant (Control-only)
 * campaign, so "add a variant" is always one click away. */
function VariantsPanel({ installation, campaign, variantStats, clearWinner, onEditVariant }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; variantStats: PopupVariantStats[] | undefined; clearWinner: string | null | undefined;
  onEditVariant: (variantId?: string) => void;
}): JSX.Element {
  const [adding, setAdding] = useState(false);
  const sorted = [...campaign.variants].sort((a, b) => a.position - b.position);
  const judged = clearWinner !== undefined && sorted.length > 1;
  const best = sorted.find((v) => v.id === clearWinner);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-app-muted">A/B test variants</p>
        {!adding && <Button onClick={() => setAdding(true)} testId="popup-variant-new-open">Add variant</Button>}
      </div>
      {adding && <AddVariantForm installation={installation} campaign={campaign} onDone={() => setAdding(false)} />}
      {judged && !sorted.some((v) => v.isWinner) && (
        <p className="text-sm text-app-text" data-testid="popup-variant-verdict">
          {best ? `"${best.name}" is clearly better so far: a difference like this hardly ever comes from chance.`
            : 'Not enough data yet to say which variant is better. The differences you see can be chance.'}
        </p>
      )}
      <div className="space-y-2">
        {sorted.map((variant) => (
          <VariantRow
            key={variant.id} installation={installation} campaign={campaign} variant={variant}
            stats={variantStats?.find((v) => v.variantId === variant.id)}
            better={judged ? clearWinner === variant.id : undefined}
            onEditDesign={() => onEditVariant(variant.position === 0 ? undefined : variant.id)}
          />
        ))}
      </div>
    </div>
  );
}

/** Whether this sign-up can be emailed, or plainly why not. */
const PERMISSION_TEXT: Record<EmailPermission, string> = {
  given: 'Can be emailed: ticked the box',
  already_given: 'Can be emailed: had agreed before',
  not_ticked: 'No emails: left the box empty',
  no_address: "No emails: not this customer's own address",
  unsubscribed: 'No emails: this address unsubscribed or cannot be reached',
};

export function CampaignResults({ installation, campaign, onClose, onEditVariant }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; onClose: () => void; onEditVariant: (variantId?: string) => void;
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
      <PopupDisplaySettings installation={installation} campaign={campaign} />
      <SignupCodeCard installation={installation} campaign={campaign} />

      {stats.isPending && <div className="h-16 animate-pulse rounded-lg bg-app-muted/15" aria-busy="true" data-testid="popup-results-stats-loading" />}
      {stats.isError && <ErrorLine error={stats.error} />}
      {stats.data && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="popup-results-stats">
            <StatTile label="Impressions" value={stats.data.impressions.toLocaleString()} />
            <StatTile label="Unique impressions" value={stats.data.uniqueImpressions.toLocaleString()} />
            <StatTile label="Clicks" value={stats.data.clicks.toLocaleString()} />
            <StatTile label="Closed" value={(stats.data.dismissals ?? 0).toLocaleString()} />
            <StatTile label="Leads" value={stats.data.leads.toLocaleString()} />
            <StatTile label="Conversion rate" value={conversionText(stats.data)} />
          </div>
          <p className="text-xs text-app-muted" data-testid="popup-results-meaning">
            Leads are all saved forms. Everything else counts only visitors who accepted analytics. Unique impressions count each of them once.
            The conversion rate is how many of the counted impressions ended in a saved form.
          </p>
          {stats.data.assistedLeadCount > 0 && (
            <p className="text-xs text-app-muted" data-testid="popup-results-assists">
              {stats.data.assistedLeadCount} of these leads had also seen another pop-up first
              {stats.data.assistedByOtherCampaigns.length > 0 && (
                <>: {stats.data.assistedByOtherCampaigns.map((a) => `${a.campaignName} (${a.assistCount})`).join(', ')}</>
              )}.
            </p>
          )}
          <TimeseriesPanel installation={installation} campaign={campaign} />
        </>
      )}

      <VariantsPanel installation={installation} campaign={campaign} variantStats={stats.data?.variants} clearWinner={stats.data?.clearWinner} onEditVariant={onEditVariant} />

      <div>
        <p className="mb-2 text-xs font-medium text-app-muted">Captured leads</p>
        {leads.data && leads.data.some((lead) => !lead.emailPermission) && (
          <p className="mb-2 text-xs text-app-muted" data-testid="popup-results-no-permission">Where nothing is said about emails, the form did not ask for permission, so it gave you none.</p>
        )}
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
                <span className="min-w-0">
                  <span className="block truncate text-app-text">{fieldSummary(lead.fields)}</span>
                  {lead.emailPermission && <span className="block text-app-muted" data-testid={`popup-lead-permission-${lead.id}`}>{PERMISSION_TEXT[lead.emailPermission]}</span>}
                </span>
                <span className="shrink-0 text-app-muted">{formatTime(lead.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
