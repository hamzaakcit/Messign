import { useEffect } from 'react';
import { ROOT_NODE, useEditor, type Node } from '@craftjs/core';
import { Copy, Plus, Trash2 } from 'lucide-react';
import type { PopupFormat } from '../websiteApi';
import { LIBRARY_ITEMS } from './componentLibrary';
import { insertComponent } from './ComponentLibraryPanel';
import { autoLayerName } from './layerNaming';
import { moveSibling, siblingReorderBounds } from './layerReorder';
import { canDuplicateNode, deleteNode, duplicateNode } from './structuralActions';
import { useStepIsolation } from './stepIsolation';

/**
 * Step strip (Phase 8D.5D/8D.5E, architecture doc §4.1/§4.4). "Add step" and the canvas isolation it
 * drives are the genuinely new entry points these two checkpoints add; create/duplicate/reorder/delete
 * themselves reuse 8D.4's `structuralActions.ts`/`layerReorder.ts` exactly as they already exist, with zero
 * changes to either file — this file only decides *when* to call them and *where* a new step lands.
 *
 * Only shown for a `multi_step` campaign (the one format the SDK's own runtime,
 * `sdk/src/popupPlacement.ts`, treats `root.children` filtered to `type === 'step'` as navigable steps —
 * confirmed by rereading that file, not assumed). For every other format a `step` node is still a valid,
 * insertable container type (`componentLibrary.ts`'s generic library entry, unchanged), it is simply never
 * treated as a navigable step by production rendering, so there is nothing for this strip to manage.
 *
 * Reactivity follows `LayersPanel.tsx`'s `LayerRow` convention exactly: the strip itself subscribes to the
 * *root node object* (so an add/delete/reorder at root level — any change to its `data.nodes` — re-renders
 * it), and each tab subscribes to *its own node object* (so a rename or title edit on that one step
 * re-renders just that tab). Collecting only `state.events.selected` (derived data, not a node object)
 * would miss both: Craft's store only forces a re-render when a *subscribed* object's reference changes,
 * not whenever anything anywhere in the tree does.
 *
 * A tab's "active" state (8D.5E) is driven by `useStepIsolation`'s `activeStepId`, not Craft's own node
 * selection: selecting a component *inside* a step moves Craft's selection to that child, but the step
 * itself should stay the one the canvas is scoped to and the one this strip highlights. Clicking a tab
 * still also calls `actions.selectNode` (so the Properties panel shows the step's own props, matching
 * every other container's click-to-select behavior) — the two are set together, never one without the
 * other, but isolation is the one this strip's own highlight reads.
 */

function schemaTypeOf(node: Node): string {
  return String((node.data.custom as { msType?: string } | undefined)?.msType ?? '');
}
function customNameOf(node: Node): string | undefined {
  return (node.data.custom as { msName?: string } | undefined)?.msName;
}

/** The same "Step N — label" convention `LayersPanel.tsx`'s own `labelFor`/`stepPosition` already
 * establish, kept here as a small, independent, hand-synced copy rather than an import — `LayersPanel.tsx`
 * exports neither helper, and the architecture doc's own acceptance criteria for this checkpoint are
 * explicit that no changes are needed there; duplicating three lines of label logic is cheaper than
 * widening that file's public surface for a label format this strip needs too. */
function stepLabel(node: Node, position: number): string {
  const custom = customNameOf(node);
  if (custom) return `Step ${position} — ${custom}`;
  const auto = autoLayerName('step', 'Step', (node.data.props ?? {}) as Record<string, unknown>);
  return auto === 'Step' ? `Step ${position}` : `Step ${position}${auto.slice('Step'.length)}`;
}

const FOCUS_RING = 'focus:outline-none focus:ring-2 focus:ring-primary-500'; // 8D.4G convention (see LayersPanel.tsx's own buttons)

const STEP_LIBRARY_ITEM = LIBRARY_ITEMS.find((item) => item.type === 'step')!;

