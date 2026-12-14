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
vi.mock('../../engage/websiteApi', async () => {
  const actual = await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi');
  return { ...actual, savePopupDraft: (...args: unknown[]) => saveMock(...args) };
});

const INSTALLATION: WebsiteInstallation = {
  id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production',
  status: 'active', verificationStatus: 'verified',
};

function draft(): PopupVersion {
  return {
    id: 'draft-1', version: 1, format: 'centered_modal',
    // No `children` key (not an empty array) — craftSchema.ts's adapter normalizes "no children" this way,
    // never round-tripping to `children: []`, so the fixture must match that to start out clean/not-dirty.
    designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } },
    createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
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

describe('popup editor: unsaved-changes handling', () => {
  beforeEach(() => { saveMock.mockReset(); });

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
});
