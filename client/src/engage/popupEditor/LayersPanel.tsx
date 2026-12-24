import { useEditor, type Node } from '@craftjs/core';
import { ChevronDown, ChevronRight, ChevronUp, Copy, GripVertical, Pencil, RotateCcw, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ICONS } from './ComponentLibraryPanel';
import { LIBRARY_ITEMS } from './componentLibrary';
import { DISPLAY_NAMES } from './craftSchema';
import { autoLayerName } from './layerNaming';
import { moveSibling, siblingReorderBounds } from './layerReorder';
import { canDuplicateNode, deleteNode, duplicateNode } from './structuralActions';

/**
 * Layers tab (Phase 8D.2 §2/§8, extended by 8D.4B's "advanced layer management" per the architecture
 * doc §4: expand/collapse, per-type icons, sibling reordering, bidirectional selection sync, custom
 * layer renaming, multi-step display). Deliberately still never a second source of truth — every label,
 * icon and nesting level comes straight off `query.node(id).get()`, the same Craft.js state the canvas
 * itself renders from. The Up/Down controls (8D.4B) cover same-parent reordering via the identical
 * underlying `actions.move` call a drag would make, gated by the same 8D.4A `rules`.
 *
 * 8D.4C wires each row into Craft's own drag/drop connectors, reusing exactly the primitive every canvas
 * component already uses (`craftComponents.tsx`'s `connectRef(connect, drag)`) rather than a second drag
 * system: `connectors.connect(row, id)` (from `useEditor`, not `useNode` — a row isn't that node's own
 * rendered component, so the id must be passed explicitly) makes the row a valid native drop target, the
 * same call that already makes every canvas node one; `connectors.drag(handle, id)` is scoped to a small
 * grip handle, not the whole row, so dragging a row never fights the rename `<input>`'s own native text-
 * selection drag or an ordinary click-to-select. Craft's own `rules.canDrag` already gates whether `drag`
 * does anything at all (it silently no-ops for a node the 8D.4A rules mark undraggable) — nothing new to
 * enforce here. Insertion-indicator rendering and the move itself are Craft's existing engine behavior,
 * already active for canvas-internal drags via the same connectors; this file's new part is making the
 * Layers tree a second place those connectors are attached, not a second place that logic is written.
 *
 * 8D.4D adds Duplicate and Delete to the same hover-revealed control group, both going through
 * `structuralActions.ts` so this file, `PropertiesPanel.tsx` and the Cmd/Ctrl+D/Delete keyboard shortcuts
 * (`PopupEditorShell.tsx`) all land on the same clone/delete + selection-after-the-fact behavior rather
 * than three independently-drifting implementations.
 */

const MAX_LAYER_NAME_LENGTH = 80;
const ICON_KEY_BY_TYPE: Record<string, string> = Object.fromEntries(LIBRARY_ITEMS.map((item) => [item.type, item.icon]));

function schemaTypeOf(node: Node): string {
  return String((node.data.custom as { msType?: string } | undefined)?.msType ?? '');
}

function customNameOf(node: Node): string | undefined {
  return (node.data.custom as { msName?: string } | undefined)?.msName;
}

/** 1-based position among same-type `step` siblings, for "Step 1", "Step 2" display — `null` for any
 * other type, or a step with no parent (shouldn't happen outside the root itself, which is never a step). */
function stepPosition(query: ReturnType<typeof useEditor>['query'], node: Node): number | null {
  if (schemaTypeOf(node) !== 'step') return null;
  const parentId = node.data.parent;
  if (!parentId) return null;
  const parent = query.node(parentId).get();
  if (!parent) return null;
  const siblingSteps = (parent.data.nodes ?? []).filter((childId) => schemaTypeOf(query.node(childId).get()) === 'step');
  const index = siblingSteps.indexOf(node.id);
  return index >= 0 ? index + 1 : null;
}