function StepTab({ id, position, isActive, onActivate }: { id: string; position: number; isActive: boolean; onActivate: () => void }): JSX.Element {
  const { query, actions, node } = useEditor((state) => ({ node: state.nodes[id] as Node | undefined }));
  if (!node) return <></>; // deleted between this render being scheduled and committed - nothing to show
  const label = stepLabel(node, position);
  const bounds = siblingReorderBounds(node, query.node);
  const canDuplicate = canDuplicateNode(query.node, id);
  return (
    <div
      role="tab"
      aria-selected={isActive}
      data-testid={`step-strip-tab-${id}`}
      className={`group flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs ${
        isActive ? 'border-primary-500 bg-primary-500/10 text-primary-600' : 'border-app-border text-app-muted hover:bg-app-muted/10'
      }`}
    >
      <button type="button" onClick={onActivate} className={`max-w-[12rem] truncate text-left rounded ${FOCUS_RING}`}>
        {label}
      </button>
      <button
        type="button"
        disabled={!bounds.canMoveUp}
        onClick={() => moveSibling(id, -1, query, actions)}
        aria-label={`Move ${label} earlier`}
        title="Move earlier"
        className={`rounded opacity-0 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-20 hover:text-app-text ${FOCUS_RING}`}
      >
        ←
      </button>
      <button
        type="button"
        disabled={!bounds.canMoveDown}
        onClick={() => moveSibling(id, 1, query, actions)}
        aria-label={`Move ${label} later`}
        title="Move later"
        className={`rounded opacity-0 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-20 hover:text-app-text ${FOCUS_RING}`}
      >
        →
      </button>
      <button
        type="button"
        disabled={!canDuplicate}
        onClick={() => duplicateNode(actions, query, id)}
        aria-label={`Duplicate ${label}`}
        title="Duplicate step"
        className={`rounded opacity-0 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-20 hover:text-app-text ${FOCUS_RING}`}
      >
        <Copy className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={() => deleteNode(actions, query, id)}
        aria-label={`Delete ${label}`}
        title="Delete step"
        className={`rounded opacity-0 group-hover:opacity-100 hover:text-danger ${FOCUS_RING}`}
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}

export function StepStrip({ format }: { format: PopupFormat }): JSX.Element | null {
  const { query, actions, root } = useEditor((state) => ({ root: state.nodes[ROOT_NODE] as Node | undefined }));
  const { activeStepId, setActiveStepId } = useStepIsolation();

  const stepIds = root ? (root.data.nodes ?? []).filter((id) => schemaTypeOf(query.node(id).get()) === 'step') : [];
  const firstStepId = stepIds[0] ?? null;

  // 8D.5E: default the canvas to the first step once steps exist, so a multi_step campaign is never shown
  // with every step stacked on top of each other before the marketer has clicked a tab. Hooks must run
  // unconditionally (before the `format` early return below), so this effect is a no-op whenever this
  // strip isn't shown at all (`firstStepId` is `null` for a non-multi_step format, since `root` only
  // yields root-level steps, and `step` nodes aren't placed there outside `multi_step` authoring).
  useEffect(() => {
    if (activeStepId === null && firstStepId !== null) setActiveStepId(firstStepId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStepId, firstStepId]);

  if (format !== 'multi_step' || !root) return null;

  function addStep(): void {
    // Always at the campaign root, regardless of what's currently selected (the acceptance criterion this
    // checkpoint is built around) — never ComponentLibraryPanel's selection-following `targetContainerId`.
    const id = insertComponent(query, actions, STEP_LIBRARY_ITEM, ROOT_NODE);
    if (id) { actions.selectNode(id); setActiveStepId(id); }
  }

  return (
    <div
      role="tablist"
      aria-label="Campaign steps"
      data-testid="step-strip"
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-app-border bg-app-card px-3 py-2"
    >
      {stepIds.map((id, index) => (
        <StepTab
          key={id}
          id={id}
          position={index + 1}
          isActive={activeStepId === id}
          onActivate={() => { actions.selectNode(id); setActiveStepId(id); }}
        />
      ))}
      <button
        type="button"
        onClick={addStep}
        aria-label="Add step"
        title="Add step"
        data-testid="step-strip-add"
        className={`flex shrink-0 items-center gap-1 rounded-md border border-dashed border-app-border px-2 py-1 text-xs text-app-muted hover:border-primary-500/60 hover:text-primary-600 ${FOCUS_RING}`}
      >
        <Plus className="h-3 w-3" /> Add step
      </button>
    </div>
  );
}
