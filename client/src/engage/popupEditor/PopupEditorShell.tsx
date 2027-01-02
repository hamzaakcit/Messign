import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import { Editor, Frame, useEditor, type SerializedNodes } from '@craftjs/core';
import { LayoutGrid, Layers as LayersIcon, Monitor, Redo2, Save, Smartphone, Tablet, Undo2, X, Eye } from 'lucide-react';
import { CRAFT_ROOT_ID, craftNodesToPopupDocument, popupDocumentToCraftNodes } from './craftSchema';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import { stableStringify } from './documentEquality';
import { CRAFT_RESOLVER } from './craftComponents';
import { ComponentLibraryPanel } from './ComponentLibraryPanel';
import { LayersPanel } from './LayersPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { DesignAdvice } from './DesignAdvice';
import { EarlierVersions } from './EarlierVersions';
import { CAMPAIGN_FORMAT_LABELS, FormatCanvas, languageOf, type EditorViewport } from './FormatCanvas';
import { StepStrip } from './StepStrip';
import { addStep } from './addStep';
import { StepIsolationProvider, useStepIsolation } from './stepIsolation';
import { PopupPreview } from './PopupPreview';
import { getPopupCampaign, publishPopupDraft, savePopupDraft, type PopupCampaign, type PopupFormat, type PopupVersion, type WebsiteInstallation } from '../websiteApi';
import { Button, ErrorLine } from '../ui';
import { useEditorKeyboardShortcuts } from './editorKeyboardShortcuts';
import { PUBLISHED_TEXT, looksTheSame, shownWhen, waitingText } from './liveChanges';
import { capHistoryEntries } from './editorHistory';
import { useDebouncedCallback } from '../../hooks';
import {
  clearRecoverySnapshot, isStillRestorable, readRecoverySnapshot, saveRecoverySnapshot, type DraftRecoverySnapshot,
} from './draftRecovery';

/**
 * The three-panel editor shell (Phase 8D.2). Everything that needs Craft.js's `query`/`actions` lives
 * inside `<Editor>` (`EditorInner`); `PopupEditorShell` itself only owns the data that must survive a
 * Craft.js remount — which campaign is open, which viewport is simulated.
 *
 * `initialNodes` is deliberately memoized on `campaign.id` alone: once the editor is open, the live edit
 * state Craft.js owns is the source of truth in memory. A background refetch of `campaign` (react-query)
 * must never silently reset what the marketer is mid-edit on — only opening a *different* campaign
 * (a new id) remounts `<Frame>` with fresh initial data.
 *
 * Phase 8J: an optional `variantId` opens the editor on one variant's own draft/current chain instead of
 * the campaign's primary ("Control") one — every save/reload below is scoped to that one variant, and
 * `onSaved` patches only that variant's `draft` in the campaign it hands back, never the primary one's.
 */

type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

function errorCode(err: unknown): string | undefined {
  return (err as { body?: { code?: string } } | null)?.body?.code;
}

/** The draft being edited: the named variant's own, or the campaign's primary one when none is given. */
function draftOf(campaign: PopupCampaign, variantId?: string): PopupVersion {
  if (!variantId) return campaign.draft;
  return campaign.variants.find((v) => v.id === variantId)?.draft ?? campaign.draft;
}

// Phase 8D.6A: debounced autosave. 2s of no further edits is long enough to batch a burst of rapid typing
// or drag/resize moves into one network write (unlike PropertiesPanel's own, much shorter, per-field
// debounces, which only coalesce local state updates), while still saving promptly enough that a crash
// loses at most a couple of seconds of work, not a whole editing session.
const AUTOSAVE_DEBOUNCE_MS = 2_000;
// Phase 8D.8: same convention propertyControls.tsx already established and 8D.5H already audited for the
// Properties panel — applied here so every interactive toolbar control, not just undo/redo, shows a visible
// focus ring for keyboard navigation.
const FOCUS_RING = 'focus:outline-none focus:ring-2 focus:ring-primary-500';
// A transient failure (anything but `draft_conflict`, which always needs the user's own "Reload latest
// draft" action — see ConflictBanner) retries automatically with this bounded backoff, then gives up rather
// than retrying forever: an outage that outlasts ~50s is more likely a real, persistent problem the user
// should see (the visible "Save failed" status and the manual Save button are both still right there) than
// one more silent retry will fix.
const AUTOSAVE_RETRY_DELAYS_MS = [5_000, 15_000, 30_000];