/** The label a layer row shows. A user-set custom name replaces the generic type label outright (a
 * rename is the user's own chosen label, not an annotation on top of "Button") — except for a `step`,
 * where the 1-based position among its siblings is structural, navigation-relevant information kept
 * alongside any name: "Step 2 — Welcome" whether "Welcome" came from the title prop or a custom rename,
 * or plain "Step 2" with neither. With no custom name, the content-derived auto name (`layerNaming.ts`)
 * is used instead. */
function labelFor(query: ReturnType<typeof useEditor>['query'], node: Node): string {
  const schemaType = schemaTypeOf(node);
  const typeLabel = DISPLAY_NAMES[schemaType] ?? node.data.displayName;
  const stepNumber = stepPosition(query, node);
  const custom = customNameOf(node);
  if (custom) return stepNumber !== null ? `Step ${stepNumber} — ${custom}` : custom;
  const auto = autoLayerName(schemaType, typeLabel, (node.data.props ?? {}) as Record<string, unknown>);
  if (stepNumber === null) return auto;
  return auto === typeLabel ? `Step ${stepNumber}` : `Step ${stepNumber}${auto.slice(typeLabel.length)}`;
}

function LayerRow({ id, depth }: { id: string; depth: number }): JSX.Element | null {
  // `node` is pulled into the selector itself (not read fresh off `query` during render) so this row
  // re-renders whenever ITS OWN node data changes — a rename (`actions.setCustom`), a sibling reorder
  // (`actions.move`, which changes `data.nodes`/`data.parent`), or a props edit made elsewhere (e.g. the
  // Properties panel) that feeds `labelFor`'s auto name. `selected`/`hovered` are still read separately
  // since those live on `state.events`, not on the node itself.
  const { query, actions, connectors, node, selected, hovered } = useEditor((state) => ({
    selected: state.events.selected,
    hovered: state.events.hovered,
    node: state.nodes[id] as Node | undefined,
  }));
  const [expanded, setExpanded] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  if (!node) return null;
  // Rebound to a plain `Node` (not `Node | undefined`) so the closures below — called later, from a
  // click/keydown handler, not during this render — keep TypeScript's narrowing from the guard above.
  const currentNode: Node = node;
  const childIds = node.data.nodes ?? [];
  const isSelected = selected.has(id);
  const isHovered = hovered.has(id);
  const isRoot = id === 'ROOT';
  const schemaType = schemaTypeOf(node);
  const Icon = ICONS[ICON_KEY_BY_TYPE[schemaType]] ?? Square;
  const hasCustomName = Boolean(customNameOf(node));
  const { canMoveUp, canMoveDown } = siblingReorderBounds(node, query.node);
  const canDuplicate = !isRoot && canDuplicateNode(query.node, id);

  function startEditing(): void {
    setDraft(customNameOf(currentNode) ?? '');
    setEditing(true);
  }

  function commitEdit(): void {
    const trimmed = draft.trim().slice(0, MAX_LAYER_NAME_LENGTH);
    actions.setCustom(id, (custom) => {
      if (trimmed) custom.msName = trimmed;
      else delete custom.msName;
    });
    setEditing(false);
  }

  function resetToAutomatic(e: React.MouseEvent): void {
    e.stopPropagation();
    actions.setCustom(id, (custom) => { delete custom.msName; });
  }

  // `connect` registers this row's own DOM as the node's drop-target reference, exactly as every canvas
  // component's root ref already does (`craftComponents.tsx`'s `connectRef`) — same primitive, a second
  // place it's attached. `drag` is scoped to the small grip handle below, not this whole row, so it never
  // competes with the rename `<input>`'s native text-selection drag or a plain click-to-select.
  const connectRow = (el: HTMLDivElement | null): void => { if (el) connectors.connect(el, id); };
  const connectHandle = (el: HTMLDivElement | null): void => { if (el) connectors.drag(el, id); };

  return (
    <div>
      <div
        ref={connectRow}
        role="treeitem"
        aria-selected={isSelected}
        aria-expanded={childIds.length > 0 ? expanded : undefined}
        tabIndex={editing ? -1 : 0}
        data-testid={`layer-${id}`}
        onClick={() => { if (!editing) actions.selectNode(id); }}
        onKeyDown={(e) => { if (!editing && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); actions.selectNode(id); } }}
        style={{ paddingLeft: depth * 16 }}
        className={`group flex items-center gap-1 rounded px-1.5 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-inset ${editing ? '' : 'cursor-pointer'} ${isSelected ? 'bg-primary-500/15 text-app-text' : isHovered ? 'bg-app-muted/10 text-app-text' : 'text-app-muted hover:bg-app-muted/5'}`}
      >
        {childIds.length > 0 ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}
            aria-label={expanded ? 'Collapse' : 'Expand'}
            className="shrink-0 rounded focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} />
          </button>
        ) : <span className="w-3.5 shrink-0" />}
        <Icon className="h-3.5 w-3.5 shrink-0" />
        {editing ? (
          <input
            autoFocus
            data-testid={`layer-rename-input-${id}`}
            value={draft}
            maxLength={MAX_LAYER_NAME_LENGTH}
            placeholder="Automatic name"
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') commitEdit();
              else if (e.key === 'Escape') setEditing(false);
            }}
            className="min-w-0 flex-1 rounded border border-primary-500/40 bg-app-surface px-1 text-app-text outline-none"
          />
        ) : (
          <span
            data-testid={`layer-label-${id}`}
            className="min-w-0 flex-1 truncate"
            onDoubleClick={(e) => { if (!isRoot) { e.stopPropagation(); startEditing(); } }}
          >
            {labelFor(query, node)}
          </span>
        )}
        {!editing && !isRoot && (
          <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex group-focus-within:flex">
            <div
              ref={connectHandle}
              role="img"
              aria-label="Drag to reorder"
              title="Drag to reorder"
              data-testid={`layer-drag-handle-${id}`}
              className="cursor-grab rounded p-0.5 hover:bg-app-muted/10 active:cursor-grabbing"
            >
              <GripVertical className="h-3 w-3" />
            </div>
            {hasCustomName && (
              <button type="button" onClick={resetToAutomatic} aria-label="Reset to automatic name" title="Reset to automatic name" className="rounded p-0.5 hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500">
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); startEditing(); }}
              aria-label="Rename layer"
              title="Rename"
              className="rounded p-0.5 hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={(e) => { e.stopPropagation(); moveSibling(id, -1, query, actions); }}
              aria-label="Move up"
              title="Move up"
              className="rounded p-0.5 hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={(e) => { e.stopPropagation(); moveSibling(id, 1, query, actions); }}
              aria-label="Move down"
              title="Move down"
              className="rounded p-0.5 hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={!canDuplicate}
              onClick={(e) => { e.stopPropagation(); duplicateNode(actions, query, id); }}
              aria-label="Duplicate layer"
              title="Duplicate"
              className="rounded p-0.5 hover:bg-app-muted/10 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:pointer-events-none disabled:opacity-30"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); deleteNode(actions, query, id); }}
              aria-label="Delete layer"
              title="Delete"
              className="rounded p-0.5 hover:bg-danger/10 hover:text-danger focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>
      {expanded && childIds.length === 0 && node.data.isCanvas && (
        <p style={{ paddingLeft: (depth + 1) * 16 }} className="py-0.5 text-xs italic text-app-muted/70">Empty</p>
      )}
      {expanded && childIds.map((childId) => <LayerRow key={childId} id={childId} depth={depth + 1} />)}
    </div>
  );
}

export function LayersPanel(): JSX.Element {
  return (
    <div role="tree" aria-label="Component layers" data-testid="layers-panel">
      <LayerRow id="ROOT" depth={0} />
    </div>
  );
}
