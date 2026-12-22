import { describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { Editor, Frame, useEditor } from '@craftjs/core';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { canDuplicateNode, deleteNode, duplicateNode } from '../../engage/popupEditor/structuralActions.js';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';

/**
 * Real-Craft.js-engine coverage (Phase 8D.4D) for duplicate + delete — the same mounting pattern
 * `structuralRules.test.tsx`/`layerReorder.test.tsx` use, so these prove the actual tree Craft.js ends up
 * with after a call, not just that `actions.addNodeTree`/`actions.delete` were invoked with some arguments.
 */

type Harness = { actions: ReturnType<typeof useEditor>['actions']; query: ReturnType<typeof useEditor>['query'] };

function Capture({ onReady }: { onReady: (h: Harness) => void }) {
  const h = useEditor();
  onReady({ actions: h.actions, query: h.query });
  return null;
}

async function mountEditor(initial: ReturnType<typeof popupDocumentToCraftNodes>): Promise<Harness> {
  let ready: Harness | undefined;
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

describe('cloneSubtree / duplicateNode (Phase 8D.4D)', () => {
  it('clones a leaf node as a new sibling directly after itself, with a new id but the same type and props', async () => {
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
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    let newId: string | null = null;
    act(() => { newId = duplicateNode(actions, query, 'h1'); });
    expect(newId).not.toBeNull();
    expect(newId).not.toBe('h1');

    const siblings = query.node('ROOT').childNodes();
    expect(siblings).toEqual(['h1', newId, 'b1']);
    const cloned = query.node(newId as string).get();
    expect((cloned.data.custom as { msType?: string }).msType).toBe('heading');
    expect((cloned.data.custom as { msId?: string }).msId).toBe(newId);
    expect(cloned.data.props).toEqual({ text: 'Hi', level: 1 });
  });

  it('selects the duplicate once it is added', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    let newId: string | null = null;
    act(() => { newId = duplicateNode(actions, query, 'h1'); });
    expect(query.getEvent('selected').contains(newId as string)).toBe(true);
  });

  it('clones a container and every descendant, each with its own new id, preserving the subtree shape', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          {
            id: 'wrapper', type: 'container', props: {},
            children: [
              { id: 'h1', type: 'heading', props: { text: 'Title', level: 2 } },
              { id: 'b1', type: 'button', props: { label: 'Click' } },
            ],
          },
        ],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    let newId: string | null = null;
    act(() => { newId = duplicateNode(actions, query, 'wrapper'); });
    expect(newId).not.toBeNull();

    const clonedWrapper = query.node(newId as string).get();
    expect(clonedWrapper.data.nodes).toHaveLength(2);
    const [clonedH1Id, clonedB1Id] = clonedWrapper.data.nodes;
    expect([clonedH1Id, clonedB1Id]).not.toContain('h1');
    expect([clonedH1Id, clonedB1Id]).not.toContain('b1');

    const clonedH1 = query.node(clonedH1Id).get();
    expect((clonedH1.data.custom as { msType?: string }).msType).toBe('heading');
    expect(clonedH1.data.props).toEqual({ text: 'Title', level: 2 });
    expect(clonedH1.data.parent).toBe(newId);

    const clonedB1 = query.node(clonedB1Id).get();
    expect((clonedB1.data.custom as { msType?: string }).msType).toBe('button');
    expect(clonedB1.data.parent).toBe(newId);

    // The original subtree is untouched.
    expect(query.node('wrapper').get().data.nodes).toEqual(['h1', 'b1']);
  });

  it('preserves a custom layer name (msName) on the clone', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, name: 'Hero Container', children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    let newId: string | null = null;
    act(() => { newId = duplicateNode(actions, query, 'h1'); });
    act(() => { actions.setCustom('h1', (custom) => { custom.msName = 'Lead-in'; }); });
    let secondId: string | null = null;
    act(() => { secondId = duplicateNode(actions, query, 'h1'); });
    const cloned = query.node(secondId as string).get();
    expect((cloned.data.custom as { msName?: string }).msName).toBe('Lead-in');
    void newId;
  });

  it('refuses to duplicate the root', async () => {
    const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(canDuplicateNode(query.node, 'ROOT')).toBe(false);
    let result: string | null = 'not-called';
    act(() => { result = duplicateNode(actions, query, 'ROOT'); });
    expect(result).toBeNull();
  });

  it('refuses to duplicate once the parent is already at MAX_CHILDREN (30)', async () => {
    const children = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, type: 'text', props: {} }));
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(canDuplicateNode(query.node, 'c0')).toBe(false);
    let result: string | null = 'not-called';
    act(() => { result = duplicateNode(actions, query, 'c0'); });
    expect(result).toBeNull();
    expect(query.node('ROOT').childNodes()).toHaveLength(30);
  });

  it('refuses to duplicate a subtree that would push the document past MAX_NODES (300)', async () => {
    // 298 filler leaves + the wrapper (1) + its one child (1) = 300, already at the cap; duplicating the
    // 2-node wrapper subtree would add 2 more, past the cap.
    const fillers = Array.from({ length: 298 }, (_, i) => ({ id: `f${i}`, type: 'text', props: {} }));
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'wrapper', type: 'container', props: {}, children: [{ id: 'inner', type: 'text', props: {} }] }, ...fillers],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(canDuplicateNode(query.node, 'wrapper')).toBe(false);
    let result: string | null = 'not-called';
    act(() => { result = duplicateNode(actions, query, 'wrapper'); });
    expect(result).toBeNull();
  });
});

describe('deleteNode (Phase 8D.4D)', () => {
  it('deletes a leaf node', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { deleteNode(actions, query, 'h1'); });
    expect(query.node('ROOT').childNodes()).toEqual([]);
  });

  it('deletes a container and every descendant with it (cascading)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'wrapper', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { deleteNode(actions, query, 'wrapper'); });
    expect(query.node('ROOT').childNodes()).toEqual([]);
    expect(query.getNodes().h1).toBeUndefined();
  });

  it('refuses to delete the root', async () => {
    const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { deleteNode(actions, query, 'ROOT'); });
    expect(query.getNodes().ROOT).toBeDefined();
  });

  it('selection-after-delete: deleting the currently selected node falls back to selecting its parent', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'wrapper', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { actions.selectNode('h1'); });
    act(() => { deleteNode(actions, query, 'h1'); });
    expect(query.getEvent('selected').contains('wrapper')).toBe(true);
  });

  it('selection-after-delete: deleting an ancestor of the current selection also falls back to the deleted node\'s own parent', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'wrapper', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] }],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { actions.selectNode('h1'); });
    act(() => { deleteNode(actions, query, 'wrapper'); });
    expect(query.getEvent('selected').contains('ROOT')).toBe(true);
  });

  it('selection-after-delete: deleting an unrelated, unselected node leaves the current selection alone', async () => {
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
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { actions.selectNode('h1'); });
    act(() => { deleteNode(actions, query, 'b1'); });
    expect(query.getEvent('selected').contains('h1')).toBe(true);
  });
});
