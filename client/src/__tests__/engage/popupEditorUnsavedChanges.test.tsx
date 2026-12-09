import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';

/**
 * Phase 8D.2 (§14): the editor must never silently discard an unsaved draft, and must never show a stale
 * "Saved" status once the live draft has diverged from what was actually saved. Exercises the real Craft.js
 * engine end to end — insert a component, exit, save — the same way popupEditorCraftIntegration.test.tsx
 * exercises mount/serialize, rather than asserting against the adapter functions alone.
 */

const saveMock = vi.fn();
const getCampaignMock = vi.fn();
vi.mock('../../engage/websiteApi', async () => {
  const actual = await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi');
  return {
    ...actual,
    savePopupDraft: (...args: unknown[]) => saveMock(...args),
    getPopupCampaign: (...args: unknown[]) => getCampaignMock(...args),
  };
});

const INSTALLATION: WebsiteInstallation = {
  id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production',
  status: 'active', verificationStatus: 'verified',
};

function draft(): PopupVersion {
  return {
    id: 'draft-1', version: 1, revision: 1, format: 'centered_modal',
    // No `children` key (not an empty array) — craftSchema.ts's adapter normalizes "no children" this way,
    // never round-tripping to `children: []`, so the fixture must match that to start out clean/not-dirty.
    designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } },
    createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
  };
}
function campaign(): PopupCampaign {
  return {
    id: 'camp-1', name: 'Welcome offer', status: 'draft', audienceRule: { all: true }, trigger: { type: 'immediate' },
    frequencyCaps: {}, scheduledAt: null, endsAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    draft: draft(), current: null,
  };
}

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

function renderShell(onExit: () => void, onSaved: (c: PopupCampaign) => void) {
  return render(
    <QueryClientProvider client={client()}>
      <PopupEditorShell installation={INSTALLATION} campaign={campaign()} onExit={onExit} onSaved={onSaved} />
    </QueryClientProvider>,
  );
}

async function insertHeading(): Promise<void> {
  fireEvent.click(await screen.findByTestId('library-item-heading'));
}

function campaignWithRegistryProps(): PopupCampaign {
  // A heading `align` and a button `style` — both outside their Craft components' declared `craft.props`
  // defaults (`{ text, level }` and `{ label, action }` respectively, in craftComponents.tsx). Craft.js's
  // real engine merges those defaults into a freshly-mounted node's props as `{...defaults, ...supplied}`,
  // which reorders keys whenever a node carries a prop the defaults don't declare — exactly these two.
  // Before PopupEditorShell's dirty check used an order-insensitive comparison, that harmless reorder alone
  // made a campaign with either property read as dirty the instant it opened, with nothing edited.
  return {
    id: 'camp-2', name: 'Promo', status: 'draft', audienceRule: { all: true }, trigger: { type: 'immediate' },
    frequencyCaps: {}, scheduledAt: null, endsAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    draft: {
      id: 'draft-2', version: 1, revision: 1, format: 'centered_modal',
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [
            { id: 'h1', type: 'heading', props: { text: 'Hi', align: 'center', level: 2 } },
            { id: 'b1', type: 'button', props: { label: 'Go', style: 'secondary', action: { type: 'close' } } },
          ],
        },
      },
      createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
    },
    current: null,
  };
}

