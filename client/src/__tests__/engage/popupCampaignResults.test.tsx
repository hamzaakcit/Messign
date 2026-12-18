import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CampaignResults } from '@/engage/popupEditor/CampaignResults';
import type { WebsiteInstallation, PopupCampaign } from '@/engage/websiteApi';

/** Phase 8I — isolated component test for the basic results panel: fetches stats + leads for one
 * campaign and renders them, with no date-range picker or CRM-style browsing (MVP scope). */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;

function mockApi(handler: (url: string, method: string) => Response | Promise<Response>) {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init?.method ?? 'GET')) as typeof fetch;
}

afterEach(() => { globalThis.fetch = original; });

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const CAMPAIGN = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const installation: WebsiteInstallation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};
const campaign = {
  id: CAMPAIGN, name: 'Welcome offer', status: 'active', audienceRule: { all: true }, trigger: { type: 'page_load' }, frequencyCaps: {},
  scheduledAt: null, endsAt: null, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
  draft: { id: 'v1', version: 1, revision: 1, format: 'centered_modal', designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } }, createdVia: 'manual', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', publishedAt: null, isDraft: true, isCurrent: false },
  current: null,
} as unknown as PopupCampaign;

function render_() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <CampaignResults installation={installation} campaign={campaign} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { onClose };
}

describe('CampaignResults', () => {
  it('shows impressions, clicks, leads and conversion rate once stats load', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json({ campaignId: CAMPAIGN, impressions: 200, clicks: 40, leads: 10, conversionRate: 0.05 });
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
  });

  it('lists captured leads with their field values, excluding consent keys from the summary', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/stats`)) {
        return json({ campaignId: CAMPAIGN, impressions: 1, clicks: 0, leads: 1, conversionRate: 1 });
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
        return json({ campaignId: CAMPAIGN, impressions: 0, clicks: 0, leads: 0, conversionRate: 0 });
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
        return json({ campaignId: CAMPAIGN, impressions: 0, clicks: 0, leads: 0, conversionRate: 0 });
      }
      if (method === 'GET' && url.endsWith(`/popup-campaigns/${CAMPAIGN}/leads`)) return json({ leads: [] });
      return json({}, 404);
    });
    const { onClose } = render_();
    fireEvent.click(await screen.findByTestId('popup-results-close'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
