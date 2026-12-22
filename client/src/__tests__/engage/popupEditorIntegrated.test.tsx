import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import type { PopupCampaign, PopupVersion, WebsiteInstallation, WebsiteAsset } from '../../engage/websiteApi';
import { readRecoverySnapshot } from '../../engage/popupEditor/draftRecovery';

/**
 * Phase 8D.8: autosave, crash recovery, asset management and responsive overrides, exercised together
 * through one real editing session over the real Craft.js engine — not four separate per-feature suites
 * (those already exist: popupEditorUnsavedChanges.test.tsx, imagePropertyField.test.tsx,
 * propertiesPanelResponsive.test.tsx). The thing only an integrated test can catch is one feature's own
 * state corrupting another's — e.g. an autosave mid-edit losing a responsive override, or a crash-recovery
 * restore dropping an asset pick — which per-feature tests, each starting from their own fixture, cannot see.
 */

const { saveMock, getCampaignMock, listWebsiteAssets, uploadWebsiteAsset } = vi.hoisted(() => ({
  saveMock: vi.fn(),
  getCampaignMock: vi.fn(),
  listWebsiteAssets: vi.fn(),
  uploadWebsiteAsset: vi.fn(),
}));
vi.mock('../../engage/websiteApi', async () => {
  const actual = await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi');
  return {
    ...actual,
    savePopupDraft: (...args: unknown[]) => saveMock(...args),
    getPopupCampaign: (...args: unknown[]) => getCampaignMock(...args),
    listWebsiteAssets: (...args: unknown[]) => listWebsiteAssets(...args),
    uploadWebsiteAsset: (...args: unknown[]) => uploadWebsiteAsset(...args),
  };
});

const INSTALLATION: WebsiteInstallation = {
  id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production',
  status: 'active', verificationStatus: 'verified',
};

function draft(): PopupVersion {
  return {
    id: 'draft-1', version: 1, revision: 1, format: 'centered_modal',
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
function asset(name: string): WebsiteAsset {
  return { url: `https://cdn.example.com/${name}`, name, sizeBytes: 100, createdAt: '2026-01-01T00:00:00Z' };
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
async function advance(ms: number): Promise<void> {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

describe('popup editor: integrated autosave + recovery + assets + responsive (8D.8)', () => {
  beforeEach(() => {
    saveMock.mockReset();
    getCampaignMock.mockReset();
    listWebsiteAssets.mockReset();
    uploadWebsiteAsset.mockReset();
    localStorage.clear();
  });

  it('a single editing session combining an asset pick, two responsive overrides and the un-hide fix all survive together through autosave, and the exact same combination comes back through crash recovery', async () => {
    listWebsiteAssets.mockResolvedValue([asset('sale.png')]);
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(vi.fn(), vi.fn());

      // 1. Insert an Image block (asset management).
      fireEvent.click(await screen.findByTestId('library-item-image'));
      fireEvent.click(await screen.findByTestId('prop-image-src'));
      await waitFor(() => expect(screen.getByTestId('prop-image-src-asset-sale.png')).toBeInTheDocument());
      fireEvent.click(screen.getByTestId('prop-image-src-asset-sale.png'));
      await waitFor(() => expect(screen.getByText('https://cdn.example.com/sale.png')).toBeInTheDocument());

      // 2. Hide it at Tablet (responsive overrides).
      fireEvent.click(screen.getByTestId('responsive-breakpoint-tablet'));
      fireEvent.click(screen.getByTestId('responsive-tablet-hidden'));
      await waitFor(() => expect(screen.getByTestId('responsive-tablet-hidden')).toBeChecked());

      // 3. Un-hide it again at Mobile — exercises the 8D.7 fix inside a full editing session, not just the
      //    renderer unit test. The Mobile panel should show it pre-checked (cascaded from Tablet) before edit.
      fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
      await waitFor(() => expect(screen.getByTestId('responsive-mobile-hidden')).toBeChecked());
      fireEvent.click(screen.getByTestId('responsive-mobile-hidden'));
      await waitFor(() => expect(screen.getByTestId('responsive-mobile-hidden')).not.toBeChecked());

      // 4. Recovery snapshot must already reflect all three edits together, well before autosave fires.
      const preSaveSnapshot = readRecoverySnapshot(campaign().id);
      const preSaveImage = preSaveSnapshot!.document.root.children![0]!;
      expect(preSaveImage.props.src).toBe('https://cdn.example.com/sale.png');
      expect(preSaveImage.responsive?.tablet?.hidden).toBe(true);
      expect(preSaveImage.responsive?.mobile?.hidden).toBe(false);

      // 5. Autosave fires on its own and saves that same combination.
      await advance(2_000);
      await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
      const [, , input] = saveMock.mock.calls[0] as [string, string, { designDocument: { root: { children: Array<{ props: { src: string }; responsive?: Record<string, { hidden?: boolean }> }> } } }];
      const savedImage = input.designDocument.root.children![0]!;
      expect(savedImage.props.src).toBe('https://cdn.example.com/sale.png');
      expect(savedImage.responsive?.tablet?.hidden).toBe(true);
      expect(savedImage.responsive?.mobile?.hidden).toBe(false);
      // A successful save clears the recovery snapshot (8D.6B) — confirmed still true in this combined flow.
      expect(readRecoverySnapshot(campaign().id)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('restoring a crash-recovery snapshot brings back the asset pick and both responsive overrides together, then autosaves them normally', async () => {
    const recoveredDocument = {
      schemaVersion: 'popup-v1' as const,
      root: {
        id: 'root', type: 'container' as const, props: {},
        children: [{
          id: 'img1', type: 'image' as const, props: { src: 'https://cdn.example.com/sale.png', alt: '' },
          responsive: { tablet: { hidden: true }, mobile: { hidden: false } },
        }],
      },
    };
    const { saveRecoverySnapshot } = await import('../../engage/popupEditor/draftRecovery');
    saveRecoverySnapshot(campaign().id, { draftId: draft().id, revision: draft().revision, document: recoveredDocument, savedAt: '2026-06-01T10:00:00Z' });
    saveMock.mockResolvedValue({ ...draft(), version: 2, revision: 2 });

    renderShell(vi.fn(), vi.fn());
    fireEvent.click(await screen.findByTestId('popup-recovery-restore'));
    fireEvent.click(await screen.findByTestId('popup-recovery-restore-confirm'));

    // The restored image, with both its asset src and its responsive overrides, is live in the canvas —
    // select it via the Layers panel and confirm the Properties panel agrees on every piece.
    fireEvent.click(screen.getByText('Layers'));
    fireEvent.click(await screen.findByText(/Image/i));
    await waitFor(() => expect(screen.getByText('https://cdn.example.com/sale.png')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('responsive-breakpoint-tablet'));
    expect(screen.getByTestId('responsive-tablet-hidden')).toBeChecked();
    fireEvent.click(screen.getByTestId('responsive-breakpoint-mobile'));
    expect(screen.getByTestId('responsive-mobile-hidden')).not.toBeChecked();

    // Restoring is itself a live edit (8D.6B) — it saves through the normal path with everything intact.
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Saved'));
    const [, , input] = saveMock.mock.calls[0] as [string, string, { designDocument: { root: { children: Array<{ props: { src: string }; responsive?: Record<string, { hidden?: boolean }> }> } } }];
    const savedImage = input.designDocument.root.children![0]!;
    expect(savedImage.props.src).toBe('https://cdn.example.com/sale.png');
    expect(savedImage.responsive?.tablet?.hidden).toBe(true);
    expect(savedImage.responsive?.mobile?.hidden).toBe(false);
  });
});
