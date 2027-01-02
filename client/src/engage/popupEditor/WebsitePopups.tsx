import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import {
  createPopupCampaign, getPopupCampaign, listPopupCampaigns,
  type PopupCampaign, type PopupFormat, type WebsiteInstallation,
} from '../websiteApi';
import { Button, Empty, ErrorLine, Field, Select, formatTime, inputClass } from '../ui';
import { CAMPAIGN_FORMAT_LABELS } from './FormatCanvas';
import { TemplateGallery } from './TemplateGallery';
import { PopupAiForm } from './PopupAiForm';
import { CampaignResults } from './CampaignResults';
import { waitingToPublish } from './liveChanges';
import { startingFrequency } from './PopupDisplaySettings';
import { PopupAnalyticsSummary } from './PopupAnalyticsSummary';

/**
 * Website pop-up campaign management (Phase 8D.2) — the entry point into the visual editor, following the
 * exact list-then-detail pattern `WebsitePush.tsx` already established for this section. The editor itself
 * takes over the full screen (a "design studio," not a form embedded in the regular tabbed page) while this
 * component still owns the campaign list and routing context underneath it.
 *
 * `PopupEditorShell` is lazy — it, and everything it alone pulls in (Craft.js and the rest of
 * popupEditor/*), would otherwise sit in the app's main eager bundle for every visitor, not just the ones
 * who open a pop-up campaign. Measured impact of making it static instead: +103 kB raw / +30 kB gzip on
 * the main chunk (client build, this phase's work vs. origin/main, 2026-12-05).
 */
const PopupEditorShell = lazy(() => import('./PopupEditorShell').then((m) => ({ default: m.PopupEditorShell })));

const FORMAT_OPTIONS: Array<{ value: PopupFormat; label: string }> = (Object.keys(CAMPAIGN_FORMAT_LABELS) as PopupFormat[])
  .map((value) => ({ value, label: CAMPAIGN_FORMAT_LABELS[value] }));

const STATUS_LABEL: Record<PopupCampaign['status'], string> = {
  draft: 'Draft', scheduled: 'Scheduled', active: 'Active', paused: 'Paused', archived: 'Archived',
};
const STATUS_STYLE: Record<PopupCampaign['status'], string> = {
  draft: 'bg-app-muted/15 text-app-muted',
  scheduled: 'bg-blue-500/15 text-blue-700',
  active: 'bg-emerald-500/15 text-emerald-700',
  paused: 'bg-amber-500/15 text-amber-700',
  archived: 'bg-app-muted/15 text-app-muted line-through',
};

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number } | null)?.status;
}

