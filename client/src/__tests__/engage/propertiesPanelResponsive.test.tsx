import { useEffect } from 'react';
import { render, screen, within, fireEvent, waitFor, act } from '@testing-library/react';
import { Editor, Frame, useEditor, type SerializedNodes, type EditorStore } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { PropertiesPanel } from '../../engage/popupEditor/PropertiesPanel.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';

/**
 * Phase 8D.5C: the Properties panel's responsive-override inspector, over a real Craft.js engine (the
 * same harness propertiesPanelRegistry.test.tsx and popupEditorHistory.test.tsx already use). Covers the
 * architecture doc's two load-bearing claims: (1) the breakpoint selector is pure view state — switching
 * it never calls setProp and never opens a Craft history entry — and (2) a field's displayed value is the
 * *resolved* (cascaded) one, not blank, even when nothing is overridden at the breakpoint currently shown.
 */

interface Harness { actions: ReturnType<typeof useEditor>['actions']; query: ReturnType<typeof useEditor>['query']; store: EditorStore }

function Capture({ onReady }: { onReady: (h: Harness) => void }) {
  const h = useEditor();
  onReady({ actions: h.actions, query: h.query, store: h.store });
  return null;
}

function SelectOnMount({ id }: { id: string }): null {
  const { actions } = useEditor();
  useEffect(() => { actions.selectNode(id); }, [actions, id]);
  return null;
}

async function mountSelected(root: PopupNode, selectId: string): Promise<Harness> {
  const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root };
  const nodes: SerializedNodes = popupDocumentToCraftNodes(doc);
  let ready: Harness | undefined;
  render(
    <Editor resolver={CRAFT_RESOLVER}>
      <Frame data={nodes} />
      <PropertiesPanel installationId="11111111-1111-1111-1111-111111111111" />
      <SelectOnMount id={selectId} />
      <Capture onReady={(h) => { ready = h; }} />
    </Editor>,
  );
  await waitFor(() => expect(ready).toBeDefined());
  return ready!;
}

describe('PropertiesPanel: responsive-override inspector (8D.5C)', () => {
  it('defaults to Desktop, with no override fields shown and no root cause to write anything', async () => {
    await mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }, 'h1');
    await waitFor(() => expect(screen.getByTestId('responsive-breakpoint')).toBeInTheDocument());
    expect(screen.getByTestId('responsive-breakpoint-desktop').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByTestId('responsive-overrides-tablet')).toBeNull();
    expect(screen.queryByTestId('responsive-overrides-mobile')).toBeNull();
  });

  it('is not shown for the root node', async () => {
    await mountSelected({ id: 'root', type: 'container', props: {} }, 'ROOT');
    await waitFor(() => expect(screen.getByTestId('properties-panel')).toBeInTheDocument());
    expect(screen.queryByTestId('responsive-breakpoint')).toBeNull();
  });

  it('switching breakpoints never calls setProp or opens a history entry (pure view state)', async () => {
    const { query } = await mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }, 'h1');
    await waitFor(() => expect(screen.getByTestId('responsive-breakpoint')).toBeInTheDocument());
    expect(query.history.canUndo()).toBe(false);
    fireEvent.click(screen.getByTestId('responsive-breakpoint-tablet'));
    await waitFor(() => expect(screen.getByTestId('responsive-overrides-tablet')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
    await waitFor(() => expect(screen.getByTestId('responsive-overrides-mobile')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('responsive-breakpoint-desktop'));
    await waitFor(() => expect(screen.queryByTestId('responsive-overrides-mobile')).toBeNull());
    expect(query.history.canUndo()).toBe(false); // still nothing undoable: no setProp call ever ran
    expect(query.node('h1').get().data.props.responsive).toBeUndefined(); // nothing was written either
  });

  it('shows the resolved/inherited value (not blank) at tablet before anything is overridden there', async () => {
    await mountSelected(
      { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1, align: 'center' } }] },
      'h1',
    );
    await waitFor(() => expect(screen.getByTestId('responsive-breakpoint')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('responsive-breakpoint-tablet'));
    await waitFor(() => expect(screen.getByTestId('responsive-overrides-tablet')).toBeInTheDocument());
    expect(screen.getByTestId('responsive-tablet-align-center').getAttribute('aria-pressed')).toBe('true'); // desktop's own align, cascaded
    const tabletSection = screen.getByTestId('responsive-overrides-tablet');
    expect(within(tabletSection).queryByLabelText('Reset Alignment to default')).toBeNull(); // not an override at tablet itself - nothing to reset
  });

  it('setting a tablet override commits it to responsive.tablet, and a Reset button appears', async () => {
    const { query } = await mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }, 'h1');
    await waitFor(() => expect(screen.getByTestId('responsive-breakpoint')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('responsive-breakpoint-tablet'));
    await waitFor(() => expect(screen.getByTestId('responsive-tablet-hidden')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('responsive-tablet-hidden'));
    await waitFor(() => expect((query.node('h1').get().data.props as Record<string, unknown>).responsive).toEqual({ tablet: { hidden: true } }));
    expect(screen.getByLabelText('Reset Hide at this breakpoint to default')).toBeInTheDocument();
  });

  it('resetting an override removes just that field, and the empty tablet/responsive objects are cleaned up', async () => {
    const { query, actions } = await mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }, 'h1');
    act(() => { actions.setProp('h1', (p: Record<string, unknown>) => { p.responsive = { tablet: { hidden: true } }; }); });
    fireEvent.click(screen.getByTestId('responsive-breakpoint-tablet'));
    await waitFor(() => expect(screen.getByLabelText('Reset Hide at this breakpoint to default')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Reset Hide at this breakpoint to default'));
    await waitFor(() => expect((query.node('h1').get().data.props as Record<string, unknown>).responsive).toBeUndefined());
  });

  it('a mobile override wins over an inherited tablet override for the same field', async () => {
    const { actions } = await mountSelected({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }, 'h1');
    act(() => { actions.setProp('h1', (p: Record<string, unknown>) => { p.responsive = { tablet: { align: 'center' }, mobile: { align: 'right' } }; }); });
    fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
    await waitFor(() => expect(screen.getByTestId('responsive-mobile-align-right').getAttribute('aria-pressed')).toBe('true'));
  });
});
