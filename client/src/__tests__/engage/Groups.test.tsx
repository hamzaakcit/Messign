import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MarketingEntry } from '@/engage/MarketingEntry';
import type { Group, Groups } from '@/engage/groups/groupsApi';
import { useLookStore } from '@/engage/shell/look';
import { setEngageLeaveGuard } from '@/engage/leaveGuard';
import { setSessionSurface } from '@/lib/productSurface';
import { useAuthStore } from '@/stores/authStore';

vi.mock('@/features/email-studio/EmailStudioRoute', () => ({ EmailStudioRoute: () => <div /> }));

/** The groups of the Customers page (LW-05): the cards, making one in a sentence, changing, deleting, writing, and the people in one. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const group = (o: Partial<Group> = {}): Group => ({
  ref: 'ready-everyone', name: 'Everyone', ready: true, count: 1200, emailable: 900, faces: [{ id: 'p1', name: 'Ayşe Kaya' }], usedBy: [],
  definition: { where: { field: 'orders.count', op: 'gte', value: 1 } }, ...o,
});
const twice = { all: [{ value: 2, op: 'gte', field: 'orders.count' }, { value: 0, op: 'eq', field: 'orders.count_90d' }] };
const own = (o: Partial<Group> = {}): Group => group({ ref: 'g1', name: 'Regulars', ready: false, count: 94, emailable: 56, definition: { where: twice }, ...o });
const quiet = group({ ref: 'ready-quiet', name: 'Have not bought for six months', count: 200, emailable: 120 });
const all = (groups: Group[] = [group(), quiet, own()], o: Partial<Groups> = {}): Groups => ({ groups, hasOrders: true, currency: 'TRY', ...o });

interface Call { method: string; path: string; body: unknown }
let calls: Call[] = [];
const changes = () => calls.filter((c) => !['GET'].includes(c.method) && !c.path.endsWith('/size')).map((c) => [c.method, c.path, c.body]);
const sizes = () => calls.filter((c) => c.path.endsWith('/size')).map((c) => (c.body as { definition: { where: unknown } }).definition.where);

interface Server { groups?: () => Groups | Response; size?: () => unknown; change?: (method: string, path: string) => Response; segments?: () => unknown[]; people?: (group: string | null) => unknown; counts?: (group: string | null) => unknown }
function mockApi({ groups = () => all(), size = () => ({ count: 94, emailable: 56, faces: [] }), change, segments = () => [{ id: 'g1', key: 'regulars', name: 'Regulars', latestVersion: 1 }, { id: 'g9', key: 'n', name: 'New one', latestVersion: 1 }, { id: 'stored-1', key: 'ready-quiet', name: quiet.name, latestVersion: 1 }], people = () => ({ profiles: [], nextCursor: null }), counts = () => ({ all: 1200, yes: 900, ask: 200, no: 100, none: 0 }) }: Server = {}): void {
  calls = [];
  const answer = (v: unknown): Response => (v instanceof Response ? v : json(v));
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const path = url.pathname.replace(/^.*\/engage/, '');
    const method = init?.method ?? 'GET';
    calls.push({ method, path: path + url.search, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (path === '/segments/groups') return answer(groups());
    if (path === '/segments/size') return answer(size());
    if (path === '/profiles/counts') return answer(counts(url.searchParams.get('group')));
    if (path === '/profiles') return answer(people(url.searchParams.get('group')));
    if (method !== 'GET' && path.startsWith('/segments')) {
      if (change) return change(method, path);
      return json(method === 'DELETE' ? { removed: true } : { segment: { id: path.startsWith('/ready/') || path.includes('/ready/') ? 'stored-1' : 'g9', name: (JSON.parse(String(init?.body ?? '{}')) as { name?: string }).name ?? 'x' } });
    }
    if (path === '/segments') return json({ segments: segments() });
    if (path === '/templates') return json({ templates: [] });
    if (path === '/campaigns') return json({ campaigns: [] });
    if (path === '/imports') return json({ imports: [] });
    return json({}, 404);
  }) as typeof fetch;
}

let address = '';
let navigate: NavigateFunction;
function Address(): null { const l = useLocation(); address = l.pathname + l.search; navigate = useNavigate(); return null; }
const show = (query = 'section=segments') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[`/marketing?${query}`]}><Address /><MarketingEntry lucy={<div />} hub={<div />} /></MemoryRouter>
  </QueryClientProvider>,
);
const card = async (ref: string) => within(await screen.findByTestId(`group-${ref}`));
const dialog = async () => within(await screen.findByRole('dialog'));
const pick = (id: string, value: string) => fireEvent.change(screen.getByTestId(`group-${id}`), { target: { value } });

beforeEach(() => {
  vi.stubEnv('VITE_PRODUCT_SURFACE', 'engage');
  localStorage.clear();
  useLookStore.setState({ look: 'new' });
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  mockApi();
});
afterEach(() => { globalThis.fetch = original; setEngageLeaveGuard(null); setSessionSurface(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('the cards', () => {
  it('say how many people a group reaches, and lead to them', async () => {
    mockApi({ groups: () => all([group(), quiet, own({ usedBy: ['Come back', 'Second'] }), own({ ref: 'g2', name: 'Empty', count: 0, emailable: 0, faces: [] })]) });
    show();
    const regulars = await card('g1');
    expect(regulars.getByRole('link')).toHaveTextContent('56 of 94 get your emails');
    expect(regulars.getByRole('link')).toHaveAttribute('href', '/marketing?section=customers&group=g1');
    expect(regulars.getByText('“Come back” goes to them, and 1 more')).toBeInTheDocument();
    const empty = await card('g2');
    expect(empty.getByRole('link')).toHaveTextContent('0 Nobody right now');
    expect(empty.getByTestId('group-write-g2')).toBeDisabled();
    const ready = await card('ready-quiet');
    expect(ready.queryByTestId('group-edit-ready-quiet'), 'a group that every shop has cannot be changed').toBeNull();
    expect(ready.queryByTestId('group-delete-ready-quiet')).toBeNull();
  });

  it('writing to a group opens a new email with the group already chosen', async () => {
    show();
    fireEvent.click((await card('g1')).getByTestId('group-write-g1'));
    await waitFor(() => expect(screen.getByTestId('campaign-segment')).toHaveValue('g1'));
    expect(changes()).toEqual([]);
    expect(address).toBe('/marketing?section=campaigns');
  });

  it('a group that every shop has is stored the first time somebody writes to it', async () => {
    show();
    fireEvent.click((await card('ready-quiet')).getByTestId('group-write-ready-quiet'));
    await waitFor(() => expect(screen.getByTestId('campaign-segment')).toHaveValue('stored-1'));
    expect(changes()).toEqual([['POST', '/segments/ready/ready-quiet', {}]]);
  });

  it('knows that group in the new email, also when the email screen was open before', async () => {
    let stored = false;
    mockApi({ change: () => { stored = true; return json({ segment: { id: 'stored-1', name: quiet.name } }); }, segments: () => (stored ? [{ id: 'stored-1', key: 'ready-quiet', name: quiet.name, latestVersion: 1 }] : [{ id: 'g1', key: 'regulars', name: 'Regulars', latestVersion: 1 }]) });
    show();
    fireEvent.click((await card('g1')).getByTestId('group-write-g1'));
    await waitFor(() => expect(screen.getByTestId('campaign-segment')).toHaveValue('g1'));
    act(() => navigate(-1));
    fireEvent.click((await card('ready-quiet')).getByTestId('group-write-ready-quiet'));
    await waitFor(() => expect(screen.getByTestId('campaign-segment')).toHaveValue('stored-1'));
  });

  it('a member looks and changes nothing', async () => {
    useAuthStore.setState({ isAdmin: false });
    show();
    expect((await card('g1')).queryAllByRole('button')).toEqual([]);
    expect(screen.queryByTestId('make-group')).toBeNull();
  });

  it('without orders there is one group and a word about the others; without people, a way to add them', async () => {
    mockApi({ groups: () => all([group()], { hasOrders: false, currency: null }) });
    const page = show();
    expect(await screen.findByTestId('groups-no-orders')).toHaveTextContent('I do not know any orders yet.');
    expect(screen.queryByTestId('make-group')).toBeNull();
    page.unmount();
    mockApi({ groups: () => all([group({ count: 0, emailable: 0 })], { hasOrders: false }) });
    show();
    fireEvent.click(within(await screen.findByTestId('groups-nobody')).getByRole('button', { name: 'Add your customers' }));
    expect(address).toBe('/marketing?section=customers-add');
  });

  it('says so when they cannot be read, and reads them again', async () => {
    let broken = true;
    mockApi({ groups: () => (broken ? json({}, 500) : all()) });
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent('I could not load your groups.');
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('group-g1')).toBeInTheDocument();
  });
});

describe('making a group', () => {
  const open = async () => { fireEvent.click(await screen.findByTestId('make-group')); return dialog(); };

  it('is one sentence that counts while it is written, and names itself until somebody does', async () => {
    show();
    const d = await open();
    expect(d.getByTestId('group-name')).toHaveValue('Bought twice or more but not in the last 3 months');
    await waitFor(() => expect(d.getByTestId('group-count')).toHaveTextContent('56 of 94 people get your emails'));
    pick('times', '1');
    pick('when', '180');
    pick('spent', '2500');
    expect(d.getByTestId('group-name')).toHaveValue('Bought something in the last 6 months, spent more than 2,500 TL');
    await waitFor(() => expect(sizes()[sizes().length - 1]).toEqual({ all: [{ field: 'orders.count_180d', op: 'gte', value: 1 }, { field: 'orders.total_spent', op: 'gt', value: 2500 }] }));
    pick('times', '0');
    expect(d.queryByTestId('group-when'), 'who never bought has no time and no amount').toBeNull();
    expect(d.queryByTestId('group-spent')).toBeNull();
    pick('times', '2');
    fireEvent.change(d.getByTestId('group-name'), { target: { value: 'My people' } });
    pick('when', 'any');
    expect(d.getByTestId('group-name')).toHaveValue('My people');
    fireEvent.click(d.getByTestId('group-save'));
    expect(await screen.findByTestId('group-done')).toHaveTextContent('“My people” is saved.');
    expect(changes()).toEqual([['POST', '/segments', { name: 'My people', definition: { where: { all: [{ field: 'orders.count', op: 'gte', value: 2 }, { field: 'orders.total_spent', op: 'gt', value: 2500 }] } } }]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('make-group')).toHaveFocus());
  });

  it('can go straight on to the email', async () => {
    show();
    const d = await open();
    await waitFor(() => expect(d.getByTestId('group-count')).toHaveTextContent('56'));
    fireEvent.click(d.getByTestId('group-save-write'));
    await waitFor(() => expect(screen.getByTestId('campaign-segment')).toHaveValue('g9'));
  });

  it('nobody to write to: it can be saved, not written to', async () => {
    mockApi({ size: () => ({ count: 0, emailable: 0, faces: [] }) });
    show();
    const d = await open();
    await waitFor(() => expect(d.getByTestId('group-count')).toHaveTextContent('Nobody fits right now'));
    expect(d.getByTestId('group-save-write')).toBeDisabled();
    expect(d.getByTestId('group-save')).toBeEnabled();
  });

  it('needs a name that no other group has, and says what went wrong without closing', async () => {
    mockApi({ change: () => json({ error: 'boom' }, 500) });
    show();
    const d = await open();
    const name = (value: string) => fireEvent.change(d.getByTestId('group-name'), { target: { value } });
    name('  ');
    fireEvent.click(d.getByTestId('group-save'));
    expect(d.getByRole('alert')).toHaveTextContent('Give the group a name.');
    name('regulars');
    expect(d.getByRole('alert')).toHaveTextContent('You already have a group with this name.');
    expect(changes()).toEqual([]);
    name('Another');
    expect(d.queryByRole('alert')).toBeNull();
    fireEvent.click(d.getByTestId('group-save'));
    expect(await d.findByRole('alert')).toHaveTextContent('Nothing was changed. Try again.');
  });
});

describe('changing and deleting a group', () => {
  it('opens with its own sentence and saves the change', async () => {
    mockApi({ groups: () => all([group(), own({ usedBy: ['Come back'] })]) });
    show();
    fireEvent.click((await card('g1')).getByTestId('group-edit-g1'));
    const d = await dialog();
    expect([d.getByTestId('group-times'), d.getByTestId('group-when'), d.getByTestId('group-spent')].map((s) => (s as HTMLSelectElement).value)).toEqual(['2', '-90', '0']);
    expect(d.getByTestId('group-name')).toHaveValue('Regulars');
    expect(d.getByText(/“Come back” keeps going to the people it was approved for/)).toBeInTheDocument();
    pick('when', '-180');
    fireEvent.click(d.getByTestId('group-save'));
    await screen.findByTestId('group-done');
    expect(changes()).toEqual([['PUT', '/segments/g1', { name: 'Regulars', definition: { where: { all: [{ field: 'orders.count', op: 'gte', value: 2 }, { field: 'orders.count_180d', op: 'eq', value: 0 }] } } }]]);
    await waitFor(() => expect(screen.getByTestId('group-edit-g1')).toHaveFocus());
  });

  it('a rule that says more than a sentence stays as it is; only the name changes', async () => {
    const where = { field: 'attributes.city', op: 'eq', value: 'İzmir' };
    mockApi({ groups: () => all([group(), own({ name: 'İzmir', definition: { where } })]) });
    show();
    fireEvent.click((await card('g1')).getByTestId('group-edit-g1'));
    const d = await dialog();
    expect(d.queryByTestId('group-times')).toBeNull();
    expect(d.getByText(/more detailed than a sentence/)).toBeInTheDocument();
    fireEvent.change(d.getByTestId('group-name'), { target: { value: 'People in İzmir' } });
    fireEvent.click(d.getByTestId('group-save'));
    await screen.findByTestId('group-done');
    expect(changes()).toEqual([['PUT', '/segments/g1', { name: 'People in İzmir', definition: { where } }]]);
  });

  it('asks before it deletes, and says why when it may not', async () => {
    let refused = true;
    mockApi({ change: () => (refused ? json({ error: '“Come back” goes to this group. Turn that off first.' }, 409) : json({ removed: true })) });
    show();
    fireEvent.click((await card('g1')).getByTestId('group-delete-g1'));
    const d = await dialog();
    expect(d.getByRole('heading')).toHaveTextContent('Delete “Regulars”?');
    expect(changes()).toEqual([]);
    fireEvent.click(d.getByTestId('group-delete-yes'));
    expect(await d.findByRole('alert')).toHaveTextContent('“Come back” goes to this group. Turn that off first.');
    fireEvent.click(d.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.getByTestId('group-delete-g1')).toHaveFocus());
    refused = false;
    fireEvent.click(screen.getByTestId('group-delete-g1'));
    const again = await dialog();
    expect(again.queryByRole('alert'), 'the old answer is gone').toBeNull();
    fireEvent.click(again.getByTestId('group-delete-yes'));
    expect(await screen.findByTestId('group-done')).toHaveTextContent('“Regulars” is deleted. The people are still in your list.');
    expect(changes().map(([m, p]) => `${m} ${p}`)).toEqual(['DELETE /segments/g1', 'DELETE /segments/g1']);
  });
});

describe('the people in a group', () => {
  const person = { id: 'p1', externalId: 'c-1', name: 'Ayşe Kaya', email: 'ayse@example.com', phone: null, status: 'yes', emailConsent: 'granted', suppressed: false, erased: false, createdAt: new Date().toISOString(), lastEventAt: null, lastOrderAt: null };
  const server: Server = { counts: (g) => (g ? { all: 94, yes: 56, ask: 30, no: 8, none: 0 } : { all: 1200, yes: 900, ask: 200, no: 100, none: 0 }), people: () => ({ profiles: [person], nextCursor: null }) };
  const lists = () => calls.filter((c) => c.path.startsWith('/profiles?')).map((c) => c.path);

  it('are the list with the numbers of the group; its parts filter inside it, and everyone is one press away', async () => {
    mockApi(server);
    show();
    fireEvent.click((await card('g1')).getByRole('link'));
    const reach = await screen.findByTestId('reach');
    await waitFor(() => expect(reach.querySelector('p')).toHaveTextContent('56 of 94 people in “Regulars” can get your emails'));
    expect(await screen.findByTestId('people-found')).toHaveTextContent('94 people in “Regulars”');
    fireEvent.click(screen.getByTestId('part-ask'));
    await waitFor(() => expect(screen.getByTestId('people-found')).toHaveTextContent('30 people in “Regulars” who have not said yes'));
    expect(lists()[lists().length - 1]).toBe('/profiles?who=ask&group=g1&limit=50');
    // One person, and back to the same group.
    fireEvent.click(within(screen.getByTestId('people')).getByRole('button'));
    expect(address).toBe('/marketing?section=customers&group=g1&person=p1');
    act(() => navigate(-1));
    expect(address).toBe('/marketing?section=customers&group=g1');
    fireEvent.click(await screen.findByRole('button', { name: 'Show everyone' }));
    expect(address).toBe('/marketing?section=customers');
    await waitFor(() => expect(screen.getByTestId('reach').querySelector('p')).toHaveTextContent('900 of 1,200 people can get your emails'));
    await waitFor(() => expect(lists()[lists().length - 1]).toBe('/profiles?who=all&limit=50'));
  });

  it('a deleted group and an empty one say so', async () => {
    mockApi({ ...server, counts: (g) => (g ? json({ error: 'Group not found' }, 404) : { all: 5, yes: 5, ask: 0, no: 0, none: 0 }) });
    const page = show('section=customers&group=old');
    expect(await screen.findByText('This group is not there any more.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show everyone' }));
    expect(await screen.findByTestId('people')).toBeInTheDocument();
    page.unmount();
    mockApi({ ...server, counts: (g) => ({ all: g ? 0 : 5, yes: 0, ask: 5, no: 0, none: 0 }) });
    show('section=customers&group=g1');
    expect(await screen.findByText('Nobody is in “Regulars” right now.')).toBeInTheDocument();
  });
});