function EditorToolbar({
  installation, campaign, draft, variantName, viewport, onViewport, saveState, retrying, onSave, onExit, dirty, canUndo, canRedo, onUndo, onRedo, onPreview, publishing,
}: {
  publishing: boolean;
  installation: WebsiteInstallation; campaign: PopupCampaign; draft: PopupVersion; variantName: string | null; viewport: EditorViewport;
  onViewport: (v: EditorViewport) => void; saveState: SaveState; retrying: boolean; onSave: () => void; onExit: () => void; dirty: boolean;
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; onPreview: () => void;
}): JSX.Element {
  const format = draft.format;
  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-app-border bg-app-card px-4" data-testid="editor-toolbar">
      <div className="flex min-w-0 items-center gap-3">
        <span className="text-sm font-semibold text-primary-500">Messign</span>
        <span className="h-5 w-px bg-app-border" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-app-text" data-testid="toolbar-campaign-name">
            {campaign.name}{variantName ? <span className="font-normal text-app-muted"> · {variantName}</span> : null}
          </p>
          <p className="text-xs text-app-muted">{installation.label ?? installation.origin} · {CAMPAIGN_FORMAT_LABELS[format]}</p>
        </div>
        <SaveStatusBadge state={saveState} dirty={dirty} retrying={retrying} />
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
              className={`rounded px-2 py-1 ${FOCUS_RING} ${viewport === v ? 'bg-primary-500/15 text-primary-600' : 'text-app-muted hover:bg-app-muted/10'}`}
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
          className={`rounded-md border border-app-border p-1.5 text-app-muted hover:bg-app-muted/10 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Shift+Cmd/Ctrl+Z)"
          data-testid="toolbar-redo"
          className={`rounded-md border border-app-border p-1.5 text-app-muted hover:bg-app-muted/10 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`}
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onPreview}
          title="Preview"
          data-testid="toolbar-preview"
          className={`flex items-center gap-1.5 rounded-md border border-app-border px-2.5 py-1.5 text-sm text-app-text hover:bg-app-muted/10 ${FOCUS_RING}`}
        >
          <Eye className="h-4 w-4" /> Preview
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saveState === 'saving' || publishing}
          data-testid="toolbar-save"
          className={`flex items-center gap-1.5 rounded-md bg-primary-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-600 disabled:opacity-60 ${FOCUS_RING}`}
        >
          <Save className="h-4 w-4" /> {saveState === 'saving' ? 'Saving…' : 'Save draft'}
        </button>
        <button type="button" onClick={onExit} data-testid="toolbar-exit" className={`rounded-md border border-app-border p-1.5 text-app-muted hover:bg-app-muted/10 ${FOCUS_RING}`} aria-label="Exit editor">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function SaveStatusBadge({ state, dirty, retrying }: { state: SaveState; dirty: boolean; retrying: boolean }): JSX.Element | null {
  if (state === 'idle') {
    if (!dirty) return null;
    return <span className="text-xs text-amber-600" data-testid="save-status">Unsaved changes</span>;
  }
  if (state === 'conflict') {
    // The full explanation and the reload action live in the banner below the toolbar (ConflictBanner) —
    // this badge is just the at-a-glance status, same role it plays for every other state.
    return <span className="text-xs text-red-600" data-testid="save-status">Save conflict</span>;
  }
  // Phase 8D.6A: while an automatic retry is still scheduled, say so — a bare "Save failed" would read as
  // the editor having given up, when it's actually about to try again on its own.
  const text = state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : retrying ? 'Save failed — retrying…' : 'Save failed';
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

// Phase 8D.6B: offered on open when a localStorage snapshot from a previous session is still safely
// restorable (see draftRecovery.ts) — never applied automatically. Styled like ConflictBanner (an
// informational banner with an explicit confirm step) rather than a modal, since it's advisory, not
// blocking: the editor is already usable on the normally-opened draft while this sits above it.
function RecoveryBanner({ savedAt, onRestore, onDiscard }: { savedAt: string; onRestore: () => void; onDiscard: () => void }): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const when = (() => {
    try {
      return new Date(savedAt).toLocaleString();
    } catch {
      return 'a previous session';
    }
  })();
  return (
    <div role="alert" data-testid="popup-recovery-banner" className="border-b border-app-border bg-amber-500/10 px-4 py-3">
      <p className="text-sm font-medium text-app-text">Unsaved work from a previous session was found</p>
      <p className="mt-0.5 text-sm text-app-text">
        From {when} — never saved to the server, likely lost to a crash or closed tab before it could be. The
        draft you just opened is untouched either way; restoring replaces what's in the editor now with that
        unsaved version.
      </p>
      {!confirming ? (
        <div className="mt-2 flex gap-2">
          <Button testId="popup-recovery-restore" onClick={() => setConfirming(true)}>Restore it</Button>
          <Button testId="popup-recovery-discard" onClick={onDiscard}>Discard it</Button>
        </div>
      ) : (
        <div className="mt-2">
          <p className="text-sm font-medium text-app-text">Replace the currently open draft with the recovered version?</p>
          <div className="mt-2 flex gap-2">
            <Button testId="popup-recovery-restore-cancel" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button kind="danger" testId="popup-recovery-restore-confirm" onClick={onRestore}>Restore</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function LeftSidebar({ targetContainerId, format, schemaVersion }: { targetContainerId: string; format: PopupFormat; schemaVersion: string }): JSX.Element {
  const { query, actions } = useEditor();
  const { activeStepId, setActiveStepId } = useStepIsolation();
  // In a multi-step pop-up visitors see only what is in a step, so what would land next to the steps goes into the open one.
  const target = format === 'multi_step' && targetContainerId === CRAFT_ROOT_ID && activeStepId && query.getState().nodes[activeStepId] ? activeStepId : targetContainerId;
  function onAddStep(): void {
    const id = addStep(query, actions, schemaVersion);
    if (id) { actions.selectNode(id); setActiveStepId(id); }
  }
  const [tab, setTab] = useState<'components' | 'layers'>('components');
  return (
    <div className="flex w-72 shrink-0 flex-col border-r border-app-border bg-app-card">
      <div role="tablist" aria-label="Editor panels" className="flex border-b border-app-border">
        <button
          type="button" role="tab" aria-selected={tab === 'components'} onClick={() => setTab('components')}
          data-testid="tab-components"
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-inset ${tab === 'components' ? 'border-b-2 border-primary-500 text-app-text' : 'text-app-muted'}`}
        >
          <LayoutGrid className="h-3.5 w-3.5" /> Components
        </button>
        <button
          type="button" role="tab" aria-selected={tab === 'layers'} onClick={() => setTab('layers')}
          data-testid="tab-layers"
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-inset ${tab === 'layers' ? 'border-b-2 border-primary-500 text-app-text' : 'text-app-muted'}`}
        >
          <LayersIcon className="h-3.5 w-3.5" /> Layers
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {tab === 'components' ? <ComponentLibraryPanel targetContainerId={target} onAddStep={format === 'multi_step' ? onAddStep : undefined} /> : <LayersPanel />}
      </div>
    </div>
  );
}

/** A double click on words in the design: the first click selected the component, so its settings are there. All its words are
 * marked, so that typing replaces them, and the design follows every letter (PX-19, C7). */
function openWords(settings: HTMLElement | null): void {
  const field = settings?.querySelector<HTMLInputElement | HTMLTextAreaElement>('[data-words] input, [data-words] textarea');
  field?.focus();
  field?.select();
}

function EditorInner({
  installation, campaign, variantId, viewport, onViewport, onExit, onSaved, onDirtyChange, onReload,
}: {
  installation: WebsiteInstallation; campaign: PopupCampaign; variantId?: string; viewport: EditorViewport;
  onViewport: (v: EditorViewport) => void; onExit: () => void; onSaved: (c: PopupCampaign) => void;
  onDirtyChange?: (dirty: boolean) => void; onReload: (fresh: PopupCampaign) => void;
}): JSX.Element {
  const draft = draftOf(campaign, variantId);
  const variantName = variantId ? campaign.variants.find((v) => v.id === variantId)?.name ?? null : null;
  // Each A/B variant has its own draft, so each keeps its own crash-recovery snapshot.
  const recoveryKey = variantId ? `${campaign.id}:${variantId}` : campaign.id;
  const { query, actions, store, nodes } = useEditor((state) => ({ nodes: state.nodes }));
  const [saveState, setSaveState] = useState<SaveState>('idle');
  // PX-19, C4: leaving with unsaved edits saves them first and closes then. Only what cannot be saved needs a decision.
  const [leaving, setLeaving] = useState(false);
  const [retrying, setRetrying] = useState(false); // Phase 8D.6A: a retry is currently scheduled, pending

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
  const schemaVersion = draft.designDocument.schemaVersion;
  const baselineRef = useRef<PopupDesignDocument>(
    craftNodesToPopupDocument(popupDocumentToCraftNodes(draft.designDocument), schemaVersion),
  );
  const [dirty, setDirty] = useState(false);

  // Phase 8D.6B: a snapshot from a previous session, offered back only if still safe to (see
  // draftRecovery.ts's `isStillRestorable`) — read once, lazily, so opening the editor never does more
  // than one localStorage read even across re-renders.
  const [recovery, setRecovery] = useState<DraftRecoverySnapshot | null>(() => {
    const snapshot = readRecoverySnapshot(recoveryKey);
    if (!snapshot) return null;
    if (!isStillRestorable(snapshot, draft.id, draft.revision)) {
      // Someone saved since this snapshot was taken (maybe this same user, in another tab) — the server's
      // current draft has already moved past it, so offering it back would be confusing, not helpful.
      clearRecoverySnapshot(recoveryKey);
      return null;
    }
    const normalized = craftNodesToPopupDocument(popupDocumentToCraftNodes(snapshot.document), schemaVersion);
    if (stableStringify(normalized) === stableStringify(baselineRef.current)) {
      // Nothing to restore — the snapshot matches what's already open (e.g. it was written right before a
      // save that then succeeded cleanly, but the snapshot itself didn't get cleared for some reason).
      clearRecoverySnapshot(recoveryKey);
      return null;
    }
    return snapshot;
  });

  useEffect(() => {
    const current = craftNodesToPopupDocument(query.getSerializedNodes(), schemaVersion);
    const isDirty = stableStringify(current) !== stableStringify(baselineRef.current);
    setDirty(isDirty);
    setLeaving(false); // whoever goes on editing is not leaving any more
    // A fresh edit after a save (or a failed one) makes that status stale — never leave a "Saved" badge
    // showing once the saved content and the live draft have diverged again.
    if (isDirty) {
      setSaveState((prior) => (prior === 'saved' || prior === 'error' || prior === 'conflict' ? 'idle' : prior));
      // Phase 8D.6A: a fresh edit is the user actively working again, which takes priority over any pending
      // auto-retry backoff from an earlier transient failure — cancel it and let the normal debounced
      // autosave path (below) take over, rather than racing a stale retry against a save of newer content.
      clearRetry();
      triggerAutosave();
      // Phase 8D.6B: mirror every dirty edit into localStorage immediately (not on the 2s autosave debounce)
      // — this is the one thing meant to survive a crash that happens *before* that debounce ever fires.
      // Keyed to `ackRef`'s current token (not the opening `campaign.draft`), since after any save within
      // this session that token is what the next restore would need to still match against.
      saveRecoverySnapshot(recoveryKey, { draftId: ackRef.current.draftId, revision: ackRef.current.revision, document: current, savedAt: new Date().toISOString() });
    }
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
  const ackRef = useRef<{ revision: number; draftId: string }>({ revision: draft.revision, draftId: draft.id });

  // Phase 8D.6A: how many automatic retries have been attempted since the last successful save or the last
  // fresh edit (whichever is more recent) — reset by `clearRetry()`, which both a new edit and an explicit
  // manual Save call run, so a retry backoff never fires behind the user's back once they've either moved
  // on (new edit) or already taken the matter into their own hands (clicked Save themselves).
  const retryAttemptRef = useRef(0);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function clearRetry(): void {
    if (retryTimeoutRef.current) { clearTimeout(retryTimeoutRef.current); retryTimeoutRef.current = null; }
    retryAttemptRef.current = 0;
    setRetrying(false);
  }
  useEffect(() => {
    retryAttemptRef.current = 0;
    return () => {
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
      // A save that fails after the editor closed is not tried again: it could overtake the editor opened next. The
      // recovery copy offers the edits back there.
      retryAttemptRef.current = AUTOSAVE_RETRY_DELAYS_MS.length;
    };
  }, []);

  const save = useMutation({
    mutationFn: async () => {
      const nodes: SerializedNodes = query.getSerializedNodes();
      const document = craftNodesToPopupDocument(nodes, schemaVersion);
      const version = await savePopupDraft(installation.id, campaign.id, {
        designDocument: document, expectedRevision: ackRef.current.revision, expectedDraftId: ackRef.current.draftId, variantId,
      });
      return { version, document };
    },
    onMutate: () => {
      setSaveState('saving');
      return { seq: ++saveSeqRef.current };
    },
    onSuccess: ({ version, document }, _vars, context) => {
      if (context.seq !== saveSeqRef.current) return; // superseded by a newer save; this response is stale
      clearRetry(); // a retry that succeeds re-arms the full backoff for next time, same as any other save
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
      const latest = latestRef.current;
      onSaved(
        variantId
          ? { ...latest, variants: latest.variants.map((v) => (v.id === variantId ? { ...v, draft: version } : v)) }
          : { ...latest, draft: version },
      );
      // Phase 8D.6A: document B (the edit made while A was saving) didn't itself re-run the dirty-check
      // effect below — `nodes` already changed and was handled when the edit happened, back when the
      // autosave guard still saw `saveState === 'saving'` and skipped. Without this, B would sit dirty with
      // no autosave scheduled until some *further* edit happens to come along. Re-arming it here is what
      // makes autosave eventually cover B too, without requiring the user to type anything else.
      if (stillDirty) {
        triggerAutosave();
        // Phase 8D.6B: B's snapshot must now be keyed to A's just-returned token, or a crash before B's own
        // next edit (which would otherwise refresh it) would leave a recovery snapshot on disk that no
        // longer matches the server's current revision — making it look stale and un-restorable next time,
        // even though it's exactly the content that should be offered back.
        saveRecoverySnapshot(recoveryKey, { draftId: version.id, revision: version.revision, document: current, savedAt: new Date().toISOString() });
      } else {
        // Fully caught up with the server — nothing left that a crash right now could lose.
        clearRecoverySnapshot(recoveryKey);
      }
    },
    // `draft_conflict` means the UPDATE was refused, not applied — the live edits are intact and still
    // dirty, but retrying blindly would just re-send the same stale token and conflict again, so this is
    // reported distinctly from a generic failure: the user needs to reload the current draft, not just
    // retry. (`dirty` is left exactly as it was; nothing here discards anything the user typed.)
    onError: (err, _vars, context) => {
      if (context && context.seq !== saveSeqRef.current) return; // superseded; see onSuccess
      if (errorCode(err) === 'draft_conflict') {
        setSaveState('conflict');
        clearRetry(); // retrying a conflict would just conflict again — only "Reload latest draft" clears it
        return;
      }
      setSaveState('error');
      // Phase 8D.6A: a transient failure (network blip, 5xx) gets a few automatic retries with backoff
      // before falling back to the visible "Save failed" status — see AUTOSAVE_RETRY_DELAYS_MS above. This
      // runs for *every* save, not just autosave-triggered ones, since a manual Save that fails transiently
      // deserves the same safety net; `clearRetry()` on the next edit or next manual click still takes
      // precedence, so this never fights a user who's already moved on.
      if (retryAttemptRef.current < AUTOSAVE_RETRY_DELAYS_MS.length) {
        const delay = AUTOSAVE_RETRY_DELAYS_MS[retryAttemptRef.current]!;
        retryAttemptRef.current += 1;
        setRetrying(true);
        retryTimeoutRef.current = setTimeout(() => {
          retryTimeoutRef.current = null;
          save.mutate();
        }, delay);
      } else {
        // Retries exhausted — stop claiming one is still scheduled; the plain "Save failed" status and the
        // manual Save button are what's left, same as if retries had never been attempted.
        setRetrying(false);
      }
    },
  });

  // Phase 8D.6A: fires `save.mutate()` — the same mutation the manual Save button uses, never a second save
  // path — AUTOSAVE_DEBOUNCE_MS after the last edit. Guarded against firing while a save is already in
  // flight (the debounce alone can't prevent this: a save slower than the debounce window would otherwise
  // overlap the next one) and against a conflict state (where only an explicit "Reload latest draft" may
  // act; a conflict itself leaves `dirty`/`nodes` unchanged, so this won't be invoked again until a fresh
  // edit — which independently flips the state out of `'conflict'` already, per the dirty-check effect
  // below). `saveState` is read directly in the closure rather than through a ref: `useDebouncedCallback`
  // re-captures `callbackRef.current` to this render's closure on every render, so by the time the timeout
  // actually fires it already sees whatever `saveState` was current as of the last render before then.
  const triggerAutosave = useDebouncedCallback(() => {
    if (saveState === 'saving' || saveState === 'conflict' || publishingRef.current) return;
    // Nothing left to save: a manual Save already stored the edit, or it was undone. Saving again would only move the
    // draft's revision, and another tab that had just opened the draft would get a conflict nobody caused.
    if (!dirty) {
      clearRecoverySnapshot(recoveryKey); // an undone edit must not be offered back the next time the editor opens
      return;
    }
    save.mutate();
  }, AUTOSAVE_DEBOUNCE_MS);

  // PX-19, A5: publishing from the editor, for a pop-up that is live, scheduled or paused. `campaign` stays as it was when
  // the editor opened (see `ackRef`), so what a publish changes is kept here.
  const latestRef = useRef(campaign);
  const variantOf = (c: PopupCampaign) => (variantId ? c.variants.find((v) => v.id === variantId) : c.variants.find((v) => v.position === 0));
  const [published, setPublished] = useState<PopupVersion | null>((variantId ? variantOf(campaign)?.current : campaign.current) ?? null);
  const publishingRef = useRef(false);
  const publish = useMutation({
    // Always saves first: the server publishes the draft it has, and the save makes sure that it is this one. Someone
    // else's newer draft is a conflict here, and nothing is published.
    mutationFn: async () => {
      publishingRef.current = true; // no autosave in between: the draft row is a new one after publishing
      clearRetry();
      await save.mutateAsync();
      return publishPopupDraft(installation.id, campaign.id, variantId);
    },
    onSuccess: (fresh) => {
      const next = draftOf(fresh, variantId);
      ackRef.current = { revision: next.revision, draftId: next.id };
      latestRef.current = fresh;
      setPublished((variantId ? variantOf(fresh)?.current : fresh.current) ?? null);
      onSaved(fresh);
    },
    onSettled: () => {
      publishingRef.current = false;
      triggerAutosave(); // an edit made while this ran was not saved yet
    },
  });

  async function reloadLatestDraft(): Promise<void> {
    // An explicit, confirmed discard of local edits in favor of the server's current draft (ConflictBanner
    // already requires its own confirm step before this runs) — nothing local is left to recover from.
    clearRecoverySnapshot(recoveryKey);
    const fresh = await getPopupCampaign(installation.id, campaign.id);
    onReload(fresh);
  }

  function requestExit(): void {
    if (!dirty) { onExit(); return; }
    setLeaving(true);
    if (saveState === 'saving' || saveState === 'conflict' || publishingRef.current) return; // one is on its way, or cannot help
    clearRetry();
    save.mutate();
  }
  useEffect(() => {
    if (leaving && !dirty) onExit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving, dirty]);
  const cannotSave = saveState === 'error' || saveState === 'conflict';

  function restoreRecovery(): void {
    if (!recovery) return;
    actions.deserialize(popupDocumentToCraftNodes(recovery.document));
    clearRecoverySnapshot(recoveryKey);
    setRecovery(null);
  }

  function discardRecovery(): void {
    clearRecoverySnapshot(recoveryKey);
    setRecovery(null);
  }

  // Phase 8D.7: a snapshot of the live document, taken the moment Preview is clicked — not re-read on
  // every render — so the preview never remounts (and never loses whatever step/scroll position the
  // marketer navigated to inside it) just because they keep editing in the canvas behind it. Closing and
  // reopening Preview always takes a fresh snapshot, so it's never more than one click stale.
  const [previewDocument, setPreviewDocument] = useState<PopupDesignDocument | null>(null);

  // PX-15: the design as it is now, for the check next to it. A mere selection does not change `nodes`.
  const liveDocument = useMemo(
    () => (nodes[CRAFT_ROOT_ID] ? craftNodesToPopupDocument(query.getSerializedNodes(), schemaVersion) : draft.designDocument),
    [nodes], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const reaches = shownWhen(campaign);
  const shown = reaches !== null && variantOf(campaign)?.status === 'running' ? reaches : null;
  const publishedDocument = useMemo(
    () => published && craftNodesToPopupDocument(popupDocumentToCraftNodes(published.designDocument), schemaVersion), [published, schemaVersion],
  );
  const waiting = shown !== null && published !== null && !looksTheSame(liveDocument, publishedDocument!);
  const settingsRef = useRef<HTMLDivElement>(null);
  function selectByDocumentId(id: string): void {
    const key = id === liveDocument.root.id ? CRAFT_ROOT_ID : Object.keys(nodes).find((k) => ((nodes[k]!.data.custom as { msId?: string }).msId ?? k) === id);
    if (key) actions.selectNode(key);
  }

  return (
    <div className="flex h-full flex-col">
      <EditorToolbar
        installation={installation} campaign={campaign} draft={draft} variantName={variantName} viewport={viewport} onViewport={onViewport}
        saveState={saveState} retrying={retrying} dirty={dirty} onSave={() => { clearRetry(); save.mutate(); }} onExit={requestExit}
        publishing={publish.isPending} canUndo={canUndo} canRedo={canRedo} onUndo={() => actions.history.undo()} onRedo={() => actions.history.redo()}
        onPreview={() => setPreviewDocument(craftNodesToPopupDocument(query.getSerializedNodes(), schemaVersion))}
      />
      {previewDocument && (
        <PopupPreview
          format={draft.format}
          designDocument={previewDocument}
          language={languageOf(previewDocument)}
          viewport={viewport}
          onViewportChange={onViewport}
          onClose={() => setPreviewDocument(null)}
        />
      )}
      {leaving && dirty && (
        <div
          role="group" aria-labelledby="popup-discard-title" data-testid="popup-discard-guard"
          className="border-b border-app-border bg-amber-500/5 px-4 py-3"
        >
          <p id="popup-discard-title" className="text-sm font-medium text-app-text">{cannotSave ? 'Discard unsaved changes?' : 'Saving your changes…'}</p>
          <p className="text-sm text-app-text">
            {cannotSave ? 'Your last changes could not be saved. Leaving the editor discards them.' : 'The editor closes as soon as they are saved.'}
          </p>
          <div className="mt-2 flex gap-2">
            <Button kind="danger" onClick={() => { if (cannotSave) clearRecoverySnapshot(recoveryKey); onExit(); }} testId="popup-discard">{cannotSave ? 'Discard changes' : 'Leave now'}</Button>
            <Button onClick={() => setLeaving(false)} testId="popup-keep-editing">Keep editing</Button>
          </div>
        </div>
      )}
      {recovery && <RecoveryBanner savedAt={recovery.savedAt} onRestore={restoreRecovery} onDiscard={discardRecovery} />}
      {saveState === 'conflict' && <ConflictBanner onReload={reloadLatestDraft} />}
      {shown !== null && (waiting || publish.isSuccess) && (
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-app-border px-4 py-2 ${waiting ? 'bg-amber-500/5' : ''}`} data-testid="editor-live-changes">
          <p role="status" className="text-sm text-app-text">{waiting ? waitingText(shown, published!.publishedAt) : PUBLISHED_TEXT[shown]}</p>
          {waiting && (
            <Button kind="primary" onClick={() => publish.mutate()} disabled={publish.isPending || saveState === 'saving' || saveState === 'conflict'} testId="editor-publish-changes">
              {publish.isPending ? 'Publishing…' : 'Publish changes'}
            </Button>
          )}
          {!save.isError && <ErrorLine error={publish.error} />}
        </div>
      )}
      {save.isError && saveState !== 'conflict' && <div className="border-b border-app-border bg-red-50 px-4 py-2"><ErrorLine error={save.error} /></div>}
      <StepIsolationProvider>
        <StepStrip format={draft.format} schemaVersion={schemaVersion} />
        <div className="flex min-h-0 flex-1">
          <LeftSidebar targetContainerId={targetContainerId} format={draft.format} schemaVersion={schemaVersion} />
          <div className="min-w-0 flex-1" data-testid="editor-canvas" onDoubleClick={() => openWords(settingsRef.current)}>
            <FormatCanvas format={draft.format} viewport={viewport} language={languageOf(draft.designDocument)} rootProps={nodes.ROOT?.data.props}>
              <Frame data={popupDocumentToCraftNodes(draft.designDocument)} />
            </FormatCanvas>
          </div>
          <div ref={settingsRef} className="w-72 shrink-0 overflow-y-auto border-l border-app-border bg-app-card">
            <PropertiesPanel installationId={installation.id} viewport={viewport} onViewport={onViewport} />
            <details className="border-t border-app-border p-4" data-testid="editor-design-check" open>
              <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-app-muted">Design check</summary>
              <div className="mt-2"><DesignAdvice document={liveDocument} format={draft.format} onSelect={selectByDocumentId} /></div>
            </details>
            <details className="border-t border-app-border p-4" data-testid="editor-earlier-versions">
              <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-app-muted">Earlier versions</summary>
              <div className="mt-2">
                <EarlierVersions installationId={installation.id} campaignId={campaign.id} variantId={variantId} format={draft.format}
                  onBringBack={(document) => actions.deserialize(popupDocumentToCraftNodes(document))} />
              </div>
            </details>
          </div>
        </div>
      </StepIsolationProvider>
    </div>
  );
}

export function PopupEditorShell({ installation, campaign, variantId, onExit, onSaved, onDirtyChange }: {
  installation: WebsiteInstallation; campaign: PopupCampaign; variantId?: string; onExit: () => void; onSaved: (c: PopupCampaign) => void;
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
          key={`${campaignId}:${variantId ?? 'primary'}:${remountNonce}`}
          installation={installation}
          campaign={pinnedCampaign}
          variantId={variantId}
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
