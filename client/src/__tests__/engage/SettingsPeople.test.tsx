import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { SettingsPage } from '@/engage/shell/SettingsPage';
import type { Invited, OpenInvitation, ShopPeople, ShopPerson, ShopRecord, ShopRecords } from '@/engage/settingsApi';
import { useAuthStore } from '@/stores/authStore';
import { shop } from './helpers/shopState';

/** Who works in the shop, who hears when something breaks, and what changed (LW-09); adding, changing and removing people (LW-10). */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const person = (id: string, over: Partial<ShopPerson> = {}): ShopPerson => ({ id, name: 'Elif Demir', email: 'elif@shop.example', role: 'admin', canSignIn: true, alerts: true, you: false, ...over });
const record = (seq: number, over: Partial<ShopRecord> = {}): ShopRecord => ({ seq, at: new Date().toISOString(), action: 'sending.turned_on', details: {}, who: { kind: 'you', name: null }, about: null, ...over });
let team: ShopPeople;
let pages: Record<string, ShopRecords | number>;
let asked: string[];
let puts: Array<{ url: string; body: unknown }>;
let putStatus: number;
let changes: Array<{ call: string; body: unknown }>;
/** What the server answers to a change of the team: the new team, or a refusal. */
let answer: (call: string, body: any) => ShopPeople | Invited | { refuse: number; code?: string };
const invitation = (id: string, over: Partial<OpenInvitation> = {}): OpenInvitation => ({ id, email: 'selin@shop.example', role: 'member', invitedAt: new Date(Date.now() - 86_400_000).toISOString(), expiresAt: new Date(Date.now() + 6 * 86_400_000).toISOString(), over: false, ...over });
const SECRET = 'S'.repeat(43);

const show = (isAdmin = true) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><SettingsPage isAdmin={isAdmin} go={vi.fn()} /></MemoryRouter></QueryClientProvider>);
const openList = async () => { fireEvent.click(await screen.findByTestId('records-open')); return screen.findByTestId('records-panel'); };
const row = (id: string) => screen.findByTestId(`rule-person-${id}`);

