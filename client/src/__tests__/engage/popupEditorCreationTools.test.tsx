import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';

/** PX-15 in the real editor: other words for one component, an earlier version brought back, and the design check. */

const { saveMock, rewriteMock, versionsMock } = vi.hoisted(() => ({ saveMock: vi.fn(), rewriteMock: vi.fn(), versionsMock: vi.fn() }));
vi.mock('../../engage/websiteApi', async () => ({
  ...(await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi')),
  savePopupDraft: (...a: unknown[]) => saveMock(...a), rewritePopupWordsWithAi: (...a: unknown[]) => rewriteMock(...a), listPopupCampaignVersions: (...a: unknown[]) => versionsMock(...a),
}));

const installation: WebsiteInstallation = { id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production', status: 'active', verificationStatus: 'verified' };
const design = (heading: string) => ({
  schemaVersion: 'popup-v1',
  root: { id: 'root', type: 'container', props: {}, children: [
    { id: 'h', type: 'heading', props: { text: heading, level: 2, color: '#222222' } },
    { id: 'b', type: 'button', props: { label: 'Hemen al', action: { type: 'close' } } },
  ] },
});
const row = (over: Partial<PopupVersion> = {}): PopupVersion => ({
  id: 'draft-3', version: 3, revision: 7, format: 'centered_modal', designDocument: design('Şimdiki başlık'), createdVia: 'manual',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: false, ...over,
});
const published = (n: number, over: Partial<PopupVersion> = {}) => row({ id: `v${n}`, version: n, publishedAt: '2026-02-01T00:00:00Z', isDraft: false, designDocument: design(`Eski başlık ${n}`), ...over });

function open() {
  const campaign = { id: 'camp-1', name: 'Welcome', status: 'draft', audienceRule: { all: true }, trigger: { type: 'page_load' }, frequencyCaps: {}, priority: 0, scheduledAt: null, endsAt: null, createdAt: '', updatedAt: '', draft: row(), current: null, variants: [] } as PopupCampaign;
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><PopupEditorShell installation={installation} campaign={campaign} onExit={() => {}} onSaved={() => {}} /></QueryClientProvider>);
}
const canvas = () => screen.getByTestId('editor-canvas');
const saved = async () => {
  fireEvent.click(screen.getByTestId('toolbar-save'));
  await waitFor(() => expect(saveMock).toHaveBeenCalled());
  return saveMock.mock.calls[0]![2] as { designDocument: ReturnType<typeof design>; expectedRevision: number; expectedDraftId: string };
};
beforeEach(() => {
  window.localStorage.clear();
  for (const m of [saveMock, rewriteMock, versionsMock]) m.mockReset();
  saveMock.mockResolvedValue(row({ revision: 8 }));
});
const selectHeading = async () => {
  fireEvent.click(screen.getByTestId('tab-layers'));
  fireEvent.click(await screen.findByTestId('layer-h'));
  await screen.findByTestId('rewrite-open');
};

describe('Rewrite with AI in the editor', () => {
  it('suggests, and changes only the words of this component when they are used; Undo takes it back', async () => {
    rewriteMock.mockResolvedValue({ words: 'Yeni başlık', unchanged: false });
    open();
    await selectHeading();
    fireEvent.click(screen.getByTestId('rewrite-open'));
    fireEvent.change(screen.getByTestId('rewrite-wish'), { target: { value: ' daha kısa ' } });
    fireEvent.click(screen.getByTestId('rewrite-ask'));
    await screen.findByTestId('rewrite-suggestion');
    expect(rewriteMock).toHaveBeenCalledWith('inst-1', { language: 'tr', piece: 'heading', words: 'Şimdiki başlık', around: 'Hemen al', wish: 'daha kısa', useVoice: true });
    expect(canvas()).toHaveTextContent('Şimdiki başlık');
    fireEvent.click(screen.getByTestId('rewrite-use'));
    await waitFor(() => expect(canvas()).toHaveTextContent('Yeni başlık'));
    expect((await saved()).designDocument).toEqual(design('Yeni başlık'));
    fireEvent.click(screen.getByTestId('toolbar-undo'));
    await waitFor(() => expect(canvas()).toHaveTextContent('Şimdiki başlık'));
  });

  it('a refused answer changes nothing and says why', async () => {
    rewriteMock.mockRejectedValue(Object.assign(new Error('The AI answer did not pass the checks'), { status: 422, body: { reasons: ['number_not_in_brief'] } }));
    open();
    await selectHeading();
    fireEvent.click(screen.getByTestId('rewrite-open'));
    fireEvent.click(screen.getByTestId('rewrite-ask'));
    expect(await screen.findByTestId('popup-ai-reasons')).toHaveTextContent('a number that is not in your description');
    expect(screen.queryByTestId('rewrite-suggestion')).not.toBeInTheDocument();
    expect(canvas()).toHaveTextContent('Şimdiki başlık');
  });
});

describe('Earlier versions in the editor', () => {
  it('brings a published design back as one step, saved under the token of the open draft', async () => {
    versionsMock.mockResolvedValue([row(), published(2, { isCurrent: true }), published(1), published(0, { format: 'slide_in' })]);
    open();
    fireEvent.click(screen.getByTestId('earlier-versions-load'));
    await screen.findByTestId('earlier-version-1');
    expect(versionsMock).toHaveBeenCalledWith('inst-1', 'camp-1', undefined);
    expect(screen.queryByTestId('earlier-version-3')).not.toBeInTheDocument(); // the draft itself
    expect(screen.queryByTestId('earlier-version-0')).not.toBeInTheDocument(); // another format
    expect(screen.getByTestId('earlier-version-2')).toHaveTextContent('published now');
    fireEvent.click(screen.getByTestId('earlier-version-use-1'));
    await waitFor(() => expect(canvas()).toHaveTextContent('Eski başlık 1'));
    expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes');
    expect(await saved()).toMatchObject({ designDocument: design('Eski başlık 1'), expectedRevision: 7, expectedDraftId: 'draft-3' });
    act(() => { fireEvent.click(screen.getByTestId('toolbar-undo')); });
    await waitFor(() => expect(canvas()).toHaveTextContent('Şimdiki başlık'));
  });

  it('says when nothing was published yet', async () => {
    versionsMock.mockResolvedValue([row()]);
    open();
    fireEvent.click(screen.getByTestId('earlier-versions-load'));
    expect(await screen.findByTestId('earlier-versions-none')).toBeInTheDocument();
  });
});

describe('the design check in the editor', () => {
  it('follows the design, and a press on an advice selects what it is about', async () => {
    open();
    expect(await screen.findByTestId('design-check-ok')).toBeInTheDocument();
    versionsMock.mockResolvedValue([published(1, { designDocument: { ...design('x'), root: { ...design('x').root, children: [{ id: 'h', type: 'heading', props: { text: 'Soluk', level: 2, color: '#eeeeee' } }, design('x').root.children[1]!] } } })]);
    fireEvent.click(screen.getByTestId('earlier-versions-load'));
    fireEvent.click(await screen.findByTestId('earlier-version-use-1'));
    const advice = await screen.findByTestId('design-check-contrast');
    fireEvent.click(advice.querySelector('button')!);
    await waitFor(() => expect(screen.getByTestId('properties-name')).toHaveTextContent('Heading'));
    expect(screen.getByTestId('toolbar-save')).toBeEnabled();
  });
});
