import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { InFrameProvider } from '@/engage/shell/frameContext';
import { SettingsPage } from '@/engage/shell/SettingsPage';
import { SettingsSection } from '@/engage/SettingsView';
import type { ShopState } from '@/engage/settingsApi';
import { useAuthStore } from '@/stores/authStore';
import { GOOD, shop } from './helpers/shopState';

/** Where answers go, and who an email is from, as rows of Settings (LW-08). */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const EMPTY: ShopState['sender'] = { replyTo: null, company: null };
const SETTINGS = {
  sendEnabled: true, senderName: 'Shop', replyTo: null, company: null, timezone: 'Europe/Istanbul', quietHours: null, frequencyCap: { max: 3, windowHours: 168 },
  readiness: { sendMode: 'live', ready: true, problems: [] }, requiredItems: { email: [], sms: [], whatsapp: [] }, readinessItems: [], budgetCaps: [], rateCards: [], channelAccounts: [],
};
let puts: Array<{ url: string; body: unknown }>;
let state: ShopState;
let onPut: (body: Record<string, unknown>) => Response;

const wrap = (ui: JSX.Element) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
const show = (isAdmin = true) => wrap(<SettingsPage isAdmin={isAdmin} go={vi.fn()} />);
const openRow = async (id: string) => { fireEvent.click(await screen.findByTestId(`rule-${id}-open`)); };
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const saveIt = () => fireEvent.click(screen.getByTestId('rule-save'));
const answers = 'When somebody answers your email, it goes to';

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
  puts = [];
  state = shop({ sender: EMPTY });
  onPut = (body) => { state = { ...state, sender: { ...state.sender, ...(body as Partial<ShopState['sender']>) } }; return json(SETTINGS); };
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace(/^.*\/engage/, '').split('?')[0]!;
    if (init?.method === 'PUT') { const body = JSON.parse(String(init.body)) as Record<string, unknown>; puts.push({ url, body }); return onPut(body); }
    if (url === '/settings/state') return json(state);
    if (url === '/settings/attention') return json({ items: [] });
    return url === '/settings' ? json(SETTINGS) : json({}, 404);
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = original; vi.restoreAllMocks(); });

describe('where answers go', () => {
  it('is chosen, and the row says it', async () => {
    show();
    expect(await screen.findByTestId('rule-reply')).toHaveTextContent('Where answers goNot chosen yet. They go to hello@mail.shop.example, where your emails come fromChoose');
    await openRow('reply');
    type(answers, ' merhaba@shop.example ');
    expect(screen.getByTestId('reply-is')).toHaveTextContent(/^$/);
    saveIt();
    await waitFor(() => expect(document.querySelector('form')).toBeNull());
    expect(puts).toEqual([{ url: '/settings/reply', body: { replyTo: 'merhaba@shop.example' } }]);
    expect(screen.getByTestId('rule-reply')).toHaveTextContent('merhaba@shop.example');
    expect(screen.getByTestId('rule-reply-open')).toHaveFocus();
  });
  it('asks for a full address before it asks the server, and says when the address is elsewhere', async () => {
    show();
    await openRow('reply');
    type(answers, 'merhaba');
    saveIt();
    expect(screen.getByRole('alert')).toHaveTextContent('Write a full email address, like hello@yourshop.com.');
    expect(screen.getByLabelText(answers)).toHaveFocus();
    expect(screen.getByLabelText(answers)).toHaveAttribute('aria-invalid', 'true');
    type(answers, 'shop@gmail.com');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('reply-is')).toHaveTextContent('gmail.com is not the address of your shop. That is fine if it is yours.');
    expect(puts).toEqual([]);
  });
  it('says when no email can arrive there, keeps what was typed, and lets somebody correct it', async () => {
    const good = onPut;
    onPut = () => json({ error: 'This address cannot get email', issues: [{ path: 'replyTo', message: 'no_mailbox' }] }, 400);
    show();
    await openRow('reply');
    type(answers, 'merhaba@shop.exmaple');
    saveIt();
    expect(await screen.findByRole('alert')).toHaveTextContent('No email can arrive at shop.exmaple. Check how it is written.');
    expect(screen.getByLabelText(answers)).toHaveValue('merhaba@shop.exmaple');
    onPut = good;
    type(answers, 'merhaba@shop.example');
    expect(screen.queryByRole('alert')).toBeNull();
    saveIt();
    await waitFor(() => expect(screen.getByTestId('rule-reply')).toHaveTextContent('merhaba@shop.example'));
  });
  it('an address that only the server refuses is called what it is', async () => {
    onPut = () => json({ error: 'x', issues: [{ path: 'replyTo', message: 'must be an email address' }] }, 400);
    show();
    await openRow('reply');
    type(answers, 'a..b@shop.example');
    saveIt();
    expect(await screen.findByRole('alert')).toHaveTextContent('Write a full email address, like hello@yourshop.com.');
  });
  it('any other failure says that nothing has changed', async () => {
    onPut = () => json({ error: 'x' }, 500);
    show();
    await openRow('reply');
    type(answers, 'merhaba@shop.example');
    saveIt();
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not work, so nothing has changed. Try again.');
  });
});

