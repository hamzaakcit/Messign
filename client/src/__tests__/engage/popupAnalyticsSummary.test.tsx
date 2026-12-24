import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupAnalyticsSummary } from '@/engage/popupEditor/PopupAnalyticsSummary';
import type { WebsiteInstallation } from '@/engage/websiteApi';

/** Phase 8J — isolated component test for the installation-wide analytics-summary panel: fetches the
 * trigger-type and audience-kind rollups and renders them as two small tables. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;

function mockApi(handler: (url: string, method: string) => Response | Promise<Response>) {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init?.method ?? 'GET')) as typeof fetch;
}
afterEach(() => { globalThis.fetch = original; });

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const installation: WebsiteInstallation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};

function render_() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <PopupAnalyticsSummary installation={installation} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { onClose };
}

describe('PopupAnalyticsSummary', () => {
  it('renders the trigger-type and audience-kind breakdowns once loaded', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/analytics-summary`)) {
        return json({
          byTriggerType: [{ triggerType: 'exit_intent', campaignCount: 2, impressions: 100, uniqueImpressions: 80, clicks: 10, leads: 5, conversionRate: 0.05 }],
          byAudienceKind: [{ audienceKind: 'new_visitors', campaignCount: 1, impressions: 40, uniqueImpressions: 30, clicks: 4, leads: 2, conversionRate: 0.05 }],
        });
      }
      return json({}, 404);
    });
    render_();
    const triggerTable = await screen.findByTestId('popup-analytics-by-trigger');
    expect(triggerTable.textContent).toContain('Exit intent');
    expect(triggerTable.textContent).toContain('100');
    const audienceTable = await screen.findByTestId('popup-analytics-by-audience');
    expect(audienceTable.textContent).toContain('New visitors');
    expect(audienceTable.textContent).toContain('40');
  });

  it('shows an empty state for each breakdown when there are no campaigns yet', async () => {
    mockApi((url, method) => (method === 'GET' && url.endsWith('/popup-campaigns/analytics-summary')) ? json({ byTriggerType: [], byAudienceKind: [] }) : json({}, 404));
    render_();
    const empties = await screen.findAllByText('No pop-up campaigns to break down yet.');
    expect(empties).toHaveLength(2);
  });

  it('calling onClose closes the panel', async () => {
    mockApi((url, method) => (method === 'GET' && url.endsWith('/popup-campaigns/analytics-summary')) ? json({ byTriggerType: [], byAudienceKind: [] }) : json({}, 404));
    const { onClose } = render_();
    fireEvent.click(await screen.findByTestId('popup-analytics-summary-close'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
