import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EngageHub } from '@/engage/EngageHub';
import { useAuthStore } from '@/stores/authStore';

/**
 * Website visitor administration on the engage hub. The API is faked. A member never sees the tab.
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
const VISITOR = '11111111-1111-4111-8111-111111111111';
const SECOND = '22222222-2222-4222-8222-222222222222';
const CREATION = '33333333-3333-4333-8333-333333333333';
const TOKEN = `mvi_${'a'.repeat(43)}`;
const HASH = 'ab'.repeat(32);
const CIPHER = 'sealed-bytes-do-not-render';

const installation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', mode: 'live', status: 'active',
  verificationStatus: 'verified', verifiedAt: null, verificationExpiresAt: null, challengeExpiresAt: null,
  activatedAt: null, disabledAt: null, labelNote: null, createdAt: '2026-06-01T00:00:00.000Z', updatedAt: '2026-06-01T00:00:00.000Z',
  keys: [{ id: 'k', prefix: 'msk_secretkey1', createdAt: '', revokedAt: null, lastUsedAt: null }],
};
const otherInstallation = { ...installation, id: OTHER, label: 'Other', origin: 'https://other.example', environment: 'staging', status: 'disabled', verificationStatus: 'expired' };

function visitor(id: string, over: Record<string, unknown> = {}) {
  return {
    id, installationId: SHOP, origin: 'https://shop.example', label: 'Shop', environment: 'production',
    createdAt: '2026-06-01T00:00:00.000Z', firstSeenAt: '2026-06-01T00:00:00.000Z', lastSeenAt: '2026-06-02T00:00:00.000Z',
    expiresAt: '2026-12-01T00:00:00.000Z', revokedAt: null, status: 'active',
    visitorToken: TOKEN, tokenPrefix: 'mvi_abcd1234', creationId: CREATION, visitor_hash: HASH,
    recovery_ciphertext: CIPHER, recovery_key_id: 'k-secret',
    ...over,
  };
}

function detail(over: Record<string, unknown> = {}) {
  return {
    ...visitor(VISITOR),
    recoveryState: 'open', recoveryExpiresAt: '2026-06-01T01:00:00.000Z', revokedBy: null, deletesAt: '2026-12-31T00:00:00.000Z',
    ...over,
  };
}

function lists(url: string, method: string): Response | null {
  if (method !== 'GET') return null;
  if (url.includes('/engage/profiles')) return json({ profiles: [], nextCursor: null });
  if (url.endsWith('/engage/templates')) return json({ templates: [] });
  if (url.endsWith('/engage/segments')) return json({ segments: [] });
  if (url.endsWith('/engage/journeys')) return json({ journeys: [] });
  if (url.includes('/engage/website/installations')) return json({ installations: [installation, otherInstallation] });
  if (url.includes('/engage/settings/attention')) return json({ items: [] });
  return null;
}

function assertNoSecrets(): void {
  const text = document.body.textContent ?? '';
  expect(text).not.toContain(TOKEN);
  expect(text).not.toContain('mvi_abcd1234');
  expect(text).not.toContain(CREATION);
  expect(text).not.toContain(HASH);
  expect(text).not.toContain(CIPHER);
  expect(text).not.toContain('k-secret');
  expect(text).not.toContain('msk_secretkey1');
  expect(text).not.toContain('visitorToken');
  expect(text).not.toContain('creationId');
}

beforeEach(() => { useAuthStore.setState({ isAdmin: true }); });
afterEach(() => { globalThis.fetch = original; });

describe('website tab access', () => {
  it('shows Website and Settings to an admin, and keeps the other sections', async () => {
    mockApi((url, method) => lists(url, method) ?? json({ visitors: [], nextCursor: null }));
    renderHub();
    for (const id of ['customers', 'journeys', 'campaigns', 'segments', 'templates', 'website', 'settings']) {
      expect(screen.getByTestId(`hub-tab-${id}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('hub-tab-customers')).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByTestId('hub-tab-journeys'));
    expect(await screen.findByTestId('hub-journeys')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hub-tab-customers'));
    expect(await screen.findByTestId('hub-customers')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hub-go-website'));
    expect(await screen.findByTestId('hub-website')).toBeInTheDocument();
    expect(screen.getByTestId('hub-tab-website')).toHaveAttribute('aria-selected', 'true');
  });

  it('hides Website and Settings from a member', async () => {
    mockApi((url, method) => lists(url, method) ?? json({}, 404));
    useAuthStore.setState({ isAdmin: false });
    renderHub();
    expect(screen.getByTestId('hub-tab-customers')).toBeInTheDocument();
    expect(screen.queryByTestId('hub-tab-website')).toBeNull();
    expect(screen.queryByTestId('hub-tab-settings')).toBeNull();
    expect(screen.queryByTestId('hub-go-website')).toBeNull();
    fireEvent.click(screen.getByTestId('hub-tab-journeys'));
    expect(await screen.findByTestId('hub-journeys')).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/engage/website'))).toBe(false);
  });
});

describe('website visitors', () => {
  it('loads installations and visitors, and explains that creation may be off', async () => {
    mockApi((url, method) => {
      if (url.includes('/engage/website/visitors/') && method === 'GET') return json(detail());
      if (url.includes('/engage/website/visitors')) return json({ visitors: [visitor(VISITOR)], nextCursor: null });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    expect(await screen.findAllByText('Shop')).not.toHaveLength(0);
    expect(screen.getByText('https://shop.example')).toBeInTheDocument();
    expect(screen.getByText(/production · Active · Verified/)).toBeInTheDocument();
    expect(screen.getByText(/staging · Disabled · Expired/)).toBeInTheDocument();
    expect(screen.getByText(/Creating new visitors is off/)).toBeInTheDocument();
    expect(screen.getByTestId(`visitor-row-${VISITOR}`)).toHaveTextContent('Active');
    assertNoSecrets();
  });

  it('filters by installation, environment, status and a visitor id, and refuses a token', async () => {
    mockApi((url, method) => {
      if (url.includes('/engage/website/visitors')) return json({ visitors: [visitor(VISITOR)], nextCursor: null });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    await screen.findByTestId(`visitor-row-${VISITOR}`);
    fireEvent.click(screen.getByTestId(`installation-${SHOP}`));
    await waitFor(() => expect(calls.some((c) => c.url.includes(`installationId=${SHOP}`))).toBe(true));
    fireEvent.change(screen.getByTestId('visitor-environment'), { target: { value: 'production' } });
    await waitFor(() => expect(calls.some((c) => c.url.includes('environment=production'))).toBe(true));
    fireEvent.change(screen.getByTestId('visitor-status'), { target: { value: 'active' } });
    await waitFor(() => expect(calls.some((c) => c.url.includes('status=active'))).toBe(true));
    fireEvent.change(screen.getByTestId('visitor-search'), { target: { value: TOKEN } });
    expect(await screen.findByText(/Search uses the visitor ID/)).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('mvi_'))).toBe(false);
    fireEvent.change(screen.getByTestId('visitor-search'), { target: { value: VISITOR } });
    await waitFor(() => expect(calls.some((c) => c.url.includes(`q=${VISITOR}`))).toBe(true));
    expect(calls.some((c) => c.url.includes('organizationId'))).toBe(false);
  });

  it('shows a loading skeleton until the visitor list arrives', async () => {
    let release!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    mockApi((url, method) => {
      if (url.includes('/engage/website/visitors')) return pending;
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    expect(await screen.findByTestId('visitors-loading')).toBeInTheDocument();
    release(json({ visitors: [], nextCursor: null }));
    expect(await screen.findByText(/No visitors yet/)).toBeInTheDocument();
  });

  it('says when filters match nothing', async () => {
    mockApi((url, method) => {
      if (url.includes('/engage/website/visitors')) return json({ visitors: [], nextCursor: null });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    await screen.findByText(/No visitors yet/);
    fireEvent.change(screen.getByTestId('visitor-status'), { target: { value: 'expired' } });
    expect(await screen.findByText('No visitors match these filters.')).toBeInTheDocument();
  });

  it('pages with the cursor and sorts by last seen', async () => {
    mockApi((url, method) => {
      if (url.includes('/engage/website/visitors')) {
        if (url.includes('cursor=page-2')) return json({ visitors: [visitor(SECOND)], nextCursor: null });
        if (url.includes('sort=last_seen')) return json({ visitors: [visitor(VISITOR)], nextCursor: null });
        return json({ visitors: [visitor(VISITOR)], nextCursor: 'page-2' });
      }
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    await screen.findByTestId(`visitor-row-${VISITOR}`);
    fireEvent.click(screen.getByTestId('visitors-more'));
    expect(await screen.findByTestId(`visitor-row-${SECOND}`)).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('cursor=page-2'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Last seen, newest first' }));
    await waitFor(() => expect(calls.some((c) => c.url.includes('sort=last_seen'))).toBe(true));
  });

  it('opens the visitor and revokes only after confirmation', async () => {
    let revoked = false;
    mockApi((url, method) => {
      if (method === 'POST' && url.includes('/revoke')) {
        revoked = true;
        return json({ id: VISITOR, status: 'revoked', revokedAt: '2026-06-03T00:00:00.000Z', revokedBy: 'admin-1', alreadyRevoked: false });
      }
      if (url.includes(`/engage/website/visitors/${VISITOR}`)) return json(detail(revoked ? { status: 'revoked', revokedAt: '2026-06-03T00:00:00.000Z', revokedBy: 'admin-1', recoveryState: 'closed' } : {}));
      if (url.includes('/engage/website/visitors')) return json({ visitors: [visitor(VISITOR, revoked ? { status: 'revoked', revokedAt: '2026-06-03T00:00:00.000Z' } : {})], nextCursor: null });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    fireEvent.click(await screen.findByTestId(`visitor-row-${VISITOR}`));
    expect(await screen.findByTestId('visitor-detail')).toHaveTextContent('Open');
    expect(screen.getByText('Scheduled deletion')).toBeInTheDocument();
    expect(screen.getByText('Recovery expiration')).toBeInTheDocument();
    assertNoSecrets();
    fireEvent.click(screen.getByTestId('revoke-visitor'));
    expect(screen.getByText(/cannot be restored/)).toBeInTheDocument();
    expect(screen.getByText(/Disabling the installation/)).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST' && c.url.includes('/revoke'))).toHaveLength(0);
    fireEvent.click(screen.getByTestId('confirm-revoke-visitor'));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST' && c.url.includes('/revoke'))).toHaveLength(1));
    expect(await screen.findByText('This visitor token cannot be restored.')).toBeInTheDocument();
    expect(within(screen.getByTestId(`visitor-row-${VISITOR}`)).getByText('Revoked')).toBeInTheDocument();
    expect(screen.queryByTestId('revoke-visitor')).toBeNull();
  });

  it('treats an already-revoked response as success', async () => {
    let seen = false;
    mockApi((url, method) => {
      if (method === 'POST' && url.includes('/revoke')) {
        seen = true;
        return json({ id: VISITOR, status: 'revoked', revokedAt: '2026-06-03T00:00:00.000Z', revokedBy: 'admin-1', alreadyRevoked: true });
      }
      const revoked = seen;
      if (url.includes(`/engage/website/visitors/${VISITOR}`)) return json(detail(revoked ? { status: 'revoked', revokedAt: '2026-06-03T00:00:00.000Z', revokedBy: 'admin-1', recoveryState: 'closed' } : {}));
      if (url.includes('/engage/website/visitors')) return json({ visitors: [visitor(VISITOR, revoked ? { status: 'revoked', revokedAt: '2026-06-03T00:00:00.000Z' } : {})], nextCursor: null });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    fireEvent.click(await screen.findByTestId(`visitor-row-${VISITOR}`));
    fireEvent.click(await screen.findByTestId('revoke-visitor'));
    fireEvent.click(screen.getByTestId('confirm-revoke-visitor'));
    expect(await screen.findByText(/already revoked/)).toBeInTheDocument();
    expect(screen.queryByText('Request failed')).toBeNull();
    expect(screen.queryByText('Something went wrong. Try again.')).toBeNull();
  });

  it('shows an error with retry, and an unauthorized state without retry', async () => {
    mockApi((url, method) => {
      if (url.includes('/engage/website/visitors')) return json({ error: 'Request failed' }, 500);
      return lists(url, method) ?? json({}, 404);
    });
    const view = renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    expect(await screen.findByText('Request failed')).toBeInTheDocument();
    const before = calls.filter((c) => c.url.includes('/engage/website/visitors')).length;
    fireEvent.click(screen.getByTestId('retry-visitors'));
    await waitFor(() => expect(calls.filter((c) => c.url.includes('/engage/website/visitors')).length).toBeGreaterThan(before));
    view.unmount();

    mockApi((url, method) => {
      if (url.includes('/engage/website/visitors')) return json({ error: 'Admin role required' }, 403);
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    expect(await screen.findByTestId('website-unauthorized')).toBeInTheDocument();
    expect(screen.queryByTestId('retry-visitors')).toBeNull();
  });

  it('shows the revoke error and leaves the visitor active', async () => {
    mockApi((url, method) => {
      if (method === 'POST' && url.includes('/revoke')) return json({ error: 'Request failed' }, 500);
      if (url.includes(`/engage/website/visitors/${VISITOR}`)) return json(detail());
      if (url.includes('/engage/website/visitors')) return json({ visitors: [visitor(VISITOR)], nextCursor: null });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    fireEvent.click(await screen.findByTestId(`visitor-row-${VISITOR}`));
    fireEvent.click(await screen.findByTestId('revoke-visitor'));
    fireEvent.click(screen.getByTestId('confirm-revoke-visitor'));
    expect(await screen.findByText('Request failed')).toBeInTheDocument();
    expect(within(screen.getByTestId(`visitor-row-${VISITOR}`)).getByText('Active')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-revoke-visitor')).toBeInTheDocument();
  });
});
