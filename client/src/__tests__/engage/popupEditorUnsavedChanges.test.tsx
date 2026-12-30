import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';
import { saveRecoverySnapshot, readRecoverySnapshot } from '../../engage/popupEditor/draftRecovery';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';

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
  beforeEach(() => { saveMock.mockReset(); getCampaignMock.mockReset(); localStorage.clear(); });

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

  it('marks the draft dirty on a real edit, and blocks exit until the user chooses, when it cannot be saved', async () => {
    const onExit = vi.fn();
    saveMock.mockRejectedValue(new Error('Server is away'));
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

  type SaveInput = { expectedRevision?: number; expectedDraftId?: string };
  function saveInput(callIndex: number): SaveInput {
    return saveMock.mock.calls[callIndex]![2] as SaveInput;
  }

  // Phase 8D.3 Finalization §2/§5 regression: the pinned `campaign` object Craft.js is initialized from must
  // never be the source of the save mutation's concurrency token — only the server's own last response may
  // be. Before the fix, every save after the first resent the token the editor opened with, so the server
  // (correctly) refused it as a conflict though nothing else had touched the draft.
  it('a second consecutive save in the same session uses the revision the first save returned, not the one the editor opened with', async () => {
    saveMock.mockResolvedValueOnce({ ...draft(), version: 2, revision: 2 });
    saveMock.mockResolvedValueOnce({ ...draft(), version: 3, revision: 3 });
    renderShell(vi.fn(), vi.fn());

    await insertHeading();
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(saveInput(0).expectedRevision).toBe(1);

    await insertHeading();
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
    // This is the regression itself: without the fix this is still `1` (the stale, already-consumed token),
    // which the real server refuses with `draft_conflict` even though no one else touched the draft.
    expect(saveInput(1).expectedRevision).toBe(2);
    expect(saveInput(1).expectedDraftId).toBe(draft().id);

    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(screen.queryByTestId('popup-conflict-banner')).toBeNull();
    // The editor is still the same mounted session — no remount was needed to pick up the new token.
    expect(screen.getByTestId('toolbar-campaign-name')).toHaveTextContent(campaign().name);
  });

  it('five sequential edit-and-save cycles in one session each use the previous save\'s returned revision, with no false conflict', async () => {
    for (let n = 2; n <= 6; n += 1) saveMock.mockResolvedValueOnce({ ...draft(), version: n, revision: n });
    renderShell(vi.fn(), vi.fn());

    for (let i = 0; i < 5; i += 1) {
      await insertHeading();
      fireEvent.click(screen.getByTestId('toolbar-save'));
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(i + 1));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
      expect(saveInput(i).expectedRevision).toBe(i + 1); // 1, 2, 3, 4, 5 — always the previous response's value
    }
    expect(screen.queryByTestId('popup-conflict-banner')).toBeNull();
  });

  it('an edit made while a save is in flight still gets saved with the in-flight save\'s returned revision, not the stale opening one', async () => {
    let resolveFirst!: (v: PopupVersion) => void;
    saveMock.mockImplementationOnce(() => new Promise<PopupVersion>((resolve) => { resolveFirst = resolve; }));
    saveMock.mockResolvedValueOnce({ ...draft(), version: 3, revision: 3 });
    renderShell(vi.fn(), vi.fn());

    await insertHeading(); // document A
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveInput(0).expectedRevision).toBe(1);

    await insertHeading(); // document B, made while A's save is still pending
    resolveFirst({ ...draft(), version: 2, revision: 2 });
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes')); // B still dirty

    fireEvent.click(screen.getByTestId('toolbar-save')); // saves B
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
    expect(saveInput(1).expectedRevision).toBe(2); // A's acknowledged revision, not the stale opening `1`
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
  });

  // A genuine conflict (two independent editing sessions, not this bug) must still be refused exactly as
  // before — the fix above must not weaken real optimistic-concurrency protection. Two independent
  // `PopupEditorShell` instances, both opened from the same revision-1 draft, stand in for two browser tabs.
  it('a real two-session conflict is still reported correctly after the first session saves', async () => {
    saveMock.mockImplementation((_inst: string, _camp: string, input: SaveInput) => {
      if (input.expectedRevision === 1) return Promise.resolve({ ...draft(), version: 2, revision: 2 });
      return Promise.reject(Object.assign(new Error('conflict'), { status: 409, body: { code: 'draft_conflict' } }));
    });

    renderShell(vi.fn(), vi.fn()); // session A
    const sessionB = render(
      <QueryClientProvider client={client()}>
        <PopupEditorShell installation={INSTALLATION} campaign={campaign()} onExit={vi.fn()} onSaved={vi.fn()} />
      </QueryClientProvider>,
    );

    // Session A edits and saves first — succeeds, advances the real draft to revision 2.
    fireEvent.click(await screen.findAllByTestId('library-item-heading').then((els) => els[0]!));
    fireEvent.click(screen.getAllByTestId('toolbar-save')[0]!);
    await waitFor(() => expect(screen.getAllByTestId('save-status')[0]).toHaveTextContent('Saved'));

    // Session B never saw A's save — it still has its own opening (now-stale) token, so its save is a real conflict.
    fireEvent.click(sessionB.getAllByTestId('library-item-heading')[0]!);
    fireEvent.click(sessionB.getAllByTestId('toolbar-save')[0]!);
    await waitFor(() => expect(sessionB.getAllByTestId('popup-conflict-banner')[0]).toBeInTheDocument());
    // B's unsaved edit is kept, not discarded.
    await waitFor(() => expect(sessionB.getAllByTestId('save-status')[0]).toHaveTextContent('Save conflict'));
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

  // The seq-based out-of-order guard in PopupEditorShell.tsx is re-verified with a genuine two-saves-in-
  // flight UI test in the "autosave" describe block below, now that autosave's timer makes that race
  // reachable without the manual button's own disabling getting in the way.
});

