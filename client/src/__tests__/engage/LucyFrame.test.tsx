import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MarketingEntry } from '@/engage/MarketingEntry';
import { useInFrame } from '@/engage/shell/frameContext';
import { useLookStore } from '@/engage/shell/look';
import { setEngageLeaveGuard } from '@/engage/leaveGuard';
import { setSessionSurface } from '@/lib/productSurface';
import { useAuthStore } from '@/stores/authStore';
import { useThemeStore } from '@/stores/themeStore';
import { useUIStore } from '@/stores/uiStore';

vi.mock('@/features/email-studio/EmailStudioRoute', () => ({ EmailStudioRoute: () => <div data-testid="email-studio-route" /> }));

/** The new look of the Lucy page (ADR-062): one page, six places, an address for each, and the old look for everybody else. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const SITE = {
  id: '11111111-1111-4111-8111-111111111111', label: 'Shop', origin: 'https://shop.example.com', environment: 'production', status: 'active',
  verificationStatus: 'verified', mode: 'live', createdAt: '2026-12-01T10:00:00Z',
};
interface Server { me?: unknown; sites?: unknown[]; attention?: unknown[] }
function mockApi({ me, sites = [], attention = [] }: Server = {}): void {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/engage/me')) return me ? json(me) : json({}, 403);
    if (url.endsWith('/engage/profiles/counts')) return json({ all: 0, yes: 0, ask: 0, no: 0, none: 0 });
    if (url.includes('/engage/profiles')) return json({ profiles: [], nextCursor: null });
    if (url.endsWith('/engage/segments')) return json({ segments: [] });
    if (url.endsWith('/engage/journeys')) return json({ journeys: [] });
    if (url.endsWith('/engage/templates')) return json({ templates: [] });
    if (url.endsWith('/engage/campaigns')) return json({ campaigns: [] });
    if (url.endsWith('/engage/work')) return json({ items: [], pushHold: null, more: false });
    if (url.includes('/engage/settings/attention') || url.endsWith('/engage/attention')) return json({ items: attention });
    if (url.includes('/installations') && !url.includes(SITE.id)) return json({ installations: sites, environment: 'production' });
    return json({}, 404);
  }) as typeof fetch;
}

let navigate: NavigateFunction;
let address: string;
function Address(): null {
  const { pathname, search } = useLocation();
  navigate = useNavigate();
  address = pathname + search;
  return null;
}
function Lucy(): JSX.Element {
  return <div data-testid="lucy-page">{useInFrame() ? 'in the frame' : 'on its own'}</div>;
}
const show = (path = '/marketing') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>
      <Address />
      <MarketingEntry lucy={<Lucy />} hub={<div data-testid="old-page" />} />
    </MemoryRouter>
  </QueryClientProvider>,
);
const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const menu = (id: string) => screen.getByTestId(`menu-${id}`);

beforeEach(() => {
  vi.stubEnv('VITE_PRODUCT_SURFACE', 'engage');
  localStorage.clear();
  useLookStore.setState({ look: 'new' });
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  mockApi();
});
afterEach(() => { globalThis.fetch = original; setEngageLeaveGuard(null); setSessionSurface(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('which look a browser shows', () => {
  it('is the old one unless this browser asked for the new one', () => {
    useLookStore.setState({ look: 'old' });
    show();
    expect(screen.getByTestId('old-page')).toBeInTheDocument();
    expect(screen.queryByTestId('engage-frame')).toBeNull();
    expect(useUIStore.getState().ownFrame).toBe(false);
  });

  it('is turned on by ?look=new, remembered, and turned off by ?look=old; the address is clean afterwards', async () => {
    useLookStore.setState({ look: 'old' });
    show('/marketing?look=new');
    expect(await screen.findByTestId('engage-frame')).toBeInTheDocument();
    await waitFor(() => expect(address).toBe('/marketing'));
    expect(localStorage.getItem('messign-look')).toBe('new');
    act(() => { void navigate('/marketing?look=old'); });
    expect(await screen.findByTestId('old-page')).toBeInTheDocument();
    expect(localStorage.getItem('messign-look')).toBe('old');
  });

  it('can be left again from the account page', async () => {
    show('/marketing?section=account');
    fireEvent.click(await screen.findByTestId('account-old-look'));
    expect(await screen.findByTestId('old-page')).toBeInTheDocument();
  });

  it('takes the place of the app menu and is light, and gives both back', async () => {
    useThemeStore.getState().setTheme('dark');
    const { unmount } = show();
    await screen.findByTestId('engage-frame');
    expect(useUIStore.getState().ownFrame).toBe(true);
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    unmount();
    expect(useUIStore.getState().ownFrame).toBe(false);
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement).not.toHaveAttribute('data-look');
  });
});

describe('the six places', () => {
  it('open from the menu, each with its title, its address and one current item', async () => {
    show();
    await screen.findByText('What do you want to make?');
    for (const [id, name, to] of [
      ['campaigns', 'Campaigns', '?section=campaigns'], ['customers', 'Customers', '?section=customers'], ['results', 'Results', '?section=site-results'],
      ['brand', 'Brand', '?section=brand'], ['settings', 'Settings', '?section=settings'], ['lucy', '', ''],
    ] as const) {
      fireEvent.click(menu(id));
      if (name) expect(await title(name)).toHaveFocus();
      await waitFor(() => expect(address).toBe(`/marketing${to}`));
      const current = within(screen.getAllByRole('navigation', { name: 'Main' })[0]!).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page');
      expect(current).toEqual([menu(id)]);
      expect(screen.getAllByRole('main')).toHaveLength(1);
    }
  });

  it('hold the sections of the old page that have not moved yet', async () => {
    mockApi({ sites: [SITE] });
    show('/marketing?section=campaigns');
    await title('Campaigns');
    for (const [view, name, testId] of [['journeys', 'Automatic messages', 'hub-journeys'], ['templates', 'Email designs', 'hub-templates'], ['site-popups', 'Pop-ups and notifications', 'hub-website']] as const) {
      fireEvent.click(await screen.findByTestId(`view-${view}`));
      expect(await screen.findByTestId(testId)).toBeInTheDocument();
      expect(await title(name)).toHaveFocus();
      expect(menu('campaigns')).toHaveAttribute('aria-current', 'page');
      fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Campaigns' }));
      await title('Campaigns');
    }
  });

  it('the website parts are on the page they belong to, with the only website already chosen', async () => {
    mockApi({ sites: [SITE] });
    show('/marketing?section=site-popups');
    await screen.findByTestId('website-area-popups');
    const parts = () => screen.getAllByTestId(/^website-area-/).map((b) => b.textContent);
    await waitFor(() => expect(parts()).toEqual(['Pop-ups', 'Push']));
    expect(screen.queryByTestId('popups-choose-installation')).toBeNull();
    fireEvent.click(menu('results'));
    await waitFor(() => expect(parts()).toEqual(['Analytics', 'Visitors']));
    fireEvent.click(menu('settings'));
    fireEvent.click(await screen.findByTestId('settings-website'));
    await waitFor(() => expect(parts()).toEqual(['Setup', 'Consent policies']));
    expect(await title('Your website')).toHaveFocus();
    fireEvent.click(screen.getAllByRole('link', { name: 'Settings' })[0]!);
    expect(await title('Settings')).toHaveFocus();
  });

  it('the old cards of the rules are behind Settings, and so is the way back', async () => {
    show('/marketing?section=settings-rules');
    expect(await title('More settings')).toBeInTheDocument();
    expect(menu('settings')).toHaveAttribute('aria-current', 'page');
  });

  it('your own account is the last part of Settings, with an address of its own', async () => {
    show();
    await screen.findByText('What do you want to make?');
    fireEvent.click(menu('me'));
    await waitFor(() => expect(address).toBe('/marketing?section=account'));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'You' })).toHaveFocus());
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  });

  it('without a website, pop-ups and brand lead to connecting one', async () => {
    show('/marketing?section=site-popups');
    fireEvent.click(await screen.findByTestId('website-none-set-up'));
    await waitFor(() => expect(address).toBe('/marketing?section=site-setup'));
    fireEvent.click(menu('brand'));
    fireEvent.click(within(await screen.findByTestId('brand-no-website')).getByRole('button'));
    await waitFor(() => expect(address).toBe('/marketing?section=site-setup'));
  });

  it('Back and Forward move between them', async () => {
    show();
    await screen.findByText('What do you want to make?');
    fireEvent.click(menu('customers'));
    await title('Customers');
    fireEvent.click(menu('settings'));
    await title('Settings');
    act(() => { void navigate(-1); });
    await title('Customers');
    act(() => { void navigate(-1); });
    await screen.findByText('What do you want to make?');
    act(() => { void navigate(1); });
    await title('Customers');
  });

  it('an editor with unsaved work keeps the person there, for the menu and for Back, and the address stays true', async () => {
    show();
    await screen.findByText('What do you want to make?');
    fireEvent.click(menu('customers'));
    await title('Customers');
    const ask = vi.fn(() => false);
    act(() => setEngageLeaveGuard(ask));
    fireEvent.click(menu('campaigns'));
    expect(ask).toHaveBeenCalledTimes(1);
    await title('Customers');
    act(() => { void navigate(-1); });
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
    await title('Customers');
    await waitFor(() => expect(address).toBe('/marketing?section=customers'));
    act(() => setEngageLeaveGuard(null));
    fireEvent.click(menu('campaigns'));
    await title('Campaigns');
  });

  it('a wrong address opens the first page', async () => {
    show('/marketing?section=nothing');
    expect(await screen.findByText('What do you want to make?')).toBeInTheDocument();
  });
});

describe('the first page', () => {
  it('leads an admin to the screens that make things', async () => {
    show();
    fireEvent.click(await screen.findByTestId('make-send'));
    expect(await screen.findByTestId('hub-panel')).toBeInTheDocument();
    await waitFor(() => expect(address).toBe('/marketing?section=campaigns'));
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(menu('lucy'));
    fireEvent.click(await screen.findByTestId('make-design'));
    expect(await screen.findByTestId('email-studio-route')).toBeInTheDocument();
    expect(menu('lucy')).toHaveAttribute('aria-current', 'page');
  });

  it('says when something needs attention, and marks Settings', async () => {
    mockApi({ attention: [{ code: 'x', severity: 'critical', since: null, data: {} }, { code: 'y', severity: 'warning', since: null, data: {} }] });
    show();
    expect(await screen.findByText('2 things need your attention.')).toBeInTheDocument();
    expect(within(menu('settings')).getByTestId('settings-attention-dot')).toBeInTheDocument();
    // Urgent is red, also on the phone, where Settings is behind "More".
    for (const place of [menu('settings'), screen.getByTestId('bar-more')]) {
      expect(within(place).getByTestId('settings-attention-dot')).toHaveClass('lw-dot-red');
    }
  });

  it('the email studio can hand over a design more than once', async () => {
    show('/marketing/email-studio');
    await screen.findByTestId('email-studio-route');
    for (let i = 0; i < 2; i += 1) {
      act(() => { void navigate('/marketing?engageTab=templates&engagePanel=template-new'); });
      expect(await screen.findByTestId('hub-panel')).toBeInTheDocument();
      await waitFor(() => expect(address).toBe('/marketing?section=templates'));
      expect(await screen.findByRole('heading', { level: 1, name: 'Email designs' })).toBeInTheDocument();
      act(() => { void navigate('/marketing/email-studio'); });
      await screen.findByTestId('email-studio-route');
    }
  });
});

describe('a member', () => {
  beforeEach(() => useAuthStore.setState({ isAdmin: false }));

  it('gets no button that would be refused, and is told who can', async () => {
    show();
    expect(await screen.findByText(/Only an admin of your shop can make, change and send things/)).toBeInTheDocument();
    expect(screen.queryByTestId('make-send')).toBeNull();
    fireEvent.click(menu('campaigns'));
    await title('Campaigns');
    expect(await screen.findByTestId('view-journeys')).toBeInTheDocument();
    expect(screen.queryByTestId('view-site-popups')).toBeNull();
    for (const id of ['results', 'brand']) {
      fireEvent.click(menu(id));
      expect(await screen.findByTestId('admin-only')).toBeInTheDocument();
    }
    fireEvent.click(menu('settings'));
    expect(await screen.findByTestId('account-page')).toBeInTheDocument();
    expect(screen.queryByTestId('view-settings')).toBeNull();
  });

  it('is told the same when following an address of an admin page', async () => {
    show('/marketing?section=site-popups');
    expect(await screen.findByTestId('admin-only')).toBeInTheDocument();
    expect(screen.queryByTestId('hub-website')).toBeNull();
  });
});

describe("Messign's own workspace", () => {
  const platform = { organizationId: 'o', userId: 'u', role: 'admin', product: 'all' };
  beforeEach(() => { vi.stubEnv('VITE_PRODUCT_SURFACE', 'all'); mockApi({ me: platform }); });

  it('keeps the Company-OS pages under More, inside the same frame', async () => {
    show();
    await screen.findByText('What do you want to make?');
    fireEvent.click(menu('more'));
    fireEvent.click(screen.getByTestId('company-offers'));
    expect(await screen.findByTestId('lucy-page')).toHaveTextContent('in the frame');
    await waitFor(() => expect(address).toBe('/marketing?section=offers'));
    fireEvent.click(screen.getByTestId('company-calendar'));
    await waitFor(() => expect(address).toBe('/marketing/calendar'));
    expect(screen.getByTestId('company-calendar')).toHaveAttribute('aria-current', 'page');
    fireEvent.click(menu('customers'));
    await title('Customers');
    await waitFor(() => expect(address).toBe('/marketing?section=customers'));
  });

  it('an old link to an offer opens the offers', async () => {
    show('/marketing?contentId=c1');
    expect(await screen.findByTestId('lucy-page')).toBeInTheDocument();
    expect(address).toBe('/marketing?contentId=c1');
  });

  it('a tenant has none of it, not even by address', async () => {
    mockApi({ me: { ...platform, product: 'engage' } });
    show('/marketing/calendar?section=offers');
    expect(await screen.findByText('What do you want to make?')).toBeInTheDocument();
    expect(screen.queryByTestId('menu-more')).toBeNull();
    expect(screen.queryByTestId('lucy-page')).toBeNull();
  });

  it('an organization without engage keeps its page as it is', async () => {
    mockApi();
    show();
    expect(await screen.findByTestId('lucy-page')).toHaveTextContent('on its own');
    expect(useUIStore.getState().ownFrame).toBe(false);
  });
});