beforeEach(() => {
  asked = []; puts = []; putStatus = 200; changes = []; answer = () => ({ refuse: 500 });
  team = { canWrite: true, people: [person('u1', { you: true }), person('u2', { name: 'Mert Kaya', email: 'mert@shop.example', role: 'member', alerts: false })] };
  pages = { 'kind=changes': { records: [record(2), record(1, { action: 'tenant.created', who: { kind: 'messign', name: null } })], more: false, first: { intact: true, agreement: '2026-11-03T10:00:00.000Z' } }, 'kind=signins': { records: [record(3, { action: 'auth.signed_in' })], more: false, first: { intact: true, agreement: null } } };
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@shop.example' } as never });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const [url, query = ''] = String(input).replace(/^.*\/engage/, '').split('?') as [string, string?];
    if (init?.method && !url.endsWith('/alerts')) {
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      changes.push({ call: `${init.method} ${url}`, body });
      const said = answer(`${init.method} ${url}`, body);
      if ('refuse' in said) return json({ error: 'x', code: said.code }, said.refuse);
      team = 'link' in said ? said.people : said;
      return json(said);
    }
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
    expect(await screen.findByTestId('no-mail-yet')).toHaveTextContent('Emails when something breaks are not switched on yet. Until then I tell you here, in Settings.');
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

describe('the team', () => {
  const openRow = async (id: string) => { fireEvent.click(await screen.findByTestId(`rule-${id}-open`)); };
  beforeEach(() => { team = { ...team, manage: true, invitations: [] }; Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => undefined) } }); });

  it('an admin invites somebody: an address, what they may do, and then the link, this one time', async () => {
    answer = (_c, body) => ({ link: { id: 'i1', email: body.email, token: SECRET, expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(), mailed: false }, people: { ...team, canWrite: false, invitations: [invitation('i1', { role: body.role })] } });
    team = { ...team, canWrite: false };
    show();
    fireEvent.click(await screen.findByTestId('add-somebody'));
    expect(screen.getByText('You get a link to send to them. They choose their own name and password.')).toBeInTheDocument();
    expect(screen.getByTestId('role-member')).toBeChecked();
    fireEvent.click(screen.getByTestId('invite-send'));
    expect(screen.getByTestId('invite-problem')).toHaveTextContent('Enter their email address.');
    expect(screen.getByTestId('invite-email')).toHaveFocus();
    fireEvent.change(screen.getByTestId('invite-email'), { target: { value: ' selin@shop.example ' } });
    fireEvent.click(screen.getByTestId('role-admin'));
    fireEvent.click(screen.getByTestId('invite-send'));
    expect(await screen.findByTestId('invite-link')).toHaveValue(`${window.location.origin}/join#${SECRET}`);
    expect(changes).toEqual([{ call: 'POST /settings/people/invitations', body: { email: 'selin@shop.example', role: 'admin' } }]);
    expect(screen.getByRole('heading', { name: 'Send them this link' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('invite-copy'));
    expect(await screen.findByText('Copied. Paste it into an email or a chat.')).toBeInTheDocument();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(`${window.location.origin}/join#${SECRET}`);
    const mail = screen.getByTestId('invite-write').getAttribute('href')!;
    expect(mail).toMatch(/^mailto:selin@shop\.example\?subject=/);
    expect(decodeURIComponent(mail)).toContain(`/join#${SECRET}`);

    fireEvent.click(screen.getByTestId('invite-done'));
    await waitFor(() => expect(screen.getByTestId('add-somebody')).toHaveFocus());
    expect(await screen.findByTestId('rule-invite-i1')).toHaveTextContent('selin@shop.exampleAdmin. Invited yesterday, has not joined yet');
    expect(document.body.innerHTML).not.toContain(SECRET);
    // The next time it starts with an empty form again.
    fireEvent.click(screen.getByTestId('add-somebody'));
    expect(screen.getByTestId('invite-email')).toHaveValue('');
  });
  it('says that an email is on its way only when one is, and still has the link', async () => {
    answer = (_c, body) => ({ link: { id: 'i1', email: body.email, token: SECRET, expiresAt: new Date().toISOString(), mailed: true }, people: team });
    show();
    fireEvent.click(await screen.findByTestId('add-somebody'));
    expect(screen.getByTestId('invite-send')).toHaveTextContent('Send the invitation');
    fireEvent.change(screen.getByTestId('invite-email'), { target: { value: 'selin@shop.example' } });
    fireEvent.click(screen.getByTestId('invite-send'));
    expect(await screen.findByRole('heading', { name: 'The invitation is on its way' })).toBeInTheDocument();
    expect(screen.getByTestId('invite-link')).toBeInTheDocument();
    expect(screen.queryByTestId('invite-write')).toBeNull();
  });
  it('a refusal is said in words that help, and typing takes it away', async () => {
    show();
    fireEvent.click(await screen.findByTestId('add-somebody'));
    fireEvent.change(screen.getByTestId('invite-email'), { target: { value: 'mert@shop.example' } });
    for (const [refuse, code, words] of [[409, 'here_already', 'This person is here already.'], [409, 'has_account', /one address works for one shop only/], [429, undefined, /Try again in an hour/], [500, undefined, 'That did not work, so nobody was invited. Try again.']] as const) {
      answer = () => ({ refuse, code });
      fireEvent.click(screen.getByTestId('invite-send'));
      await waitFor(() => expect(screen.getByTestId('invite-problem')).toHaveTextContent(words));
      fireEvent.change(screen.getByTestId('invite-email'), { target: { value: `mert${refuse}${code}@shop.example` } });
      await waitFor(() => expect(screen.queryByTestId('invite-problem')).toBeNull());
    }
  });
  it('an open invitation gets a new link, or is taken back', async () => {
    team = { ...team, invitations: [invitation('i1'), invitation('i2', { email: 'old@shop.example', over: true, expiresAt: new Date(Date.now() - 3 * 86_400_000).toISOString() })] };
    show();
    expect(await screen.findByTestId('rule-invite-i2')).toHaveTextContent(/old@shop\.exampleMember\. The link ran out on \d/);
    await openRow('invite-i2');
    expect(screen.getByText('The link does not work any more. With a new one they can still join.')).toBeInTheDocument();
    answer = () => ({ link: { id: 'i2', email: 'old@shop.example', token: SECRET, expiresAt: new Date().toISOString(), mailed: false }, people: team });
    fireEvent.click(screen.getByTestId('invitation-again'));
    expect(await screen.findByTestId('invite-link')).toHaveValue(`${window.location.origin}/join#${SECRET}`);
    fireEvent.click(screen.getByTestId('invite-done'));
    await waitFor(() => expect(screen.getByTestId('invitation-again')).toHaveFocus());
    answer = () => ({ ...team, invitations: [invitation('i1')] });
    fireEvent.click(screen.getByTestId('invitation-back'));
    await waitFor(() => expect(screen.queryByTestId('rule-invite-i2')).toBeNull());
    expect(changes.map((c) => c.call)).toEqual(['POST /settings/people/invitations/i2/again', 'DELETE /settings/people/invitations/i2']);
    expect(screen.getByTestId('add-somebody')).toHaveFocus();
    expect(screen.getByText('The invitation of old@shop.example is taken back.')).toBeInTheDocument();
  });
  it('the role and the emails are saved together', async () => {
    answer = (_c, body) => ({ ...team, people: team.people.map((p) => (p.id === 'u2' ? { ...p, ...body } : p)) });
    show();
    await openRow('person-u2');
    expect(screen.getByTestId('role-member')).toBeChecked();
    // An admin hears unless somebody says no: the tick follows the role where it can be seen, and back.
    fireEvent.click(screen.getByTestId('role-admin'));
    expect(screen.getByTestId('alerts-on')).toBeChecked();
    fireEvent.click(screen.getByTestId('role-member'));
    expect(screen.getByTestId('alerts-on')).not.toBeChecked();
    fireEvent.click(screen.getByTestId('role-admin'));
    fireEvent.click(screen.getByTestId('rule-save'));
    await waitFor(() => expect(screen.getByTestId('rule-person-u2')).toHaveTextContent('Admin. Can send, and change everything. Gets an email when something breaks'));
    expect(changes).toEqual([{ call: 'PUT /settings/people/u2', body: { role: 'admin', alerts: true } }]);
    expect(puts).toEqual([]);
    expect(screen.getByText('Mert Kaya is an admin now. Mert Kaya gets an email when something breaks.')).toBeInTheDocument();
  });
  it('a tick that somebody set stays when the role changes', async () => {
    answer = () => team;
    show();
    await openRow('person-u2');
    fireEvent.click(screen.getByTestId('alerts-on'));
    fireEvent.click(screen.getByTestId('alerts-on'));
    fireEvent.click(screen.getByTestId('role-admin'));
    fireEvent.click(screen.getByTestId('rule-save'));
    await waitFor(() => expect(changes).toEqual([{ call: 'PUT /settings/people/u2', body: { role: 'admin', alerts: false } }]));
  });
  it('the only admin cannot give it up, and somebody who can is told what it means', async () => {
    const view = show();
    await openRow('person-u1');
    expect(screen.getByTestId('only-admin')).toHaveTextContent('You are the only admin. To change your own role, make somebody else an admin first.');
    expect(screen.queryByTestId('role-member')).toBeNull();
    expect(screen.queryByTestId('person-remove')).toBeNull();
    view.unmount();
    team = { ...team, people: [person('u1', { you: true }), person('u2', { name: 'Mert Kaya' })] };
    answer = (_c, body) => ({ ...team, manage: false, people: team.people.map((p) => (p.id === 'u1' ? { ...p, ...body } : p)) });
    show();
    await openRow('person-u1');
    expect(screen.queryByTestId('role-doubt')).toBeNull();
    fireEvent.click(screen.getByTestId('role-member'));
    expect(screen.getByTestId('role-doubt')).toHaveTextContent('After this, only another admin can make you an admin again.');
    fireEvent.click(screen.getByTestId('rule-save'));
    await waitFor(() => expect(useAuthStore.getState().isAdmin).toBe(false));
    expect(screen.queryByTestId('add-somebody')).toBeNull();
  });
  it('removing says what happens, and can be left', async () => {
    team = { ...team, people: [team.people[0]!, person('u2', { name: 'Mert Kaya' })] };
    answer = () => ({ refuse: 409, code: 'last_admin' });
    show();
    await openRow('person-u2');
    fireEvent.click(screen.getByTestId('person-remove'));
    const dialog = await screen.findByTestId('remove-dialog');
    expect(within(dialog).getByRole('heading')).toHaveTextContent('Remove Mert Kaya?');
    expect(within(dialog).getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      'They are signed out at once and cannot sign in any more.', 'What they made stays: campaigns, pop-ups and groups.',
      'Their account is deleted. Their name stays in “What changed” for two years.', 'Invitations they sent that nobody has used yet stop working.']);
    fireEvent.click(screen.getByTestId('remove-no'));
    await waitFor(() => expect(screen.getByTestId('person-remove')).toHaveFocus());
    expect(changes).toEqual([]);

    fireEvent.click(screen.getByTestId('person-remove'));
    fireEvent.click(await screen.findByTestId('remove-yes'));
    expect(await screen.findByTestId('remove-problem')).toHaveTextContent('Somebody has to be an admin.');
    answer = () => ({ ...team, people: [team.people[0]!] });
    fireEvent.click(screen.getByTestId('remove-yes'));
    await waitFor(() => expect(screen.queryByTestId('rule-person-u2')).toBeNull());
    await waitFor(() => expect(screen.getByTestId('add-somebody')).toHaveFocus());
    expect(screen.getByText('Mert Kaya is removed from the team.')).toBeInTheDocument();
    expect(changes.map((c) => c.call)).toEqual(['DELETE /settings/people/u2', 'DELETE /settings/people/u2']);
  });
  it('somebody who cannot sign in can be removed, and nothing else', async () => {
    team = { ...team, people: [team.people[0]!, person('u3', { name: null, email: 'old@shop.example', canSignIn: false, role: 'member', alerts: false })] };
    show();
    await openRow('person-u3');
    expect(screen.getByText(/This person has no account that can sign in/)).toBeInTheDocument();
    expect(screen.queryByTestId('alerts-on')).toBeNull();
    expect(screen.queryByTestId('role-admin')).toBeNull();
    expect(screen.getByTestId('person-remove')).toBeInTheDocument();
  });
  it('a member, and an admin of Messign’s own workspace, add and remove nobody', async () => {
    team = { ...team, manage: false };
    const view = show(false);
    await row('u1');
    expect(screen.queryByTestId('add-somebody')).toBeNull();
    expect(screen.queryByTestId('managed-by-messign')).toBeNull();
    view.unmount();
    show();
    expect(await screen.findByTestId('managed-by-messign')).toHaveTextContent('Messign adds and removes the people of this workspace.');
    await openRow('person-u2');
    expect(screen.queryByTestId('person-remove')).toBeNull();
    expect(screen.queryByTestId('add-somebody')).toBeNull();
  });
  it('a server from before shows the people as they were', async () => {
    const { manage: _m, invitations: _i, ...before } = team;
    team = before;
    show();
    await openRow('person-u2');
    expect(screen.getByTestId('alerts-on')).toBeInTheDocument();
    expect(screen.queryByTestId('person-remove')).toBeNull();
    expect(screen.queryByTestId('managed-by-messign')).toBeNull();
  });
});

