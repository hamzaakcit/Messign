import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Editor, Frame, useEditor } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { LayersPanel } from '../../engage/popupEditor/LayersPanel.js';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';

/**
 * Real-engine coverage (Phase 8D.4B) for the rendered Layers panel: per-type icons, content-derived auto
 * names, custom rename (inline edit + reset), sibling Up/Down reordering, step numbering, and the empty-
 * container placeholder — not just the pure helpers (`layerNaming.test.ts`, `layerReorder.test.tsx`)
 * these build on.
 */

function Capture({ onReady }: { onReady: (ctx: { query: ReturnType<typeof useEditor>['query'] }) => void }) {
  const { query } = useEditor();
  onReady({ query });
  return null;
}

async function mountPanel(doc: PopupDesignDocument) {
  let ready: { query: ReturnType<typeof useEditor>['query'] } | undefined;
  render(
    <Editor resolver={CRAFT_RESOLVER}>
      <Frame data={popupDocumentToCraftNodes(doc) as never} />
      <Capture onReady={(ctx) => { ready = ctx; }} />
      <LayersPanel />
    </Editor>,
  );
  await waitFor(() => expect(ready).toBeDefined());
  return ready!;
}

describe('LayersPanel (Phase 8D.4B)', () => {
  it('shows a content-derived auto name and the matching per-type icon', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Summer Sale', level: 1 } }] },
    };
    await mountPanel(doc);
    const row = screen.getByTestId('layer-h1');
    expect(within(row).getByText('Heading — Summer Sale')).toBeInTheDocument();
    expect(row.querySelector('svg')).not.toBeNull();
  });

  it('shows the empty-container placeholder for a canvas container with no children', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'c1', type: 'container', props: {} }] },
    };
    await mountPanel(doc);
    expect(screen.getByText('Empty')).toBeInTheDocument();
  });

  it('numbers step siblings and labels each with its own title', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 's1', type: 'step', props: { title: 'Welcome' } },
          { id: 's2', type: 'step', props: { title: 'Confirm' } },
        ],
      },
    };
    await mountPanel(doc);
    expect(within(screen.getByTestId('layer-s1')).getByText('Step 1 — Welcome')).toBeInTheDocument();
    expect(within(screen.getByTestId('layer-s2')).getByText('Step 2 — Confirm')).toBeInTheDocument();
  });

  it('keeps the step number when a step is given a custom name (a rename replaces the title, not the position)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 's1', type: 'step', props: { title: 'Welcome' } },
          { id: 's2', type: 'step', props: { title: 'Confirm' }, name: 'Final review' },
        ],
      },
    };
    await mountPanel(doc);
    expect(within(screen.getByTestId('layer-s2')).getByText('Step 2 — Final review')).toBeInTheDocument();
  });

  it('a non-step custom name replaces the generic type label outright, not just appends to it', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'b1', type: 'button', props: { label: 'Shop Now', action: { type: 'close' } }, name: 'Main CTA' }] },
    };
    await mountPanel(doc);
    expect(within(screen.getByTestId('layer-b1')).getByText('Main CTA')).toBeInTheDocument();
    expect(within(screen.getByTestId('layer-b1')).queryByText('Button — Main CTA')).toBeNull();
  });

  it('renames a layer via double-click + Enter, persists it to custom.msName, and offers a reset', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'b1', type: 'button', props: { label: 'Shop Now', action: { type: 'close' } } }] },
    };
    const { query } = await mountPanel(doc);
    fireEvent.doubleClick(screen.getByTestId('layer-label-b1'));
    const input = screen.getByTestId('layer-rename-input-b1') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Main CTA' } });
    act(() => { fireEvent.keyDown(input, { key: 'Enter' }); });
    await waitFor(() => expect(within(screen.getByTestId('layer-b1')).getByText('Main CTA')).toBeInTheDocument());
    expect((query.node('b1').get().data.custom as { msName?: string }).msName).toBe('Main CTA');

    act(() => { fireEvent.click(screen.getByLabelText('Reset to automatic name')); });
    await waitFor(() => expect(within(screen.getByTestId('layer-b1')).getByText('Button — Shop Now')).toBeInTheDocument());
    expect((query.node('b1').get().data.custom as { msName?: string }).msName).toBeUndefined();
  });

  it('Escape cancels an in-progress rename without changing the stored name', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 't1', type: 'text', props: { text: 'Original' } }] },
    };
    const { query } = await mountPanel(doc);
    fireEvent.doubleClick(screen.getByTestId('layer-label-t1'));
    fireEvent.change(screen.getByTestId('layer-rename-input-t1'), { target: { value: 'Discarded' } });
    fireEvent.keyDown(screen.getByTestId('layer-rename-input-t1'), { key: 'Escape' });
    expect(within(screen.getByTestId('layer-t1')).getByText('Text — Original')).toBeInTheDocument();
    expect((query.node('t1').get().data.custom as { msName?: string }).msName).toBeUndefined();
  });

  it('reorders siblings end-to-end via the Up/Down buttons and disables them at the bounds', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'a', type: 'text', props: { text: 'A' } },
          { id: 'b', type: 'text', props: { text: 'B' } },
          { id: 'c', type: 'text', props: { text: 'C' } },
        ],
      },
    };
    const { query } = await mountPanel(doc);
    expect(within(screen.getByTestId('layer-a')).getByLabelText('Move up')).toBeDisabled();
    expect(within(screen.getByTestId('layer-c')).getByLabelText('Move down')).toBeDisabled();

    act(() => { fireEvent.click(within(screen.getByTestId('layer-b')).getByLabelText('Move up')); });
    expect(query.node('ROOT').get().data.nodes).toEqual(['b', 'a', 'c']);
  });

  it('renders no rename, reorder or drag-handle controls on the root row', async () => {
    const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } };
    await mountPanel(doc);
    const rootRow = screen.getByTestId('layer-ROOT');
    expect(within(rootRow).queryByLabelText('Rename layer')).toBeNull();
    expect(within(rootRow).queryByLabelText('Move up')).toBeNull();
    expect(within(rootRow).queryByLabelText('Move down')).toBeNull();
    expect(within(rootRow).queryByTestId('layer-drag-handle-ROOT')).toBeNull();
  });

  it('wires a non-root row into Craft\'s own drag connector (Phase 8D.4C): the grip handle is a real native drag source', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] },
    };
    await mountPanel(doc);
    // `connectors.drag(el, id)` sets the native `draggable` attribute directly on the element it's given —
    // confirming this is set is confirming the handle is really connected to Craft's engine, not just styled
    // to look like one. Craft.js gates this on `rules.canDrag` itself (it no-ops otherwise), so a handle
    // that ends up draggable here is also proof 8D.4A's `canDragUnlessRoot` rule was consulted and passed.
    const handle = screen.getByTestId('layer-drag-handle-h1');
    expect(handle).toHaveAttribute('draggable', 'true');
  });

  it('duplicates a layer via its row button, inserting the clone as the next sibling (Phase 8D.4D)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } },
          { id: 'b1', type: 'button', props: { label: 'Go' } },
        ],
      },
    };
    const { query } = await mountPanel(doc);
    await act(async () => { fireEvent.click(within(screen.getByTestId('layer-h1')).getByLabelText('Duplicate layer')); });
    const order = query.node('ROOT').get().data.nodes;
    expect(order).toHaveLength(3);
    expect(order[0]).toBe('h1');
    expect(order[2]).toBe('b1');
    const cloneId = order[1];
    expect((query.node(cloneId).get().data.custom as { msType?: string }).msType).toBe('heading');
  });

  it('deletes a layer via its row button, including its own children', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'wrapper', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }],
      },
    };
    const { query } = await mountPanel(doc);
    await act(async () => { fireEvent.click(within(screen.getByTestId('layer-wrapper')).getByLabelText('Delete layer')); });
    expect(query.node('ROOT').get().data.nodes).toEqual([]);
    expect(query.getNodes().h1).toBeUndefined();
  });
});
