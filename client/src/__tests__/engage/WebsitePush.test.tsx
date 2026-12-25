import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EngageHub } from '@/engage/EngageHub';
import { useAuthStore } from '@/stores/authStore';

/**
 * Phase 7e: the push campaign builder and reporting view. The API is faked.
 */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
interface Call { url: string; method: string; body: unknown }
let calls: Call[];
const original = globalThis.fetch;

function mockApi(handler: (url: string, method: string, body: unknown) => Response | Promise<Response>) {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined;
    calls.push({ url, method, body });
    return handler(url, method, body);
  }) as typeof fetch;
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
function renderHub() {
  return render(
    <QueryClientProvider client={client()}>
      <MemoryRouter initialEntries={['/marketing']}><EngageHub /></MemoryRouter>
    </QueryClientProvider>,
  );
}

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const shopInstallation = { id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified' };

function campaign(over: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111', name: 'Sale', title: 'Big sale', body: null,
    iconUrl: null, imageUrl: null, destinationUrl: null, actions: [], audienceRule: { all: true },
    status: 'scheduled', scheduledAt: '2026-01-01T00:00:00.000Z', timezone: 'UTC', createdAt: '2026-01-01T00:00:00.000Z',
    sendCounts: { queued: 3, sending: 0, accepted: 0, failed: 0, clicked: 0 },
    clicks: { totalClicks: 0, uniqueClickedSends: 0, clickThroughRate: null, byAction: {} },
    receipts: { received: 0, closed: 0 },
    heldReason: null, expiredSends: 0,
    ...over,
  };
}

function lists(url: string, method: string): Response | null {
  if (url.includes('/push-audience-estimate') && method === 'POST') return json({ estimate: 3 });
  if (method !== 'GET') return null;
  if (url.includes('/engage/profiles')) return json({ profiles: [], nextCursor: null });
  if (url.endsWith('/engage/templates')) return json({ templates: [] });
  if (url.endsWith('/engage/segments')) return json({ segments: [] });
  if (url.endsWith('/engage/journeys')) return json({ journeys: [] });
  if (url.includes('/engage/settings/attention')) return json({ items: [] });
  if (url.includes('/engage/website/visitors')) return json({ visitors: [], nextCursor: null });
  if (url.includes('/engage/website/installations')) return json({ installations: [shopInstallation] });
  return null;
}

async function openPush(): Promise<void> {
  fireEvent.click(screen.getByTestId('hub-tab-website'));
  fireEvent.click(await screen.findByTestId('website-area-push'));
  fireEvent.click(await screen.findByTestId(`installation-${SHOP}`));
  await screen.findByTestId('website-push');
}

beforeEach(() => { useAuthStore.setState({ isAdmin: true }); });
afterEach(() => { globalThis.fetch = original; });

