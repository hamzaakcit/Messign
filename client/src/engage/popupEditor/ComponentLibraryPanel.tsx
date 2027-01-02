import { useMemo, useState } from 'react';
import { ROOT_NODE, useEditor } from '@craftjs/core';
import {
  BadgeCheck, Bookmark, CheckSquare, ChevronDown, ClipboardList, Columns3, GalleryHorizontal, Heading, Image, Layers, ListChecks, Mail, MailCheck, Minus,
  MousePointerClick, MoveVertical, Phone, Search, ShieldCheck, Square, Star, TextCursorInput, Ticket, Timer, Type, X,
} from 'lucide-react';
import { LIBRARY_CATEGORIES, LIBRARY_ITEMS, generateNodeId, type LibraryItem } from './componentLibrary';
import { CRAFT_RESOLVER } from './craftComponents';
import { canInsertComponentType, placeFor } from './structuralRules';
import { startingProps } from './insertDefaults';

/**
 * The component library (Phase 8D.2, requirement §3): searchable, categorized, with both drag-from-library
 * and click-to-insert (the keyboard/screen-reader-accessible alternative requirement §7 also asks for).
 * Insertion always goes through Craft.js's own `actions.add`, onto the currently selected canvas-capable
 * node (or the root) — there is no second path that could produce a node this editor's canvas doesn't
 * also recognize.
 *
 * Phase 8D.4A: `actions.add` itself never consults Craft.js's own `rules` (confirmed by reading the
 * compiled reducer — see `structuralRules.ts`'s module doc), so `insertComponent` below runs
 * `canInsertComponentType` by hand first. Drag-to-create (`LibraryCard`'s `connectors.create`, just below)
 * does not need this — it drives Craft.js's own drag tracking, which already consults the same rules.
 */

/** Keyed by `LibraryItem.icon`; exported so other editor panels (the Layers panel's per-type icons) show
 * the exact same icon for a given schema type, rather than maintaining a second lookup by hand. */
export const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Square, Columns3, MoveVertical, Minus, Heading, Type, Image, MousePointerClick, X, Timer, Ticket,
  ClipboardList, TextCursorInput, Mail, MailCheck, Phone, CheckSquare, ShieldCheck, Layers, Star, GalleryHorizontal, BadgeCheck, Bookmark, ListChecks,
};

function freshNode(query: ReturnType<typeof useEditor>['query'], item: LibraryItem, id: string) {
  const component = CRAFT_RESOLVER[item.type];
  if (!component) throw new Error(`insertComponent: no resolver for "${item.type}"`);
  return query.parseFreshNode({
    id,
    data: {
      type: component,
      props: startingProps(item.type, item.defaultProps, query.getState().nodes),
      isCanvas: item.isCanvas,
      custom: { msId: id, msType: item.type },
    },
  }).toNode();
}

/** Click-to-insert (requirement §7's keyboard-accessible alternative to drag-and-drop): adds directly onto
 * the chosen container via Craft.js's own `actions.add`, after confirming `canInsertComponentType` allows
 * it — `actions.add` would otherwise silently accept an incompatible insert (e.g. an `image` into a
 * `form`) that drag-to-create already refuses. Returns `null`, inserting nothing, when the target rejects
 * this type or is already at a size/depth cap; the caller then has nothing to select. */
export function insertComponent(
  query: ReturnType<typeof useEditor>['query'],
  actions: ReturnType<typeof useEditor>['actions'],
  item: LibraryItem,
  selectedContainerId: string,
  index?: number,
): string | null {
  // Next to the steps and above them, so that one step progress serves every step.
  const above = item.type === 'step_progress';
  const containerId = above ? ROOT_NODE : selectedContainerId;
  if (!canInsertComponentType(containerId, item.type, query.node)) return null;
  const id = generateNodeId(item.type);
  actions.add(freshNode(query, item, id), containerId, above ? 0 : index);
  return id;
}

/** `connectors.create` is Craft.js's own mechanism for dragging a brand-new component in from outside the
 * canvas — it drives the same insertion indicators and valid-drop-target highlighting a reorder-drag
 * inside the canvas gets, so "invalid nesting" is prevented by the same engine either way, not a second,
 * hand-rolled check. The callback form (returning a `NodeTree`, built the same way click-to-insert does)
 * is what lets a dragged-in node carry this editor's own id/`custom` metadata from the moment it lands. */
