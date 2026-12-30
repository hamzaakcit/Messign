import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { listPopupTemplates } from '../../../../server/src/engage/website/popupTemplates';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';
import { CampaignResults } from '../../engage/popupEditor/CampaignResults';
import { hasChanges, shownWhen, waitingToPublish } from '../../engage/popupEditor/liveChanges';
import { PopupEditorShell } from '../../engage/popupEditor/PopupEditorShell';
import { WebsitePopups } from '../../engage/popupEditor/WebsitePopups';
import type { PopupCampaign, PopupVersion, WebsiteInstallation } from '../../engage/websiteApi';

/** PX-19, A5: a live pop-up that was changed says that the changes are not live, and publishes them where it says so. */

const api = vi.hoisted(() => ({ save: vi.fn(), publish: vi.fn(), list: vi.fn(), get: vi.fn() }));
vi.mock('../../engage/websiteApi', async () => ({
  ...await vi.importActual<typeof import('../../engage/websiteApi')>('../../engage/websiteApi'),
  savePopupDraft: (...a: unknown[]) => api.save(...a),
  publishPopupDraft: (...a: unknown[]) => api.publish(...a),
  listPopupCampaigns: (...a: unknown[]) => api.list(...a),
  getPopupCampaign: (...a: unknown[]) => api.get(...a),
}));

const SHOP: WebsiteInstallation = { id: 'inst-1', label: 'Shop', origin: 'https://shop.example.com', environment: 'production', status: 'active', verificationStatus: 'verified' };
const words = (text: string, extra: Partial<PopupNode> = {}): PopupDesignDocument =>
  ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h', type: 'heading', props: { text, level: 2 }, ...extra }] } }) as PopupDesignDocument;
const version = (id: string, designDocument: PopupDesignDocument, publishedAt: string | null, revision = 1): PopupVersion => ({
  id, version: 1, revision, format: 'centered_modal', designDocument, createdVia: 'manual', createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z', publishedAt, isDraft: publishedAt === null, isCurrent: publishedAt !== null,
});
function campaign(saved: PopupDesignDocument, live: PopupDesignDocument | null, fields: Partial<PopupCampaign> = {}): PopupCampaign {
  const draft = version('draft-2', saved, null);
  const current = live && version('live-1', live, '2026-12-05T09:00:00Z');
  return {
    id: 'camp-1', name: 'Welcome', status: 'active', audienceRule: { all: true }, trigger: { type: 'page_load' }, frequencyCaps: {}, priority: 0,
    scheduledAt: null, endsAt: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', draft, current,
    variants: [{ id: 'var-1', name: 'Control', trafficWeight: 100, status: 'running', isWinner: false, position: 0, createdAt: '', updatedAt: '', draft, current }],
    ...fields,
  } as PopupCampaign;
}
const wrap = (ui: JSX.Element) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{ui}</QueryClientProvider>);
const openEditor = (c: PopupCampaign, onSaved: (c: PopupCampaign) => void = vi.fn()) => wrap(<PopupEditorShell installation={SHOP} campaign={c} onExit={vi.fn()} onSaved={onSaved} />);
const bar = () => screen.queryByTestId('editor-live-changes');

beforeEach(() => { Object.values(api).forEach((m) => m.mockReset()); localStorage.clear(); });

describe('what counts as a change', () => {
  it('is what a visitor would see, not the row, the name of a layer, or an empty list', () => {
    const change = (a: PopupDesignDocument, b: PopupDesignDocument | null) => hasChanges(campaign(a, b).variants[0]!);
    expect(change(words('A'), words('A'))).toBe(false);
    expect(change(words('A', { name: 'Title', children: [] }), words('A'))).toBe(false);
    expect(change(words('B'), words('A'))).toBe(true);
    expect(change(words('A'), null)).toBe(false); // never published: nothing is live
  });

  it('matters when visitors get the pop-up now or later', () => {
    const now = Date.parse('2026-12-30T12:00:00Z');
    const at = (fields: Partial<PopupCampaign>) => shownWhen(campaign(words('B'), words('A'), fields), now);
    expect(at({})).toBe('now');
    expect(at({ endsAt: '2026-12-29T00:00:00Z' })).toBeNull();
    expect(at({ status: 'scheduled', scheduledAt: '2026-12-31T00:00:00Z' })).toBe('at_start');
    expect(at({ status: 'scheduled', scheduledAt: '2026-12-29T00:00:00Z' })).toBe('now');
    expect(at({ status: 'paused' })).toBe('on_resume');
    expect(at({ status: 'draft' })).toBeNull();
    expect(at({ status: 'archived' })).toBeNull();
    const c = campaign(words('B'), words('A'));
    expect(waitingToPublish(c)).toHaveLength(1);
    expect(waitingToPublish({ ...c, variants: [{ ...c.variants[0]!, status: 'paused' }] })).toHaveLength(0);
  });
});

