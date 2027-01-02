import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { JoinPage } from '@/engage/JoinPage';
import { useAuthStore } from '@/stores/authStore';

/** The page behind an invitation (LW-10). */
const SECRET = 'S'.repeat(43);
const PASSWORD = 'Sakura-2027!';
const INFO = { shop: 'Auréa Skin', email: 'selin@aureaskin.example', role: 'member', invitedBy: 'Elif Demir' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
let calls: Array<{ url: string; body: any; auth: string | null }>;
let look: (token: string) => Response | Promise<Response>;
let join: () => Response | Promise<Response>;
let signIn: () => Response;
let go: NavigateFunction;

function Where(): JSX.Element { const l = useLocation(); return <p data-testid="where">{l.pathname + l.search + l.hash}</p>; }
function Nav(): null { go = useNavigate(); return null; }
const show = (hash = `#${SECRET}`) => render(
  <MemoryRouter initialEntries={[`/join${hash}`]}><Nav /><Routes><Route path="/join" element={<JoinPage />} /><Route path="*" element={<Where />} /></Routes></MemoryRouter>);
const fill = async (name = 'Selin Ak', password = PASSWORD) => {
  fireEvent.change(await screen.findByTestId('join-name'), { target: { value: name } });
  fireEvent.change(screen.getByTestId('join-password'), { target: { value: password } });
  fireEvent.click(screen.getByTestId('join-go'));
};

beforeEach(() => {
  calls = [];
  look = () => json(INFO);
  join = () => json({ email: INFO.email }, 201);
  signIn = () => json({ success: true, data: { accessToken: 't', expiresIn: 900, mustChangePassword: false, user: { id: 'u9', name: 'Selin Ak', email: INFO.email, role: 'employee' } } });
  useAuthStore.setState({ user: null, isAuthenticated: false, accessToken: null, isAdmin: false });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, body, auth: new Headers(init?.headers).get('authorization') });
    if (url.endsWith('/engage/join/look')) return look(body.token);
    if (url.endsWith('/engage/join')) return join();
    if (url.endsWith('/auth/login')) return signIn();
    return json({ success: true });
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = original; useAuthStore.setState({ user: null, isAuthenticated: false, accessToken: null, isAdmin: false }); });

