import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Editor, Frame, useEditor, type SerializedNodes } from '@craftjs/core';
import { LayoutGrid, Layers as LayersIcon, Monitor, Redo2, Save, Smartphone, Tablet, Undo2, X, Eye } from 'lucide-react';
import { craftNodesToPopupDocument, popupDocumentToCraftNodes } from './craftSchema';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import { CRAFT_RESOLVER } from './craftComponents';
import { ComponentLibraryPanel } from './ComponentLibraryPanel';
import { LayersPanel } from './LayersPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { CAMPAIGN_FORMAT_LABELS, FormatCanvas, type EditorViewport } from './FormatCanvas';
import { savePopupDraft, type PopupCampaign, type WebsiteInstallation } from '../websiteApi';
import { Button, ErrorLine } from '../ui';

/**
 * The three-panel editor shell (Phase 8D.2). Everything that needs Craft.js's `query`/`actions` lives
 * inside `<Editor>` (`EditorInner`); `PopupEditorShell` itself only owns the data that must survive a
 * Craft.js remount — which campaign is open, which viewport is simulated.
 *
 * `initialNodes` is deliberately memoized on `campaign.id` alone: once the editor is open, the live edit
 * state Craft.js owns is the source of truth in memory. A background refetch of `campaign` (react-query)
 * must never silently reset what the marketer is mid-edit on — only opening a *different* campaign
 * (a new id) remounts `<Frame>` with fresh initial data.
 */

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** A `JSON.stringify` that sorts object keys recursively, so two values that differ only in key order
 * compare equal — see the dirty-detection comment below for why that distinction matters here. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));
  });
}

