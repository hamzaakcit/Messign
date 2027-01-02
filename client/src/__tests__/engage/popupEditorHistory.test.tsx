import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Editor, Frame, useEditor } from '@craftjs/core';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import { capHistoryEntries, MAX_HISTORY_ENTRIES } from '../../engage/popupEditor/editorHistory';
import { CRAFT_RESOLVER } from '../../engage/popupEditor/craftComponents.js';
import { popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema.js';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';

/**
 * Phase 8D.4E: real-Craft.js-engine coverage for wiring up the engine's own existing undo/redo (the
 * toolbar buttons, the keyboard shortcuts, and the one continuous-control grouping this registry needs)
 * — the same full-shell mount `popupEditorUnsavedChanges.test.tsx` uses, since history is a cross-cutting
 * concern that has to be proven against the real toolbar/canvas/Layers wiring, not a helper in isolation.
 */

vi.mock('../../engage/websiteApi', async () => {
  const actual = await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi');
  return { ...actual, savePopupDraft: vi.fn(), getPopupCampaign: vi.fn() };
});

const INSTALLATION: WebsiteInstallation = {
  id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production',
  status: 'active', verificationStatus: 'verified',
};

function draft(root: PopupVersion['designDocument']['root'] = { id: 'root', type: 'container', props: {} }): PopupVersion {
  return {
    id: 'draft-1', version: 1, revision: 1, format: 'centered_modal',
    designDocument: { schemaVersion: 'popup-v1', root },
    createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
  };
}
function campaign(root?: PopupVersion['designDocument']['root']): PopupCampaign {
  return {
    id: 'camp-1', name: 'Welcome offer', status: 'draft', audienceRule: { all: true }, trigger: { type: 'immediate' },
    frequencyCaps: {}, scheduledAt: null, endsAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    draft: draft(root), current: null,
  };
}

function renderShell(root?: PopupVersion['designDocument']['root']) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PopupEditorShell installation={INSTALLATION} campaign={campaign(root)} onExit={vi.fn()} onSaved={vi.fn()} />
    </QueryClientProvider>,
  );
}

