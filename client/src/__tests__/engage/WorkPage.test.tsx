import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MarketingEntry } from '@/engage/MarketingEntry';
import { useLookStore } from '@/engage/shell/look';
import { setEngageLeaveGuard } from '@/engage/leaveGuard';
import { deletionOf } from '@/engage/shell/WorkPanel';
import type { Work, WorkItem, WorkPicture, WorkState } from '@/engage/work/workApi';
import { setSessionSurface } from '@/lib/productSurface';
import { useAuthStore } from '@/stores/authStore';
import { GOOD, shop } from './helpers/shopState';

vi.mock('@/features/email-studio/EmailStudioRoute', () => ({ EmailStudioRoute: () => <div data-testid="email-studio-route" /> }));

/** The Campaigns page (LW-11, ADR-070): everything the shop makes in one list, one thing beside it, and what can be done there. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const SITE = { id: '11111111-1111-4111-8111-111111111111', origin: 'https://www.shop.example' };
const ago = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString();
const work = (kind: WorkItem['kind'], id: string, name: string, state: WorkItem['state'], o: Partial<WorkItem> = {}): WorkItem => ({
  kind, id, name, state, channel: kind === 'popup' ? null : kind === 'notification' ? 'push' : 'email', at: ago(20), endsAt: null, changed: false,
  site: kind === 'popup' || kind === 'notification' ? SITE : null, hidden: null, journeyId: kind === 'email' ? `j-${id}` : null, audience: null, compared: false,
  templateId: null, segmentId: null, asks: false, ready: null, ...o,
});
const design = work('design', 'd1', 'A calm start', 'draft', { templateId: 't1' });
const draft = work('design', 'd2', 'Half an email', 'draft');
const popup = work('popup', 'p1', 'Sign-up pop-up', 'on', { asks: true });
const auto = work('automatic', 'a1', 'Welcome email', 'on');
const gift = work('email', 'e1', 'Gift guide', 'sent', { compared: true, templateId: 't2', segmentId: 'g1' });
const ANALYTICS = { windowHours: 72, conversion: { treatment: { n: 2180, converted: 135 }, holdout: { n: 1000, converted: 25 }, uplift: { difference: 0.037, significant: true } }, messages: {}, browsers: {}, pushes: [], enrollments: {}, asOf: '', note: '' };

interface Call { method: string; path: string; body: unknown }
let calls: Call[] = [];
const changes = () => calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);
const asked = (part: string) => calls.filter((c) => c.path.includes(part)).map((c) => c.path);
interface Server { items?: () => WorkItem[]; list?: () => Response; more?: boolean; shopState?: unknown; picture?: WorkPicture | null; change?: (c: Call) => Response }
function mockApi({ items = () => [design, popup, auto, gift], list, more = false, shopState = GOOD, picture = null, change }: Server = {}): void {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const path = url.pathname.replace(/^.*\/engage/, '');
    const c: Call = { method: init?.method ?? 'GET', path: path + url.search, body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    if (c.method !== 'GET') return change?.(c) ?? json({});
    if (path === '/work') return list?.() ?? json({ items: items(), pushHold: null, more } satisfies Work);
    if (path.endsWith('/picture')) return json({ picture });
    if (path.endsWith('/number')) return json({ people: 9200, week: 1310, waiting: 0, acted: 812, actedWeek: 42 });
    if (path.endsWith('/analytics')) return json(ANALYTICS);
    if (path === '/settings/state') return json(shopState);
    if (path === '/website/installations') return json({ installations: [{ ...SITE, label: 'Shop', environment: 'production', status: 'active', verificationStatus: 'verified', mode: 'live', createdAt: ago(90) }], environment: 'production' });
    if (path === '/templates') return json({ templates: [{ id: 't1', key: 'k', name: 'A calm start', channel: 'email', latestVersion: 1 }] });
    if (path === '/segments') return json({ segments: [] });
    if (path.endsWith('/popup-campaigns/p9')) return json({ id: 'p9', name: 'Black Friday', trigger: { type: 'immediate' }, audienceRule: {}, frequencyCaps: {}, draft: { format: 'slide_in', designDocument: { root: 'draft' } }, current: { format: 'centered_modal', designDocument: { root: 'seen' } } });
    return json({}, 404);
  }) as typeof fetch;
}

let address = '';
let navigate: NavigateFunction;
function Address(): null { const l = useLocation(); address = l.pathname + l.search; navigate = useNavigate(); return null; }
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/marketing?section=campaigns']}><Address /><MarketingEntry lucy={<div />} hub={<div />} /></MemoryRouter>
  </QueryClientProvider>,
);
const card = async (key: string) => within(await screen.findByTestId(`work-card-${key}`));
const row = (key: string) => screen.findByTestId(`work-row-${key}`);
const side = async (key: string) => { fireEvent.click(await row(key)); return within(await screen.findByTestId('work-panel')); };
const buttons = (where: ReturnType<typeof within>) => where.getAllByRole('button').map((b) => b.textContent || b.getAttribute('aria-label'));

beforeEach(() => {
  vi.stubEnv('VITE_PRODUCT_SURFACE', 'engage');
  // Without it everything counts as seen, so pictures and numbers are asked for.
  vi.stubGlobal('IntersectionObserver', undefined);
  localStorage.clear();
  useLookStore.setState({ look: 'new' });
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  mockApi();
});
afterEach(() => { globalThis.fetch = original; setEngageLeaveGuard(null); setSessionSurface(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the list', () => {
  it('has what waits as cards, and what is running and finished as rows with one number each', async () => {
    show();
    expect((await card('design-d1')).getByText('The design is ready. Nobody has got it yet.')).toBeInTheDocument();
    expect(screen.getByText('One thing waits for you, two are running.')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Waiting for you', 'Running', 'Finished']);
    await waitFor(async () => expect(await row('popup-p1')).toHaveTextContent('42new sign-ups this week'));
    expect(await row('automatic-a1')).toHaveTextContent('1,310people got it this week');
    await waitFor(async () => expect(await row('email-e1')).toHaveTextContent('It helped62 of 1,000 ordered, 25 without it'));
  });

  it('asks for no picture and no number before they are about to be seen', async () => {
    let seen: IntersectionObserverCallback[] = [];
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { seen.push(cb); } observe() {} disconnect() {} });
    show();
    await row('popup-p1');
    expect([...asked('/picture'), ...asked('/number'), ...asked('/analytics')]).toEqual([]);
    act(() => { for (const cb of seen) cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver); });
    await waitFor(() => expect(asked('/picture')).toHaveLength(4));
    expect(asked('/number').sort()).toEqual(['/work/automatic/a1/number', '/work/popup/p1/number']);
    expect(asked('/analytics')).toEqual(['/journeys/j-e1/analytics?windowHours=72']);
    seen = [];
  });

  it('an email in a picture cannot run anything, and the picture is not read out', async () => {
    mockApi({ items: () => [design], picture: { type: 'email', subject: 'Hello', html: '<p>Hi</p><script>alert(1)</script>' } });
    show();
    const frame = await waitFor(() => { const f = screen.getByTestId('work-card-design-d1').querySelector('iframe'); expect(f).not.toBeNull(); return f!; });
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(frame).toHaveAttribute('tabindex', '-1');
  });

  it('shows a handful first and the rest when asked', async () => {
    mockApi({ items: () => [1, 2, 3, 4, 5, 6].map((n) => work('design', `d${n}`, `Design ${n}`, 'draft')).concat([1, 2, 3, 4, 5, 6, 7].map((n) => work('email', `e${n}`, `Email ${n}`, 'sent', { at: ago(n) }))), more: true });
    show();
    await card('design-d1');
    expect(screen.getAllByTestId(/^work-card-/)).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Show two more' }));
    expect(screen.getAllByTestId(/^work-card-/)).toHaveLength(6);
    expect(screen.queryByText(/This page holds the newest ones/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show two older ones' }));
    expect(screen.getAllByTestId(/^work-row-/)).toHaveLength(7);
    expect(screen.getByText(/This page holds the newest ones/)).toBeInTheDocument();
  });

  it('a shop with nothing yet is told what will be here, and begins', async () => {
    mockApi({ items: () => [] });
    show();
    expect(await screen.findByTestId('work-nothing')).toHaveTextContent('Nothing here yet');
    expect(screen.queryByTestId('work-new'), 'one button is enough').toBeNull();
    fireEvent.click(screen.getByTestId('work-first'));
    expect(await screen.findByText('What do you want to make?')).toBeInTheDocument();
  });

  it('says so when it could not be opened, and tries again', async () => {
    let broken = true;
    mockApi({ list: () => (broken ? json({ error: 'x' }, 500) : json({ items: [popup], pushHold: null, more: false })) });
    show();
    const notice = within(await screen.findByTestId('work-error'));
    expect(screen.queryByTestId('work-nothing'), 'not knowing is not the same as nothing').toBeNull();
    broken = false;
    fireEvent.click(notice.getByRole('button', { name: 'Try again' }));
    await row('popup-p1');
    expect(screen.queryByTestId('work-error')).toBeNull();
  });

  it('says what is on hold instead of "on", and leads to where it is changed', async () => {
    mockApi({ shopState: shop({ sending: 'stopped', stopped: { at: ago(0), by: 'you' } }) });
    show();
    await waitFor(async () => expect(await row('automatic-a1')).toHaveTextContent('On hold. You stopped all emails'));
    expect(await row('popup-p1')).toHaveTextContent('Live on your website since');
    fireEvent.click((await side('automatic-a1')).getByTestId('work-hold'));
    await waitFor(() => expect(address).toBe('/marketing?section=settings'));
  });
});

describe('going on with what waits', () => {
  it('a finished design leads to choosing who gets it, with the design chosen', async () => {
    show();
    fireEvent.click((await card('design-d1')).getByRole('button', { name: 'Choose who gets it: A calm start' }));
    await waitFor(() => expect(screen.getByTestId('campaign-template')).toHaveValue('t1'));
  });

  it('an unfinished one leads back to where it is made', async () => {
    mockApi({ items: () => [draft] });
    show();
    fireEvent.click((await card('design-d2')).getByRole('button', { name: 'Go on with it: Half an email' }));
    await screen.findByTestId('email-studio-route');
    expect(address).toBe('/marketing/email-studio?projectId=d2');
  });

  it('is deleted only after a question, and the focus does not get lost', async () => {
    let there = [draft, popup];
    mockApi({ items: () => there, change: () => { there = [popup]; return json({ deleted: true }); } });
    show();
    fireEvent.click((await card('design-d2')).getByRole('button', { name: 'Delete Half an email' }));
    fireEvent.click(within(await screen.findByTestId('work-delete')).getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(document.activeElement).toHaveAttribute('id', 'work-design-d2'));
    expect(changes()).toEqual([]);
    fireEvent.click((await card('design-d2')).getByRole('button', { name: 'Delete Half an email' }));
    fireEvent.click(await screen.findByTestId('work-delete-yes'));
    await waitFor(() => expect(screen.queryByTestId('work-card-design-d2')).toBeNull());
    expect(changes()).toEqual(['DELETE /email-studio/projects/d2']);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
  });

  it('something somebody has got cannot be deleted', async () => {
    mockApi({ items: () => [work('email', 'e5', 'Half sent', 'stuck'), work('automatic', 'a5', 'Cart', 'draft')] });
    show();
    await card('email-e5');
    expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
  });
});

it('only what nobody has got or seen can be deleted, whatever screen asks', () => {
  const can = (kind: WorkItem['kind'], states: WorkState[]) => states.filter((state) => deletionOf(work(kind, 'x', 'X', state)) !== null);
  const all: WorkState[] = ['making', 'failed', 'draft', 'stuck', 'later', 'going', 'on', 'off', 'sent', 'ended', 'stopped', 'not_sent'];
  expect({ design: can('design', ['making', 'failed', 'draft']), email: can('email', all), automatic: can('automatic', all), popup: can('popup', all), notification: can('notification', all) })
    .toEqual({ design: ['failed', 'draft'], email: [], automatic: [], popup: ['draft'], notification: ['draft'] });
});

describe('one thing beside the list', () => {
  it('a pop-up that is live: how it did, change, look, pause; and it can be turned on again', async () => {
    let it = popup;
    mockApi({ items: () => [it], change: (c) => { it = { ...popup, state: c.path.endsWith('/pause') ? 'off' : 'on' }; return json({}); } });
    show();
    const panel = await side('popup-p1');
    expect(await panel.findByTestId('work-facts')).toHaveTextContent('saw it this week1,310saw it in all9,200signed up812');
    expect(buttons(panel)).toEqual(['Change it', 'See it as a visitor', 'Pause it', 'See all the numbers', 'Close']);
    fireEvent.click(panel.getByTestId('work-pause'));
    fireEvent.click(await panel.findByTestId('work-on'));
    await panel.findByTestId('work-pause');
    expect(changes()).toEqual([`POST /website/installations/${SITE.id}/popup-campaigns/p1/pause`, `POST /website/installations/${SITE.id}/popup-campaigns/p1/activate`]);
    fireEvent.click(panel.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('work-panel')).toBeNull());
    await waitFor(() => expect(document.getElementById('work-popup-p1')).toHaveFocus());
  });

  it('a finished email shows both groups, and can be used again for the same people', async () => {
    show();
    const panel = await side('email-e1');
    const outcome = await panel.findByTestId('work-outcome');
    expect(outcome).toHaveTextContent('It helped');
    expect(outcome).toHaveTextContent('Got the email62 of 1,000 orderedLeft out on purpose25 of 1,000 ordered');
    expect(outcome).toHaveTextContent('1,000 people were left out, so you can see the difference. Orders are counted for three days.');
    fireEvent.click(panel.getByTestId('work-again'));
    await waitFor(() => expect(screen.getByTestId('campaign-template')).toBeInTheDocument());
    expect(changes()).toEqual([]);
  });

  it('turning an automatic message off asks first, and a refusal is said where it was asked', async () => {
    let refuse = true;
    let it = auto;
    mockApi({ items: () => [it], change: () => { if (refuse) return json({ error: 'not_found' }, 404); it = { ...auto, state: 'off' }; return json({ retiredVersion: 1 }); } });
    show();
    const panel = await side('automatic-a1');
    fireEvent.click(panel.getByTestId('work-stop'));
    expect(panel.getByTestId('work-question')).toHaveTextContent('Turn off “Welcome email”?');
    await waitFor(() => expect(panel.getByRole('heading', { name: 'Turn off “Welcome email”?' })).toHaveFocus());
    expect(changes()).toEqual([]);
    fireEvent.click(panel.getByTestId('work-yes'));
    expect(await panel.findByRole('alert')).toBeInTheDocument();
    refuse = false;
    fireEvent.click(panel.getByTestId('work-yes'));
    fireEvent.click(await panel.findByTestId('work-on'));
    await waitFor(() => expect(changes()).toEqual(['POST /journeys/a1/deactivate', 'POST /journeys/a1/deactivate', 'POST /journeys/a1/activate-again']));
  });

  it('the list is asked for again after a screen that was open over it', async () => {
    mockApi({ items: () => [work('automatic', 'a5', 'Cart', 'draft')] });
    show();
    fireEvent.click((await card('automatic-a5')).getByRole('button', { name: 'Check it and turn it on: Cart' }));
    await screen.findByTestId('hub-panel');
    const before = asked('/work').length;
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(asked('/work').length).toBeGreaterThan(before));
  });

  it('a finished pop-up is used again as visitors last saw it, not as its unfinished changes', async () => {
    mockApi({ items: () => [work('popup', 'p9', 'Black Friday', 'ended')], change: () => json({ id: 'p10' }) });
    show();
    fireEvent.click((await side('popup-p9')).getByTestId('work-again'));
    await waitFor(() => expect(address).toBe('/marketing?section=site-popups'));
    const made = calls.find((c) => c.method === 'POST')!;
    expect(made.path).toBe(`/website/installations/${SITE.id}/popup-campaigns`);
    expect(made.body).toMatchObject({ name: 'Black Friday', format: 'centered_modal', designDocument: { root: 'seen' } });
  });

  it('something that went away while it was open says so', async () => {
    let there = [popup];
    mockApi({ items: () => there, change: () => { there = []; return json({}); } });
    show();
    const panel = await side('popup-p1');
    fireEvent.click(panel.getByTestId('work-pause'));
    expect(await panel.findByText('This is not here any more')).toBeInTheDocument();
  });

  it('closes when somebody goes back', async () => {
    show();
    fireEvent.click(await screen.findByTestId('menu-customers'));
    fireEvent.click(screen.getByTestId('menu-campaigns'));
    await side('popup-p1');
    act(() => { void navigate(-1); });
    await waitFor(() => expect(screen.queryByTestId('work-panel')).toBeNull());
  });
});

describe('a member', () => {
  beforeEach(() => useAuthStore.setState({ isAdmin: false }));

  it('sees everything and can change nothing', async () => {
    show();
    const panel = await side('popup-p1');
    expect(screen.getByText('Two things are running.')).toBeInTheDocument();
    expect(panel.getByText('Only an admin of your shop can change this.')).toBeInTheDocument();
    expect(buttons(panel)).toEqual(['Close']);
    fireEvent.click(panel.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('work-new')).toBeNull();
    expect(screen.queryAllByTestId(/^work-card-/), 'cards are for who can go on with them').toEqual([]);
    const waits = await side('design-d1');
    expect(buttons(waits)).toEqual(['Close']);
    expect(changes()).toEqual([]);
  });
});