describe('website push campaigns', () => {
  it('asks to pick an installation first', async () => {
    mockApi((url, method) => lists(url, method) ?? json({}, 404));
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    fireEvent.click(await screen.findByTestId('website-area-push'));
    expect(await screen.findByTestId('push-choose-installation')).toBeInTheDocument();
  });

  it('shows an empty state with no campaigns, and the list once one exists', async () => {
    mockApi((url, method) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [campaign()] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    expect(await screen.findByTestId(`push-campaign-${campaign().id}`)).toHaveTextContent('Sale');
    expect(screen.getByTestId(`push-campaign-${campaign().id}`)).toHaveTextContent('Scheduled');
  });

  it('shows an empty state when there are no campaigns yet', async () => {
    mockApi((url, method) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    expect(await screen.findByText(/No push campaigns yet/)).toBeInTheDocument();
  });

  it('creates a campaign with the default "all eligible" audience and no schedule', async () => {
    let created: unknown = null;
    mockApi((url, method, body) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: created ? [created] : [] });
      if (url.includes('/push-campaigns') && method === 'POST') {
        created = campaign({ name: (body as { name: string }).name, title: (body as { title: string }).title });
        return json({ campaign: created, recipientsQueued: 3 }, 201);
      }
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(screen.getByTestId('push-new'));
    fireEvent.change(await screen.findByTestId('push-name'), { target: { value: 'Autumn sale' } });
    fireEvent.change(screen.getByTestId('push-title'), { target: { value: 'Autumn sale is live' } });
    fireEvent.click(screen.getByTestId('push-submit'));

    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.includes('/push-campaigns'))).toBe(true));
    const post = calls.find((c) => c.method === 'POST' && c.url.includes('/push-campaigns'))!;
    expect(post.body).toMatchObject({ name: 'Autumn sale', title: 'Autumn sale is live', actions: [] });
    expect((post.body as Record<string, unknown>).audienceRule).toBeUndefined(); // all-eligible omits the field entirely
    expect((post.body as Record<string, unknown>).scheduledAt).toBeUndefined();
    expect(await screen.findByText('Autumn sale')).toBeInTheDocument();
  });

  it.each([['is left alone', undefined], ['is cleared', '']])("starts with the website's own icon, which %s", async (_what, typed) => {
    mockApi((url, method) => {
      if (url.endsWith('/brand-look')) return json({ look: { iconUrl: 'https://cdn.shop.com/icon.png' } });
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
      if (url.includes('/push-campaigns') && method === 'POST') return json({ campaign: campaign(), recipientsQueued: 1 }, 201);
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(screen.getByTestId('push-new'));
    fireEvent.change(await screen.findByTestId('push-name'), { target: { value: 'Sale' } });
    fireEvent.change(screen.getByTestId('push-title'), { target: { value: 'Sale' } });
    const icon = await screen.findByDisplayValue('https://cdn.shop.com/icon.png');
    if (typed !== undefined) fireEvent.change(icon, { target: { value: typed } });
    fireEvent.click(screen.getByTestId('push-submit'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.includes('/push-campaigns'))).toBe(true));
    const body = calls.find((c) => c.method === 'POST' && c.url.includes('/push-campaigns'))!.body as { iconUrl?: string };
    expect(body.iconUrl).toBe(typed === undefined ? 'https://cdn.shop.com/icon.png' : undefined);
  });

  it('builds a custom audience rule from the condition editor', async () => {
    let posted: Record<string, unknown> | null = null;
    mockApi((url, method, body) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: posted ? [campaign()] : [] });
      if (url.includes('/push-campaigns') && method === 'POST') {
        posted = body as Record<string, unknown>;
        return json({ campaign: campaign(), recipientsQueued: 1 }, 201);
      }
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(screen.getByTestId('push-new'));
    fireEvent.change(await screen.findByTestId('push-name'), { target: { value: 'Cart nudge' } });
    fireEvent.change(screen.getByTestId('push-title'), { target: { value: 'Still thinking it over?' } });
    fireEvent.click(screen.getByTestId('audience-custom'));
    fireEvent.click(screen.getByTestId('audience-add-condition'));
    const row = screen.getByTestId('audience-condition');
    fireEvent.change(within(row).getByLabelText('Condition type'), { target: { value: 'performed_event' } });
    fireEvent.change(within(row).getByLabelText('Event name'), { target: { value: 'add_to_cart' } });
    fireEvent.change(within(row).getByLabelText('Days'), { target: { value: '5' } });
    fireEvent.click(screen.getByTestId('push-submit'));

    await waitFor(() => expect(posted).not.toBeNull());
    expect(posted!.audienceRule).toEqual({ performed_event: { name: 'add_to_cart', withinDays: 5 } });
  });

  it('shows a live audience estimate that updates as the audience selection changes', async () => {
    const estimateCalls: unknown[] = [];
    mockApi((url, method, body) => {
      if (url.includes('/push-audience-estimate') && method === 'POST') {
        estimateCalls.push(body);
        return json({ estimate: estimateCalls.length === 1 ? 7 : 1 });
      }
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(screen.getByTestId('push-new'));
    await screen.findByTestId('push-name');
    expect(await screen.findByTestId('push-audience-estimate')).toHaveTextContent('7 eligible subscribers');

    fireEvent.click(screen.getByTestId('audience-custom'));
    fireEvent.click(screen.getByTestId('audience-add-condition'));
    const row = screen.getByTestId('audience-condition');
    fireEvent.change(within(row).getByLabelText('Condition type'), { target: { value: 'performed_event' } });
    fireEvent.change(within(row).getByLabelText('Event name'), { target: { value: 'add_to_cart' } });

    await waitFor(() => expect(screen.getByTestId('push-audience-estimate')).toHaveTextContent('1 eligible subscriber'), { timeout: 2000 });
    const lastBody = estimateCalls[estimateCalls.length - 1] as Record<string, unknown>;
    expect(lastBody.audienceRule).toEqual({ performed_event: { name: 'add_to_cart', withinDays: 7 } });
  });

  it('refuses to submit without a name or title, and never calls the server', async () => {
    mockApi((url, method) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(screen.getByTestId('push-new'));
    await screen.findByTestId('push-name');
    fireEvent.click(screen.getByTestId('push-submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/required/);
    expect(calls.some((c) => c.method === 'POST' && c.url.includes('/push-campaigns'))).toBe(false);
  });

  it('shows a friendly message for a known server error code', async () => {
    mockApi((url, method) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
      if (url.includes('/push-campaigns') && method === 'POST') return json({ error: 'nope', code: 'category_not_published' }, 409);
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(screen.getByTestId('push-new'));
    fireEvent.change(await screen.findByTestId('push-name'), { target: { value: 'X' } });
    fireEvent.change(screen.getByTestId('push-title'), { target: { value: 'Y' } });
    fireEvent.click(screen.getByTestId('push-submit'));
    expect(await screen.findByText(/does not include website_marketing/)).toBeInTheDocument();
  });

  it('expands a campaign to show its send breakdown', async () => {
    mockApi((url, method) => {
      if (url.includes(`/push-campaigns/${campaign().id}`) && method === 'GET') return json(campaign({ sendCounts: { queued: 1, sending: 0, accepted: 2, failed: 0, clicked: 1 }, receipts: { received: 2, closed: 1 } }));
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [campaign()] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(within(await screen.findByTestId(`push-campaign-${campaign().id}`)).getByRole('button'));
    const detail = await screen.findByTestId('push-detail');
    expect(detail).toHaveTextContent('Waiting1 · 25%');
    expect(detail).toHaveTextContent('Sent3 · 75%');
    expect(detail).toHaveTextContent('Reached the browser2 · 67%');
    expect(detail).toHaveTextContent('Clicked1 · 33%');
    expect(detail).toHaveTextContent('Closed without a click1 · 33%');
    expect(screen.getByTestId('push-delivery-note')).toHaveTextContent('can still hide');
    fireEvent.click(screen.getByTestId('push-help-toggle'));
    fireEvent.click(screen.getByTestId('push-help-windows'));
    expect(screen.getByTestId('push-help')).toHaveTextContent('Do not disturb');
    expect(screen.getByTestId('push-cancel')).toBeInTheDocument();
  });

  it('cancels a campaign after confirming', async () => {
    let status = 'scheduled';
    mockApi((url, method) => {
      if (url.includes('/cancel') && method === 'POST') { status = 'canceled'; return json(campaign({ status })); }
      if (url.includes(`/push-campaigns/${campaign().id}`) && method === 'GET') return json(campaign({ status }));
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [campaign({ status })] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(within(await screen.findByTestId(`push-campaign-${campaign().id}`)).getByRole('button'));
    fireEvent.click(await screen.findByTestId('push-cancel'));
    fireEvent.click(await screen.findByTestId('push-cancel-confirm'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.includes('/cancel'))).toBe(true));
  });

  it('says that a campaign is on hold and why, and how many sends expired', async () => {
    const held = campaign({ heldReason: 'tenant_send_disabled', expiredSends: 2 });
    mockApi((url, method) => {
      if (url.includes(`/push-campaigns/${held.id}`) && method === 'GET') return json(held);
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [held] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    const row = await screen.findByTestId(`push-campaign-${held.id}`);
    expect(row).toHaveTextContent('On hold');
    fireEvent.click(within(row).getByRole('button'));

    expect(await screen.findByTestId('push-held')).toHaveTextContent('Sending is off for your organization');
    expect(screen.getByTestId('push-expired')).toHaveTextContent('2 not sent');
  });

  describe('after a test', () => {
    const SUB = '22222222-2222-4222-8222-222222222222';
    const TEST = '33333333-3333-4333-8333-333333333333';
    type Progress = { receivedAt: string | null; clickedAt: string | null; closedAt: string | null };
    const none: Progress = { receivedAt: null, clickedAt: null, closedAt: null };

    async function sendTest(progress: () => Progress, testId: string | null = TEST): Promise<void> {
      mockApi((url, method) => {
        if (url.includes('/push-test-candidates')) return json({ candidates: [{ id: SUB, browserHint: 'chrome', createdAt: '2026-01-01T00:00:00.000Z', lastDeliveredAt: null }] });
        if (url.includes('/push-test-send') && method === 'POST') return json({ status: 'accepted', testId });
        if (url.includes(`/push-tests/${TEST}`)) return json(progress());
        if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
        return lists(url, method) ?? json({}, 404);
      });
      renderHub();
      await openPush();
      fireEvent.click(screen.getByTestId('push-new'));
      fireEvent.click(await screen.findByTestId('push-test-open'));
      fireEvent.change(await screen.findByTestId('push-test-subscription'), { target: { value: SUB } });
      fireEvent.click(screen.getByTestId('push-test-send'));
      await screen.findByTestId('push-test-result');
    }

    it('says when the browser received it, asks whether it was visible, and explains what hides it', async () => {
      await sendTest(() => ({ ...none, receivedAt: '2026-01-01T00:00:00.000Z' }));
      await waitFor(() => expect(screen.getByTestId('push-test-result')).toHaveTextContent('The browser received it'));
      fireEvent.click(await screen.findByTestId('push-seen-no'));
      fireEvent.click(screen.getByTestId('push-help-mac'));
      expect(screen.getByTestId('push-help')).toHaveTextContent('System Settings');
      expect(screen.queryByTestId('push-help-unconfirmed')).not.toBeInTheDocument(); // the browser did its part
    });

    it('needs no question when the notification was clicked', async () => {
      await sendTest(() => ({ ...none, receivedAt: '2026-01-01T00:00:00.000Z', clickedAt: '2026-01-01T00:00:05.000Z' }));
      await waitFor(() => expect(screen.getByTestId('push-test-result')).toHaveTextContent('It works'));
      expect(screen.queryByTestId('push-seen-no')).not.toBeInTheDocument();
    });

    it('still asks when nothing can be followed', async () => {
      await sendTest(() => none, null);
      expect(screen.getByTestId('push-test-result')).toHaveTextContent('cannot follow');
      fireEvent.click(screen.getByTestId('push-seen-yes'));
      expect(screen.getByTestId('push-test-result')).toHaveTextContent('It works');
      expect(calls.some((c) => c.url.includes('/push-tests/'))).toBe(false);
    });

    it('does not claim that a silent browser received it, and names the older file', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        await sendTest(() => none);
        expect(screen.getByTestId('push-test-result')).toHaveTextContent('Waiting for the browser');
        expect(screen.queryByTestId('push-seen-no')).not.toBeInTheDocument();
        await vi.advanceTimersByTimeAsync(16_000);
        await waitFor(() => expect(screen.getByTestId('push-test-result')).toHaveTextContent('has not confirmed'));
        fireEvent.click(screen.getByTestId('push-seen-no'));
        expect(screen.getByTestId('push-help-unconfirmed')).toHaveTextContent('current notification file');
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
