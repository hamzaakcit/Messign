import { useEffect } from 'react';
import { act } from 'react';
import { render, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor, type SerializedNodes } from '@craftjs/core';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { insertComponent } from '../../engage/popupEditor/ComponentLibraryPanel.js';
import { LIBRARY_ITEMS } from '../../engage/popupEditor/componentLibrary.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';

/**
 * Phase 8D.4A: proves the structural rules declared in `structuralRules.ts` and wired into every
 * component's `.craft.rules` in `craftComponents.tsx` are actually enforced by the real Craft.js engine's
 * own `actions.move` — which calls `isDroppable`/`canMoveIn` internally and throws on rejection — not just
 * that `rulesForComponentType()`'s pure functions return the right booleans in isolation. A pure unit test
 * would miss a wiring mistake (a rule declared but never passed to `.craft.rules`, or attached under the
 * wrong component), which only a real mount + a real `actions.move` call can catch.
 */

type Harness = { actions: ReturnType<typeof useEditor>['actions']; query: ReturnType<typeof useEditor>['query'] };

function Capture({ onReady }: { onReady: (h: Harness) => void }) {
  const { actions, query } = useEditor();
  useEffect(() => { onReady({ actions, query }); }, [onReady, actions, query]);
  return null;
}

function mountEditor(initial: SerializedNodes): Promise<Harness> {
  return new Promise((resolve) => {
    let latest: Harness | null = null;
    render(
      <Editor resolver={CRAFT_RESOLVER}>
        <Frame data={initial} />
        <Capture onReady={(h) => { latest = h; }} />
      </Editor>,
    );
    void waitFor(() => { expect(latest).not.toBeNull(); }).then(() => resolve(latest!));
  });
}

