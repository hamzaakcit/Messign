import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CampaignResults } from '@/engage/popupEditor/CampaignResults';
import type { WebsiteInstallation, PopupCampaign } from '@/engage/websiteApi';

/** Phase 8I — isolated component test for the basic results panel: fetches stats + leads for one
 * campaign and renders them, with no date-range picker or CRM-style browsing (MVP scope). */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** Phase 8J added uniqueImpressions/assistedLeadCount/assistedByOtherCampaigns to the stats response and
 * each variant's own slice — this fills in the new fields with their zero/empty defaults so existing
 * fixtures below don't all need updating by hand for fields they don't care about. */
function statsBody(fields: {
  impressions: number; clicks: number; leads: number; conversionRate: number; uniqueImpressions?: number;
  variants?: Array<{ variantId: string; name: string; impressions: number; clicks: number; leads: number; conversionRate: number; uniqueImpressions?: number }>;
}) {
  return {
    campaignId: CAMPAIGN, uniqueImpressions: 0, assistedLeadCount: 0, assistedByOtherCampaigns: [],
    ...fields,
    variants: (fields.variants ?? []).map((v) => ({ uniqueImpressions: 0, ...v })),
  };
}
const original = globalThis.fetch;
interface Call { url: string; method: string; body: string }
let calls: Call[];

function mockApi(handler: (url: string, method: string, body: string) => Response | Promise<Response>) {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : '';
    calls.push({ url, method, body });
    // Its own tests are in signupCodes.test.tsx: here the pop-up has no form for an address, so the card is not there.
    if (url.endsWith('/signup-code')) return json({ asks: { email: false, permission: false }, journey: null, entered: 0, codes: 0 });
    return handler(url, method, body);
  }) as typeof fetch;
}

afterEach(() => { globalThis.fetch = original; });

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const CAMPAIGN = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const installation: WebsiteInstallation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};

const CONTROL_VARIANT = 'cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function campaignWith(fields: Partial<PopupCampaign>): PopupCampaign {
  const draft = { id: 'v1', version: 1, revision: 1, format: 'centered_modal' as const, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } }, createdVia: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', publishedAt: null, isDraft: true, isCurrent: false };
  return {
    id: CAMPAIGN, name: 'Welcome offer', status: 'active', audienceRule: { all: true }, trigger: { type: 'page_load' }, frequencyCaps: {},
    scheduledAt: null, endsAt: null, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    draft,
    current: null,
    variants: [
      { id: CONTROL_VARIANT, name: 'Control', trafficWeight: 100, status: 'running', isWinner: false, position: 0, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', draft, current: null },
    ],
    ...fields,
  } as unknown as PopupCampaign;
}
const campaign = campaignWith({});

function render_(c: PopupCampaign = campaign) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const onClose = vi.fn();
  const onEditVariant = vi.fn();
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <CampaignResults installation={installation} campaign={c} onClose={onClose} onEditVariant={onEditVariant} />
    </QueryClientProvider>,
  );
  return { onClose, onEditVariant, unmount };
}

const statsAndLeadsOk = (url: string, method: string) => {
  if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
    return json(statsBody({ impressions: 0, clicks: 0, leads: 0, conversionRate: 0 }));
  }
  if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
  return undefined;
};