describe('popup editor: unsaved-changes handling', () => {
  beforeEach(() => { saveMock.mockReset(); getCampaignMock.mockReset(); });

  it('a saved heading `align` and button `style` do not read as dirty on a fresh mount (regression for the Phase 8D.3 craft.props-merge reorder)', async () => {
    render(
      <QueryClientProvider client={client()}>
        <PopupEditorShell installation={INSTALLATION} campaign={campaignWithRegistryProps()} onExit={vi.fn()} onSaved={vi.fn()} />
      </QueryClientProvider>,
    );
    await screen.findByTestId('editor-toolbar');
    expect(screen.queryByTestId('save-status')).toBeNull();
  });

  it('shows no unsaved indicator and exits immediately when nothing has changed', async () => {
    const onExit = vi.fn();
    renderShell(onExit, vi.fn());
    await screen.findByTestId('editor-toolbar');
    expect(screen.queryByTestId('save-status')).toBeNull();

    fireEvent.click(screen.getByTestId('toolbar-exit'));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('popup-discard-guard')).toBeNull();
  });

  it('marks the draft dirty on a real edit, and blocks exit until the user chooses', async () => {
    const onExit = vi.fn();
    renderShell(onExit, vi.fn());
    await insertHeading();

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    fireEvent.click(screen.getByTestId('toolbar-exit'));
    expect(onExit).not.toHaveBeenCalled();
    expect(await screen.findByTestId('popup-discard-guard')).toBeTruthy();

    fireEvent.click(screen.getByTestId('popup-keep-editing'));
    expect(screen.queryByTestId('popup-discard-guard')).toBeNull();
    expect(onExit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('toolbar-exit'));
    fireEvent.click(await screen.findByTestId('popup-discard'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('a real save clears the dirty state and never leaves a stale "Saved" badge once edited again', async () => {
    const onExit = vi.fn();
    const onSaved = vi.fn();
    const saved: PopupVersion = { ...draft(), version: 2 };
    saveMock.mockResolvedValue(saved);
    renderShell(onExit, onSaved);
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ draft: saved }));

    // Exits cleanly now — the save caught up with the edit, so there is nothing left to discard.
    fireEvent.click(screen.getByTestId('toolbar-exit'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('a further edit after a save clears the stale "Saved" badge back to "Unsaved changes"', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2 });
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));

    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
  });

  it('an edit made while a save is in flight is not marked saved when that save completes (document A saved, document B still dirty)', async () => {
    // A controllable save: document A (the first heading) is captured the instant `.mutate()` runs, so an
    // edit made before it resolves produces a live tree (document B, two headings) the resolved save never
    // saw. Clearing `dirty` unconditionally on success would show "Saved" over B's unsaved edit.
    let resolveSave!: (v: PopupVersion) => void;
    saveMock.mockImplementation(() => new Promise<PopupVersion>((resolve) => { resolveSave = resolve; }));
    const onSaved = vi.fn();
    renderShell(vi.fn(), onSaved);

    await insertHeading(); // document A
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saving…'));

    await insertHeading(); // document B — made while A's save is still pending

    resolveSave({ ...draft(), version: 2 });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());

    // A was saved, but the live document has since moved to B — must read dirty, not "Saved".
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
  });

  it('a draft_conflict save failure (checkpoint 8D.3G: another tab/person saved first) is reported distinctly, and the edit is kept, not discarded', async () => {
    saveMock.mockRejectedValue(Object.assign(new Error('conflict'), { status: 409, body: { code: 'draft_conflict' } }));
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    fireEvent.click(screen.getByTestId('toolbar-save'));

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Save conflict'));
    expect(await screen.findByTestId('popup-conflict-banner')).toBeInTheDocument();
    // The refused save never touched the live tree — the edit is still there and still unsaved, not lost.
    fireEvent.click(screen.getByTestId('toolbar-exit'));
    expect(await screen.findByTestId('popup-discard')).toBeInTheDocument();
  });

  it('threads the draft\'s own revision through as the concurrency token on save', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    const [, , input] = saveMock.mock.calls[0] as [string, string, { expectedRevision?: number; expectedDraftId?: string }];
    expect(input.expectedRevision).toBe(draft().revision);
    expect(input.expectedDraftId).toBe(draft().id);
  });

  it('a conflict banner lets the user keep editing without discarding anything — typing further dismisses it', async () => {
    saveMock.mockRejectedValue(Object.assign(new Error('conflict'), { status: 409, body: { code: 'draft_conflict' } }));
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await screen.findByTestId('popup-conflict-banner');

    await insertHeading(); // keep editing, as the banner invites
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
    expect(screen.queryByTestId('popup-conflict-banner')).toBeNull();
  });

  it('"Reload latest draft" requires confirmation, then discards local edits and remounts with the server\'s latest draft', async () => {
    saveMock.mockRejectedValue(Object.assign(new Error('conflict'), { status: 409, body: { code: 'draft_conflict' } }));
    const latest: PopupCampaign = { ...campaign(), draft: { ...draft(), version: 3, revision: 3 } };
    getCampaignMock.mockResolvedValue(latest);
    const onSaved = vi.fn();
    renderShell(vi.fn(), onSaved);
    await insertHeading();
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await screen.findByTestId('popup-conflict-banner');

    // Clicking the reload action asks for confirmation first — it must not fetch or discard anything yet.
    fireEvent.click(screen.getByTestId('popup-conflict-reload'));
    expect(getCampaignMock).not.toHaveBeenCalled();
    expect(await screen.findByTestId('popup-conflict-reload-confirm')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('popup-conflict-reload-confirm'));
    await waitFor(() => expect(getCampaignMock).toHaveBeenCalledWith(INSTALLATION.id, campaign().id));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(latest));
    // The remounted editor opens clean on the freshly loaded draft — no conflict, no leftover "unsaved" badge.
    await waitFor(() => expect(screen.queryByTestId('save-status')).toBeNull());
  });

  it('double-clicking Save while the first save is in flight issues only one request — the toolbar button disables itself', async () => {
    saveMock.mockImplementation(() => new Promise<PopupVersion>(() => {})); // never resolves within this test
    renderShell(vi.fn(), vi.fn());
    await insertHeading();

    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('toolbar-save')).toBeDisabled();
    fireEvent.click(screen.getByTestId('toolbar-save')); // a disabled button fires no click in the DOM
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  // The seq-based out-of-order guard in PopupEditorShell.tsx (an older save response landing after a newer
  // one already applied must never overwrite it) has no path to exercise through today's UI, specifically
  // because of the disabled-button test above: with only the explicit Save button as a trigger, two saves
  // can never be in flight at once. It is deliberately written now anyway, as infrastructure for 8D.6
  // autosave (spec Phase 8D.3 Finalization §5/§19), which will introduce a trigger not gated by that button
  // (a timer) and make this race reachable. Re-verify it with a UI-level test once that lands.
});