describe('structural rules enforced by the real Craft.js engine (Phase 8D.4A)', () => {
  it('rejects moving an image into a form (image is not in FORM_ALLOWED_CHILD_TYPES)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } } },
          { id: 'img1', type: 'image', props: { alt: '' } },
        ],
      },
    };
    const { actions } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(() => act(() => { actions.move('img1', 'f1', 0); })).toThrow();
  });

  it('accepts moving a button into a form (button is an allowed child type)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } } },
          { id: 'b1', type: 'button', props: { label: 'Go', action: { type: 'submit_form' } } },
        ],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { actions.move('b1', 'f1', 0); });
    expect(query.node('f1').descendants()).toContain('b1');
  });

  it('rejects moving any node into a leaf type (e.g. text), which is never a drop target', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 't1', type: 'text', props: { text: 'hi' } },
          { id: 'd1', type: 'divider', props: {} },
        ],
      },
    };
    const { actions } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(() => act(() => { actions.move('d1', 't1', 0); })).toThrow();
  });

  it('accepts moving a heading into a plain container, columns or step (no type restriction there)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'cols', type: 'columns', props: { count: 2 } },
          { id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } },
        ],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { actions.move('h1', 'cols', 0); });
    expect(query.node('cols').descendants()).toContain('h1');
  });

  it('marks the root node as not draggable', async () => {
    const doc: PopupDesignDocument = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } };
    const { query } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(query.node('ROOT').isDraggable()).toBe(false);
  });

  it('leaves every non-root node draggable', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] },
    };
    const { query } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(query.node('h1').isDraggable()).toBe(true);
  });

  it('rejects exceeding MAX_CHILDREN (30) on a single parent', async () => {
    const children = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, type: 'text', props: {} }));
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'target', type: 'container', props: {}, children },
          { id: 'extra', type: 'text', props: { text: 'x' } },
        ],
      },
    };
    const { actions } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(() => act(() => { actions.move('extra', 'target', 0); })).toThrow();
  });

  it('accepts a move that stays within MAX_CHILDREN (29 existing + 1 incoming = 30, at the cap)', async () => {
    const children = Array.from({ length: 29 }, (_, i) => ({ id: `c${i}`, type: 'text', props: {} }));
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'target', type: 'container', props: {}, children },
          { id: 'extra', type: 'text', props: { text: 'x' } },
        ],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { actions.move('extra', 'target', 0); });
    expect(query.node('target').descendants()).toContain('extra');
  });

  it('accepts a same-parent reorder (swap with next sibling) even when the parent is already at MAX_CHILDREN (30) — the move adds no child', async () => {
    const children = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, type: 'text', props: {} }));
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'target', type: 'container', props: {}, children }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    // Craft.js's own move semantics insert-then-remove-old-occurrence: moving an element forward within
    // its own array needs target index = desiredFinalIndex + 1 (confirmed empirically; see
    // layerReorder.ts's own doc comment). c0 (index 0) swapping with c1 (index 1) needs target index 2.
    act(() => { actions.move('c0', 'target', 2); });
    const order = query.node('target').get().data.nodes;
    expect(order.slice(0, 2)).toEqual(['c1', 'c0']);
    expect(order).toHaveLength(30);
  });

  it('accepts a move of an existing node when the whole document is already at MAX_NODES (300) — the move adds no node', async () => {
    // root + a + movable + b + ten filler containers (<=29 leaves each, so no single parent ever nears
    // MAX_CHILDREN) totaling exactly 300 nodes, so this move tests MAX_NODES specifically, not MAX_CHILDREN.
    const fillers: PopupNode[] = [];
    let remaining = 300 - 4;
    let fi = 0;
    while (remaining > 0) {
      const leafCount = Math.min(29, remaining - 1);
      const leaves = Array.from({ length: leafCount }, (_, i) => ({ id: `f${fi}-${i}`, type: 'text', props: {} }));
      fillers.push({ id: `filler${fi}`, type: 'container', props: {}, children: leaves });
      remaining -= 1 + leafCount;
      fi += 1;
    }
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'a', type: 'container', props: {}, children: [{ id: 'movable', type: 'text', props: {} }] },
          { id: 'b', type: 'container', props: {} },
          ...fillers,
        ],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    act(() => { actions.move('movable', 'b', 0); });
    expect(query.node('b').descendants()).toContain('movable');
  });

  it('rejects a move that would push a subtree past MAX_NODE_DEPTH (10)', async () => {
    // root(1) -> wrapper(2) -> c0(3) -> c1(4) -> ... -> c7(10): a valid document at exactly the depth cap.
    // Moving one more (even leaf) node into c7 would land it at depth 11.
    let chain: PopupNode = { id: 'c7', type: 'container', props: {} };
    for (let i = 6; i >= 0; i--) chain = { id: `c${i}`, type: 'container', props: {}, children: [chain] };
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'wrapper', type: 'container', props: {}, children: [chain] },
          { id: 'extra', type: 'text', props: { text: 'x' } },
        ],
      },
    };
    const { actions } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(() => act(() => { actions.move('extra', 'c7', 0); })).toThrow();
  });

  it('rejects moving a container into its own descendant (Phase 8D.4C §5: confirming Craft.js\'s own built-in cycle protection, not a cycle-detector of our own)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [{ id: 'outer', type: 'container', props: {}, children: [{ id: 'inner', type: 'container', props: {} }] }],
      },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    expect(() => act(() => { actions.move('outer', 'inner', 0); })).toThrow();
    // Nothing moved: `outer` is still at the root, `inner` still its descendant, not the other way round.
    // Craft's own internal root node id is always 'ROOT', never the schema's own 'root' (a past bug here).
    expect(query.node('ROOT').descendants()).toContain('outer');
    expect(query.node('outer').descendants()).toContain('inner');
  });
});

describe('click-to-insert honors the same rules as drag (Phase 8D.4A, closing a pre-existing gap)', () => {
  function item(type: string) {
    const found = LIBRARY_ITEMS.find((i) => i.type === type);
    if (!found) throw new Error(`no library item for "${type}"`);
    return found;
  }

  it('refuses to insert an image into a form (actions.add never consults rules on its own)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } } }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    const id = insertComponent(query, actions, item('image'), 'f1');
    expect(id).toBeNull();
    expect(query.node('f1').descendants()).toEqual([]);
  });

  it('inserts a button into a form (an allowed child type)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } } }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    let id: string | null = null;
    act(() => { id = insertComponent(query, actions, item('button'), 'f1'); });
    expect(id).not.toBeNull();
    expect(query.node('f1').descendants()).toEqual([id]);
  });

  it('refuses to insert into a leaf type (never a drop target)', async () => {
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 't1', type: 'text', props: { text: 'hi' } }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    const id = insertComponent(query, actions, item('divider'), 't1');
    expect(id).toBeNull();
  });

  it('refuses to insert past MAX_CHILDREN (30) on the target container', async () => {
    const children = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, type: 'text', props: {} }));
    const doc: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'target', type: 'container', props: {}, children }] },
    };
    const { actions, query } = await mountEditor(popupDocumentToCraftNodes(doc));
    const id = insertComponent(query, actions, item('text'), 'target');
    expect(id).toBeNull();
  });
});
