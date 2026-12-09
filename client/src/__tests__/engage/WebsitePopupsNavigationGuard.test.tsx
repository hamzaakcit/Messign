import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EngageHub } from '@/engage/EngageHub';
import { useAuthStore } from '@/stores/authStore';

/**
 * Phase 8D.3 Section 2: the pop-up editor's dirty state must block Website sub-tab navigation and
 * main hub-tab navigation the same way ConsentPolicy.test.tsx already proves it does for the consent
 * editor — WebsiteView.tsx's `leaveGuard` plumbing is shared infrastructure, not duplicated per editor.
 */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
interface Call { url: string; method: string; body: string }
let calls: Call[];
const original = globalThis.fetch;

function mockApi(handler: (url: string, method: string, body: string) => Response | Promise<Response>) {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : '';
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
const CAMPAIGN_ID = '99999999-9999-4999-8999-999999999999';
const shopInstallation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};

function campaign() {
  return {
    id: CAMPAIGN_ID, name: 'Promo', status: 'draft', audienceRule: { all: true }, trigger: { type: 'immediate' },
    frequencyCaps: {}, scheduledAt: null, endsAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    draft: {
      id: 'draft-1', version: 1, revision: 1, format: 'centered_modal',
      designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } },
      createdVia: 'manual', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, isDraft: true, isCurrent: true,
    },
    current: null,
  };
}

function lists(url: string, method: string): Response | null {
  if (method !== 'GET') return null;
  if (url.includes('/engage/profiles')) return json({ profiles: [], nextCursor: null });
  if (url.endsWith('/engage/templates')) return json({ templates: [] });
  if (url.endsWith('/engage/segments')) return json({ segments: [] });
  if (url.endsWith('/engage/journeys')) return json({ journeys: [] });
  if (url.includes('/engage/settings/attention')) return json({ items: [] });
  if (url.includes('/engage/website/visitors')) return json({ visitors: [], nextCursor: null });
  if (url.endsWith('/popup-campaigns')) return json({ campaigns: [campaign()] });
  if (url.includes(`/popup-campaigns/${CAMPAIGN_ID}`)) return json(campaign());
  if (url.includes('/engage/website/installations')) return json({ installations: [shopInstallation] });
  return null;
}

function route(url: string, method: string): Response {
  return lists(url, method) ?? json({}, 404);
}

async function openCampaign(): Promise<void> {
  fireEvent.click(screen.getByTestId('hub-tab-website'));
  fireEvent.click(await screen.findByTestId('website-area-popups'));
  fireEvent.click(await screen.findByTestId(`installation-${SHOP}`));
  fireEvent.click(await screen.findByTestId(`popup-row-${CAMPAIGN_ID}`));
  await screen.findByTestId('editor-toolbar');
}

async function insertHeading(): Promise<void> {
  fireEvent.click(await screen.findByTestId('library-item-heading'));
}

beforeEach(() => { useAuthStore.setState({ isAdmin: true }); });
afterEach(() => { globalThis.fetch = original; });

describe('pop-up editor: Website sub-tab and hub navigation guard', () => {
  it('blocks a browser refresh/close while the pop-up editor is dirty', async () => {
    mockApi(route);
    renderHub();
    await openCampaign();
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    const leaving = new Event('beforeunload', { cancelable: true });
    expect(window.dispatchEvent(leaving)).toBe(false);
  });

  it('blocks switching Website sub-tabs away from a dirty pop-up campaign, and Keep editing cancels the move', async () => {
    mockApi(route);
    renderHub();
    await openCampaign();
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    fireEvent.click(screen.getByTestId('website-area-visitors'));
    expect(await screen.findByTestId('consent-discard-guard')).toBeInTheDocument();
    expect(screen.getByTestId('editor-toolbar')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('consent-keep'));
    expect(screen.queryByTestId('consent-discard-guard')).toBeNull();
    expect(screen.getByTestId('editor-toolbar')).toBeInTheDocument();
  });

  it('discarding the sub-tab move leaves the editor and loses the edit', async () => {
    mockApi(route);
    renderHub();
    await openCampaign();
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    fireEvent.click(screen.getByTestId('website-area-visitors'));
    fireEvent.click(await screen.findByTestId('consent-discard'));
    await waitFor(() => expect(screen.queryByTestId('editor-toolbar')).toBeNull());
    expect(screen.getByTestId('website-area-visitors')).toHaveAttribute('aria-selected', 'true');
  });

  it('blocks switching away from the Website hub tab entirely while the pop-up campaign is dirty', async () => {
    mockApi(route);
    renderHub();
    await openCampaign();
    await insertHeading();
    await waitFor(() => expect(screen.getByTestId('save-status')).toHaveTextContent('Unsaved changes'));

    fireEvent.click(screen.getByTestId('hub-tab-customers'));
    expect(screen.getByTestId('consent-discard-guard')).toBeInTheDocument();
    expect(screen.getByTestId('hub-tab-website')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('editor-toolbar')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('consent-discard'));
    await waitFor(() => expect(screen.getByTestId('hub-tab-customers')).toHaveAttribute('aria-selected', 'true'));
  });

  it('a clean (unedited) campaign never blocks navigation', async () => {
    mockApi(route);
    renderHub();
    await openCampaign();
    expect(screen.queryByTestId('save-status')).toBeNull();

    fireEvent.click(screen.getByTestId('website-area-visitors'));
    expect(screen.queryByTestId('consent-discard-guard')).toBeNull();
    expect(screen.getByTestId('website-area-visitors')).toHaveAttribute('aria-selected', 'true');
  });
});
