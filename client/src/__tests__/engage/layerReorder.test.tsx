import { describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { Editor, Frame, useEditor } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { moveSibling, siblingReorderBounds } from '../../engage/popupEditor/layerReorder.js';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';

/**
 * Real-Craft.js-engine coverage (Phase 8D.4B) for `layerReorder.ts`'s Up/Down sibling swap — the same
 * mounting pattern `structuralRules.test.tsx` uses, so these prove `moveSibling` produces the exact final
 * order a user expects from an Up/Down click, not just that `actions.move` was called with some index.
 */

function Capture({ onReady }: { onReady: (ctx: { actions: ReturnType<typeof useEditor>['actions']; query: ReturnType<typeof useEditor>['query'] }) => void }) {
  const { actions, query } = useEditor();
  onReady({ actions, query });
  return null;
}

async function mountEditor(initial: ReturnType<typeof popupDocumentToCraftNodes>) {
  let ready: { actions: ReturnType<typeof useEditor>['actions']; query: ReturnType<typeof useEditor>['query'] } | undefined;
  render(
    <Editor resolver={CRAFT_RESOLVER}>
      <Frame data={initial as never} />
      <Capture onReady={(ctx) => { ready = ctx; }} />
    </Editor>,
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (!ready) throw new Error('editor never became ready');
  return ready;
}

function threeSiblingsDoc(): PopupDesignDocument {
  return {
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
}

describe('moveSibling (Phase 8D.4B Layers panel reordering)', () => {
  it('swaps a middle node with its previous sibling on direction -1', async () => {
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(threeSiblingsDoc()));
    act(() => { moveSibling('b', -1, query, actions); });
    expect(query.node('ROOT').get().data.nodes).toEqual(['b', 'a', 'c']);
  });

  it('swaps a middle node with its next sibling on direction +1', async () => {
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(threeSiblingsDoc()));
    act(() => { moveSibling('b', 1, query, actions); });
    expect(query.node('ROOT').get().data.nodes).toEqual(['a', 'c', 'b']);
  });

  it('moving the first node up is a no-op (no actions.move call, order unchanged)', async () => {
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(threeSiblingsDoc()));
    act(() => { moveSibling('a', -1, query, actions); });
    expect(query.node('ROOT').get().data.nodes).toEqual(['a', 'b', 'c']);
  });

  it('moving the last node down is a no-op (order unchanged)', async () => {
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(threeSiblingsDoc()));
    act(() => { moveSibling('c', 1, query, actions); });
    expect(query.node('ROOT').get().data.nodes).toEqual(['a', 'b', 'c']);
  });

  it('repeated down-moves walk a node to the very end in the correct order', async () => {
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(threeSiblingsDoc()));
    act(() => { moveSibling('a', 1, query, actions); });
    expect(query.node('ROOT').get().data.nodes).toEqual(['b', 'a', 'c']);
    act(() => { moveSibling('a', 1, query, actions); });
    expect(query.node('ROOT').get().data.nodes).toEqual(['b', 'c', 'a']);
  });
});

describe('siblingReorderBounds (Phase 8D.4B Layers panel: Up/Down disabled state)', () => {
  it('disables Up for the first sibling and Down for the last, enabling the middle one both ways', async () => {
    const { query } = await mountEditor(popupDocumentToCraftNodes(threeSiblingsDoc()));
    const helpers = query.node;
    expect(siblingReorderBounds(query.node('a').get(), helpers)).toEqual({ canMoveUp: false, canMoveDown: true });
    expect(siblingReorderBounds(query.node('b').get(), helpers)).toEqual({ canMoveUp: true, canMoveDown: true });
    expect(siblingReorderBounds(query.node('c').get(), helpers)).toEqual({ canMoveUp: true, canMoveDown: false });
  });

  it('disables both for the root node (no parent to reorder within)', async () => {
    const { query } = await mountEditor(popupDocumentToCraftNodes(threeSiblingsDoc()));
    expect(siblingReorderBounds(query.node('ROOT').get(), query.node)).toEqual({ canMoveUp: false, canMoveDown: false });
  });

  it('disables both for an only child', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'solo', type: 'text', props: {} }] },
    };
    const { query } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(siblingReorderBounds(query.node('solo').get(), query.node)).toEqual({ canMoveUp: false, canMoveDown: false });
  });
});