describe('popup editor: undo/redo (Phase 8D.4E)', () => {
  it('the toolbar buttons start disabled, and stay disabled with nothing to undo/redo', async () => {
    renderShell();
    await screen.findByTestId('editor-toolbar');
    expect(screen.getByTestId('toolbar-undo')).toBeDisabled();
    expect(screen.getByTestId('toolbar-redo')).toBeDisabled();
  });

  it('inserting a component enables Undo; clicking it removes the component and enables Redo; clicking Redo restores it', async () => {
    renderShell();
    fireEvent.click(await screen.findByTestId('library-item-heading'));
    await waitFor(() => expect(screen.getByTestId('toolbar-undo')).toBeEnabled());
    expect(screen.getByTestId('toolbar-redo')).toBeDisabled();

    await screen.findByTestId('properties-name');
    fireEvent.click(screen.getByTestId('tab-layers'));
    expect(within(screen.getByTestId('layers-panel')).getAllByRole('treeitem')).toHaveLength(2); // root + heading

    fireEvent.click(screen.getByTestId('toolbar-undo'));
    await waitFor(() => expect(within(screen.getByTestId('layers-panel')).getAllByRole('treeitem')).toHaveLength(1)); // root only
    expect(screen.getByTestId('toolbar-undo')).toBeDisabled();
    expect(screen.getByTestId('toolbar-redo')).toBeEnabled();

    fireEvent.click(screen.getByTestId('toolbar-redo'));
    await waitFor(() => expect(within(screen.getByTestId('layers-panel')).getAllByRole('treeitem')).toHaveLength(2));
    expect(screen.getByTestId('toolbar-redo')).toBeDisabled();
  });

  it('Cmd/Ctrl+Z undoes and Shift+Cmd/Ctrl+Z redoes, scoped to no text input being focused', async () => {
    renderShell();
    fireEvent.click(await screen.findByTestId('library-item-heading'));
    fireEvent.click(screen.getByTestId('tab-layers'));
    await waitFor(() => expect(within(screen.getByTestId('layers-panel')).getAllByRole('treeitem')).toHaveLength(2));

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(within(screen.getByTestId('layers-panel')).getAllByRole('treeitem')).toHaveLength(1));

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(within(screen.getByTestId('layers-panel')).getAllByRole('treeitem')).toHaveLength(2));
  });

  it('a duplicate undoes in a single Undo (selecting the clone does not add its own history entry)', async () => {
    renderShell({
      id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }],
    });
    await screen.findByTestId('editor-toolbar');
    fireEvent.click(screen.getByTestId('tab-layers'));
    const rows = within(screen.getByTestId('layers-panel'));
    const headingRow = rows.getAllByRole('treeitem')[1];
    fireEvent.click(headingRow);
    fireEvent.keyDown(window, { key: 'd', ctrlKey: true });
    await waitFor(() => expect(rows.getAllByRole('treeitem')).toHaveLength(3)); // root + original + clone

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(rows.getAllByRole('treeitem')).toHaveLength(2)); // back to root + original, one undo
  });

  it('dragging the color field (a continuous control) groups into one undo step via history.throttle', async () => {
    renderShell({
      id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }],
    });
    await screen.findByTestId('editor-toolbar');
    fireEvent.click(screen.getByTestId('tab-layers'));
    fireEvent.click(await screen.findByTestId('layer-h1'));
    const colorInput = await screen.findByTestId('prop-heading-color');

    // Two rapid "ticks" of the browser's own native color picker, as if the same drag. The clock stands still
    // for them: on a busy computer more than the 300 ms of one drag can pass between two lines of a test.
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    fireEvent.change(colorInput, { target: { value: '#ff0000' } });
    fireEvent.change(colorInput, { target: { value: '#00ff00' } });
    clock.mockRestore();
    await waitFor(() => expect(screen.getByTestId('toolbar-undo')).toBeEnabled());

    fireEvent.click(screen.getByTestId('toolbar-undo'));
    // One undo reverts both ticks at once — the color is back to unset, not stuck at the first tick's value.
    await waitFor(() => expect(screen.getByTestId('toolbar-undo')).toBeDisabled());
    expect(screen.queryByText('#ff0000')).toBeNull();
    expect(screen.queryByText('#00ff00')).toBeNull();
  });

  it('Cmd/Ctrl+Z still undoes while the color field itself (an <input>, but not a text-editing one) has focus', async () => {
    // Regression: `isTextInputFocused()` originally treated every `<input>` tag as "text input focused" and
    // swallowed the shortcut, so Cmd/Ctrl+Z silently did nothing right after using the color picker — caught
    // by the Playwright suite (a real `fill()` leaves the input focused), not by this file's other tests
    // (which never left focus sitting on the color input before dispatching the keyboard event).
    renderShell({
      id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }],
    });
    await screen.findByTestId('editor-toolbar');
    fireEvent.click(screen.getByTestId('tab-layers'));
    fireEvent.click(await screen.findByTestId('layer-h1'));
    const colorInput = await screen.findByTestId('prop-heading-color');

    colorInput.focus();
    fireEvent.change(colorInput, { target: { value: '#ff0000' } });
    expect(document.activeElement).toBe(colorInput);
    await waitFor(() => expect(screen.getByTestId('toolbar-undo')).toBeEnabled());

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(screen.getByTestId('toolbar-undo')).toBeDisabled());
  });
});