it('shows who invites and to what, and after a name and a password the person is in', async () => {
  show();
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Join Auréa Skin');
  expect(screen.getByText('Elif Demir invites you to work on its emails and pop-ups. As a member you prepare things, and an admin sends them.')).toBeInTheDocument();
  expect(screen.getByTestId('join-email')).toHaveTextContent(INFO.email);
  expect(document.querySelector('input[autocomplete=username]')).toHaveValue(INFO.email);
  await fill('  Selin Ak ');
  expect(await screen.findByTestId('where')).toHaveTextContent('/marketing?look=new');
  expect(calls.map((c) => [c.url.replace(/^.*\/api/, ''), c.body])).toEqual([
    ['/engage/join/look', { token: SECRET }], ['/engage/join', { token: SECRET, name: 'Selin Ak', password: PASSWORD }], ['/auth/login', { email: INFO.email, password: PASSWORD }]]);
  expect(calls.some((c) => c.url.includes(SECRET))).toBe(false);
  expect(useAuthStore.getState().user?.email).toBe(INFO.email);
});
it('opening it changes nothing, and search engines and other sites hear nothing of it', async () => {
  const view = show();
  await screen.findByTestId('join-name');
  expect(calls).toHaveLength(1);
  expect(document.querySelector('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
  expect(document.querySelector('meta[name=referrer]')).toHaveAttribute('content', 'no-referrer');
  expect(document.documentElement.dataset.look).toBe('new');
  view.unmount();
  expect(document.querySelector('meta[name=robots]')).toBeNull();
  expect(document.documentElement.dataset.look).toBeUndefined();
});
it('says what is missing at the field, and asks the server only when nothing is', async () => {
  show();
  await fill('', '');
  expect(screen.getByTestId('join-problem')).toHaveTextContent('Enter your name.');
  expect(screen.getByTestId('join-name')).toHaveFocus();
  await fill('Selin Ak', 'sakura');
  expect(screen.getByTestId('join-problem')).toHaveTextContent('This password is missing something. Look at the list.');
  expect(screen.getByTestId('join-password')).toHaveFocus();
  const rules = () => [...document.querySelectorAll('#join-rules li')].map((l) => l.className === 'lw-met');
  expect(rules()).toEqual([false, false, true, false, false]);
  fireEvent.change(screen.getByTestId('join-password'), { target: { value: PASSWORD } });
  expect(rules()).toEqual([true, true, true, true, true]);
  expect(calls).toHaveLength(1);
  expect(screen.getByTestId('join-password')).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show the password' }));
  expect(screen.getByTestId('join-password')).toHaveAttribute('type', 'text');
});
it.each([
  ['name_invalid', 400, 'Enter your name as your colleagues know it, without links or addresses.'], ['too_simple', 400, 'This password is missing something. Look at the list.'],
  ['has_account', 409, 'Somebody uses Messign with this address already. Ask for an invitation to another address of yours.'],
  [undefined, 429, 'There were many tries in a short time. Wait a minute, and try again.'], [undefined, 500, 'That did not work, and your invitation still does. Try again.'],
])('a refusal (%s, %i) is said, and what was typed stays', async (code, status, words) => {
  join = () => json({ error: 'x', code }, status);
  show();
  await fill();
  await waitFor(() => expect(screen.getByTestId('join-problem')).toHaveTextContent(words));
  expect(screen.getByTestId('join-name')).toHaveValue('Selin Ak');
  expect(screen.getByTestId('join-go')).toBeEnabled();
});
it('two clicks join once', async () => {
  let answer!: (r: Response) => void;
  join = () => new Promise((r) => { answer = r; });
  show();
  await fill();
  fireEvent.submit(document.querySelector('form')!);
  await act(async () => answer(json({ email: INFO.email }, 201)));
  await screen.findByTestId('where');
  expect(calls.filter((c) => c.url.endsWith('/engage/join'))).toHaveLength(1);
});
it('a link that does not work, no link, and one that somebody used in the meantime look the same', async () => {
  const gone = 'This link does not work any more';
  look = () => json({ error: 'x', code: 'link_gone' }, 404);
  const first = show();
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(gone);
  first.unmount();
  const second = show('');
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(gone);
  second.unmount();
  look = () => json(INFO);
  join = () => json({ error: 'x', code: 'link_gone' }, 404);
  show();
  await fill();
  await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(gone));
  fireEvent.click(screen.getByTestId('join-sign-in'));
  expect(screen.getByTestId('where')).toHaveTextContent('/login');
});
it('a server that cannot be reached is no broken invitation', async () => {
  look = () => { throw new TypeError('offline'); };
  show();
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('I could not look just now');
  look = () => json(INFO);
  fireEvent.click(screen.getByTestId('join-again'));
  expect(await screen.findByTestId('join-name')).toBeInTheDocument();
});
it('joined, but not signed in: says so, and the way in is the sign-in page', async () => {
  signIn = () => json({ success: false, error: { code: 'X', message: 'no' } }, 500);
  show();
  await fill();
  await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('You are in'));
  expect(screen.getByText(`Sign in with ${INFO.email} and the password you just chose.`)).toBeInTheDocument();
});
it('somebody else who is signed in here is asked first', async () => {
  useAuthStore.setState({ user: { id: 'u1', email: 'elif@aureaskin.example', name: 'Elif Demir' } as never, isAuthenticated: true });
  show();
  expect(await screen.findByText(/This browser is signed in as elif@aureaskin\.example/)).toBeInTheDocument();
  expect(screen.queryByTestId('join-name')).toBeNull();
  fireEvent.click(screen.getByTestId('join-sign-out'));
  expect(await screen.findByTestId('join-name')).toBeInTheDocument();
  expect(useAuthStore.getState().isAuthenticated).toBe(false);
});
it('another link in the same tab is a new invitation, and the answer to the first one comes too late', async () => {
  let late!: (r: Response) => void;
  look = (t) => (t === SECRET ? new Promise((r) => { late = r; }) : json({ ...INFO, shop: 'Lilyana' }));
  show();
  await waitFor(() => expect(calls).toHaveLength(1));
  act(() => go(`/join#${'T'.repeat(43)}`));
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Join Lilyana');
  await act(async () => late(json(INFO)));
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Join Lilyana');
});