function StatusChip({ status }: { status: PopupCampaign['status'] }): JSX.Element {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

function NewCampaignForm({ installation, onCreated, onCancel }: {
  installation: WebsiteInstallation; onCreated: (campaign: PopupCampaign) => void; onCancel: () => void;
}): JSX.Element {
  const [name, setName] = useState('');
  const [format, setFormat] = useState<PopupFormat>('centered_modal');
  const create = useMutation({
    mutationFn: () => createPopupCampaign(installation.id, { name: name.trim(), format, useBrandLook: true, frequencyCaps: startingFrequency(format) }),
    onSuccess: onCreated,
  });
  return (
    <div className="space-y-3 rounded-lg border border-app-border bg-app-card p-4" data-testid="popup-new-form">
      <Field label="Campaign name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="First-purchase discount" data-testid="popup-new-name" />
      </Field>
      <Field label="Format">
        <Select value={format} onChange={setFormat} ariaLabel="Campaign format" testId="popup-new-format" options={FORMAT_OPTIONS} />
      </Field>
      <ErrorLine error={create.error} />
      <div className="flex gap-2">
        <Button kind="primary" onClick={() => create.mutate()} disabled={!name.trim() || create.isPending} testId="popup-new-create">
          {create.isPending ? 'Creating…' : 'Create and design'}
        </Button>
        <Button onClick={onCancel} disabled={create.isPending}>Cancel</Button>
      </div>
    </div>
  );
}

/** Results open under the pop-up they belong to (PX-19, C2). Low on the screen, or when closing another one above moved
 * this one away, it comes to the top, so that a click always shows something. */
function CampaignRow({ campaign, onOpen, onResults, results }: {
  campaign: PopupCampaign; onOpen: () => void; onResults: () => void; results: ReactNode;
}): JSX.Element {
  const row = useRef<HTMLDivElement>(null);
  const open = Boolean(results);
  useEffect(() => {
    if (!open || !row.current) return;
    const { top } = row.current.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight / 2) row.current.scrollIntoView?.({ block: 'start' });
  }, [open]);
  return (
    <div ref={row} className="scroll-mt-4 space-y-2">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
        data-testid={`popup-row-${campaign.id}`}
        className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-app-border bg-app-card p-3 hover:bg-app-muted/5 focus:outline-none focus:ring-2 focus:ring-primary-500"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-app-text">{campaign.name}</p>
          <p className="text-xs text-app-muted">{CAMPAIGN_FORMAT_LABELS[campaign.draft.format]} · Created {formatTime(campaign.createdAt)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span onClick={(e) => e.stopPropagation()}>
            <Button onClick={onResults} testId={`popup-results-open-${campaign.id}`} expanded={open}>Results</Button>
          </span>
          {waitingToPublish(campaign).length > 0 && (
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700" data-testid={`popup-waiting-${campaign.id}`}>Changes not live</span>
          )}
          <StatusChip status={campaign.status} />
        </div>
      </div>
      {results}
    </div>
  );
}

function EditorLoadError({ error, onBack }: { error: unknown; onBack: () => void }): JSX.Element {
  if (statusOf(error) === 403) {
    return (
      <div className="p-6">
        <p role="alert" className="text-sm text-app-muted">Only a tenant admin can edit pop-up campaigns.</p>
        <Button onClick={onBack} testId="popup-editor-back">Back to campaigns</Button>
      </div>
    );
  }
  if (statusOf(error) === 404) {
    return (
      <div className="p-6 space-y-2">
        <p role="alert" className="text-sm text-app-muted">This campaign was not found. It may have been archived from another session.</p>
        <Button onClick={onBack} testId="popup-editor-back">Back to campaigns</Button>
      </div>
    );
  }
  return (
    <div className="space-y-2 p-6">
      <ErrorLine error={error} />
      <Button onClick={onBack} testId="popup-editor-back">Back to campaigns</Button>
    </div>
  );
}

export function WebsitePopups({ installation, onDirtyChange, start, onDone }: {
  installation: WebsiteInstallation; onDirtyChange?: (dirty: boolean) => void;
  /** Opened for one pop-up from the list of everything (LW-11): its design, or its state and numbers. */
  start?: { id: string; results?: boolean };
  /** Where leaving the editor leads then; without it, to the list here. */
  onDone?: () => void;
}): JSX.Element {
  const [creating, setCreating] = useState(false);
  const [writingWithAi, setWritingWithAi] = useState(false);
  const [browsingTemplates, setBrowsingTemplates] = useState(false);
  const qc = useQueryClient();
  const listKey = ['engage', 'website', 'popup-campaigns', installation.id];
  const [editingId, setEditingId] = useState<string | null>(() => {
    if (!start || start.results) return null;
    qc.removeQueries({ queryKey: [...listKey, start.id], exact: true }); // see openEditor
    return start.id;
  });
  const [editingVariantId, setEditingVariantId] = useState<string | undefined>(undefined);
  const [resultsId, setResultsId] = useState<string | null>(start?.results ? start.id : null);
  const [showAnalyticsSummary, setShowAnalyticsSummary] = useState(false);
  const back = start?.results ? undefined : onDone;

  const list = useQuery({ queryKey: listKey, queryFn: () => listPopupCampaigns(installation.id) });
  const editing = useQuery({
    queryKey: [...listKey, editingId],
    queryFn: () => getPopupCampaign(installation.id, editingId!),
    enabled: editingId !== null,
  });

  function afterCreate(campaign: PopupCampaign): void {
    setCreating(false);
    setWritingWithAi(false);
    setBrowsingTemplates(false);
    void qc.invalidateQueries({ queryKey: listKey });
    setEditingId(campaign.id);
  }
  /** The editor keeps what it was opened with, so it must not open with the copy from last time: publishing from Results
   * replaces the draft, and the first save of an old copy would be refused as someone else's change. */
  function openEditor(id: string, variantId?: string): void {
    qc.removeQueries({ queryKey: [...listKey, id], exact: true });
    setEditingVariantId(variantId);
    setEditingId(id);
  }
  function exitEditor(): void {
    void qc.invalidateQueries({ queryKey: listKey });
    if (back) { back(); return; }
    setEditingId(null);
    setEditingVariantId(undefined);
  }
  function afterSave(updated: PopupCampaign): void {
    qc.setQueryData([...listKey, editingId], updated);
  }

  if (editingId) {
    if (editing.isPending) {
      return <div className="p-6 text-sm text-app-muted" aria-busy="true" data-testid="popup-editor-loading">Loading campaign…</div>;
    }
    if (editing.isError || !editing.data) {
      return <EditorLoadError error={editing.error ?? new Error('Not found')} onBack={back ?? (() => setEditingId(null))} />;
    }
    return (
      <Suspense fallback={<div className="p-6 text-sm text-app-muted" aria-busy="true" data-testid="popup-editor-loading">Loading campaign…</div>}>
        <PopupEditorShell
          installation={installation} campaign={editing.data} variantId={editingVariantId} onExit={exitEditor} onSaved={afterSave}
          onDirtyChange={onDirtyChange}
        />
      </Suspense>
    );
  }

  if (statusOf(list.error) === 403) {
    return <p role="alert" data-testid="popups-unauthorized" className="text-sm text-app-muted">Only a tenant admin can manage pop-up campaigns.</p>;
  }

  return (
    <div className="space-y-4" data-testid="website-popups">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-app-muted">Visual on-site pop-up campaigns for this installation's visitors.</p>
        {!creating && !writingWithAi && !browsingTemplates && !showAnalyticsSummary && (
          <div className="flex gap-2">
            <Button onClick={() => setShowAnalyticsSummary(true)} testId="popup-analytics-summary-open">Program analytics</Button>
            <Button onClick={() => setBrowsingTemplates(true)} testId="popup-browse-templates">Browse templates</Button>
            <Button onClick={() => setWritingWithAi(true)} testId="popup-ai">Write with AI</Button>
            <Button kind="primary" onClick={() => setCreating(true)} testId="popup-new">
              <span className="flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> New campaign</span>
            </Button>
          </div>
        )}
      </div>

      {creating && <NewCampaignForm installation={installation} onCreated={afterCreate} onCancel={() => setCreating(false)} />}
      {writingWithAi && <PopupAiForm installation={installation} onCreated={afterCreate} onCancel={() => setWritingWithAi(false)} />}
      {browsingTemplates && <TemplateGallery installation={installation} onCreated={afterCreate} onCancel={() => setBrowsingTemplates(false)} />}
      {showAnalyticsSummary && <PopupAnalyticsSummary installation={installation} onClose={() => setShowAnalyticsSummary(false)} />}

      {list.isPending && (
        <div className="space-y-2" aria-busy="true" aria-label="Loading campaigns" data-testid="popups-loading">
          {Array.from({ length: 3 }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-app-muted/15" />)}
        </div>
      )}
      {list.isError && statusOf(list.error) !== 403 && (
        <div className="space-y-2">
          <ErrorLine error={list.error} />
          <Button onClick={() => void list.refetch()} testId="popups-retry">Try again</Button>
        </div>
      )}
      {!list.isPending && !list.isError && list.data!.length === 0 && !creating && !writingWithAi && !browsingTemplates && (
        <Empty>No pop-up campaigns yet. Create one to design your first on-site campaign.</Empty>
      )}
      {!list.isPending && !list.isError && list.data!.length > 0 && (
        <div className="space-y-2">
          {list.data!.map((campaign) => (
            <CampaignRow
              key={campaign.id} campaign={campaign} onOpen={() => openEditor(campaign.id)}
              onResults={() => setResultsId(resultsId === campaign.id ? null : campaign.id)}
              results={resultsId === campaign.id && (
                <CampaignResults
                  installation={installation} campaign={campaign} onClose={() => setResultsId(null)}
                  onEditVariant={(variantId) => { setResultsId(null); openEditor(campaign.id, variantId); }}
                />
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