describe('in the editor', () => {
  it.each(listPopupTemplates().map((t) => [t.id, t.document, t.format] as const))('says nothing about an unchanged pop-up: %s', async (_id, document, format) => {
    const c = campaign(document as PopupDesignDocument, document as PopupDesignDocument);
    for (const v of [c.draft, c.current!]) v.format = format as PopupVersion['format'];
    openEditor(c);
    await screen.findByTestId('editor-toolbar');
    expect(bar()).toBeNull();
  });

  it('says that visitors see the earlier version, saves and publishes, and goes on with the new draft', async () => {
    const onSaved = vi.fn();
    openEditor(campaign(words('A'), words('A')), onSaved);
    fireEvent.click(await screen.findByTestId('library-item-text'));
    await waitFor(() => expect(bar()).toHaveTextContent('Visitors still see the version you published'));

    api.save.mockImplementation(async (_i, _c, input) => version(input.expectedDraftId, input.designDocument, null, input.expectedRevision + 1));
    api.publish.mockImplementation(async () => {
      const saved = api.save.mock.lastCall![2].designDocument as PopupDesignDocument;
      const c = campaign(saved, saved);
      return { ...c, draft: version('draft-3', saved, null) };
    });
    fireEvent.click(screen.getByTestId('editor-publish-changes'));
    await waitFor(() => expect(bar()).toHaveTextContent('Published. Visitors see this version'));
    expect(screen.queryByTestId('editor-publish-changes')).toBeNull();
    expect(api.publish).toHaveBeenCalledExactlyOnceWith('inst-1', 'camp-1', undefined);
    expect(api.save.mock.invocationCallOrder[0]!).toBeLessThan(api.publish.mock.invocationCallOrder[0]!);
    expect(onSaved.mock.lastCall![0].draft.id).toBe('draft-3');

    // The next change belongs to the new draft, and is announced again.
    fireEvent.click(screen.getByTestId('library-item-text'));
    await waitFor(() => expect(bar()).toHaveTextContent('Your changes are not live yet.'));
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(2));
    expect(api.save.mock.lastCall![2]).toMatchObject({ expectedDraftId: 'draft-3', expectedRevision: 1 });
    await waitFor(() => expect(onSaved.mock.lastCall![0].current.designDocument).toEqual(api.save.mock.calls[0]![2].designDocument));
  });

  it('publishes nothing when someone else saved a newer version', async () => {
    openEditor(campaign(words('B'), words('A')));
    api.save.mockRejectedValue(Object.assign(new Error('changed elsewhere'), { status: 409, body: { code: 'draft_conflict' } }));
    fireEvent.click(await screen.findByTestId('editor-publish-changes'));
    expect(await screen.findByTestId('popup-conflict-banner')).toBeInTheDocument();
    expect(api.publish).not.toHaveBeenCalled();
    expect(screen.getByTestId('editor-publish-changes')).toBeDisabled();
  });

  it('keeps an edit made while it publishes, and saves it into the new draft', async () => {
    openEditor(campaign(words('B'), words('A')));
    api.save.mockImplementation(async (_i, _c, input) => version(input.expectedDraftId, input.designDocument, null, input.expectedRevision + 1));
    let finish: (c: PopupCampaign) => void = () => {};
    api.publish.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    fireEvent.click(await screen.findByTestId('editor-publish-changes'));
    await waitFor(() => expect(api.publish).toHaveBeenCalled());
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fireEvent.click(screen.getByTestId('library-item-text'));
      await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
      expect(api.save).toHaveBeenCalledTimes(1); // the draft row is about to be replaced
      expect(screen.getByTestId('toolbar-save')).toBeDisabled();
      await act(async () => { finish({ ...campaign(words('B'), words('B')), draft: version('draft-3', words('B'), null) }); });
      await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
      expect(api.save).toHaveBeenCalledTimes(2);
      expect(api.save.mock.lastCall![2]).toMatchObject({ expectedDraftId: 'draft-3', expectedRevision: 1 });
      expect(bar()).toHaveTextContent('not live');
    } finally { vi.useRealTimers(); }
  });

  it('says why publishing failed and lets you try again', async () => {
    openEditor(campaign(words('B'), words('A')));
    api.save.mockImplementation(async (_i, _c, input) => version(input.expectedDraftId, input.designDocument, null, 2));
    api.publish.mockRejectedValue(new Error('Server is away'));
    fireEvent.click(await screen.findByTestId('editor-publish-changes'));
    await waitFor(() => expect(bar()).toHaveTextContent('Server is away'));
    expect(screen.getByTestId('editor-publish-changes')).toBeEnabled();
  });

  it('has no such line for a pop-up that was never live', async () => {
    openEditor(campaign(words('B'), null, { status: 'draft' }));
    await screen.findByTestId('editor-toolbar');
    expect(bar()).toBeNull();
  });
});

