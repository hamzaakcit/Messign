import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { SettingsPage } from '@/engage/shell/SettingsPage';
import type { ShopPeople, ShopPerson, ShopRecord, ShopRecords } from '@/engage/settingsApi';
import { useAuthStore } from '@/stores/authStore';
import { shop } from './helpers/shopState';

/** Who works in the shop, who hears when something breaks, and what changed (LW-09). */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const person = (id: string, over: Partial<ShopPerson> = {}): ShopPerson => ({ id, name: 'Elif Demir', email: 'elif@shop.example', role: 'admin', canSignIn: true, alerts: true, you: false, ...over });
const record = (seq: number, over: Partial<ShopRecord> = {}): ShopRecord => ({ seq, at: new Date().toISOString(), action: 'sending.turned_on', details: {}, who: { kind: 'you', name: null }, about: null, ...over });
let team: ShopPeople;
let pages: Record<string, ShopRecords | number>;
let asked: string[];
let puts: Array<{ url: string; body: unknown }>;
let putStatus: number;

const show = (isAdmin = true) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><SettingsPage isAdmin={isAdmin} go={vi.fn()} /></MemoryRouter></QueryClientProvider>);
const openList = async () => { fireEvent.click(await screen.findByTestId('records-open')); return screen.findByTestId('records-panel'); };
const row = (id: string) => screen.findByTestId(`rule-person-${id}`);

beforeEach(() => {
  asked = []; puts = []; putStatus = 200;
  team = { canWrite: true, people: [person('u1', { you: true }), person('u2', { name: 'Mert Kaya', email: 'mert@shop.example', role: 'member', alerts: false })] };
  pages = { 'kind=changes': { records: [record(2), record(1, { action: 'tenant.created', who: { kind: 'messign', name: null } })], more: false, first: { intact: true, agreement: '2026-11-03T10:00:00.000Z' } }, 'kind=signins': { records: [record(3, { action: 'auth.signed_in' })], more: false, first: { intact: true, agreement: null } } };
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@shop.example' } as never });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const [url, query = ''] = String(input).replace(/^.*\/engage/, '').split('?') as [string, string?];
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { on: boolean };
      puts.push({ url, body });
      if (putStatus !== 200) return json({ error: 'x' }, putStatus);
      const id = url.split('/')[3];
      team = { ...team, people: team.people.map((p) => (p.id === id ? { ...p, alerts: body.on } : p)) };
      return json(team);
    }
    if (url === '/settings/state') return json(shop());
    if (url === '/settings/attention') return json({ items: [] });
    if (url === '/settings/people') return json(team);
    if (url === '/settings/records') { asked.push(query); const p = pages[query]; return typeof p === 'number' ? json({ error: 'x' }, p) : json(p ?? { error: 'x' }, p ? 200 : 404); }
    return json({}, 404);
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = original; vi.restoreAllMocks(); });

