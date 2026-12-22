import { useEffect } from 'react';
import { render, waitFor } from '@testing-library/react';
import { Editor, Frame, useEditor, type SerializedNodes } from '@craftjs/core';
import { craftNodesToPopupDocument, popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';

/**
 * Phase 8D.1: proves the REAL Craft.js engine (mount, render, internal reconciliation, re-serialization)
 * preserves a converted document — not just that this repo's own adapter functions agree with themselves,
 * which the pure unit tests in popupEditorCraftSchema.test.ts already cover.
 */

function Capture({ onReady }: { onReady: (nodes: SerializedNodes) => void }) {
  const { query } = useEditor();
  useEffect(() => { onReady(query.getSerializedNodes()); }, [onReady, query]);
  return null;
}

function mountAndCapture(initial: SerializedNodes): Promise<SerializedNodes> {
  return new Promise((resolve) => {
    let latest: SerializedNodes | null = null;
    render(
      <Editor resolver={CRAFT_RESOLVER}>
        <Frame data={initial} />
        <Capture onReady={(nodes) => { latest = nodes; }} />
      </Editor>,
    );
    void waitFor(() => { expect(latest).not.toBeNull(); }).then(() => resolve(latest!));
  });
}

describe('Craft.js integration (real editor engine, not just the adapter functions)', () => {
  it('mounts a converted document and re-serializes it back to the same PopupDesignDocument', async () => {
    const original: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: [
          { id: 'h1', type: 'heading', props: { text: 'Get 15% off', level: 1 } },
          { id: 'cols', type: 'columns', props: { count: 2 }, children: [
            { id: 'ca', type: 'text', props: { text: 'A' } },
            { id: 'cb', type: 'button', props: { label: 'Go', action: { type: 'close' } } },
          ] },
        ],
      },
    };
    const serialized = await mountAndCapture(popupDocumentToCraftNodes(original));
    expect(craftNodesToPopupDocument(serialized)).toEqual(original);
  });

  it('mounts every supported component type without throwing', async () => {
    const types = Object.keys(CRAFT_RESOLVER).filter((t) => t !== 'unknown' && t !== 'container' && t !== 'columns' && t !== 'form' && t !== 'step');
    const original: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: types.map((type, i) => ({ id: `n${i}`, type, props: {} })) },
    };
    const serialized = await mountAndCapture(popupDocumentToCraftNodes(original));
    expect(Object.keys(serialized).length).toBe(types.length + 1);
  });

  it('shows the Unsupported placeholder, and preserves the real type, for a node type this editor does not resolve', async () => {
    const original: PopupDesignDocument = {
      schemaVersion: 'popup-v1',
      root: { id: 'root', type: 'container', props: {}, children: [{ id: 'f1', type: 'future_carousel', props: {} }] },
    };
    const { findByText } = render(
      <Editor resolver={CRAFT_RESOLVER}>
        <Frame data={popupDocumentToCraftNodes(original)} />
      </Editor>,
    );
    expect(await findByText(/future_carousel/)).toBeTruthy();
  });
});
