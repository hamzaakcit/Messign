import { useEffect } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor, type SerializedNodes } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { LayersPanel } from '../../engage/popupEditor/LayersPanel.js';
import { PropertiesPanel } from '../../engage/popupEditor/PropertiesPanel.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';

/**
 * Real-Craft.js-engine coverage (Phase 8D.4D) for the Properties panel's own Duplicate/Delete header
 * buttons — the same `structuralActions.ts` calls `structuralActions.test.tsx` already proves against the
 * engine directly and `LayersPanel.test.tsx` proves via its own row buttons; this file proves the third
 * trigger (the Properties panel header) wires to the same behavior, not a fourth implementation.
 */

function SelectOnMount({ id }: { id: string }): null {
  const { actions } = useEditor();
  useEffect(() => { actions.selectNode(id); }, [actions, id]);
  return null;
}

function Capture({ onReady }: { onReady: (query: ReturnType<typeof useEditor>['query']) => void }) {
  const { query } = useEditor();
  onReady(query);
  return null;
}

function mountSelected(root: PopupNode, selectId: string) {
  const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root };
  const nodes: SerializedNodes = popupDocumentToCraftNodes(doc);
  let query: ReturnType<typeof useEditor>['query'] | undefined;
  const result = render(
    <Editor resolver={CRAFT_RESOLVER}>
      <Frame data={nodes} />
      <PropertiesPanel installationId="11111111-1111-1111-1111-111111111111" />
      <SelectOnMount id={selectId} />
      <Capture onReady={(q) => { query = q; }} />
    </Editor>,
  );
  return { ...result, getQuery: () => query! };
}

describe('PropertiesPanel: Duplicate/Delete header buttons (8D.4D)', () => {
  it('duplicates the selected component and selects the clone', async () => {
    const { getQuery } = mountSelected(
      { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] },
      'h1',
    );
    await waitFor(() => expect(screen.getByLabelText('Duplicate component')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Duplicate component'));
    await waitFor(() => {
      const order = getQuery().node('ROOT').get().data.nodes;
      expect(order).toHaveLength(2);
    });
    const order = getQuery().node('ROOT').get().data.nodes;
    expect(order[0]).toBe('h1');
    const cloneId = order[1];
    expect(getQuery().getEvent('selected').contains(cloneId)).toBe(true);
  });

  it('deletes the selected component and selects its parent', async () => {
    const { getQuery } = mountSelected(
      {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'wrapper', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }],
      },
      'h1',
    );
    await waitFor(() => expect(screen.getByLabelText('Delete component')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Delete component'));
    await waitFor(() => expect(getQuery().getNodes().h1).toBeUndefined());
    expect(getQuery().getEvent('selected').contains('wrapper')).toBe(true);
  });

  it('shows neither button for the root', async () => {
    mountSelected({ id: 'root', type: 'container', props: {} }, 'ROOT');
    await waitFor(() => expect(screen.getByTestId('properties-name')).toBeInTheDocument());
    expect(screen.queryByLabelText('Duplicate component')).toBeNull();
    expect(screen.queryByLabelText('Delete component')).toBeNull();
  });
});

describe('PropertiesPanel: typing, then choosing another component', () => {
  it('keeps the text when another layer is pressed while the field still has the focus', async () => {
    const root: PopupNode = {
      id: 'root', type: 'container', props: {},
      children: [{ id: 'h1', type: 'heading', props: { text: 'Old heading', level: 1 } }, { id: 't1', type: 'text', props: { text: 'Old text' } }],
    };
    let query: ReturnType<typeof useEditor>['query'] | undefined;
    render(
      <Editor resolver={CRAFT_RESOLVER}>
        <Frame data={popupDocumentToCraftNodes({ schemaVersion: 'popup-v1', root })} />
        <LayersPanel />
        <PropertiesPanel installationId="11111111-1111-1111-1111-111111111111" />
        <SelectOnMount id="h1" />
        <Capture onReady={(q) => { query = q; }} />
      </Editor>,
    );
    const field = await screen.findByTestId('prop-heading-text');
    field.focus();
    fireEvent.change(field, { target: { value: 'New heading' } });
    // As in Chrome: the layer is draggable, so the press does not take the focus away from the field.
    const layer = screen.getByText(/Old text/, { selector: '[role="treeitem"] *' });
    fireEvent.mouseDown(layer);
    fireEvent.click(layer);
    await waitFor(() => expect(screen.getByTestId('prop-text-text')).toHaveValue('Old text'));
    expect(query!.node('h1').get().data.props.text).toBe('New heading');
    expect(query!.node('t1').get().data.props.text).toBe('Old text');
  });
});