function LibraryCard({ item, onInsert }: { item: LibraryItem; onInsert: () => void }): JSX.Element {
  const { connectors, query } = useEditor();
  const Icon = ICONS[item.icon] ?? Square;
  return (
    <button
      type="button"
      ref={(el) => {
        if (!el) return;
        connectors.create(el, () => {
          const id = generateNodeId(item.type);
          const node = freshNode(query, item, id);
          return { rootNodeId: id, nodes: { [id]: node } };
        });
      }}
      onClick={onInsert}
      data-testid={`library-item-${item.type}`}
      title={`Add ${item.label}`}
      className="flex flex-col items-center gap-1.5 rounded-md border border-app-border bg-app-card p-2.5 text-center transition-colors hover:border-primary-500/60 hover:bg-primary-500/5 focus:outline-none focus:ring-2 focus:ring-primary-500"
    >
      <Icon className="h-5 w-5 text-app-muted" />
      <span className="text-xs text-app-text">{item.label}</span>
    </button>
  );
}

function CategorySection({ category, items, query: q, onInsert }: {
  category: string; items: LibraryItem[]; query: string; onInsert: (item: LibraryItem) => void;
}): JSX.Element | null {
  const [open, setOpen] = useState(true);
  const filtered = items.filter((item) => item.label.toLowerCase().includes(q.toLowerCase()));
  if (filtered.length === 0) return null;
  return (
    <div className="border-b border-app-border/60 py-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between rounded px-1 py-1 text-left text-xs font-semibold uppercase tracking-wide text-app-muted focus:outline-none focus:ring-2 focus:ring-primary-500"
      >
        {category}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2 px-1">
          {filtered.map((item) => <LibraryCard key={item.type} item={item} onInsert={() => onInsert(item)} />)}
        </div>
      )}
    </div>
  );
}

export function ComponentLibraryPanel({ targetContainerId, onAddStep }: {
  targetContainerId: string;
  /** In a multi-step pop-up a step always goes next to the others, never inside the one that is open. */
  onAddStep?: () => void;
}): JSX.Element {
  const { query, actions, selectedId } = useEditor((state) => ({ selectedId: Array.from(state.events.selected)[0] }));
  const [search, setSearch] = useState('');
  // Said until something else is selected. `about`: what was selected right after the click.
  const [note, setNote] = useState<{ text: string; about: string | undefined } | null>(null);
  const hasSteps = onAddStep !== undefined;
  const byCategory = useMemo(() => {
    const map = new Map<string, LibraryItem[]>();
    // Only a multi-step pop-up has a progress to show.
    for (const cat of LIBRARY_CATEGORIES) map.set(cat, LIBRARY_ITEMS.filter((i) => i.category === cat && (hasSteps || i.type !== 'step_progress')));
    return map;
  }, [hasSteps]);

  function onInsert(item: LibraryItem): void {
    if (item.type === 'step' && onAddStep) { onAddStep(); return; }
    const place = item.type === 'step_progress' ? { containerId: ROOT_NODE, index: undefined } : placeFor(targetContainerId, item.type, query.node);
    const id = place && insertComponent(query, actions, item, place.containerId, place.index);
    if (!id) {
      setNote({ text: `${item.label} was not added: there is no room left in this pop-up. Delete something first.`, about: selectedId });
      return;
    }
    actions.selectNode(id);
    const wanted = (query.node(targetContainerId).get().data.custom as { msType?: string }).msType;
    const block = LIBRARY_ITEMS.find((i) => i.type === wanted)?.label ?? 'selected block';
    setNote(place.index === undefined ? null : { text: `${item.label} does not fit into the ${block}, so it is now next to it.`, about: id });
  }

  return (
    <div data-testid="component-library">
      <div className="relative px-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-app-muted" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search components"
          aria-label="Search components"
          data-testid="library-search"
          className="input-theme w-full pl-8 text-sm"
        />
      </div>
      {/* Sticky: the click that needs it can be far down the list. */}
      <div role="status" className="sticky top-0 z-10">
        {note && note.about === selectedId && (
          <p className="mx-1 mt-2 rounded-md border border-amber-500/40 bg-app-bg px-2 py-1.5 shadow text-xs text-app-text" data-testid="library-note">{note.text}</p>
        )}
      </div>
      <div className="mt-2">
        {LIBRARY_CATEGORIES.map((cat) => (
          <CategorySection key={cat} category={cat} items={byCategory.get(cat) ?? []} query={search} onInsert={onInsert} />
        ))}
      </div>
    </div>
  );
}