function EditorToolbar({
  installation, campaign, viewport, onViewport, saveState, onSave, onExit, dirty,
}: {
  installation: WebsiteInstallation; campaign: PopupCampaign; viewport: EditorViewport;
  onViewport: (v: EditorViewport) => void; saveState: SaveState; onSave: () => void; onExit: () => void; dirty: boolean;
}): JSX.Element {
  const format = campaign.draft.format;
  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-app-border bg-app-card px-4" data-testid="editor-toolbar">
      <div className="flex min-w-0 items-center gap-3">
        <span className="text-sm font-semibold text-primary-500">Messign</span>
        <span className="h-5 w-px bg-app-border" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-app-text" data-testid="toolbar-campaign-name">{campaign.name}</p>
          <p className="text-xs text-app-muted">{installation.label ?? installation.origin} · {CAMPAIGN_FORMAT_LABELS[format]}</p>
        </div>
        <SaveStatusBadge state={saveState} dirty={dirty} />
      </div>

      <div className="flex items-center gap-1 rounded-md border border-app-border p-0.5" role="group" aria-label="Preview viewport">
        {(['desktop', 'tablet', 'mobile'] as const).map((v) => {
          const Icon = v === 'desktop' ? Monitor : v === 'tablet' ? Tablet : Smartphone;
          return (
            <button
              key={v}
              type="button"
              aria-pressed={viewport === v}
              onClick={() => onViewport(v)}
              data-testid={`viewport-${v}`}
              title={`${v[0]!.toUpperCase()}${v.slice(1)} preview`}
              className={`rounded px-2 py-1 ${viewport === v ? 'bg-primary-500/15 text-primary-600' : 'text-app-muted hover:bg-app-muted/10'}`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <button type="button" disabled title="Undo (coming soon)" data-testid="toolbar-undo" className="rounded-md border border-app-border p-1.5 text-app-muted opacity-40">
          <Undo2 className="h-4 w-4" />
        </button>
        <button type="button" disabled title="Redo (coming soon)" data-testid="toolbar-redo" className="rounded-md border border-app-border p-1.5 text-app-muted opacity-40">
          <Redo2 className="h-4 w-4" />
        </button>
        <button type="button" disabled title="Preview (coming soon)" data-testid="toolbar-preview" className="flex items-center gap-1.5 rounded-md border border-app-border px-2.5 py-1.5 text-sm text-app-muted opacity-40">
          <Eye className="h-4 w-4" /> Preview
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saveState === 'saving'}
          data-testid="toolbar-save"
          className="flex items-center gap-1.5 rounded-md bg-primary-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-600 disabled:opacity-60"
        >
          <Save className="h-4 w-4" /> {saveState === 'saving' ? 'Saving…' : 'Save draft'}
        </button>
        <button type="button" onClick={onExit} data-testid="toolbar-exit" className="rounded-md border border-app-border p-1.5 text-app-muted hover:bg-app-muted/10" aria-label="Exit editor">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function SaveStatusBadge({ state, dirty }: { state: SaveState; dirty: boolean }): JSX.Element | null {
  if (state === 'idle') {
    if (!dirty) return null;
    return <span className="text-xs text-amber-600" data-testid="save-status">Unsaved changes</span>;
  }
  const text = state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Save failed';
  const cls = state === 'error' ? 'text-red-600' : 'text-app-muted';
  return <span className={`text-xs ${cls}`} data-testid="save-status">{text}</span>;
}

function LeftSidebar({ targetContainerId }: { targetContainerId: string }): JSX.Element {
  const [tab, setTab] = useState<'components' | 'layers'>('components');
  return (
    <div className="flex w-72 shrink-0 flex-col border-r border-app-border bg-app-card">
      <div role="tablist" aria-label="Editor panels" className="flex border-b border-app-border">
        <button
          type="button" role="tab" aria-selected={tab === 'components'} onClick={() => setTab('components')}
          data-testid="tab-components"
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm ${tab === 'components' ? 'border-b-2 border-primary-500 text-app-text' : 'text-app-muted'}`}
        >
          <LayoutGrid className="h-3.5 w-3.5" /> Components
        </button>
        <button
          type="button" role="tab" aria-selected={tab === 'layers'} onClick={() => setTab('layers')}
          data-testid="tab-layers"
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm ${tab === 'layers' ? 'border-b-2 border-primary-500 text-app-text' : 'text-app-muted'}`}
        >
          <LayersIcon className="h-3.5 w-3.5" /> Layers
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {tab === 'components' ? <ComponentLibraryPanel targetContainerId={targetContainerId} /> : <LayersPanel />}
      </div>
    </div>
  );
}

function EditorInner({
  installation, campaign, viewport, onViewport, onExit, onSaved,
}: {
  installation: WebsiteInstallation; campaign: PopupCampaign; viewport: EditorViewport;
  onViewport: (v: EditorViewport) => void; onExit: () => void; onSaved: (c: PopupCampaign) => void;
}): JSX.Element {
  const { query, nodes } = useEditor((state) => ({ nodes: state.nodes }));
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [confirmExit, setConfirmExit] = useState(false);

  const { targetContainerId } = useEditor((state) => {
    const [id] = Array.from(state.events.selected);
    const node = id ? state.nodes[id] : undefined;
    const targetContainerId = !node ? 'ROOT' : node.data.isCanvas ? id! : (node.data.parent ?? 'ROOT');
    return { targetContainerId };
  });

  // The document last confirmed saved (or, before any save, the one the editor opened with) — compared
  // against the live Craft.js tree below to decide whether there are unsaved edits. `state.nodes` (not
  // Craft.js's `events`, where selection lives) only changes reference when the node tree itself changes,
  // so this never flags a mere selection as a dirty edit.
  //
  // Round-tripped through the same adapter pair "current" below goes through, rather than stored as-is:
  // the document the editor opened with did not necessarily come from this adapter (an older saved draft,
  // for instance, may still have an explicit `children: []` from before `emptyPopupDesignDocument` stopped
  // writing one), and `craftNodesToPopupDocument` never re-emits that form. Comparing an un-normalized
  // baseline against an always-normalized "current" would flag a campaign as dirty the instant it opens,
  // with nothing actually edited.
  //
  // This round-trip still does not make "baseline" byte-identical to "current": Craft.js's own engine
  // (never exercised by this synchronous round-trip, only by the real `<Frame>` mount `current` reads from)
  // merges each resolved component's static `craft.props` defaults into a freshly-mounted node's props as
  // `{...craft.props, ...suppliedProps}`, which reorders object keys whenever a node carries a prop outside
  // its component's declared defaults (e.g. a heading's `align`, a button's `style` — exactly the Phase
  // 8D.3 property-registry fields) without changing any value. `JSON.stringify` is order-sensitive, so that
  // harmless reorder alone used to read as a real edit on the very first render — this phase's own version
  // of the 8D.2 false-dirty-state bug. `stableStringify` below recursively sorts object keys before
  // comparing, so the dirty check is a genuine structural diff, not a textual one.
  const baselineRef = useRef<PopupDesignDocument>(
    craftNodesToPopupDocument(popupDocumentToCraftNodes(campaign.draft.designDocument)),
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const current = craftNodesToPopupDocument(query.getSerializedNodes());
    const isDirty = stableStringify(current) !== stableStringify(baselineRef.current);
    setDirty(isDirty);
    // A fresh edit after a save (or a failed one) makes that status stale — never leave a "Saved" badge
    // showing once the saved content and the live draft have diverged again.
    if (isDirty) setSaveState((prior) => (prior === 'saved' || prior === 'error' ? 'idle' : prior));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  const save = useMutation({
    mutationFn: async () => {
      const nodes: SerializedNodes = query.getSerializedNodes();
      const document = craftNodesToPopupDocument(nodes);
      const version = await savePopupDraft(installation.id, campaign.id, { designDocument: document });
      return { version, document };
    },
    onMutate: () => setSaveState('saving'),
    onSuccess: ({ version, document }) => {
      setSaveState('saved');
      baselineRef.current = document;
      setDirty(false);
      onSaved({ ...campaign, draft: version });
    },
    onError: () => setSaveState('error'),
  });

  function requestExit(): void {
    if (dirty) {
      setConfirmExit(true);
      return;
    }
    onExit();
  }

  return (
    <div className="flex h-full flex-col">
      <EditorToolbar
        installation={installation} campaign={campaign} viewport={viewport} onViewport={onViewport}
        saveState={saveState} dirty={dirty} onSave={() => save.mutate()} onExit={requestExit}
      />
      {confirmExit && (
        <div
          role="group" aria-labelledby="popup-discard-title" data-testid="popup-discard-guard"
          className="border-b border-app-border bg-amber-500/5 px-4 py-3"
        >
          <p id="popup-discard-title" className="text-sm font-medium text-app-text">Discard unsaved changes?</p>
          <p className="text-sm text-app-text">This campaign has edits that have not been saved. Leaving the editor discards them.</p>
          <div className="mt-2 flex gap-2">
            <Button kind="danger" onClick={onExit} testId="popup-discard">Discard changes</Button>
            <Button onClick={() => setConfirmExit(false)} testId="popup-keep-editing">Keep editing</Button>
          </div>
        </div>
      )}
      {save.isError && <div className="border-b border-app-border bg-red-50 px-4 py-2"><ErrorLine error={save.error} /></div>}
      <div className="flex min-h-0 flex-1">
        <LeftSidebar targetContainerId={targetContainerId} />
        <div className="min-w-0 flex-1" data-testid="editor-canvas">
          <FormatCanvas format={campaign.draft.format} viewport={viewport}>
            <Frame data={popupDocumentToCraftNodes(campaign.draft.designDocument)} />
          </FormatCanvas>
        </div>
        <div className="w-72 shrink-0 overflow-y-auto border-l border-app-border bg-app-card">
          <PropertiesPanel />
        </div>
      </div>
    </div>
  );
}

export function PopupEditorShell({ installation, campaign, onExit, onSaved }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; onExit: () => void; onSaved: (c: PopupCampaign) => void;
}): JSX.Element {
  const [viewport, setViewport] = useState<EditorViewport>('desktop');
  // Pinned to the campaign id (see file header) — Frame's initial `data` is read once, inside EditorInner,
  // from the `campaign` this component was first given for this id.
  const campaignId = campaign.id;
  const pinnedCampaign = useMemo(() => campaign, [campaignId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-app-bg" data-testid="popup-editor-shell">
      <Editor resolver={CRAFT_RESOLVER}>
        <EditorInner
          key={campaignId}
          installation={installation}
          campaign={pinnedCampaign}
          viewport={viewport}
          onViewport={setViewport}
          onExit={onExit}
          onSaved={onSaved}
        />
      </Editor>
    </div>
  );
}