describe('CampaignResults', () => {
  it('shows impressions, clicks, leads and conversion rate once stats load', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json(statsBody({ impressions: 200, clicks: 40, leads: 10, conversionRate: 0.05 }));
      }
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
      return json({}, 404);
    });
    render_();
    const stats = await screen.findByTestId('popup-results-stats');
    expect(stats.textContent).toContain('200');
    expect(stats.textContent).toContain('40');
    expect(stats.textContent).toContain('10');
    expect(stats.textContent).toContain('5.0%');
    expect(screen.getByTestId('popup-results-meaning').textContent).toContain('accepted analytics');
  });

  it('shows unique impressions as its own tile, separate from raw impressions', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json(statsBody({ impressions: 200, clicks: 40, leads: 10, conversionRate: 0.05, uniqueImpressions: 150 }));
      }
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
      return json({}, 404);
    });
    render_();
    const stats = await screen.findByTestId('popup-results-stats');
    expect(stats.textContent).toContain('150');
  });

  it('shows an assist note when a lead was also attributed to another campaign, naming it', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json({
          ...statsBody({ impressions: 10, clicks: 2, leads: 2, conversionRate: 0.2 }),
          assistedLeadCount: 1,
          assistedByOtherCampaigns: [{ campaignId: 'other-campaign', campaignName: 'Welcome popup', assistCount: 1 }],
        });
      }
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
      return json({}, 404);
    });
    render_();
    const note = await screen.findByTestId('popup-results-assists');
    expect(note.textContent).toContain('1');
    expect(note.textContent).toContain('Welcome popup');
  });

  it('shows no assist note when no lead was assisted', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
    render_();
    await screen.findByTestId('popup-results-stats');
    expect(screen.queryByTestId('popup-results-assists')).not.toBeInTheDocument();
  });

  it('the daily trend table is collapsed by default and fetches only once opened', async () => {
    let timeseriesFetched = false;
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats/timeseries`)) {
        timeseriesFetched = true;
        return json({ days: [{ date: '2026-12-01', impressions: 5, uniqueImpressions: 3, clicks: 1, leads: 1, conversionRate: 0.2 }] });
      }
      return statsAndLeadsOk(url, method) ?? json({}, 404);
    });
    render_();
    await screen.findByTestId('popup-results-stats');
    expect(timeseriesFetched).toBe(false);
    fireEvent.click(screen.getByTestId('popup-results-timeseries-toggle'));
    const table = await screen.findByTestId('popup-results-timeseries');
    expect(table.textContent).toContain('2026-12-01');
    expect(timeseriesFetched).toBe(true);
  });

  it('lists captured leads with their field values, excluding consent keys from the summary', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json(statsBody({ impressions: 1, clicks: 0, leads: 1, conversionRate: 1 }));
      }
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) {
        return json({ leads: [{ id: 'lead-1', versionId: 'v1', profileId: 'p1', fields: { email: 'a@example.com', consent_website_marketing: true }, createdAt: '2026-12-10T00:00:00.000Z' }] });
      }
      return json({}, 404);
    });
    render_();
    const row = await screen.findByTestId('popup-lead-lead-1');
    expect(row.textContent).toContain('email: a@example.com');
    expect(row.textContent).not.toContain('consent_website_marketing');
  });

  it('shows an empty state when there are no leads yet', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json(statsBody({ impressions: 0, clicks: 0, leads: 0, conversionRate: 0 }));
      }
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
      return json({}, 404);
    });
    render_();
    expect(await screen.findByText('No leads captured yet.')).toBeInTheDocument();
  });

  it('calling onClose closes the panel', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json(statsBody({ impressions: 0, clicks: 0, leads: 0, conversionRate: 0 }));
      }
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
      return json({}, 404);
    });
    const { onClose } = render_();
    fireEvent.click(await screen.findByTestId('popup-results-close'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('a draft campaign can publish and go live immediately, with no start date given', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/publish`) ? json({}) : undefined)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/activate`) ? json({}) : undefined)
      ?? json({}, 404));
    render_(campaignWith({ status: 'draft' }));
    fireEvent.click(await screen.findByTestId('popup-go-live-toggle'));
    fireEvent.click(await screen.findByTestId('popup-schedule-submit'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/activate'))).toBe(true));
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/publish'))).toBe(true);
    expect(calls.some((c) => c.url.endsWith('/schedule'))).toBe(false);
  });

  it('a draft campaign scheduled for a future date publishes then calls schedule, not activate', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/publish`) ? json({}) : undefined)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/schedule`) ? json({}) : undefined)
      ?? json({}, 404));
    render_(campaignWith({ status: 'draft' }));
    fireEvent.click(await screen.findByTestId('popup-go-live-toggle'));
    const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 16);
    fireEvent.change(await screen.findByTestId('popup-schedule-starts'), { target: { value: future } });
    fireEvent.click(screen.getByTestId('popup-schedule-submit'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/schedule'))).toBe(true));
    expect(calls.some((c) => c.url.endsWith('/activate'))).toBe(false);
    const scheduleCall = calls.find((c) => c.url.endsWith('/schedule'))!;
    expect(JSON.parse(scheduleCall.body)).toEqual(expect.objectContaining({ scheduledAt: expect.any(String) }));
  });

  it('a scheduled campaign shows its start time and offers go-live-now, pause and cancel-schedule', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
    render_(campaignWith({ status: 'scheduled', scheduledAt: '2026-12-25T10:00:00.000Z' }));
    const status = await screen.findByTestId('popup-lifecycle');
    expect(status.textContent).toContain('Scheduled to start');
    expect(screen.getByTestId('popup-activate-now')).toBeInTheDocument();
    expect(screen.getByTestId('popup-pause')).toBeInTheDocument();
    expect(screen.getByTestId('popup-unschedule')).toBeInTheDocument();

    mockApi((url, method) => statsAndLeadsOk(url, method)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/unschedule`) ? json({}) : undefined)
      ?? json({}, 404));
    fireEvent.click(screen.getByTestId('popup-unschedule'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/unschedule'))).toBe(true));
  });

  it('an active campaign only offers pause', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/pause`) ? json({}) : undefined)
      ?? json({}, 404));
    render_(campaignWith({ status: 'active' }));
    expect(await screen.findByText('Live now.')).toBeInTheDocument();
    expect(screen.queryByTestId('popup-activate-now')).toBeNull();
    fireEvent.click(screen.getByTestId('popup-pause'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/pause'))).toBe(true));
  });

  it('says what is wrong with a pop-up visitors see now, and nothing about one that is right or a matter of taste (PX-19)', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
    const live = (action: string, text = 'OK') => {
      const base = campaignWith({ status: 'active' });
      const fields = [{ id: 'f', type: 'email_field', props: { name: 'email', label: 'Email' } }, { id: 'b', type: 'button', props: { label: text, action: { type: action } } }];
      const current = { ...base.draft, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: fields } } };
      return { ...base, variants: base.variants.map((v) => ({ ...v, current })) } as unknown as PopupCampaign;
    };
    const { unmount } = render_(live('close'));
    expect(await screen.findByTestId('live-problem-not_sent')).toHaveTextContent('Answers are not saved');
    unmount();
    render_(live('submit_form', 'A button with far too many words on it to be read')); // long, and no way to close: advice only
    expect(await screen.findByText('Live now.')).toBeInTheDocument();
    expect(screen.queryByTestId('popup-live-problems')).toBeNull();
  });

  it('a paused campaign can resume now or reschedule', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/activate`) ? json({}) : undefined)
      ?? json({}, 404));
    render_(campaignWith({ status: 'paused' }));
    expect(await screen.findByText('Paused.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('popup-resume'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/activate'))).toBe(true));
  });

  it('archiving a campaign asks for confirmation before calling the archive endpoint', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/archive`) ? json({}) : undefined)
      ?? json({}, 404));
    render_(campaignWith({ status: 'active' }));
    fireEvent.click(await screen.findByTestId('popup-archive-open'));
    expect(calls.some((c) => c.url.endsWith('/archive'))).toBe(false);
    fireEvent.click(screen.getByTestId('popup-archive-confirm'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/archive'))).toBe(true));
  });

  it('an archived campaign offers no lifecycle actions', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
    render_(campaignWith({ status: 'archived' }));
    expect(await screen.findByText('This campaign is archived.')).toBeInTheDocument();
    expect(screen.queryByTestId('popup-archive-open')).toBeNull();
  });

  // Phase 8-journey-§12: pre-publish test/preview. A new tab is opened synchronously on click (so the
  // browser's popup blocker sees a direct user gesture), then pointed at the minted link once the mutation
  // resolves — mocked here with a plain object standing in for the opened window.
  it('"Preview on site" opens a new tab and points it at the minted preview link', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method)
      ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/preview-link`) ? json({ url: 'https://shop.example/?messign_popup_preview=x&messign_popup_preview_token=y', expiresInSeconds: 900 }) : undefined)
      ?? json({}, 404));
    const openedTabs: Array<{ location: { href: string }; opener: unknown; close: () => void }> = [];
    const openSpy = vi.spyOn(window, 'open').mockImplementation((_url, _target, features) => {
      if (/noopener|noreferrer/.test(features ?? '')) return null; // as browsers do: such a tab could never be pointed anywhere
      const tab = { location: { href: '' }, opener: window, close: vi.fn() };
      openedTabs.push(tab);
      return tab as unknown as Window;
    });
    render_(campaignWith({ status: 'draft' }));
    fireEvent.click(await screen.findByTestId('popup-preview-on-site'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/preview-link'))).toBe(true));
    await waitFor(() => expect(openedTabs[0]?.location.href).toBe('https://shop.example/?messign_popup_preview=x&messign_popup_preview_token=y'));
    expect(openedTabs[0]!.opener).toBeNull();
    openSpy.mockRestore();
  });

  it('"Preview on site" says so when the browser blocks the new tab', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    render_(campaignWith({ status: 'draft' }));
    fireEvent.click(await screen.findByTestId('popup-preview-on-site'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your browser blocked the new tab');
    openSpy.mockRestore();
  });

  it('"Preview on site" is offered for every non-archived status, and not for an archived campaign', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
    for (const status of ['draft', 'scheduled', 'active', 'paused'] as const) {
      const { unmount } = render_(campaignWith({ status, scheduledAt: status === 'scheduled' ? '2026-12-25T10:00:00.000Z' : null }));
      expect(await screen.findByTestId('popup-preview-on-site')).toBeInTheDocument();
      unmount();
    }
    render_(campaignWith({ status: 'archived' }));
    expect(await screen.findByText('This campaign is archived.')).toBeInTheDocument();
    expect(screen.queryByTestId('popup-preview-on-site')).toBeNull();
  });

  // Phase 8J — A/B testing variants panel: always shown (even for a single-variant campaign), lets the
  // marketer add a challenger, edit each variant's own design, adjust its relative traffic weight,
  // pause/resume it, and declare a winner, each against its own dedicated endpoint.
  it('gives its advice on the design once before publishing, and publishes anyway (PX-15)', async () => {
    mockApi((url, method) => statsAndLeadsOk(url, method) ?? (method === 'POST' ? json({}) : json({}, 404)));
    render_(campaignWith({ status: 'draft' }));
    expect(screen.queryByTestId('design-check')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Publish & go live…' }));
    expect(screen.getByTestId('design-check')).toHaveTextContent('Nothing in it yet');
    fireEvent.click(screen.getByTestId('popup-schedule-submit'));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/publish'))).toBe(true));
  });

  describe('Phase 8J: A/B test variants panel', () => {
    it('shows the Control variant and clicking "Edit design" opens it with no variantId (the primary one)', async () => {
      mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
      const { onEditVariant } = render_();
      expect(await screen.findByText('Control')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId(`popup-variant-edit-${CONTROL_VARIANT}`));
      expect(onEditVariant).toHaveBeenCalledWith(undefined);
    });

    it('a second variant opens with its own id, and shows its own stats slice', async () => {
      const challenger = 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee';
      mockApi((url, method) => {
        if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
          return json(statsBody({
            impressions: 10, clicks: 4, leads: 3, conversionRate: 0.3,
            variants: [
              { variantId: CONTROL_VARIANT, name: 'Control', impressions: 4, clicks: 1, leads: 1, conversionRate: 0.25 },
              { variantId: challenger, name: 'Challenger', impressions: 6, clicks: 3, leads: 2, conversionRate: 2 / 6 },
            ],
          }));
        }
        if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
        return json({}, 404);
      });
      const draft = { id: 'v2', version: 1, revision: 1, format: 'centered_modal' as const, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } }, createdVia: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', publishedAt: null, isDraft: true, isCurrent: false };
      const { onEditVariant } = render_(campaignWith({
        variants: [
          ...campaign.variants,
          { id: challenger, name: 'Challenger', trafficWeight: 50, status: 'running', isWinner: false, position: 1, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', draft, current: null },
        ],
      } as Partial<PopupCampaign>));
      const challengerStats = await screen.findByTestId(`popup-variant-stats-${challenger}`);
      expect(challengerStats.textContent).toContain('6');
      fireEvent.click(screen.getByTestId(`popup-variant-edit-${challenger}`));
      expect(onEditVariant).toHaveBeenCalledWith(challenger);
    });

    it('changing the traffic weight enables "Save weight", which calls the variant update endpoint', async () => {
      mockApi((url, method) => statsAndLeadsOk(url, method)
        ?? (method === 'PUT' && url.endsWith(`/variants/${CONTROL_VARIANT}`) ? json({}) : undefined)
        ?? json({}, 404));
      render_();
      const input = await screen.findByTestId(`popup-variant-weight-${CONTROL_VARIANT}`);
      expect(screen.getByTestId(`popup-variant-weight-save-${CONTROL_VARIANT}`)).toBeDisabled();
      fireEvent.change(input, { target: { value: '70' } });
      expect(screen.getByTestId(`popup-variant-weight-save-${CONTROL_VARIANT}`)).not.toBeDisabled();
      fireEvent.click(screen.getByTestId(`popup-variant-weight-save-${CONTROL_VARIANT}`));
      await waitFor(() => expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith(`/variants/${CONTROL_VARIANT}`))).toBe(true));
      const call = calls.find((c) => c.method === 'PUT' && c.url.endsWith(`/variants/${CONTROL_VARIANT}`))!;
      expect(JSON.parse(call.body)).toEqual({ trafficWeight: 70 });
    });

    it('"Add variant" creates a new variant via the variants endpoint', async () => {
      mockApi((url, method) => statsAndLeadsOk(url, method)
        ?? (method === 'POST' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/variants`) ? json({}) : undefined)
        ?? json({}, 404));
      render_();
      fireEvent.click(await screen.findByTestId('popup-variant-new-open'));
      fireEvent.change(screen.getByTestId('popup-variant-new-name'), { target: { value: 'Challenger' } });
      fireEvent.click(screen.getByTestId('popup-variant-new-create'));
      await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith(`/popup-campaigns/${CAMPAIGN}/variants`))).toBe(true));
      const call = calls.find((c) => c.method === 'POST' && c.url.endsWith(`/popup-campaigns/${CAMPAIGN}/variants`))!;
      expect(JSON.parse(call.body)).toEqual({ name: 'Challenger' });
    });

    it('a running, non-winning variant with more than one variant in the campaign can be paused and offers "Declare winner"', async () => {
      const challenger = 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee';
      mockApi((url, method) => statsAndLeadsOk(url, method)
        ?? (method === 'POST' && url.endsWith(`/variants/${challenger}/pause`) ? json({}) : undefined)
        ?? json({}, 404));
      const draft = { id: 'v2', version: 1, revision: 1, format: 'centered_modal' as const, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } }, createdVia: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', publishedAt: null, isDraft: true, isCurrent: false };
      render_(campaignWith({
        variants: [
          ...campaign.variants,
          { id: challenger, name: 'Challenger', trafficWeight: 50, status: 'running', isWinner: false, position: 1, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', draft, current: null },
        ],
      } as Partial<PopupCampaign>));
      expect(await screen.findByTestId(`popup-variant-select-winner-open-${challenger}`)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId(`popup-variant-pause-${challenger}`));
      await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith(`/variants/${challenger}/pause`))).toBe(true));
    });

    it('declaring a winner asks for confirmation before calling the select-winner endpoint', async () => {
      const challenger = 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee';
      mockApi((url, method) => statsAndLeadsOk(url, method)
        ?? (method === 'POST' && url.endsWith(`/variants/${challenger}/select-winner`) ? json({}) : undefined)
        ?? json({}, 404));
      const draft = { id: 'v2', version: 1, revision: 1, format: 'centered_modal' as const, designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } }, createdVia: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', publishedAt: null, isDraft: true, isCurrent: false };
      render_(campaignWith({
        variants: [
          ...campaign.variants,
          { id: challenger, name: 'Challenger', trafficWeight: 50, status: 'running', isWinner: false, position: 1, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', draft, current: null },
        ],
      } as Partial<PopupCampaign>));
      fireEvent.click(await screen.findByTestId(`popup-variant-select-winner-open-${challenger}`));
      expect(calls.some((c) => c.url.endsWith('/select-winner'))).toBe(false);
      fireEvent.click(screen.getByTestId(`popup-variant-select-winner-confirm-${challenger}`));
      await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith(`/variants/${challenger}/select-winner`))).toBe(true));
    });

    it('calls a variant better only when the figures show it, and says so before a winner is declared (PX-13)', async () => {
      const challenger = 'dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee';
      const two = campaignWith({ variants: [...campaign.variants, { ...campaign.variants[0]!, id: challenger, name: 'Challenger', position: 1 }] } as Partial<PopupCampaign>);
      const answer = (clearWinner: string | null) => mockApi((url, method) => (url.endsWith('/stats')
        ? json({ campaignId: campaign.id, impressions: 0, uniqueImpressions: 0, clicks: 0, dismissals: 0, leads: 0, conversions: 0, conversionRate: 0, variants: [], clearWinner, assistedLeadCount: 0, assistedByOtherCampaigns: [] })
        : statsAndLeadsOk(url, method) ?? json({}, 404)));
      answer(null);
      const { unmount } = render_(two);
      expect(await screen.findByTestId('popup-variant-verdict')).toHaveTextContent('Not enough data yet to say which variant is better.');
      fireEvent.click(screen.getByTestId(`popup-variant-select-winner-open-${challenger}`));
      expect(screen.getByTestId(`popup-variant-not-clear-${challenger}`)).toHaveTextContent('You can still choose it.');
      unmount();
      answer(challenger);
      render_(two);
      expect(await screen.findByTestId('popup-variant-verdict')).toHaveTextContent('"Challenger" is clearly better so far');
      fireEvent.click(screen.getByTestId(`popup-variant-select-winner-open-${challenger}`));
      expect(screen.queryByTestId(`popup-variant-not-clear-${challenger}`)).toBeNull();
    });

    it('a single-variant campaign never offers "Declare winner" on its own Control', async () => {
      mockApi((url, method) => statsAndLeadsOk(url, method) ?? json({}, 404));
      render_();
      await screen.findByText('Control');
      expect(screen.queryByTestId(`popup-variant-select-winner-open-${CONTROL_VARIANT}`)).toBeNull();
    });
  });
});
