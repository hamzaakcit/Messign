import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MarketingEntry } from '@/engage/MarketingEntry';
import type { CustomerListItem, CustomerTrail, PeopleCounts } from '@/engage/customersApi';
import { useLookStore } from '@/engage/shell/look';
import { setEngageLeaveGuard } from '@/engage/leaveGuard';
import { setSessionSurface } from '@/lib/productSurface';
import { useAuthStore } from '@/stores/authStore';

vi.mock('@/features/email-studio/EmailStudioRoute', () => ({ EmailStudioRoute: () => <div /> }));

/** The Customers page of the new look (LW-04): the numbers, finding somebody, one person, and adding one. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const OWN = 'list_0b8e1c5e-1111-4222-8333-444455556666';
const today = new Date().toISOString();
const person = (o: Partial<CustomerListItem> = {}): CustomerListItem => ({
  id: 'p1', externalId: OWN, name: 'Ayşe Kaya', email: 'ayse@example.com', phone: null, status: 'yes', emailConsent: 'granted', suppressed: false, erased: false,
  createdAt: today, lastEventAt: null, lastOrderAt: null, ...o,
});
const trail = (o: Partial<Omit<CustomerTrail, 'profile'>> & { profile?: Partial<CustomerTrail['profile']> } = {}): CustomerTrail => ({
  status: 'yes', orders: { count: 0, totals: [] }, identifiers: [], consents: [{ id: 'c1', channel: 'email', status: 'granted', source: 'web', recordedAt: today, evidence: { via: 'popup' } }],
  suppressions: [], enrollments: [], messages: [], events: [], completeFrom: null, ...o,
  profile: {
    id: 'p1', externalId: OWN, attributes: { first_name: 'Ayşe', last_name: 'Kaya' }, timezone: null, locale: null, createdAt: '2026-01-05T10:00:00Z', updatedAt: today, erasedAt: null,
    identifiers: { email: 'ayse@example.com', phone: null }, consents: { email: 'granted' }, ...o.profile,
  },
});

interface Call { method: string; url: URL; body: string }
let calls: Call[] = [];
const lists = () => calls.filter((c) => c.method === 'GET' && c.url.pathname.endsWith('/engage/profiles')).map((c) => c.url.searchParams);
const posts = () => calls.filter((c) => c.method === 'POST').map((c) => `${c.url.pathname.replace(/^.*\/engage/, '')} ${c.body}`);

interface Server { counts?: () => PeopleCounts | Response; list?: (q: URLSearchParams) => unknown; trail?: () => CustomerTrail | Response; post?: (path: string) => Response }
const COUNTS: PeopleCounts = { all: 1200, yes: 900, ask: 200, no: 100, none: 0 };
function mockApi({ counts = () => COUNTS, list = () => ({ profiles: [person()], nextCursor: null }), trail: one = () => trail(), post = () => json({}) }: Server = {}): void {
  calls = [];
  const answer = (v: unknown): Response => (v instanceof Response ? v : json(v));
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: String(init?.body ?? '') });
    if (method === 'POST') return post(url.pathname);
    if (url.pathname.endsWith('/engage/profiles/counts')) return answer(counts());
    if (url.pathname.endsWith('/engage/profiles')) return answer(list(url.searchParams));
    if (url.pathname.endsWith('/trail')) return answer(one());
    if (url.pathname.endsWith('/engage/imports')) return json({ imports: [] });
    return json({}, 404);
  }) as typeof fetch;
}

let address = '';
let navigate: NavigateFunction;
function Address(): null { const l = useLocation(); address = l.pathname + l.search; navigate = useNavigate(); return null; }
const show = (query = '') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/marketing', `/marketing?section=customers${query}`]} initialIndex={1}><Address /><MarketingEntry lucy={<div />} hub={<div />} /></MemoryRouter>
  </QueryClientProvider>,
);
const rows = async () => within(await screen.findByTestId('people')).getAllByRole('button');
const panel = () => screen.findByRole('dialog');
const story = async () => within(await screen.findByTestId('story')).getAllByRole('listitem').map((l) => l.textContent);

beforeEach(() => {
  vi.stubEnv('VITE_PRODUCT_SURFACE', 'engage');
  localStorage.clear();
  useLookStore.setState({ look: 'new' });
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  mockApi();
});
afterEach(() => { globalThis.fetch = original; setEngageLeaveGuard(null); setSessionSurface(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('the list', () => {
  it('says how many get emails, and each part of the bar is the filter', async () => {
    mockApi({ list: (q) => ({ profiles: [person({ name: q.get('who') })], nextCursor: null }) });
    show();
    const reach = within(await screen.findByTestId('reach'));
    expect(reach.getByText(/can get your emails/).closest('p')).toHaveTextContent('900 of 1,200 people can get your emails');
    expect(reach.getByRole('img')).toHaveAccessibleName('75% said yes, 17% have not said yes, 8% get no emails');
    expect(reach.queryByTestId('part-none'), 'only when there is somebody without an address').toBeNull();
    expect((await rows())[0]).toHaveTextContent('all');
    expect(screen.queryByTestId('people-found')).toBeNull();

    fireEvent.click(reach.getByTestId('part-ask'));
    expect(reach.getByTestId('part-ask')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(async () => expect((await rows())[0]).toHaveTextContent('ask'));
    expect(screen.getByTestId('people-found')).toHaveTextContent('200 people who have not said yes');
    fireEvent.click(screen.getByRole('button', { name: 'Show everyone' }));
    await waitFor(() => expect(screen.queryByTestId('people-found')).toBeNull());
    fireEvent.click(reach.getByTestId('part-no'));
    fireEvent.click(reach.getByTestId('part-no'));
    expect(reach.getByTestId('part-no'), 'the same button takes it back').toHaveAttribute('aria-pressed', 'false');
  });

  it('shows who somebody is, whether emails reach them and the last thing, and no ID that Messign made', async () => {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    mockApi({
      counts: () => ({ all: 5, yes: 1, ask: 1, no: 2, none: 1 }),
      list: () => ({ nextCursor: null, profiles: [
        person({ lastOrderAt: ago(3) }), person({ id: 'p2', name: null, status: 'ask', externalId: 'popup_lead_0b8e1c5e-1111-4222-8333-444455556666', createdAt: ago(1) }),
        person({ id: 'p3', name: null, email: null, externalId: 'kitap-7', status: 'none' }), person({ id: 'p4', status: 'bad' }), person({ id: 'p5', name: null, email: null, status: 'no' }),
      ] }),
    });
    show();
    expect((await rows()).map((r) => r.textContent)).toEqual([
      'AKAyşe Kayaayse@example.comSaid yes to emailsOrdered 3 days ago', 'Aayse@example.comHas not said yesSigned up yesterday', 'kitap-7No email addressAdded today',
      'AKAyşe Kayaayse@example.comAddress does not workAdded today', 'No nameGets no emailsAdded today',
    ]);
    expect(screen.getByTestId('part-none')).toHaveTextContent('1 has no email address');
  });

  it('looks for a person after typing stops, together with the part, and goes on page by page', async () => {
    mockApi({ list: (q) => (q.get('cursor') ? { profiles: [person({ id: 'p2', name: 'Ayşe Tekin' })], nextCursor: null } : { profiles: [person()], nextCursor: q.get('q') ? 'next' : null }) });
    show();
    await rows();
    fireEvent.click(screen.getByTestId('part-yes'));
    fireEvent.change(screen.getByLabelText('Look for a person'), { target: { value: ' ayşe ' } });
    await waitFor(() => expect(screen.getByTestId('people-found')).toHaveTextContent('1+ people who said yes to emails match “ayşe”'));
    expect(Object.fromEntries(lists()[lists().length - 1]!)).toEqual({ q: 'ayşe', who: 'yes', limit: '50' });
    fireEvent.click(await screen.findByRole('button', { name: 'Show more people' }));
    await waitFor(async () => expect(await rows()).toHaveLength(2));
    expect(screen.getByTestId('people-found')).toHaveTextContent('2 people who said yes to emails match “ayşe”');
    fireEvent.click(screen.getByRole('button', { name: 'Show everyone' }));
    await waitFor(async () => expect(await rows()).toHaveLength(1));
    expect(screen.getByLabelText('Look for a person')).toHaveValue('');
  });

  it('does not say that the people of the search before match the new one', async () => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((done) => { answer = done; });
    mockApi({ list: (q) => ({ profiles: q.get('q') === 'zzz' ? [] : [person(q.get('q') === 'burak' ? { id: 'p2', name: 'Burak Can' } : {})], nextCursor: null }) });
    const server = globalThis.fetch;
    globalThis.fetch = vi.fn(async (...a: Parameters<typeof fetch>) => { if (String(a[0]).includes('q=burak')) await held; return server(...a); }) as typeof fetch;
    show();
    await rows();
    const look = (value: string) => fireEvent.change(screen.getByLabelText('Look for a person'), { target: { value } });
    look('ayşe');
    await waitFor(() => expect(screen.getByTestId('people-found')).toHaveTextContent('1 person matches “ayşe”'));
    look('zzz');
    expect(await screen.findByText(/^Nobody here/)).toBeInTheDocument();
    look('burak');
    await waitFor(() => expect(screen.getByTestId('people-found')).toHaveTextContent('Looking…'));
    expect(screen.queryByText(/^Nobody here/)).toBeNull();
    act(() => answer());
    await waitFor(() => expect(screen.getByTestId('people-found')).toHaveTextContent('1 person matches “burak”'));
    expect((await rows())[0]).toHaveTextContent('Burak Can');
  });

  it('says so when nobody matches, and when the list cannot be read', async () => {
    mockApi({ list: (q) => ({ profiles: q.get('q') ? [] : [person()], nextCursor: null }) });
    const page = show();
    await rows();
    fireEvent.change(screen.getByLabelText('Look for a person'), { target: { value: 'zzz' } });
    expect(await screen.findByText(/^Nobody here\. Try a part of the name/)).toBeInTheDocument();
    expect(screen.getByTestId('people-found')).toHaveTextContent('0 people match “zzz”');
    page.unmount();
    let broken = true;
    mockApi({ counts: () => json({}, 500), list: () => (broken ? json({}, 500) : { profiles: [person()], nextCursor: null }) });
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent('I could not load your customers.');
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await rows()).toHaveLength(1);
    expect(screen.getByTestId('new-customer'), 'people can be added even when the numbers are missing').toBeInTheDocument();
  });
});

describe('one person', () => {
  it('opens from the list with an address of its own; Back and the button close it', async () => {
    show();
    fireEvent.click((await rows())[0]!);
    expect(await screen.findByRole('heading', { level: 2, name: 'Ayşe Kaya' })).toHaveFocus();
    expect(address).toBe('/marketing?section=customers&person=p1');
    act(() => navigate(-1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(address).toBe('/marketing?section=customers');
    await waitFor(async () => expect((await rows())[0], 'the keyboard goes on where it was').toHaveFocus());

    fireEvent.click((await rows())[0]!);
    fireEvent.click(within(await panel()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(address).toBe('/marketing?section=customers'));
    act(() => navigate(-1));
    await waitFor(() => expect(address, 'closing left nothing behind to go back to').toBe('/marketing'));
  });

  it('opens from a link, and says so when there is nobody', async () => {
    const page = show('&person=p1');
    expect(await screen.findByRole('heading', { name: 'Ayşe Kaya' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(address).toBe('/marketing?section=customers'));
    page.unmount();
    mockApi({ trail: () => json({ error: 'Profile not found' }, 404) });
    show('&person=p9');
    expect(await screen.findByRole('heading', { name: 'This person is not here' })).toBeInTheDocument();
  });

  it('says why they get emails, what they bought and what happened, the newest seven first', async () => {
    const at = (day: number) => `2026-02-${String(day).padStart(2, '0')}T10:00:00Z`;
    mockApi({ trail: () => trail({
      orders: { count: 9, totals: [{ currency: 'TRY', amount: 12500.5 }, { currency: 'EUR', amount: 40 }] },
      profile: { externalId: 'kitap-1', identifiers: { email: 'ayse@example.com', phone: '+905321234567' }, consents: { email: 'granted', whatsapp: 'revoked' } },
      events: Array.from({ length: 9 }, (_, i) => ({ id: `e${i}`, name: 'order_completed', occurredAt: at(20 - i), receivedAt: at(20 - i), properties: { total: 100 + i, currency: 'TRY' } })),
    }) });
    show('&person=p1');
    const box = within(await panel());
    expect(await box.findByTestId('person-status')).toHaveTextContent('Said yes to emailsThey said yes today, in a form on your website.');
    expect(box.getByText('Customer number kitap-1')).toBeInTheDocument();
    expect(box.getByText('+905321234567')).toBeInTheDocument();
    expect(box.getByText('WhatsApp: they said no.')).toBeInTheDocument();
    expect(box.getByText('12,500.50 TL')).toBeInTheDocument();
    expect(box.getByText('40 EUR')).toBeInTheDocument();
    const first = await story();
    expect(first).toHaveLength(7);
    expect(first[0]).toContain('Said yes to emailsIn a form on your websiteToday');
    expect(first[1]).toContain('Ordered for 100 TL');
    fireEvent.click(box.getByRole('button', { name: 'Show 4 more' }));
    const everything = await story();
    expect(everything).toHaveLength(11);
    expect(everything[9]).toContain('Ordered for 108 TLTheir first order');
    expect(everything[10]).toContain('Added to your customers');
  });

  it('an admin stops emails to one person after reading what that means', async () => {
    let stopped = false;
    mockApi({
      trail: () => (stopped ? trail({ status: 'no', consents: [{ id: 'c2', channel: 'email', status: 'revoked', source: 'import', recordedAt: today, evidence: { method: 'stopped_in_app' } }] }) : trail()),
      post: () => { stopped = true; return json({ stopped: true }); },
    });
    show('&person=p1');
    fireEvent.click(await screen.findByTestId('person-stop'));
    expect(screen.getByRole('heading', { name: 'Stop emailing Ayşe Kaya?' })).toHaveFocus();
    expect(screen.getByTestId('person-stop-check')).toHaveTextContent('This cannot be undone.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep emailing them' }));
    expect(posts()).toEqual([]);
    fireEvent.click(await screen.findByTestId('person-stop'));
    const before = calls.length;
    fireEvent.click(screen.getByTestId('person-stop-yes'));
    expect(await screen.findByTestId('person-status')).toHaveTextContent('Gets no emailsYou stopped it today. They get no emails from you any more.');
    expect(posts()).toEqual(['/profiles/p1/stop-emails {}']);
    expect(screen.queryByTestId('person-stop')).toBeNull();
    expect((await story())[0]).toContain('You stopped emails to them');
    await waitFor(() => expect(calls.slice(before).filter((c) => /\/(counts|profiles)$/.test(c.url.pathname)), 'the numbers and the list follow').toHaveLength(2));
  });

  it('says what went wrong when stopping did not work', async () => {
    mockApi({ post: () => json({ error: 'boom' }, 500) });
    show('&person=p1');
    fireEvent.click(await screen.findByTestId('person-stop'));
    fireEvent.click(screen.getByTestId('person-stop-yes'));
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not work. Nothing was changed. Try again.');
  });

  it('data is given and deleted for somebody without a customer number by typing their address', async () => {
    let deleted = false;
    mockApi({
      trail: () => (deleted ? trail({ status: 'none', profile: { erasedAt: today, attributes: {}, identifiers: { email: null, phone: null } } }) : trail()),
      post: () => { deleted = true; return json({ erasedAt: today }); },
    });
    show('&person=p1');
    fireEvent.click(await screen.findByText('They asked about their data'));
    fireEvent.click(screen.getByTestId('person-delete'));
    expect(screen.getByRole('heading', { name: 'Delete everything about Ayşe Kaya?' })).toHaveFocus();
    const go = screen.getByTestId('person-delete-yes');
    expect(go).toBeDisabled();
    fireEvent.change(screen.getByTestId('person-delete-word'), { target: { value: 'ayse@example' } });
    expect(go).toBeDisabled();
    fireEvent.change(screen.getByTestId('person-delete-word'), { target: { value: ' Ayse@example.com ' } });
    fireEvent.click(go);
    expect(await screen.findByTestId('person-deleted')).toHaveTextContent('Everything about this person was deleted today.');
    expect(posts()).toEqual([`/profiles/p1/erase ${JSON.stringify({ confirm: OWN })}`]);
  });

  it('somebody who is not an admin sees the person, and nothing to change', async () => {
    useAuthStore.setState({ isAdmin: false });
    show('&person=p1');
    expect(await screen.findByText(/Only an admin of your shop can stop emails/)).toBeInTheDocument();
    for (const id of ['person-stop', 'person-delete', 'person-download', 'new-customer']) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByText('They asked about their data')).toBeNull();
  });
});

describe('adding one person', () => {
  const open = async () => { fireEvent.click(await screen.findByTestId('new-customer')); fireEvent.click(await screen.findByTestId('add-one')); return screen.findByTestId('add-one-person'); };
  const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });

  it('needs an address, and the place of a yes, and then opens the person', async () => {
    mockApi({ post: () => json({ id: 'p1', externalId: OWN }, 201) });
    show();
    await open();
    expect(screen.queryByTestId('one-problem')).toBeNull();
    fireEvent.click(screen.getByTestId('one-add'));
    expect(screen.getByTestId('one-problem')).toHaveTextContent('Enter their email address.');
    type('one-email', 'ayse@');
    expect(screen.getByTestId('one-problem')).toHaveTextContent('This does not look like an email address.');
    type('one-email', 'ayse@example.com');
    fireEvent.click(screen.getByTestId('one-yes'));
    expect(screen.getByTestId('one-problem')).toHaveTextContent('Say where they said yes.');
    type('one-name', '  Ayşe Nur  Kaya ');
    type('one-where', 'paper form');
    expect(posts()).toEqual([]);
    fireEvent.click(screen.getByTestId('one-add'));
    expect(await screen.findByRole('heading', { name: 'Ayşe Kaya' })).toBeInTheDocument();
    expect(JSON.parse(posts()[0]!.replace(/^\S+ /, ''))).toEqual({
      external_id: null, first_name: 'Ayşe Nur', last_name: 'Kaya', email: 'ayse@example.com', phone: null, email_consent: true, whatsapp_consent: false, consent_note: 'paper form',
    });
    expect(address).toBe('/marketing?section=customers&person=p1');
  });

  it('takes a phone number, a WhatsApp yes and a customer number too, and shows what the server refused', async () => {
    mockApi({ post: () => json({ error: 'A customer with this customer ID already exists' }, 409) });
    show();
    await open();
    fireEvent.click(screen.getByTestId('one-whatsapp'));
    type('one-number', 'kitap-7');
    type('one-where', 'on the phone');
    fireEvent.click(screen.getByTestId('one-add'));
    expect(screen.getByTestId('one-problem')).toHaveTextContent('They said yes to WhatsApp, so enter their phone number.');
    type('one-phone', '0532 111 22 33');
    fireEvent.click(screen.getByTestId('one-add'));
    expect(await screen.findByText('A customer with this customer ID already exists')).toBeInTheDocument();
    expect(JSON.parse(posts()[0]!.replace(/^\S+ /, ''))).toMatchObject({ external_id: 'kitap-7', first_name: null, email: null, phone: '0532 111 22 33', email_consent: false, whatsapp_consent: true });
  });
});
