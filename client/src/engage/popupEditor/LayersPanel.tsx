import { useEditor } from '@craftjs/core';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';

/**
 * Layers tab (Phase 8D.2, requirement §2/§8): the component hierarchy, synchronized with canvas selection
 * in both directions. This is deliberately a read/select-only tree — reordering, renaming and multi-step
 * structure display are 8D.4's "advanced layer management," per the scope boundary this subphase was given.
 * It is never a second source of truth: every label and nesting level comes from `query.node(id).get()`,
 * the same Craft.js state the canvas itself renders from.
 */

function LayerRow({ id, depth }: { id: string; depth: number }): JSX.Element | null {
  const { query, actions, selected, hovered } = useEditor((state) => ({
    selected: state.events.selected,
    hovered: state.events.hovered,
  }));
  const [expanded, setExpanded] = useState(true);
  const node = query.node(id).get();
  if (!node) return null;
  const childIds = node.data.nodes ?? [];
  const isSelected = selected.has(id);
  const isHovered = hovered.has(id);
  return (
    <div>
      <div
        role="treeitem"
        aria-selected={isSelected}
        tabIndex={0}
        data-testid={`layer-${id}`}
        onClick={() => actions.selectNode(id)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); actions.selectNode(id); } }}
        style={{ paddingLeft: depth * 16 }}
        className={`flex cursor-pointer items-center gap-1 rounded px-1.5 py-1 text-sm ${isSelected ? 'bg-primary-500/15 text-app-text' : isHovered ? 'bg-app-muted/10 text-app-text' : 'text-app-muted hover:bg-app-muted/5'}`}
      >
        {childIds.length > 0 ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v); }}
            aria-label={expanded ? 'Collapse' : 'Expand'}
            className="shrink-0"
          >
            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`} />
          </button>
        ) : <span className="w-3.5 shrink-0" />}
        <span className="truncate">{node.data.displayName}</span>
      </div>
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
