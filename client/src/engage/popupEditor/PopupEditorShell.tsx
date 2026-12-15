import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import { Editor, Frame, useEditor, type SerializedNodes } from '@craftjs/core';
import { LayoutGrid, Layers as LayersIcon, Monitor, Redo2, Save, Smartphone, Tablet, Undo2, X, Eye } from 'lucide-react';
import { craftNodesToPopupDocument, popupDocumentToCraftNodes } from './craftSchema';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import { stableStringify } from './documentEquality';
import { CRAFT_RESOLVER } from './craftComponents';
import { ComponentLibraryPanel } from './ComponentLibraryPanel';
import { LayersPanel } from './LayersPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { CAMPAIGN_FORMAT_LABELS, FormatCanvas, type EditorViewport } from './FormatCanvas';
import { StepStrip } from './StepStrip';
import { StepIsolationProvider } from './stepIsolation';
import { getPopupCampaign, savePopupDraft, type PopupCampaign, type WebsiteInstallation } from '../websiteApi';
import { Button, ErrorLine } from '../ui';
import { useEditorKeyboardShortcuts } from './editorKeyboardShortcuts';
import { capHistoryEntries } from './editorHistory';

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

type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

function errorCode(err: unknown): string | undefined {
  return (err as { body?: { code?: string } } | null)?.body?.code;
}

function EditorToolbar({
  installation, campaign, viewport, onViewport, saveState, onSave, onExit, dirty, canUndo, canRedo, onUndo, onRedo,
}: {
  installation: WebsiteInstallation; campaign: PopupCampaign; viewport: EditorViewport;
  onViewport: (v: EditorViewport) => void; saveState: SaveState; onSave: () => void; onExit: () => void; dirty: boolean;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void;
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
        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (Cmd/Ctrl+Z)"
          data-testid="toolbar-undo"
          className="rounded-md border border-app-border p-1.5 text-app-muted hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:pointer-events-none disabled:opacity-40"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Shift+Cmd/Ctrl+Z)"
          data-testid="toolbar-redo"
          className="rounded-md border border-app-border p-1.5 text-app-muted hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:pointer-events-none disabled:opacity-40"
        >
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
  if (state === 'conflict') {
    // The full explanation and the reload action live in the banner below the toolbar (ConflictBanner) —
    // this badge is just the at-a-glance status, same role it plays for every other state.
    return <span className="text-xs text-red-600" data-testid="save-status">Save conflict</span>;
  }
  const text = state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Save failed';
  const cls = state === 'error' ? 'text-red-600' : 'text-app-muted';
  return <span className={`text-xs ${cls}`} data-testid="save-status">{text}</span>;
}

/**
 * Shown below the toolbar whenever a save was refused as a conflict (checkpoint 8D.3G). Unlike the badge,
 * this is the surface that satisfies the four things the user must actually understand (spec Phase 8D.3
 * Finalization §6): another version of this draft has been saved; their current changes were never
 * persisted; those changes were never silently overwritten either (they are still sitting right here,
 * unchanged, in the editor); and reloading to see the latest saved draft would discard them, so it is a
 * deliberate, confirmed action, never automatic — there is no "save anyway" here, because that would be
 * exactly the silent-overwrite this checkpoint exists to prevent.
 */