describe('outside the editor', () => {
  it('the list marks the pop-up whose changes are not live, and only that one', async () => {
    api.list.mockResolvedValue([campaign(words('B'), words('A')), { ...campaign(words('A'), words('A')), id: 'camp-2' }]);
    wrap(<WebsitePopups installation={SHOP} />);
    expect(await screen.findByTestId('popup-waiting-camp-1')).toHaveTextContent('Changes not live');
    expect(screen.queryByTestId('popup-waiting-camp-2')).toBeNull();
  });

  it('opening a pop-up again starts from what the server has now, not from the copy of last time', async () => {
    api.list.mockResolvedValue([campaign(words('A'), words('A'))]);
    api.get.mockResolvedValue(campaign(words('A'), null, { status: 'draft' }));
    wrap(<WebsitePopups installation={SHOP} />);
    fireEvent.click(await screen.findByTestId('popup-row-camp-1'));
    fireEvent.click(await screen.findByTestId('toolbar-exit'));
    // Meanwhile it went live from Results: another draft row, and something to compare with.
    const live = campaign(words('B'), words('A'));
    api.get.mockResolvedValue({ ...live, draft: version('draft-9', words('B'), null) });
    fireEvent.click(await screen.findByTestId('popup-row-camp-1'));
    await waitFor(() => expect(bar()).toHaveTextContent('Visitors still see'));
    api.save.mockImplementation(async (_i, _c, input) => version(input.expectedDraftId, input.designDocument, null, 2));
    fireEvent.click(screen.getByTestId('toolbar-save'));
    await waitFor(() => expect(api.save.mock.lastCall![2]).toMatchObject({ expectedDraftId: 'draft-9' }));
  });

  const results = (c: PopupCampaign) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })));
    return wrap(<CampaignResults installation={SHOP} campaign={c} onClose={vi.fn()} onEditVariant={vi.fn()} />);
  };
  afterEach(() => { vi.unstubAllGlobals(); });

  it('Results says it at the top and publishes that variant', async () => {
    api.publish.mockResolvedValue({});
    results(campaign(words('B'), words('A'), { status: 'paused' }));
    expect(await screen.findByTestId('popup-waiting-changes-var-1')).toHaveTextContent('When you resume it, visitors get the version you published');
    expect(screen.queryByTestId('popup-variant-publish-var-1')).toBeNull(); // one button for it, not two
    fireEvent.click(screen.getByTestId('popup-publish-changes-var-1'));
    await waitFor(() => expect(api.publish).toHaveBeenCalledWith('inst-1', 'camp-1', 'var-1'));
  });

  it('Results offers nothing to publish when nothing was changed, and a variant nobody gets keeps its button', async () => {
    const { unmount } = results(campaign(words('A'), words('A')));
    await screen.findByText('Live now.');
    expect(screen.queryByText('Publish changes')).toBeNull();
    unmount();
    const c = campaign(words('B'), words('A'));
    results({ ...c, variants: [{ ...c.variants[0]!, status: 'paused' }] });
    expect(await screen.findByTestId('popup-variant-publish-var-1')).toHaveTextContent('Publish changes');
    expect(screen.queryByTestId('popup-waiting-changes-var-1')).toBeNull();
  });
});
