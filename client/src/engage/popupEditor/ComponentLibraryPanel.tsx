import { useMemo, useState } from 'react';
import { useEditor } from '@craftjs/core';
import {
  CheckSquare, ChevronDown, ClipboardList, Columns3, Heading, Image, Layers, Mail, Minus,
  MousePointerClick, MoveVertical, Phone, Search, ShieldCheck, Square, TextCursorInput, Ticket, Timer, Type, X,
} from 'lucide-react';
import { LIBRARY_CATEGORIES, LIBRARY_ITEMS, generateNodeId, type LibraryItem } from './componentLibrary';
import { CRAFT_RESOLVER } from './craftComponents';

/**
 * The component library (Phase 8D.2, requirement §3): searchable, categorized, with both drag-from-library
 * and click-to-insert (the keyboard/screen-reader-accessible alternative requirement §7 also asks for).
 * Insertion always goes through Craft.js's own `actions.add`, onto the currently selected canvas-capable
 * node (or the root) — there is no second path that could produce a node this editor's canvas doesn't
 * also recognize.
 */

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Square, Columns3, MoveVertical, Minus, Heading, Type, Image, MousePointerClick, X, Timer, Ticket,
  ClipboardList, TextCursorInput, Mail, Phone, CheckSquare, ShieldCheck, Layers,
};

function freshNode(query: ReturnType<typeof useEditor>['query'], item: LibraryItem, id: string) {
  const component = CRAFT_RESOLVER[item.type];
  if (!component) throw new Error(`insertComponent: no resolver for "${item.type}"`);
  return query.parseFreshNode({
    id,
    data: {
      type: component,
      props: item.defaultProps,
      isCanvas: item.isCanvas,
      custom: { msId: id, msType: item.type },
    },
  }).toNode();
}

/** Click-to-insert (requirement §7's keyboard-accessible alternative to drag-and-drop): adds directly onto
 * the chosen container via Craft.js's own `actions.add`. */
export function insertComponent(
  query: ReturnType<typeof useEditor>['query'],
  actions: ReturnType<typeof useEditor>['actions'],
  item: LibraryItem,
  containerId: string,
): string {
  const id = generateNodeId(item.type);
  actions.add(freshNode(query, item, id), containerId);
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
        className="flex w-full items-center justify-between px-1 py-1 text-left text-xs font-semibold uppercase tracking-wide text-app-muted"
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

export function ComponentLibraryPanel({ targetContainerId }: { targetContainerId: string }): JSX.Element {
  const { query, actions } = useEditor();
  const [search, setSearch] = useState('');
  const byCategory = useMemo(() => {
    const map = new Map<string, LibraryItem[]>();
    for (const cat of LIBRARY_CATEGORIES) map.set(cat, LIBRARY_ITEMS.filter((i) => i.category === cat));
    return map;
  }, []);

  function onInsert(item: LibraryItem): void {
    const id = insertComponent(query, actions, item, targetContainerId);
    actions.selectNode(id);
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
      <div className="mt-2">
        {LIBRARY_CATEGORIES.map((cat) => (
          <CategorySection key={cat} category={cat} items={byCategory.get(cat) ?? []} query={search} onInsert={onInsert} />
        ))}
      </div>
    </div>
  );
}
