import { ROOT_NODE, useEditor, type Node } from '@craftjs/core';
import { Copy, Plus, Trash2 } from 'lucide-react';
import type { PopupFormat } from '../websiteApi';
import { LIBRARY_ITEMS } from './componentLibrary';
import { insertComponent } from './ComponentLibraryPanel';
import { autoLayerName } from './layerNaming';
import { moveSibling, siblingReorderBounds } from './layerReorder';
import { canDuplicateNode, deleteNode, duplicateNode } from './structuralActions';

/**
 * Step strip (Phase 8D.5D, architecture doc §4.1/§4.4, §5's 8D.5D). "Add step" is the one genuinely new
 * entry point this checkpoint adds; create/duplicate/reorder/delete themselves reuse 8D.4's
 * `structuralActions.ts`/`layerReorder.ts` exactly as they already exist, with zero changes to either file
 * — this file only decides *when* to call them and *where* a new step lands.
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

const STEP_LIBRARY_ITEM = LIBRARY_ITEMS.find((item) => item.type === 'step')!;

function StepTab({ id, position }: { id: string; position: number }): JSX.Element {
  const { query, actions, node, isSelected } = useEditor((state) => ({
    node: state.nodes[id] as Node | undefined,
    isSelected: state.events.selected.has(id),
  }));
  if (!node) return <></>; // deleted between this render being scheduled and committed - nothing to show
  const label = stepLabel(node, position);
  const bounds = siblingReorderBounds(node, query.node);
  const canDuplicate = canDuplicateNode(query.node, id);
  return (
    <div
      role="tab"
      aria-selected={isSelected}
      data-testid={`step-strip-tab-${id}`}
      className={`group flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs ${
        isSelected ? 'border-primary-500 bg-primary-500/10 text-primary-600' : 'border-app-border text-app-muted hover:bg-app-muted/10'
      }`}
    >
      <button type="button" onClick={() => actions.selectNode(id)} className="max-w-[12rem] truncate text-left">
        {label}
      </button>
      <button
        type="button"
        disabled={!bounds.canMoveUp}
        onClick={() => moveSibling(id, -1, query, actions)}
        aria-label={`Move ${label} earlier`}
        title="Move earlier"
        className="opacity-0 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-20 hover:text-app-text"
      >
        ←
      </button>
      <button
        type="button"
        disabled={!bounds.canMoveDown}
        onClick={() => moveSibling(id, 1, query, actions)}
        aria-label={`Move ${label} later`}
        title="Move later"
        className="opacity-0 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-20 hover:text-app-text"
      >
        →
      </button>
      <button
        type="button"
        disabled={!canDuplicate}
        onClick={() => duplicateNode(actions, query, id)}
        aria-label={`Duplicate ${label}`}
        title="Duplicate step"
        className="opacity-0 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-20 hover:text-app-text"
      >
        <Copy className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={() => deleteNode(actions, query, id)}
        aria-label={`Delete ${label}`}
        title="Delete step"
        className="opacity-0 group-hover:opacity-100 hover:text-danger"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}

export function StepStrip({ format }: { format: PopupFormat }): JSX.Element | null {
  const { query, actions, root } = useEditor((state) => ({ root: state.nodes[ROOT_NODE] as Node | undefined }));

  if (format !== 'multi_step' || !root) return null;

  const stepIds = (root.data.nodes ?? []).filter((id) => schemaTypeOf(query.node(id).get()) === 'step');

  function addStep(): void {
    // Always at the campaign root, regardless of what's currently selected (the acceptance criterion this
    // checkpoint is built around) — never ComponentLibraryPanel's selection-following `targetContainerId`.
    const id = insertComponent(query, actions, STEP_LIBRARY_ITEM, ROOT_NODE);
    if (id) actions.selectNode(id);
  }

  return (
    <div
      role="tablist"
      aria-label="Campaign steps"
      data-testid="step-strip"
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-app-border bg-app-card px-3 py-2"
    >
      {stepIds.map((id, index) => <StepTab key={id} id={id} position={index + 1} />)}
      <button
        type="button"
        onClick={addStep}
        aria-label="Add step"
        title="Add step"
        data-testid="step-strip-add"
        className="flex shrink-0 items-center gap-1 rounded-md border border-dashed border-app-border px-2 py-1 text-xs text-app-muted hover:border-primary-500/60 hover:text-primary-600"
      >
        <Plus className="h-3 w-3" /> Add step
      </button>
    </div>
  );
}