describe('popup editor: browser-level navigation guard', () => {
  beforeEach(() => { saveMock.mockReset(); });

  function dispatchBeforeUnload(): boolean {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('does not register a beforeunload warning on a clean campaign', async () => {
    renderShell(vi.fn(), vi.fn());
    await screen.findByTestId('editor-toolbar');
    expect(dispatchBeforeUnload()).toBe(false);
  });

  it('warns on refresh/close while dirty, and stops warning once saved', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2 });
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
    expect(dispatchBeforeUnload()).toBe(true);

    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(dispatchBeforeUnload()).toBe(false);
  });

  it('removes the beforeunload listener on unmount, even while dirty', async () => {
    const { unmount } = renderShell(vi.fn(), vi.fn());
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
    unmount();
    expect(dispatchBeforeUnload()).toBe(false);
  });

  it('reports dirty state to the parent via onDirtyChange, and clears it on unmount', async () => {
    const onDirtyChange = vi.fn();
    const { unmount } = render(
      <QueryClientProvider client={client()}>
        <PopupEditorShell installation={INSTALLATION} campaign={campaign()} onExit={vi.fn()} onSaved={vi.fn()} onDirtyChange={onDirtyChange} />
      </QueryClientProvider>,
    );
    await screen.findByTestId('editor-toolbar');
    expect(onDirtyChange).toHaveBeenCalledWith(false);

    onDirtyChange.mockClear();
    await insertHeading();
    await waitFor(() => expect(onDirtyChange).toHaveBeenCalledWith(true));

    onDirtyChange.mockClear();
    unmount();
    expect(onDirtyChange).toHaveBeenCalledWith(false);
  });
});
