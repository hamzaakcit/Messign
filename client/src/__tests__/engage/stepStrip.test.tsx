import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor, type SerializedNodes, type EditorStore } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { StepStrip } from '../../engage/popupEditor/StepStrip.js';
import { LayersPanel } from '../../engage/popupEditor/LayersPanel.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';

/**
 * Phase 8D.5D: the step strip's "Add step" (always at campaign root, never wherever is selected),
 * duplicate-aware reorder, and delete — all reusing structuralActions.ts/layerReorder.ts unchanged, per
 * the architecture doc's acceptance criteria. The real Craft.js harness pattern follows
 * propertiesPanelRegistry.test.tsx/popupEditorHistory.test.tsx.
 */

interface Harness { query: ReturnType<typeof useEditor>['query']; actions: ReturnType<typeof useEditor>['actions']; store: EditorStore }

function Capture({ onReady }: { onReady: (h: Harness) => void }) {
  const h = useEditor();
  onReady({ query: h.query, actions: h.actions, store: h.store });
  return null;
}

async function mount(root: PopupNode, format: 'multi_step' | 'centered_modal' = 'multi_step', withLayers = false): Promise<Harness> {
  const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root };
  const nodes: SerializedNodes = popupDocumentToCraftNodes(doc);
  let ready: Harness | undefined;
  render(
    <Editor resolver={CRAFT_RESOLVER}>
      <Frame data={nodes} />
      <StepStrip format={format} />
      {withLayers && <LayersPanel />}
      <Capture onReady={(h) => { ready = h; }} />
    </Editor>,
  );
  await waitFor(() => expect(ready).toBeDefined());
  return ready!;
}

function stepRoot(steps: PopupNode[]): PopupNode {
  return { id: 'root', type: 'container', props: {}, children: steps };
}

describe('StepStrip (8D.5D)', () => {
  it('renders nothing for a non-multi_step format', async () => {
    await mount(stepRoot([{ id: 's1', type: 'step', props: { title: 'Step' } }]), 'centered_modal');
    expect(screen.queryByTestId('step-strip')).toBeNull();
  });

  it('shows one tab per root-level step, in order, with "Step N" default labels', async () => {
    await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 's2', type: 'step', props: { title: 'Welcome' } },
    ]));
    await waitFor(() => expect(screen.getByTestId('step-strip')).toBeInTheDocument());
    expect(within(screen.getByTestId('step-strip-tab-s1')).getByText('Step 1')).toBeInTheDocument();
    expect(within(screen.getByTestId('step-strip-tab-s2')).getByText('Step 2 — Welcome')).toBeInTheDocument();
  });

  it('a step nested inside a non-root container is not shown as a tab (only root-level steps are navigable)', async () => {
    await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 'c1', type: 'container', props: {}, children: [{ id: 'nested-step', type: 'step', props: { title: 'Nested' } }] },
    ]));
    await waitFor(() => expect(screen.getByTestId('step-strip')).toBeInTheDocument());
    expect(screen.queryByTestId('step-strip-tab-nested-step')).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(1);
  });

  it('"Add step" inserts at campaign root even when a non-root container is currently selected', async () => {
    const { query, actions } = await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 'c1', type: 'container', props: {} },
    ]));
    await waitFor(() => expect(screen.getByTestId('step-strip')).toBeInTheDocument());
    actions.selectNode('c1'); // select something that is NOT the root and NOT a step
    fireEvent.click(screen.getByTestId('step-strip-add'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    const root = query.node('ROOT').get();
    const newStepId = root.data.nodes.find((id) => id !== 's1' && id !== 'c1')!;
    expect(query.node(newStepId).get().data.parent).toBe('ROOT'); // landed at root, not inside c1
  });

  it('duplicating a step adds a second tab, independent of the original', async () => {
    await mount(stepRoot([{ id: 's1', type: 'step', props: { title: 'Step' } }]));
    await waitFor(() => expect(screen.getByTestId('step-strip-tab-s1')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Duplicate Step 1'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
  });

  it('deleting a step removes just that tab', async () => {
    await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 's2', type: 'step', props: { title: 'Step' } },
    ]));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    fireEvent.click(screen.getByLabelText('Delete Step 1'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1));
    expect(screen.queryByTestId('step-strip-tab-s1')).toBeNull();
    expect(screen.getByTestId('step-strip-tab-s2')).toBeInTheDocument();
  });

  it('reordering via the earlier/later controls moves a step, disabling at either end', async () => {
    const { query } = await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 's2', type: 'step', props: { title: 'Step' } },
      { id: 's3', type: 'step', props: { title: 'Step' } },
    ]));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(3));
    expect(screen.getByLabelText('Move Step 1 earlier')).toBeDisabled();
    expect(screen.getByLabelText('Move Step 3 later')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Move Step 2 earlier'));
    await waitFor(() => expect(query.node('ROOT').get().data.nodes).toEqual(['s2', 's1', 's3']));
  });

  it('a renamed step shows the exact same label in the step strip and the Layers panel', async () => {
    await mount(stepRoot([{ id: 's1', type: 'step', props: { title: 'Step' } }]), 'multi_step', true);
    await waitFor(() => expect(screen.getByTestId('step-strip-tab-s1')).toBeInTheDocument());
    fireEvent.doubleClick(screen.getByTestId('layer-label-s1'));
    const input = screen.getByTestId('layer-rename-input-s1');
    fireEvent.change(input, { target: { value: 'Welcome' } });
    fireEvent.blur(input);
    await waitFor(() => expect(within(screen.getByTestId('step-strip-tab-s1')).getByText('Step 1 — Welcome')).toBeInTheDocument());
    expect(screen.getByTestId('layer-label-s1')).toHaveTextContent('Step 1 — Welcome');
  });
});