describe('what changed', () => {
  it('the row has the last one, and the agreement its day', async () => {
    show();
    await waitFor(() => expect(screen.getByTestId('records-last')).toHaveTextContent('Last: Emails may go out. You, today'));
    expect(screen.getByTestId('agreement')).toHaveTextContent('Noted here on 3 November 2026');
  });
  it('something saved while the list is asked for the first time is in it', async () => {
    let arrive: () => void = () => undefined;
    const slow = new Promise<void>((done) => { arrive = done; });
    const server = globalThis.fetch;
    let first = true;
    globalThis.fetch = vi.fn(async (...a: Parameters<typeof fetch>) => {
      const res = await server(...a);
      if (String(a[0]).includes('/settings/records') && first) { first = false; await slow; }
      return res;
    }) as typeof fetch;
    show();
    fireEvent.click(await screen.findByTestId('rule-person-u2-open'));
    fireEvent.click(screen.getByTestId('alerts-on'));
    pages['kind=changes'] = { records: [record(3, { action: 'sending.turned_off' })], more: false, first: { intact: true, agreement: null } };
    fireEvent.click(screen.getByTestId('rule-save'));
    await waitFor(() => expect(puts).toHaveLength(1));
    await act(async () => { arrive(); await slow; });
    await waitFor(() => expect(screen.getByTestId('records-last')).toHaveTextContent('You, today'));
    expect(screen.getByTestId('records-last')).not.toHaveTextContent('Emails may go out');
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
