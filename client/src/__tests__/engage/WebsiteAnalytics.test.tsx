import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EngageHub } from '@/engage/EngageHub';
import { useAuthStore } from '@/stores/authStore';

/**
 * Phase 6d: the website events dashboard (KPIs, range picker, chart, top events). The stats API is faked.
 */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
interface Call { url: string; method: string }
let calls: Call[];
const original = globalThis.fetch;

function mockApi(handler: (url: string, method: string) => Response | Promise<Response>) {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method });
    return handler(url, method);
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
const OTHER = '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const shopInstallation = { id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified' };
const otherInstallation = { id: OTHER, label: 'Other', origin: 'https://other.example', environment: 'staging', status: 'disabled', verificationStatus: 'expired' };

function pad2(n: number): string { return String(n).padStart(2, '0'); }
function isoDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
const TODAY = isoDate(0);
const YESTERDAY = isoDate(-1);

const SAMPLE_DAYS = [
  { day: YESTERDAY, events: [{ name: 'page_view', count: 10, uniqueVisitors: 4 }, { name: 'click', count: 3, uniqueVisitors: 2 }] },
  { day: TODAY, events: [{ name: 'page_view', count: 15, uniqueVisitors: 6 }, { name: 'purchase', count: 2, uniqueVisitors: 2 }] },
];

function lists(url: string, method: string): Response | null {
  if (method !== 'GET') return null;
  if (url.includes('/engage/profiles')) return json({ profiles: [], nextCursor: null });
  if (url.endsWith('/engage/templates')) return json({ templates: [] });
  if (url.endsWith('/engage/segments')) return json({ segments: [] });
  if (url.endsWith('/engage/journeys')) return json({ journeys: [] });
  if (url.includes('/engage/settings/attention')) return json({ items: [] });
  if (url.includes('/engage/website/visitors')) return json({ visitors: [], nextCursor: null });
  if (url.includes('/engage/website/installations')) return json({ installations: [shopInstallation, otherInstallation] });
  return null;
}

/** The dashboard always fires two requests (the chosen range, and the equal-length period before it). The
 * current period's `to` is always today, so that's enough to tell which request is which. */
function statsRoute(url: string, method: string, days: typeof SAMPLE_DAYS = SAMPLE_DAYS): Response | null {
  if (!url.includes('/events/stats')) return null;
  const u = new URL(url, 'http://localhost');
  const from = u.searchParams.get('from') ?? '';
  const to = u.searchParams.get('to') ?? '';
  return json({ installationId: SHOP, from, to, days: to === TODAY ? days : [] });
}

async function openAnalytics(installationId: string): Promise<void> {
  fireEvent.click(screen.getByTestId('hub-tab-website'));
  fireEvent.click(await screen.findByTestId('website-area-analytics'));
  fireEvent.click(await screen.findByTestId(`installation-${installationId}`));
  await screen.findByTestId('website-analytics');
}

beforeEach(() => { useAuthStore.setState({ isAdmin: true }); });
afterEach(() => { globalThis.fetch = original; });