describe('at the bottom of every email', () => {
  it('a company: shows what people will see while it is typed, and saves it', async () => {
    show();
    expect(await screen.findByTestId('rule-company')).toHaveTextContent('At the bottom of every emailNot there yet. Add your companyAdd');
    await openRow('company');
    expect(screen.getByTestId('bottom-is')).toHaveTextContent('Nothing yet');
    type('Company name', 'Kitap Evi A.Ş.');
    type('MERSİS number', '0265-0179-9100-0011');
    type(/^Address/, 'Bağdat Cad. 1');
    expect([...screen.getByTestId('bottom-is').querySelectorAll('span')].map((x) => x.textContent)).toEqual(['Kitap Evi A.Ş.', 'MERSİS No: 0265017991000011', 'Bağdat Cad. 1']);
    expect(screen.getByTestId('bottom-lacks')).toHaveTextContent('Also choose where answers go');
    saveIt();
    await waitFor(() => expect(screen.getByTestId('rule-company')).toHaveTextContent('Kitap Evi A.Ş.'));
    expect(puts).toEqual([{ url: '/settings/company', body: { company: { kind: 'company', name: 'Kitap Evi A.Ş.', number: '0265017991000011', address: 'Bağdat Cad. 1' } } }]);
  });
  it('a sole trader: asks for other things and keeps what was typed', async () => {
    state = GOOD;
    show();
    await openRow('company');
    expect(screen.getByLabelText('Company name')).toHaveValue('Shop Ticaret A.Ş.');
    fireEvent.click(screen.getByLabelText('A sole trader (esnaf)'));
    expect(screen.getByLabelText('Name and surname')).toHaveValue('Shop Ticaret A.Ş.');
    expect(screen.getByText(/Everybody who gets an email from you can read it/)).toBeInTheDocument();
    saveIt(); // the number of the company does not fit any more
    expect(screen.getByRole('alert')).toHaveTextContent('A tax number has 10 digits, a T.C. identity number 11.');
    type('Name and surname', 'Ayşe Yılmaz');
    type('Tax number, or T.C. identity number', '1234567890');
    expect(screen.getByTestId('bottom-is')).toHaveTextContent('Ayşe YılmazVergi No: 1234567890hello@shop.example');
    saveIt();
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]!.body).toEqual({ company: { kind: 'trader', name: 'Ayşe Yılmaz', number: '1234567890', address: null } });
  });
  it('names the first field that is not right and goes there', async () => {
    show();
    await openRow('company');
    const problem = (text: string, label: string | RegExp) => {
      saveIt();
      expect(screen.getByRole('alert')).toHaveTextContent(text);
      expect(screen.getByLabelText(label)).toHaveFocus();
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(expect.stringContaining(text));
    };
    problem('Write the name of your company.', 'Company name');
    type('Company name', 'A <b>');
    problem('The name cannot have the signs < > { }.', 'Company name');
    type('Company name', 'Kitap Evi A.Ş.');
    problem('A MERSİS number has 16 digits.', 'MERSİS number');
    type('MERSİS number', '0265017991000011');
    type(/^Address/, 'abc');
    problem('Write the full address, or leave it empty.', /^Address/);
    expect(puts).toEqual([]);
  });
  it('doubts a number with a typo, but does not stand in the way', async () => {
    show();
    await openRow('company');
    type('Company name', 'Kitap Evi A.Ş.');
    type('MERSİS number', '0265017981000011');
    expect(screen.getByTestId('number-is')).toHaveTextContent('One digit looks wrong. Please compare it with your document once more.');
    saveIt();
    await waitFor(() => expect(puts).toHaveLength(1));
  });
});