describe('capHistoryEntries (Phase 8D.4E)', () => {
  function fakeStore(timeline: unknown[], pointer: number) {
    return { history: { timeline, pointer } } as unknown as Parameters<typeof capHistoryEntries>[0];
  }

  it('does nothing while at or under the cap', () => {
    const store = fakeStore(new Array(10).fill({}), 9);
    capHistoryEntries(store, 10);
    expect(store.history.timeline).toHaveLength(10);
    expect(store.history.pointer).toBe(9);
  });

  it('trims the oldest entries and shifts the pointer by the same amount, in the ordinary case (pointer at the end)', () => {
    const store = fakeStore(new Array(12).fill(0).map((_, i) => i), 11);
    capHistoryEntries(store, 10);
    expect(store.history.timeline).toHaveLength(10);
    expect(store.history.timeline).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); // the oldest 2 (indices 0,1) are gone
    expect(store.history.pointer).toBe(9);
  });

  it('never trims past the current pointer, so a pending redo future is never corrupted', () => {
    // 12 entries, but only 3 are in the undo-able past (pointer=2); the other 9 are a redo-able future.
    const store = fakeStore(new Array(12).fill(0).map((_, i) => i), 2);
    capHistoryEntries(store, 10);
    // Only pointer+1 (3) entries exist to trim from, even though the excess (2) would normally allow removing 2.
    const excessWithinPast = Math.min(12 - 10, 2 + 1);
    expect(store.history.timeline).toHaveLength(12 - excessWithinPast);
    expect(store.history.pointer).toBe(2 - excessWithinPast);
  });
});

/**
 * Phase 8D.4E (architecture doc §7): "Performance against a large nested document: not measured...
 * 8D.4E's acceptance criteria should include a measurement against a document near MAX_NODES." Craft's
 * `undo`/`redo` apply only the one timeline entry's own immer patches (confirmed by reading the compiled
 * `History` class), not a full-document diff, so there's no structural reason node count should matter —
 * this measures it rather than assuming it, same as every other Craft.js behavior claim in this checkpoint.
 * A generous, documented smoke-test bound (not a strict benchmark): it exists to catch an accidental
 * O(nodes) regression, not to pin down exact timing in a shared CI runner.
 */
type HistoryHarness = { actions: ReturnType<typeof useEditor>['actions']; query: ReturnType<typeof useEditor>['query']; store: ReturnType<typeof useEditor>['store'] };

function HistoryCapture({ onReady }: { onReady: (h: HistoryHarness) => void }) {
  const h = useEditor();
  onReady({ actions: h.actions, query: h.query, store: h.store });
  return null;
}

async function mountNearMaxNodesDocument(nodeCount: number): Promise<HistoryHarness> {
  const doc: PopupDesignDocument = {
    schemaVersion: 'popup-v1',
    root: {
      id: 'root', type: 'container', props: {},
      children: Array.from({ length: nodeCount }, (_, i) => ({ id: `h${i}`, type: 'heading' as const, props: { text: `Heading ${i}`, level: 1 } })),
    },
  };
  let ready: HistoryHarness | undefined;
  render(
    <Editor resolver={CRAFT_RESOLVER}>
      <Frame data={popupDocumentToCraftNodes(doc) as never} />
      <HistoryCapture onReady={(ctx) => { ready = ctx; }} />
    </Editor>,
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (!ready) throw new Error('editor never became ready');
  return ready;
}

describe('undo/redo performance near MAX_NODES (Phase 8D.4E)', () => {
  it('a single undo/redo cycle stays fast against a 295-node document, and the memory cap trims correctly under real load', async () => {
    const { actions, query, store } = await mountNearMaxNodesDocument(295);

    // Build past MAX_HISTORY_ENTRIES worth of real edits (not a synthetic fakeStore), capping after each —
    // the same effect PopupEditorShell.tsx runs on every node-tree change.
    act(() => {
      for (let i = 0; i < MAX_HISTORY_ENTRIES + 20; i += 1) {
        actions.setProp('h0', (p: Record<string, unknown>) => { p.text = `Heading edited ${i}`; });
        capHistoryEntries(store);
      }
    });
    expect(store.history.timeline.length).toBeLessThanOrEqual(MAX_HISTORY_ENTRIES);
    expect(query.history.canUndo()).toBe(true);

    const undoStart = performance.now();
    act(() => { actions.history.undo(); });
    const undoMs = performance.now() - undoStart;

    const redoStart = performance.now();
    act(() => { actions.history.redo(); });
    const redoMs = performance.now() - redoStart;

    expect(undoMs).toBeLessThan(200);
    expect(redoMs).toBeLessThan(200);
  });
});
