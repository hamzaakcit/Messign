import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';

/**
 * Phase 8D.7: the editor's "Preview" button renders the live document through the real SDK rendering
 * engine (`sdk/src/popupPlacement.ts`'s `mountCampaign`), inside an iframe sized to the chosen breakpoint
 * — see `PopupPreview.tsx`'s own header comment for why an iframe is required for faithful `@media`
 * breakpoint behavior. These tests mount the real `PopupEditorShell` (not a mock of it) and inspect the
 * iframe's own `contentDocument`, the one place this feature's actual output lives.
 */

vi.mock('../../engage/websiteApi', async () => {
  const actual = await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi');
  return { ...actual, savePopupDraft: vi.fn(), getPopupCampaign: vi.fn() };
});

const INSTALLATION: WebsiteInstallation = {
  id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production',
  status: 'active', verificationStatus: 'verified',
};

function draft(overrides: Partial<PopupVersion> = {}): PopupVersion {
  return {
    id: 'draft-1', version: 1, revision: 1, format: 'centered_modal',
    designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } },
    createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
    ...overrides,
  };
}
function campaign(draftOverrides: Partial<PopupVersion> = {}): PopupCampaign {
  return {
    id: 'camp-1', name: 'Welcome offer', status: 'draft', audienceRule: { all: true }, trigger: { type: 'immediate' },
    frequencyCaps: {}, scheduledAt: null, endsAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    draft: draft(draftOverrides), current: null,
  };
}

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

function renderShell(c: PopupCampaign) {
  return render(
    <QueryClientProvider client={client()}>
      <PopupEditorShell installation={INSTALLATION} campaign={c} onExit={() => {}} onSaved={() => {}} />
    </QueryClientProvider>,
  );
}

// mountCampaign renders inside a `[data-messign-popup]` host's shadow root (popupPlacement.ts), the same
// as the real site - never the iframe document's light DOM directly.
async function previewShadowRoot(): Promise<ShadowRoot> {
  const iframe = await screen.findByTestId('preview-frame') as HTMLIFrameElement;
  await waitFor(() => { expect(iframe.contentDocument?.readyState).toBe('complete'); });
  const doc = iframe.contentDocument!;
  await waitFor(() => { expect(doc.querySelector('[data-messign-popup]')).not.toBeNull(); });
  return doc.querySelector('[data-messign-popup]')!.shadowRoot!;
}

describe('popup editor Preview (Phase 8D.7)', () => {
  it('renders the live document through the real SDK engine inside the preview iframe', async () => {
    const c = campaign({
      designDocument: {
        schemaVersion: 'popup-v1',
        root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Get 15% off', level: 1 } }] },
      },
    });
    renderShell(c);
    fireEvent.click(screen.getByTestId('toolbar-preview'));
    expect(screen.getByTestId('popup-preview-overlay')).toBeTruthy();
    const shadow = await previewShadowRoot();
    expect(shadow.textContent).toContain('Get 15% off');
    // the real production heading tag, not a stand-in - popupRender.ts's renderHeading picks <h1> for level 1
    expect(shadow.querySelector('h1')?.textContent).toBe('Get 15% off');
  });

  it('closing the preview with the toolbar close button removes the overlay', async () => {
    renderShell(campaign());
    fireEvent.click(screen.getByTestId('toolbar-preview'));
    expect(screen.getByTestId('popup-preview-overlay')).toBeTruthy();
    fireEvent.click(screen.getByTestId('preview-close'));
    expect(screen.queryByTestId('popup-preview-overlay')).toBeNull();
  });

  it('clicking the campaign\'s own close button inside the preview dismisses the whole preview, same as a real visitor closing it', async () => {
    const c = campaign({
      designDocument: {
        schemaVersion: 'popup-v1',
        root: { id: 'root', type: 'container', props: {}, children: [{ id: 'cb1', type: 'close_button', props: {} }] },
      },
    });
    renderShell(c);
    fireEvent.click(screen.getByTestId('toolbar-preview'));
    const shadow = await previewShadowRoot();
    const closeBtn = shadow.querySelector<HTMLButtonElement>('.ms-close');
    expect(closeBtn).not.toBeNull();
    fireEvent.click(closeBtn!);
    expect(screen.queryByTestId('popup-preview-overlay')).toBeNull();
  });

  it('an open_url button does not navigate in preview, and shows a "would open" notice instead', async () => {
    const c = campaign({
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [{ id: 'b1', type: 'button', props: { label: 'Shop now', action: { type: 'open_url', url: 'https://shop.example.com/sale' } } }],
        },
      },
    });
    renderShell(c);
    fireEvent.click(screen.getByTestId('toolbar-preview'));
    const shadow = await previewShadowRoot();
    const assign = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true, configurable: true });
    fireEvent.click(shadow.querySelector('button')!);
    expect(assign).not.toHaveBeenCalled();
    const notice = await screen.findByTestId('preview-notice');
    expect(notice.textContent).toContain('https://shop.example.com/sale');
  });

  it('a submit_form action shows a "would submit" notice and never calls fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => { throw new Error('must not be called'); });
    const c = campaign({
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [{
            id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } },
            children: [{ id: 'f1', type: 'input_field', props: { name: 'email', label: 'Email' } }],
          }],
        },
      },
    });
    renderShell(c);
    fireEvent.click(screen.getByTestId('toolbar-preview'));
    const shadow = await previewShadowRoot();
    fireEvent.submit(shadow.querySelector('form')!);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await screen.findByTestId('preview-notice')).toBeTruthy();
  });

  it('multi_step navigation actually advances the step shown inside the preview', async () => {
    const c = campaign({
      format: 'multi_step',
      designDocument: {
        schemaVersion: 'popup-v1',
        root: {
          id: 'root', type: 'container', props: {},
          children: [
            { id: 's1', type: 'step', props: {}, children: [{ id: 'b1', type: 'button', props: { label: 'Next', action: { type: 'next_step' } } }] },
            { id: 's2', type: 'step', props: {}, children: [{ id: 'h2', type: 'heading', props: { text: 'Step two content', level: 2 } }] },
          ],
        },
      },
    });
    renderShell(c);
    fireEvent.click(screen.getByTestId('toolbar-preview'));
    const shadow = await previewShadowRoot();
    expect(shadow.textContent).not.toContain('Step two content');
    fireEvent.click(within(shadow as unknown as HTMLElement).getByText('Next'));
    await waitFor(() => { expect(shadow.textContent).toContain('Step two content'); });
  });

  it('switching viewport while preview is open resizes the iframe without closing it', async () => {
    renderShell(campaign());
    fireEvent.click(screen.getByTestId('toolbar-preview'));
    const iframeBefore = await screen.findByTestId('preview-frame') as HTMLIFrameElement;
    expect(iframeBefore.style.width).toBe('1100px'); // desktop default, FormatCanvas.tsx's VIEWPORT_WIDTH
    fireEvent.click(screen.getByTestId('preview-viewport-mobile'));
    expect(screen.getByTestId('popup-preview-overlay')).toBeTruthy(); // still open, not remounted/closed
    const iframeAfter = screen.getByTestId('preview-frame') as HTMLIFrameElement;
    expect(iframeAfter).toBe(iframeBefore); // same element - a resize, not a remount
    expect(iframeAfter.style.width).toBe('375px');
  });
});