describe('around them', () => {
  it('a member reads both and can open none', async () => {
    state = GOOD;
    show(false);
    expect(await screen.findByTestId('rule-reply')).toHaveTextContent('hello@shop.example');
    expect(screen.getByTestId('rule-company')).toHaveTextContent('Shop Ticaret A.Ş.');
    expect(screen.queryByTestId('rule-reply-open')).toBeNull();
    expect(screen.queryByTestId('rule-company-open')).toBeNull();
  });
  it('the sentence at the top leads to the row and its first field', async () => {
    state = shop({ sender: EMPTY, missing: [{ code: 'no_company', message: 'x' }, { code: 'no_reply_address', message: 'x' }] });
    show();
    fireEvent.click(await screen.findByTestId('state-action'));
    expect(await screen.findByLabelText('Company name')).toHaveFocus();
    expect(screen.getByTestId('rule-company')).toHaveClass('lw-set-red');
  });
  it('a server that is one release behind breaks nothing', async () => {
    const { sender: _, ...before } = GOOD;
    state = before as ShopState;
    show();
    expect(await screen.findByTestId('state-failed', undefined, { timeout: 4000 })).toBeInTheDocument();
  });
  it('the old page has them too; inside the new look it leaves them to the rows', async () => {
    const old = wrap(<SettingsSection />);
    fireEvent.change(await screen.findByLabelText('Reply address'), { target: { value: 'merhaba@shop.example' } });
    const good = onPut;
    onPut = () => json({ error: 'x', issues: [{ path: 'replyTo', message: 'no_mailbox' }] }, 400);
    fireEvent.click(screen.getByTestId('reply-save'));
    expect(await screen.findByTestId('reply-problem')).toHaveTextContent('No email can arrive at shop.example.');
    expect(document.body).not.toHaveTextContent('no_mailbox');
    onPut = good;
    puts = [];
    fireEvent.click(screen.getByTestId('reply-save'));
    await waitFor(() => expect(puts).toEqual([{ url: '/settings/reply', body: { replyTo: 'merhaba@shop.example' } }]));
    fireEvent.change(screen.getByLabelText('Company name'), { target: { value: 'Kitap Evi A.Ş.' } });
    fireEvent.change(screen.getByLabelText('Company number'), { target: { value: '0265 0179 9100 0011' } });
    fireEvent.click(screen.getByTestId('company-save'));
    await waitFor(() => expect(puts[1]).toEqual({ url: '/settings/company', body: { company: { kind: 'company', name: 'Kitap Evi A.Ş.', number: '0265017991000011', address: null } } }));
    old.unmount();
    wrap(<InFrameProvider value><SettingsSection /></InFrameProvider>);
    expect(await screen.findByTestId('settings-sender')).toBeInTheDocument();
    expect(screen.queryByTestId('settings-who')).toBeNull();
  });
});