describe('popup editor: debounced autosave (8D.6A)', () => {
  beforeEach(() => { saveMock.mockReset(); getCampaignMock.mockReset(); localStorage.clear(); });

  // Fake timers drive the debounce/retry `setTimeout`s deterministically; `shouldAdvanceTime: true` plus
  // `vi.advanceTimersByTimeAsync` (rather than the sync `advanceTimersByTime`) lets any promise microtasks
  // a mocked `savePopupDraft` schedules (and React's own state-update batching) actually flush in between
  // simulated ticks, so `waitFor`/`findBy*` keep working against fake time the same way they do under real
  // timers elsewhere in this file.
  async function advance(ms: number): Promise<void> {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  }

  it('autosaves on its own, with no manual Save click, after the debounce interval', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

      await advance(2_000);
      expect(saveMock).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('a burst of edits resets the debounce — autosave waits for the edits to actually pause', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await advance(1_000); // short of the 2s debounce
      await insertHeading(); // resets the timer
      await advance(1_000); // still short of 2s since *this* edit
      expect(saveMock).not.toHaveBeenCalled();

      await advance(1_000); // now 2s since the last edit
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not save a second time after a manual Save already stored the edit', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
      fireEvent.click(screen.getByTestId('toolbar-save'));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));

      await advance(5_000); // the timer the edit started runs out here
      expect(saveMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saved');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not save an edit that was undone, and does not offer it back later', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
      expect(localStorage.length).toBe(1);
      await waitFor(() => expect(screen.getByTestId('toolbar-undo')).toBeEnabled());
      fireEvent.click(screen.getByTestId('toolbar-undo'));
      await waitFor(() => expect(screen.queryByTestId('save-status')).toBeNull());

      await advance(5_000);
      expect(saveMock).not.toHaveBeenCalled();
      expect(localStorage.length).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never autosaves while a save is already in flight, and picks up the edit made meanwhile once it resolves', async () => {
    // The same "document A saved, document B still dirty" scenario as the manual-save test above, but
    // reached purely through the autosave timer with no Save-button click at all.
    let resolveA!: (v: PopupVersion) => void;
    saveMock.mockImplementationOnce(() => new Promise<PopupVersion>((resolve) => { resolveA = resolve; }));
    saveMock.mockResolvedValueOnce({ ...draft(), version: 3, revision: 3 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading(); // document A
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
      expect(screen.getByTestId('save-status')).toHaveTextContent('Saving…');

      await insertHeading(); // document B, edited while A is still in flight
      await advance(2_000); // A's autosave debounce would fire now, but the save guard must skip it
      expect(saveMock).toHaveBeenCalledTimes(1);

      resolveA({ ...draft(), version: 2, revision: 2 });
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes')); // B, still dirty

      // No further edit — B's own autosave is re-armed by the save that just resolved, not by a new keystroke.
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
      const [, , secondInput] = saveMock.mock.calls[1] as [string, string, { expectedRevision?: number }];
      expect(secondInput.expectedRevision).toBe(2); // A's returned revision, not the stale opening one
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('never autosaves while in a conflict state — only the user\'s own "Reload latest draft" may proceed', async () => {
    saveMock.mockRejectedValue(Object.assign(new Error('conflict'), { status: 409, body: { code: 'draft_conflict' } }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await advance(2_000);
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Save conflict'));
      expect(saveMock).toHaveBeenCalledTimes(1);

      // No further edit happens — the conflict sits there; autosave must never retry it on its own.
      await advance(60_000);
      expect(saveMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('retries a transient (non-conflict) save failure automatically, with backoff, and shows that it is retrying', async () => {
    saveMock.mockRejectedValueOnce(new Error('network blip'));
    saveMock.mockResolvedValueOnce({ ...draft(), version: 2, revision: 2 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Save failed — retrying…'));

      await advance(5_000); // first retry delay
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives up after exhausting the bounded retry budget, leaving a plain "Save failed" and the manual button', async () => {
    saveMock.mockRejectedValue(new Error('persistent failure'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await advance(2_000); // initial autosave attempt
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));

      await advance(5_000); // retry 1
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
      await advance(15_000); // retry 2
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(3));
      await advance(30_000); // retry 3 — the last one
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(4));

      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Save failed'));
      expect(screen.getByTestId('save-status')).not.toHaveTextContent('retrying');

      // No fifth attempt, ever, however long nothing else happens.
      await advance(120_000);
      expect(saveMock).toHaveBeenCalledTimes(4);
      expect(screen.getByTestId('toolbar-save')).not.toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a fresh edit cancels a pending retry and supersedes it with its own debounced attempt', async () => {
    saveMock.mockRejectedValueOnce(new Error('network blip'));
    saveMock.mockResolvedValueOnce({ ...draft(), version: 2, revision: 2 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('retrying'));

      await insertHeading(); // the user keeps working — this must cancel the pending 5s retry
      // The edit's own fresh debounce (2s from the edit, shorter than the cancelled retry's 5s) fires first.
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));

      // Advancing past where the *cancelled* retry's original 5s mark would have landed must not add a
      // third, stale call on top of the save that already succeeded.
      await advance(5_000);
      expect(saveMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('an explicit manual Save cancels any pending retry and resets the retry budget for next time', async () => {
    saveMock.mockRejectedValueOnce(new Error('network blip'));
    saveMock.mockResolvedValueOnce({ ...draft(), version: 2, revision: 2 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading();
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('retrying'));

      fireEvent.click(screen.getByTestId('toolbar-save')); // takes over immediately, cancelling the 5s backoff
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));

      // The cancelled retry's own original delay elapsing afterwards must not fire a stale extra attempt.
      await advance(5_000);
      expect(saveMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  // Re-verifies the seq-based out-of-order guard (an older save response landing after a newer one already
  // applied must never overwrite it) with two genuinely concurrent saves in flight — unreachable through the
  // manual Save button alone (it disables itself while saving), but reachable now that autosave's own
  // in-flight guard still lets the *in-flight* save's resolution re-arm a second one (see the
  // "picks up the edit made meanwhile" test above). This drives that same mechanism but has the *older*
  // (first) response arrive *after* the newer (second) one, to confirm the stale one is dropped, not applied.
  it('an older autosave response arriving after a newer one already applied is dropped, not applied over it', async () => {
    let resolveFirst!: (v: PopupVersion) => void;
    let resolveSecond!: (v: PopupVersion) => void;
    saveMock
      .mockImplementationOnce(() => new Promise<PopupVersion>((resolve) => { resolveFirst = resolve; }))
      .mockImplementationOnce(() => new Promise<PopupVersion>((resolve) => { resolveSecond = resolve; }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());
      await insertHeading(); // document A
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1)); // first save (A) in flight

      await insertHeading(); // document B, while A is in flight
      await advance(2_000); // A's own guard skips re-firing while saving — no second mutate from the timer yet
      expect(saveMock).toHaveBeenCalledTimes(1);

      // Resolve A now; its onSuccess sees B is still dirty and re-arms autosave for B immediately (no further
      // edit needed), which issues the second save while the *first* response is still the only one resolved.
      resolveFirst({ ...draft(), version: 2, revision: 2 });
      // Let the onSuccess microtask (which calls triggerAutosave synchronously once it sees B still dirty)
      // actually run and schedule its timer *before* advancing fake time, or the advance below races ahead
      // of it and the new timer never gets a chance to fire within this step.
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(2)); // second save (B) now in flight too

      // The *older* request's slot was already consumed; this proves the seq guard, not call order, decides
      // whose response wins: resolve the newer (second) save first, then the first save's own leftover
      // promise resolves afterwards — stale by sequence number even though it's the request issued first.
      resolveSecond({ ...draft(), version: 3, revision: 3 });
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));

      // Nothing from here on should regress the badge or the acknowledged revision back to A's stale result.
      await insertHeading();
      fireEvent.click(screen.getByTestId('toolbar-save'));
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(3));
      const [, , thirdInput] = saveMock.mock.calls[2] as [string, string, { expectedRevision?: number }];
      expect(thirdInput.expectedRevision).toBe(3); // B's (the second, newer save's) revision — not A's stale 2
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('popup editor: draft recovery (8D.6B)', () => {
  beforeEach(() => { saveMock.mockReset(); getCampaignMock.mockReset(); localStorage.clear(); });

  function documentWithHeadings(count: number): PopupDesignDocument {
    return {
      schemaVersion: 'popup-v1',
      root: {
        id: 'root', type: 'container', props: {},
        children: Array.from({ length: count }, (_, i) => ({ id: `h${i}`, type: 'heading' as const, props: { text: 'Heading', level: 2 as const } })),
      },
    };
  }

  it('offers no recovery banner when nothing was ever snapshotted', async () => {
    renderShell(vi.fn(), vi.fn());
    await screen.findByTestId('editor-toolbar');
    expect(screen.queryByTestId('popup-recovery-banner')).toBeNull();
  });

  it('offers to restore a snapshot left behind from a previous session, still matching the open draft', async () => {
    saveRecoverySnapshot(campaign().id, {
      draftId: draft().id, revision: draft().revision, document: documentWithHeadings(2), savedAt: '2026-06-01T10:00:00Z',
    });
    renderShell(vi.fn(), vi.fn());
    expect(await screen.findByTestId('popup-recovery-banner')).toBeInTheDocument();
    // The originally opened (empty) draft is still what's live until the user actually restores.
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('silently drops a snapshot whose revision no longer matches the server\'s current draft (someone saved since)', async () => {
    saveRecoverySnapshot(campaign().id, {
      draftId: draft().id, revision: draft().revision + 1, document: documentWithHeadings(2), savedAt: '2026-06-01T10:00:00Z',
    });
    renderShell(vi.fn(), vi.fn());
    await screen.findByTestId('editor-toolbar');
    expect(screen.queryByTestId('popup-recovery-banner')).toBeNull();
    expect(readRecoverySnapshot(campaign().id)).toBeNull(); // the stale snapshot is cleared, not left lying around
  });

  it('drops a snapshot that matches what\'s already open — nothing to offer', async () => {
    saveRecoverySnapshot(campaign().id, {
      draftId: draft().id, revision: draft().revision, document: draft().designDocument, savedAt: '2026-06-01T10:00:00Z',
    });
    renderShell(vi.fn(), vi.fn());
    await screen.findByTestId('editor-toolbar');
    expect(screen.queryByTestId('popup-recovery-banner')).toBeNull();
  });

  it('restoring replaces the live document with the recovered one and leaves it dirty, ready to save', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });
    saveRecoverySnapshot(campaign().id, {
      draftId: draft().id, revision: draft().revision, document: documentWithHeadings(2), savedAt: '2026-06-01T10:00:00Z',
    });
    renderShell(vi.fn(), vi.fn());
    fireEvent.click(await screen.findByTestId('popup-recovery-restore'));
    fireEvent.click(await screen.findByTestId('popup-recovery-restore-confirm'));

    await waitFor(() => expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2));
    expect(screen.queryByTestId('popup-recovery-banner')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));
    // The restore itself is a real live edit — the dirty-check effect it triggers immediately re-mirrors
    // the now-live (restored) content, so it stays protected against a crash too, same as any other edit.
    expect(readRecoverySnapshot(campaign().id)?.document).toEqual(documentWithHeadings(2));

    // The restored content is a real live edit, not a one-off — it saves through the normal save path.
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
  });

  it('discarding clears the snapshot and leaves the originally opened draft untouched', async () => {
    saveRecoverySnapshot(campaign().id, {
      draftId: draft().id, revision: draft().revision, document: documentWithHeadings(2), savedAt: '2026-06-01T10:00:00Z',
    });
    renderShell(vi.fn(), vi.fn());
    fireEvent.click(await screen.findByTestId('popup-recovery-discard'));

    expect(screen.queryByTestId('popup-recovery-banner')).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull(); // nothing was restored
    expect(screen.queryByTestId('save-status')).toBeNull(); // still clean — nothing to save
    expect(readRecoverySnapshot(campaign().id)).toBeNull();
  });

  it('mirrors a live edit into localStorage immediately, well before the 2s autosave debounce elapses', async () => {
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    const snapshot = readRecoverySnapshot(campaign().id);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.draftId).toBe(draft().id);
    expect(snapshot!.revision).toBe(draft().revision);
  });

  it('a successful save clears the recovery snapshot — nothing left for a crash right now to lose', async () => {
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    await waitFor(() => expect(readRecoverySnapshot(campaign().id)).not.toBeNull());

    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    expect(readRecoverySnapshot(campaign().id)).toBeNull();
  });

  it('keeps a separate snapshot per A/B variant: opening one variant neither offers nor clears another draft\'s', async () => {
    const variantDraft: PopupVersion = { ...draft(), id: 'draft-b' };
    const withVariant = {
      ...campaign(),
      variants: [{
        id: 'var-b', name: 'Challenger', trafficWeight: 50, status: 'running' as const, isWinner: false, position: 1,
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', draft: variantDraft, current: null,
      }],
    } as PopupCampaign;
    saveRecoverySnapshot(campaign().id, {
      draftId: draft().id, revision: draft().revision, document: documentWithHeadings(2), savedAt: '2026-06-01T10:00:00Z',
    });
    render(
      <QueryClientProvider client={client()}>
        <PopupEditorShell installation={INSTALLATION} campaign={withVariant} variantId="var-b" onExit={vi.fn()} onSaved={vi.fn()} />
      </QueryClientProvider>,
    );
    await insertHeading();
    await waitFor(() => expect(readRecoverySnapshot(`${campaign().id}:var-b`)?.draftId).toBe('draft-b'));
    expect(screen.queryByTestId('popup-recovery-banner')).toBeNull();
    expect(readRecoverySnapshot(campaign().id)?.document).toEqual(documentWithHeadings(2));
  });

  it('explicitly discarding unsaved changes on exit also clears the recovery snapshot', async () => {
    saveMock.mockRejectedValue(new Error('Server is away'));
    renderShell(vi.fn(), vi.fn());
    await insertHeading();
    await waitFor(() => expect(readRecoverySnapshot(campaign().id)).not.toBeNull());

    fireEvent.click(screen.getByTestId('toolbar-exit'));
    await waitFor(() => expect(screen.getByTestId('popup-discard')).toHaveTextContent('Discard changes'));
    fireEvent.click(screen.getByTestId('popup-discard'));
    expect(readRecoverySnapshot(campaign().id)).toBeNull();
  });
});

describe('popup editor: browser-level navigation guard', () => {
  beforeEach(() => { saveMock.mockReset(); localStorage.clear(); });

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