function ConflictBanner({ onReload }: { onReload: () => Promise<void> }): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);

  async function confirmReload(): Promise<void> {
    setReloading(true);
    setReloadError(null);
    try {
      await onReload();
    } catch {
      setReloadError('Could not load the latest draft. Check your connection and try again.');
    } finally {
      setReloading(false);
    }
  }

  return (
    <div role="alert" data-testid="popup-conflict-banner" className="border-b border-app-border bg-red-50 px-4 py-3">
      <p className="text-sm font-medium text-app-text">Someone else saved a newer version of this draft</p>
      <p className="mt-0.5 text-sm text-app-text">
        Your changes here were not saved, but they have not been lost or overwritten either — everything you
        typed is still right here in the editor. Reloading will replace it with the latest saved draft and
        discard your local changes, so it needs your confirmation first.
      </p>
      {!confirming ? (
        <div className="mt-2 flex gap-2">
          <Button testId="popup-conflict-keep-editing" onClick={() => setConfirming(false)}>Keep editing</Button>
          <Button kind="danger" testId="popup-conflict-reload" onClick={() => setConfirming(true)}>Reload latest draft…</Button>
        </div>
      ) : (
        <div className="mt-2">
          <p className="text-sm font-medium text-app-text">Discard your unsaved changes and load the latest saved draft?</p>
          {reloadError && <p className="mt-1 text-sm text-red-600">{reloadError}</p>}
          <div className="mt-2 flex gap-2">
            <Button testId="popup-conflict-reload-cancel" onClick={() => setConfirming(false)} disabled={reloading}>Cancel</Button>
            <Button kind="danger" testId="popup-conflict-reload-confirm" onClick={confirmReload} disabled={reloading}>
              {reloading ? 'Loading…' : 'Discard and reload'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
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
  installation, campaign, viewport, onViewport, onExit, onSaved, onDirtyChange, onReload,
}: {
  installation: WebsiteInstallation; campaign: PopupCampaign; viewport: EditorViewport;
  onViewport: (v: EditorViewport) => void; onExit: () => void; onSaved: (c: PopupCampaign) => void;
  onDirtyChange?: (dirty: boolean) => void; onReload: (fresh: PopupCampaign) => void;
}): JSX.Element {
  const { query, actions, store, nodes } = useEditor((state) => ({ nodes: state.nodes }));
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [confirmExit, setConfirmExit] = useState(false);

  // Phase 8D.4D/E: Cmd/Ctrl+D, Delete/Backspace, Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z / Ctrl+Y — see
  // editorKeyboardShortcuts.ts for the full rationale (all four dispatch to the same actions.* calls a
  // pointer interaction would use).
  useEditorKeyboardShortcuts(query, actions);

  // Phase 8D.4E (architecture doc §7): Craft.js's own `history.undo`/`redo` is the one history engine —
  // this effect only keeps its in-memory timeline bounded. Reacting to `nodes` (not a dedicated history
  // counter) is deliberate: it's the same "did the live tree actually change" signal the dirty-check effect
  // below already relies on, and every history-producing action changes `state.nodes` by definition — a
  // selection-only change (history-exempt in Craft itself, confirmed via its own `ignoreHistoryForActions`)
  // never retriggers this either.
  useEffect(() => {
    capHistoryEntries(store);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  const canUndo = query.history.canUndo();
  const canRedo = query.history.canRedo();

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
  // `craftNodesToPopupDocument`'s second argument defaults to the *current* `POPUP_SCHEMA_VERSION` — correct
  // for a brand-new document, but wrong to rely on implicitly here: once a second schema version exists,
  // defaulting would silently upgrade an older campaign's `schemaVersion` on every save, rather than leaving
  // a document the server already accepted exactly as it was ("do not rewrite published campaign documents",
  // spec Section 4). Passing the document's own version through explicitly makes that the opened document's
  // actual version always wins, never the constant.
  const schemaVersion = campaign.draft.designDocument.schemaVersion;
  const baselineRef = useRef<PopupDesignDocument>(
    craftNodesToPopupDocument(popupDocumentToCraftNodes(campaign.draft.designDocument), schemaVersion),
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const current = craftNodesToPopupDocument(query.getSerializedNodes(), schemaVersion);
    const isDirty = stableStringify(current) !== stableStringify(baselineRef.current);
    setDirty(isDirty);
    // A fresh edit after a save (or a failed one) makes that status stale — never leave a "Saved" badge
    // showing once the saved content and the live draft have diverged again.
    if (isDirty) setSaveState((prior) => (prior === 'saved' || prior === 'error' || prior === 'conflict' ? 'idle' : prior));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  // Propagates to the Website hub (WebsiteView) so it can guard sub-tab and main-nav moves the same way
  // it already guards the consent editor, and clears itself on unmount so closing the editor never leaves
  // a stale "dirty" flag registered upstream.
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  // Browser-level navigation (refresh, tab close) has no React lifecycle to hook into, so it needs its own
  // native listener — registered only while dirty, torn down the instant it isn't, per spec Section 2.
  useEffect(() => {
    if (!dirty) return undefined;
    const onLeave = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  // Monotonic counter, bumped once per `.mutate()` call (in `onMutate`, which every call gets its own of).
  // Guards against an out-of-order network response: if a second save is issued while the first is still in
  // flight (not reachable through the toolbar button, which disables itself while saving, but reachable by
  // a future autosave caller, per spec Phase 8D.3 Finalization §5), responses can arrive in either order.
  // Without this, an older response landing after a newer one already applied could stomp the newer save's
  // already-confirmed baseline/revision with stale data. Only the response whose sequence number is still
  // the latest issued is allowed to update anything; an outdated one is silently dropped — not retried, not
  // surfaced as an error, since from the user's point of view nothing went wrong (the newer save won).
  const saveSeqRef = useRef(0);

  // The concurrency token's *own* latest-known value (migration 163: revision + draftId together — revision
  // alone is not unique across a publish rotation, since a new draft row also restarts at 1). This is
  // deliberately a ref separate from `campaign` / `baselineRef`: `campaign` (and the `pinnedCampaign` it
  // comes from, in the parent) is pinned for a different reason entirely — it is Craft.js's *initial* mount
  // data, which must never change just because metadata moved on — but a save mutation must always send the
  // *current* acknowledged token, not the one from whenever this editor session happened to open. Seeded
  // once from the opened draft, then advanced only by this editor's own successful saves (never by a
  // background refetch of `campaign`, and never by guessing — only the server's own response is trusted).
  const ackRef = useRef<{ revision: number; draftId: string }>({ revision: campaign.draft.revision, draftId: campaign.draft.id });

  const save = useMutation({
    mutationFn: async () => {
      const nodes: SerializedNodes = query.getSerializedNodes();
      const document = craftNodesToPopupDocument(nodes, schemaVersion);
      const version = await savePopupDraft(installation.id, campaign.id, {
        designDocument: document, expectedRevision: ackRef.current.revision, expectedDraftId: ackRef.current.draftId,
      });
      return { version, document };
    },
    onMutate: () => {
      setSaveState('saving');
      return { seq: ++saveSeqRef.current };
    },
    onSuccess: ({ version, document }, _vars, context) => {
      if (context.seq !== saveSeqRef.current) return; // superseded by a newer save; this response is stale
      // The token for the *next* save: always what the server just returned, never computed locally — so a
      // second consecutive save in this same session is sent with the revision that is actually current, not
      // the one this editor happened to open with (the bug Phase 8D.3 Finalization §2 fixes).
      ackRef.current = { revision: version.revision, draftId: version.id };
      baselineRef.current = document;
      // The save that just completed captured the document at the moment `.mutate()` was called — if the
      // user kept editing while it was in flight, the live tree has since moved past it. Recomputing against
      // the *current* tree (rather than unconditionally clearing `dirty`) is what makes the editor report
      // "document A was saved, document B is still unsaved" instead of a stale "Saved" badge over live edits.
      const current = craftNodesToPopupDocument(query.getSerializedNodes(), schemaVersion);
      const stillDirty = stableStringify(current) !== stableStringify(document);
      setDirty(stillDirty);
      setSaveState(stillDirty ? 'idle' : 'saved');
      onSaved({ ...campaign, draft: version });
    },
    // `draft_conflict` means the UPDATE was refused, not applied — the live edits are intact and still
    // dirty, but retrying blindly would just re-send the same stale token and conflict again, so this is
    // reported distinctly from a generic failure: the user needs to reload the current draft, not just
    // retry. (`dirty` is left exactly as it was; nothing here discards anything the user typed.)
    onError: (err, _vars, context) => {
      if (context && context.seq !== saveSeqRef.current) return; // superseded; see onSuccess
      setSaveState(errorCode(err) === 'draft_conflict' ? 'conflict' : 'error');
    },
  });

  async function reloadLatestDraft(): Promise<void> {
    const fresh = await getPopupCampaign(installation.id, campaign.id);
    onReload(fresh);
  }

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
        canUndo={canUndo} canRedo={canRedo} onUndo={() => actions.history.undo()} onRedo={() => actions.history.redo()}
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
      {saveState === 'conflict' && <ConflictBanner onReload={reloadLatestDraft} />}
      {save.isError && saveState !== 'conflict' && <div className="border-b border-app-border bg-red-50 px-4 py-2"><ErrorLine error={save.error} /></div>}
      <StepIsolationProvider>
        <StepStrip format={campaign.draft.format} />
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
      </StepIsolationProvider>
    </div>
  );
}

export function PopupEditorShell({ installation, campaign, onExit, onSaved, onDirtyChange }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; onExit: () => void; onSaved: (c: PopupCampaign) => void;
  onDirtyChange?: (dirty: boolean) => void;
}): JSX.Element {
  const [viewport, setViewport] = useState<EditorViewport>('desktop');
  // Pinned to the campaign id (see file header) — Frame's initial `data` is read once, inside EditorInner,
  // from the `campaign` this component was first given for this id.
  const campaignId = campaign.id;
  const basePinnedCampaign = useMemo(() => campaign, [campaignId]); // eslint-disable-line react-hooks/exhaustive-deps

  // A confirmed "reload latest draft" (from the conflict banner) is the one deliberate exception to "a
  // background refetch never resets live edits": the user explicitly asked to discard their local changes
  // and start from what the server now has. `reloadedCampaign` overrides the normal pin, and `remountNonce`
  // forces `<EditorInner>` to remount with it — a prop change alone would not reset Craft.js's live tree or
  // `baselineRef`, by the same design this file documents for the normal (non-reload) case above.
  const [reloadedCampaign, setReloadedCampaign] = useState<PopupCampaign | null>(null);
  const [remountNonce, setRemountNonce] = useState(0);
  useEffect(() => { setReloadedCampaign(null); }, [campaignId]); // opening a different campaign drops any pending reload
  const pinnedCampaign = reloadedCampaign ?? basePinnedCampaign;

  // Notifying the parent (keeping its own copy of the campaign in sync with what the editor now shows) is
  // deliberately a separate effect, not called directly from `handleReload`: that call lands in the middle
  // of forcing `<EditorInner>` to remount (the `remountNonce` bump below), and Craft.js's own `<Frame>`
  // performs further setState as it reinitializes on that remount — calling back up into the parent in the
  // same tick raced with that and tripped React's "update while rendering a different component" warning.
  // Deferring it to its own effect, after the remount has committed, avoids the race entirely.
  useEffect(() => {
    if (reloadedCampaign) onSaved(reloadedCampaign);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadedCampaign]);

  function handleReload(fresh: PopupCampaign): void {
    setReloadedCampaign(fresh);
    setRemountNonce((n) => n + 1);
  }

  // Rendered through a portal to `document.body` (Phase 8D.3 Finalization §7): this is meant to take over the
  // whole browser viewport, but it mounts inside the Lucy hub's own card chrome, which has a `backdrop-blur`
  // a few levels up — and per the CSS spec, a `backdrop-filter` (like `transform` or `filter`) makes its
  // element the containing block for any `position: fixed` descendant, so `inset-0` resized to that card's
  // box instead of the viewport. That was the actual mechanism behind the viewport-toggle defect: "desktop"
  // mode (a `width: 100%` canvas) measured against that shrunken box, sometimes ending up narrower than
  // "tablet"'s fixed 768px — not merely visually subtle, but backwards. The portal is the general fix (it
  // also makes the rest of the page correctly inert and non-interactive while the editor is open, which
  // nesting inside the card never fully guaranteed); FormatCanvas's own `flex-shrink`/centering fix is still
  // required on top of this, for the three modes to differ from each other at all once sized against the
  // real viewport.
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-app-bg" data-testid="popup-editor-shell">
      {/* Phase 8D.4C: styled to the app's own tokens (`primary-600`/`danger` in tailwind.config.js) — Craft.js
          renders this insertion-indicator overlay itself during a native drag (`RenderIndicator`, wired to
          every component via the `connect`/`drag` connectors already in `craftComponents.tsx`); its own
          default is an unbranded red/green, not new rendering we have to build. */}
      <Editor resolver={CRAFT_RESOLVER} indicator={{ success: '#2563eb', error: '#ef4444', thickness: 2 }}>
        <EditorInner
          key={`${campaignId}:${remountNonce}`}
          installation={installation}
          campaign={pinnedCampaign}
          viewport={viewport}
          onViewport={setViewport}
          onExit={onExit}
          onSaved={onSaved}
          onDirtyChange={onDirtyChange}
          onReload={handleReload}
        />
      </Editor>
    </div>,
    document.body,
  );
}
