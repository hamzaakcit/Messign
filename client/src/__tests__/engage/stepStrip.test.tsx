import { act, render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor, type SerializedNodes, type EditorStore } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { StepStrip } from '../../engage/popupEditor/StepStrip.js';
import { StepIsolationProvider } from '../../engage/popupEditor/stepIsolation.js';
import { LayersPanel } from '../../engage/popupEditor/LayersPanel.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';

/**
 * Phase 8D.5D/8D.5E: the step strip's "Add step" (always at campaign root, never wherever is selected),
 * duplicate-aware reorder, delete, and canvas isolation (one step's subtree shown at a time) — all reusing
 * structuralActions.ts/layerReorder.ts unchanged, per the architecture doc's acceptance criteria. The real
 * Craft.js harness pattern follows propertiesPanelRegistry.test.tsx/popupEditorHistory.test.tsx.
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
      <StepIsolationProvider>
        <Frame data={nodes} />
        <StepStrip format={format} />
        {withLayers && <LayersPanel />}
      </StepIsolationProvider>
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
    await waitFor(() => expect(screen.getByLabelText('Move Step 1 earlier')).toBeDisabled());
    fireEvent.click(screen.getByText('Step 3'));
    expect(screen.getByLabelText('Move Step 3 later')).toBeDisabled();
    fireEvent.click(screen.getByText('Step 2'));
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

describe('StepStrip canvas isolation (8D.5E)', () => {
  it('defaults the canvas to the first step, hiding the others, before any tab is clicked', async () => {
    await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 's2', type: 'step', props: { title: 'Step' } },
    ]));
    await waitFor(() => expect(screen.getByTestId('step-body-s1')).toHaveAttribute('data-isolated', 'false'));
    expect(screen.getByTestId('step-body-s2')).toHaveAttribute('data-isolated', 'true');
  });

  it('clicking a tab switches which step the canvas shows, and highlights that tab', async () => {
    await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 's2', type: 'step', props: { title: 'Step' } },
    ]));
    await waitFor(() => expect(screen.getByTestId('step-body-s1')).toHaveAttribute('data-isolated', 'false'));
    fireEvent.click(within(screen.getByTestId('step-strip-tab-s2')).getByText('Step 2'));
    await waitFor(() => expect(screen.getByTestId('step-body-s2')).toHaveAttribute('data-isolated', 'false'));
    expect(screen.getByTestId('step-body-s1')).toHaveAttribute('data-isolated', 'true');
    expect(screen.getByTestId('step-strip-tab-s2')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('step-strip-tab-s1')).toHaveAttribute('aria-selected', 'false');
  });

  it('switching the active step is pure view state: no history entry, no document change', async () => {
    const { query } = await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 's2', type: 'step', props: { title: 'Step' } },
    ]));
    await waitFor(() => expect(screen.getByTestId('step-body-s1')).toHaveAttribute('data-isolated', 'false'));
    const before = JSON.stringify(query.getSerializedNodes());
    expect(query.history.canUndo()).toBe(false);
    fireEvent.click(within(screen.getByTestId('step-strip-tab-s2')).getByText('Step 2'));
    await waitFor(() => expect(screen.getByTestId('step-body-s2')).toHaveAttribute('data-isolated', 'false'));
    expect(query.history.canUndo()).toBe(false);
    expect(JSON.stringify(query.getSerializedNodes())).toBe(before);
  });

  it('adding steps one at a time from an empty document keeps isolation on the most recently added step', async () => {
    const { query } = await mount(stepRoot([]));
    await waitFor(() => expect(screen.getByTestId('step-strip')).toBeInTheDocument());
    expect(screen.queryAllByRole('tab')).toHaveLength(0);

    fireEvent.click(screen.getByTestId('step-strip-add'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1));
    const step1Id = query.node('ROOT').get().data.nodes[0]!;
    await waitFor(() => expect(screen.getByTestId(`step-body-${step1Id}`)).toHaveAttribute('data-isolated', 'false'));

    fireEvent.click(screen.getByTestId('step-strip-add'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    const step2Id = query.node('ROOT').get().data.nodes.find((id) => id !== step1Id)!;
    await waitFor(() => expect(screen.getByTestId(`step-body-${step2Id}`)).toHaveAttribute('data-isolated', 'false'));
    expect(screen.getByTestId(`step-body-${step1Id}`)).toHaveAttribute('data-isolated', 'true');
  });

  it('does not affect the Layers panel: both steps still show as rows regardless of which is isolated', async () => {
    await mount(stepRoot([
      { id: 's1', type: 'step', props: { title: 'Step' } },
      { id: 's2', type: 'step', props: { title: 'Step' } },
    ]), 'multi_step', true);
    await waitFor(() => expect(screen.getByTestId('step-body-s1')).toHaveAttribute('data-isolated', 'false'));
    expect(screen.getByTestId('layer-label-s1')).toBeInTheDocument();
    expect(screen.getByTestId('layer-label-s2')).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('step-strip-tab-s2')).getByText('Step 2'));
    await waitFor(() => expect(screen.getByTestId('step-body-s2')).toHaveAttribute('data-isolated', 'false'));
    expect(screen.getByTestId('layer-label-s1')).toBeInTheDocument();
    expect(screen.getByTestId('layer-label-s2')).toBeInTheDocument();
  });

  it('the first "Add step" makes what is already there Step 1, and one undo takes it back (PX-19)', async () => {
    const { query, actions } = await mount(stepRoot([
      { id: 'h1', type: 'heading', props: { text: 'Merhaba', level: 2 } }, { id: 'b1', type: 'button', props: { label: 'Devam', action: { type: 'next_step' } } },
    ]));
    fireEvent.click(await screen.findByTestId('step-strip-add'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    const [first, second] = query.node('ROOT').get().data.nodes;
    expect(query.node(first!).get().data.nodes).toEqual(['h1', 'b1']);
    expect(query.node(second!).get().data.nodes).toEqual([]);
    expect(query.getEvent('selected').first()).toBe(second);
    act(() => actions.history.undo());
    await waitFor(() => expect(query.node('ROOT').get().data.nodes).toEqual(['h1', 'b1']));
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });

  it('an empty pop-up gets one step', async () => {
    await mount(stepRoot([]));
    fireEvent.click(await screen.findByTestId('step-strip-add'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1));
  });

  it('shows another step when adding the open one is undone, not an empty window', async () => {
    const { actions } = await mount(stepRoot([{ id: 's1', type: 'step', props: { title: 'Step' }, children: [{ id: 'h1', type: 'heading', props: { text: 'Merhaba', level: 2 } }] }]));
    expect(await screen.findByText('Merhaba')).toBeVisible();
    fireEvent.click(screen.getByTestId('step-strip-add'));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2));
    act(() => actions.history.undo());
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1));
    await waitFor(() => expect(screen.getByTestId('step-strip-tab-s1')).toHaveAttribute('aria-selected', 'true'));
  });
});