describe('the people', () => {
  it('everybody is there with what they may do and whether they hear when something breaks', async () => {
    show();
    expect(await row('u1')).toHaveTextContent('Elif Demir (you)Admin. Can send, and change everything. Gets an email when something breaks');
    expect(await row('u2')).toHaveTextContent('Mert KayaMember. Prepares things, an admin sends them');
    expect(screen.queryByTestId('nobody-hears')).toBeNull();
    expect(screen.queryByTestId('no-mail-yet')).toBeNull();
    expect(await screen.findByText('I check this all day. If something breaks, I tell you here and by email.')).toBeInTheDocument();
  });
  it('an admin turns the emails on for somebody, and is back at the row', async () => {
    show();
    fireEvent.click(await screen.findByTestId('rule-person-u2-open'));
    expect(screen.getByText('Write to them when something breaks')).toBeInTheDocument();
    expect(screen.getByText(/The email goes to mert@shop\.example/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('alerts-on'));
    const before = asked.length;
    fireEvent.click(screen.getByTestId('rule-save'));
    await waitFor(() => expect(document.querySelector('form')).toBeNull());
    expect(puts).toEqual([{ url: '/settings/people/u2/alerts', body: { on: true } }]);
    expect(await row('u2')).toHaveTextContent('Gets an email when something breaks');
    expect(screen.getByTestId('rule-person-u2-open')).toHaveFocus();
    expect(screen.getByText('Mert Kaya gets an email when something breaks.')).toBeInTheDocument();
    await waitFor(() => expect(asked.length).toBeGreaterThan(before)); // it is a new entry in the list
  });
  it('says so when nobody hears any more, and no longer promises an email', async () => {
    show();
    fireEvent.click(await screen.findByTestId('rule-person-u1-open'));
    fireEvent.click(screen.getByTestId('alerts-on'));
    fireEvent.click(screen.getByTestId('rule-save'));
    expect(await screen.findByTestId('nobody-hears')).toHaveTextContent('Nobody gets a message when something breaks. Choose at least one person.');
    expect(screen.getByText('I check this all day. If something breaks, I tell you here.')).toBeInTheDocument();
  });
  it('a change that did not work says so and stays open', async () => {
    putStatus = 500;
    show();
    fireEvent.click(await screen.findByTestId('rule-person-u2-open'));
    fireEvent.click(screen.getByTestId('alerts-on'));
    fireEvent.click(screen.getByTestId('rule-save'));
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not work, so nothing has changed. Try again.');
    expect(screen.getByTestId('alerts-on')).toBeChecked();
  });
  it('a member sees everybody and opens only their own row', async () => {
    team = { ...team, people: team.people.map((p) => ({ ...p, you: p.id === 'u2' })) };
    show(false);
    expect(await screen.findByTestId('rule-person-u2-open')).toBeInTheDocument();
    expect(screen.queryByTestId('rule-person-u1-open')).toBeNull();
    fireEvent.click(screen.getByTestId('rule-person-u2-open'));
    expect(screen.getByText('Write to me when something breaks')).toBeInTheDocument();
    expect(screen.queryByText(/write to your Messign contact/)).toBeNull();
    expect(screen.queryByTestId('records-open')).toBeNull();
    expect(asked).toEqual([]);
  });
  it('who cannot sign in gets nothing and cannot be chosen; who has no name is their address', async () => {
    team = { ...team, people: [person('u1', { you: true, alerts: false }), person('u3', { name: null, email: 'old@shop.example', canSignIn: false })] };
    show();
    expect(await row('u3')).toHaveTextContent('old@shop.exampleAdmin. Can send, and change everything. Cannot sign in');
    expect(screen.queryByTestId('rule-person-u3-open')).toBeNull();
    expect(screen.getByTestId('nobody-hears')).toBeInTheDocument();
  });
  it('promises no email while none can leave', async () => {
    team = { ...team, canWrite: false };
    show();
    expect(await screen.findByTestId('no-mail-yet')).toHaveTextContent('These emails are not switched on yet. Until then I tell you here, in Settings.');
    expect(screen.getByText('I check this all day. If something breaks, I tell you here.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('rule-limit-open'));
    expect(screen.queryByText(/When four fifths are used, I write/)).toBeNull();
  });
  it('the limit says who hears when most of it is used', async () => {
    show();
    await row('u1');
    fireEvent.click(screen.getByTestId('rule-limit-open'));
    expect(screen.getByText(/When four fifths are used, I write to you\./)).toBeInTheDocument();
  });
});

describe('what changed', () => {
  it('the row has the last one, and the agreement its day', async () => {
    show();
    await waitFor(() => expect(screen.getByTestId('records-last')).toHaveTextContent('Last: Emails may go out. You, today'));
    expect(screen.getByTestId('agreement')).toHaveTextContent('Noted here on 3 November 2026');
  });
  it('the list says what, who and when, and keeps signing in apart', async () => {
    show();
    const panel = await openList();
    expect(within(panel).getByRole('heading', { level: 3 })).toHaveTextContent('Today');
    expect(within(panel).getAllByRole('listitem').map((l) => l.querySelector('div')!.textContent)).toEqual(['Emails may go outYou', 'Your shop was set up hereMessign']);
    fireEvent.click(screen.getByTestId('records-signins'));
    await waitFor(() => expect(within(panel).getAllByRole('listitem').map((l) => l.querySelector('div')!.textContent)).toEqual(['Signed inYou']));
    expect(screen.getByTestId('records-signins')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.getByTestId('records-open')).toHaveFocus());
  });
  it('shows older ones after the ones that are there', async () => {
    pages['kind=changes'] = { ...(pages['kind=changes'] as ShopRecords), more: true };
    pages['kind=changes&beforeSeq=1'] = { records: [record(0, { action: 'sending.turned_off' })], more: false };
    show();
    const panel = await openList();
    fireEvent.click(await screen.findByTestId('records-older'));
    await waitFor(() => expect(within(panel).getAllByRole('listitem')).toHaveLength(3));
    expect(screen.queryByTestId('records-older')).toBeNull();
  });
  it('says so when the list is not whole any more', async () => {
    pages['kind=changes'] = { ...(pages['kind=changes'] as ShopRecords), first: { intact: false, agreement: null } };
    show();
    await waitFor(() => expect(screen.getByTestId('records-last')).toHaveTextContent('This list is not whole any more. Tell your Messign contact'));
    expect(screen.getByTestId('agreement')).toHaveTextContent('Not signed yet. Your Messign contact sends it to you');
    await openList();
    expect(screen.getByTestId('records-broken')).toHaveTextContent('An entry was changed or taken out after it was written. Tell your Messign contact today.');
  });
  it('a list that cannot be read says so, and asks again', async () => {
    const good = pages['kind=signins']!;
    pages['kind=signins'] = 500;
    show();
    await openList();
    fireEvent.click(screen.getByTestId('records-signins'));
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent('I could not look just now. Nothing is lost.');
    pages['kind=signins'] = good;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Signed in')).toBeInTheDocument();
  });
});