describe('website analytics', () => {
  it('asks to pick an installation first', async () => {
    mockApi((url, method) => lists(url, method) ?? json({}, 404));
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    fireEvent.click(await screen.findByTestId('website-area-analytics'));
    expect(await screen.findByTestId('analytics-choose-installation')).toBeInTheDocument();
  });

  it('shows KPIs, the top events breakdown, and a 30-day default range', async () => {
    mockApi((url, method) => statsRoute(url, method) ?? lists(url, method) ?? json({}, 404));
    renderHub();
    await openAnalytics(SHOP);
    expect(await screen.findByText('30')).toBeInTheDocument(); // total events: 10+3+15+2
    expect(screen.getByText('14')).toBeInTheDocument(); // visitor activity: 4+2+6+2
    expect(screen.getByTestId('legend-page_view')).toBeInTheDocument(); // top event
    expect(screen.getByTestId('top-event-page_view')).toHaveTextContent('25'); // 10+15
    expect(screen.getByTestId('top-event-click')).toBeInTheDocument();
    expect(screen.getByTestId('top-event-purchase')).toBeInTheDocument();
    expect(screen.getByTestId('range-label')).toHaveTextContent('–');
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/events/stats'))).toHaveLength(2));
  });

  it('switches preset ranges and refetches with new dates', async () => {
    mockApi((url, method) => statsRoute(url, method) ?? lists(url, method) ?? json({}, 404));
    renderHub();
    await openAnalytics(SHOP);
    await screen.findByText('30');
    fireEvent.click(screen.getByTestId('range-7d'));
    await waitFor(() => expect(calls.some((c) => c.url.includes(`from=${isoDate(-6)}`) && c.url.includes(`to=${TODAY}`))).toBe(true));
    expect(screen.getByTestId('range-7d')).toHaveAttribute('aria-pressed', 'true');
  });

  it('validates a custom range before sending it, then applies a valid one', async () => {
    mockApi((url, method) => statsRoute(url, method) ?? lists(url, method) ?? json({}, 404));
    renderHub();
    await openAnalytics(SHOP);
    await screen.findByText('30');
    fireEvent.click(screen.getByTestId('range-custom'));
    fireEvent.change(await screen.findByTestId('range-from'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByTestId('range-to'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByTestId('range-from'), { target: { value: '2026-04-01' } }); // from after to
    fireEvent.click(screen.getByTestId('range-apply'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/start date must be before/);
    expect(calls.some((c) => c.url.includes('from=2026-04-01'))).toBe(false);

    fireEvent.change(screen.getByTestId('range-from'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByTestId('range-to'), { target: { value: '2026-05-01' } }); // 121 days, over the 92-day cap
    fireEvent.click(screen.getByTestId('range-apply'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/92 days or fewer/);

    fireEvent.change(screen.getByTestId('range-to'), { target: { value: '2026-01-15' } });
    fireEvent.click(screen.getByTestId('range-apply'));
    await waitFor(() => expect(calls.some((c) => c.url.includes('from=2026-01-01') && c.url.includes('to=2026-01-15'))).toBe(true));
  });

  it('toggles a series off in the legend, and says so once every series is hidden', async () => {
    mockApi((url, method) => statsRoute(url, method) ?? lists(url, method) ?? json({}, 404));
    renderHub();
    await openAnalytics(SHOP);
    await screen.findByTestId('legend-page_view');
    fireEvent.click(screen.getByTestId('legend-page_view'));
    expect(screen.getByTestId('legend-page_view')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('legend-click'));
    fireEvent.click(screen.getByTestId('legend-purchase'));
    expect(await screen.findByText(/All event types are hidden/)).toBeInTheDocument();
  });

  it('switches chart type', async () => {
    mockApi((url, method) => statsRoute(url, method) ?? lists(url, method) ?? json({}, 404));
    renderHub();
    await openAnalytics(SHOP);
    await screen.findByTestId('legend-page_view');
    expect(screen.getByTestId('chart-type-area')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('chart-type-bar'));
    expect(screen.getByTestId('chart-type-bar')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('chart-type-area')).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows an empty state when the range has no events', async () => {
    mockApi((url, method) => statsRoute(url, method, []) ?? lists(url, method) ?? json({}, 404));
    renderHub();
    await openAnalytics(SHOP);
    expect(await screen.findByTestId('analytics-empty')).toBeInTheDocument();
  });

  it('shows an error with a retry on failure', async () => {
    let fail = true;
    mockApi((url, method) => {
      if (url.includes('/events/stats')) {
        if (fail) return json({ error: 'Server error' }, 500);
        return statsRoute(url, method)!;
      }
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openAnalytics(SHOP);
    await screen.findByRole('alert');
    fail = false;
    fireEvent.click(screen.getByTestId('retry-events-stats'));
    await screen.findByTestId('legend-page_view');
  });
});
