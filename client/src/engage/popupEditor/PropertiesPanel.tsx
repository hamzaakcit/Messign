import { useEditor } from '@craftjs/core';
import { LIBRARY_ITEMS } from './componentLibrary';

/**
 * Right sidebar (Phase 8D.2, requirement §2): basic selected-component information only. Comprehensive
 * property controls (typography, spacing, actions, responsive overrides, …) are 8D.3 — this panel exists
 * now so the extension point (where those controls will be added) is real and already wired to selection,
 * not a stub that 8D.3 would have to build from scratch.
 */

export function PropertiesPanel(): JSX.Element {
  const { selected } = useEditor((state) => {
    const [id] = Array.from(state.events.selected);
    if (!id || !state.nodes[id]) return { selected: null };
    const node = state.nodes[id];
    return {
      selected: {
        id,
        displayName: node.data.displayName,
        type: (node.data.custom as { msType?: string } | undefined)?.msType ?? String(node.data.displayName),
        isCanvas: node.data.isCanvas,
        childCount: node.data.nodes?.length ?? 0,
      },
    };
  });

  if (!selected) {
    return (
      <div data-testid="properties-panel-empty" className="p-4 text-sm text-app-muted">
        Select a component on the canvas to see its details.
      </div>
    );
  }

  const meta = LIBRARY_ITEMS.find((i) => i.type === selected.type);

  return (
    <div data-testid="properties-panel" className="space-y-3 p-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">Component</p>
        <p className="text-sm font-medium text-app-text" data-testid="properties-name">{selected.displayName}</p>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">Type</p>
        <p className="text-sm text-app-text" data-testid="properties-type">{meta?.label ?? selected.type}</p>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">ID</p>
        <p className="font-mono text-xs text-app-muted" data-testid="properties-id">{selected.id}</p>
      </div>
      {selected.isCanvas && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-app-muted">Contains</p>
          <p className="text-sm text-app-text">{selected.childCount} component{selected.childCount === 1 ? '' : 's'}</p>
        </div>
      )}
      <p className="pt-2 text-xs text-app-muted">Full editing controls for this component arrive in a later update.</p>
    </div>
  );
}
