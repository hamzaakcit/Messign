import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HoldNotice } from '@/engage/shell/HoldNotice';
import { SettingsPage } from '@/engage/shell/SettingsPage';
import type { ShopState } from '@/engage/settingsApi';
import { useAuthStore } from '@/stores/authStore';
import { GOOD, LOST, NONE, RECORDS_GONE, shop, site } from './helpers/shopState';

/** The first part of Settings (LW-06): the state, the four connections at the side, and stopping all emails. */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
interface Call { url: string; method: string; body: unknown }
let calls: Call[];
let state: ShopState;
/** Answers of the server by the end of the address. What is not here is a 404. */
let answers: Record<string, (call: Call) => Response | Promise<Response>>;
const sent = (end: string) => calls.filter((c) => c.method !== 'GET' && c.url.endsWith(end));

const go = vi.fn();
function show(isAdmin = true) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><SettingsPage isAdmin={isAdmin} go={go} /></MemoryRouter>
    </QueryClientProvider>,
  );
}
const heading = () => document.querySelector('#state-title');
const openPanel = async (id: string) => { fireEvent.click(await screen.findByTestId(`connection-${id}`)); return screen.findByTestId('connection-panel'); };

beforeEach(() => {
  calls = [];
  state = GOOD;
  answers = {
    '/engage/settings/state': () => json(state),
    '/engage/settings/attention': () => json({ items: [] }),
  };
  go.mockReset();
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input).split('?')[0]!, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) as unknown : undefined };
    calls.push(call);
    const key = Object.keys(answers).find((k) => call.url.endsWith(k));
    return key ? answers[key]!(call) : json({}, 404);
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = original; vi.restoreAllMocks(); });

describe('the state', () => {
  it('shows the sentence, four connections, and the parts of the page', async () => {
    show();
    expect(await screen.findByRole('heading', { level: 2, name: 'Everything works' })).toBeInTheDocument();
    expect(within(screen.getByTestId('state')).getAllByRole('button').map((b) => b.textContent)).toEqual([
      expect.stringMatching(/^Your websiteLast visit/), expect.stringMatching(/^Your storeLast order/), expect.stringMatching(/^Your sending addressChecked/), 'İYSEverything is reported',
    ]);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Everything works', 'Emails', 'Website', 'People', 'Records', 'You']);
    fireEvent.click(screen.getByTestId('settings-rules'));
    fireEvent.click(screen.getByTestId('settings-website'));
    expect(go.mock.calls).toEqual([['settings-rules'], ['site-setup']]);
  });

  it('says that it could not look, and that this harms nothing; trying again works', async () => {
    let broken = true;
    answers['/engage/settings/state'] = () => (broken ? json({ error: 'x' }, 500) : json(state));
    show();
    expect(await screen.findByTestId('state-failed')).toHaveTextContent('I could not look just now');
    expect(screen.queryByTestId('stop-emails')).toBeNull();
    broken = false;
    fireEvent.click(within(screen.getByTestId('state-failed')).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('state')).toBeInTheDocument();
  });

  it('lists what else needs somebody, but not what a tile already says', async () => {
    const item = (code: string, data = {}) => ({ code, severity: 'critical', since: null, data });
    answers['/engage/settings/attention'] = () => json({ items: [item('email_domain_lost', { reason: 'records_missing' }), item('bounce_rate_high', { bounced: 9, sent: 100 })] });
    show();
    expect(await screen.findByRole('heading', { level: 2, name: 'One thing needs you' })).toBeInTheDocument();
    expect(within(document.querySelector<HTMLElement>('#settings-look')!).getAllByRole('listitem')).toHaveLength(1);
  });

  it('the button of the sentence leads to what helps', async () => {
    state = shop({ sending: 'never', missing: [{ code: 'no_rate_card', message: 'x' }] });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Set the price' }));
    expect(go).toHaveBeenCalledWith('settings-rules');
  });
});

describe('stopping all emails', () => {
  it('asks first, says what happens, and goes back to the button when somebody changes their mind', async () => {
    show();
    fireEvent.click(await screen.findByTestId('stop-emails'));
    const dialog = await screen.findByRole('dialog', { name: 'Stop all emails?' });
    expect(dialog).toHaveTextContent('Emails that have already left cannot be taken back.');
    expect(dialog).toHaveTextContent('The notifications of your website wait too.');
    expect(dialog).not.toHaveTextContent('WhatsApp');
    fireEvent.click(screen.getByTestId('sending-no'));
    await waitFor(() => expect(screen.getByTestId('stop-emails')).toHaveFocus());
    expect(sent('/engage/settings/send-enabled')).toEqual([]);
  });

  it('stops them, then says so in the sentence and has no second button to stop', async () => {
    answers['/engage/settings/send-enabled'] = () => { state = shop({ sending: 'stopped', stopped: { at: new Date().toISOString(), by: 'you' } }); return json({ settings: {} }); };
    show();
    fireEvent.click(await screen.findByTestId('stop-emails'));
    fireEvent.click(await screen.findByTestId('sending-yes'));
    await waitFor(() => expect(heading()).toHaveTextContent('You stopped all emails'));
    await waitFor(() => expect(heading()).toHaveFocus());
    expect(sent('/engage/settings/send-enabled').map((c) => c.body)).toEqual([{ enabled: false }]);
    expect(screen.queryByTestId('stop-emails')).toBeNull();
    expect(screen.getByText('All emails are stopped.')).toBeInTheDocument();
  });

  it('says that emails still go out when stopping did not work', async () => {
    answers['/engage/settings/send-enabled'] = () => json({ error: 'x' }, 500);
    show();
    fireEvent.click(await screen.findByTestId('stop-emails'));
    fireEvent.click(await screen.findByTestId('sending-yes'));
    expect(await screen.findByTestId('sending-problem')).toHaveTextContent('emails still go out');
    expect(heading()).toHaveTextContent('Everything works');
  });

  it('lets them go again: says how many leave now', async () => {
    state = shop({ sending: 'stopped', stopped: { at: new Date().toISOString(), by: 'you' }, waiting: { email: 12, other: 1 } });
    answers['/engage/settings/send-enabled'] = () => { state = GOOD; return json({ settings: {} }); };
    show();
    fireEvent.click(await screen.findByTestId('state-action'));
    const dialog = await screen.findByRole('dialog', { name: 'Let emails go out again?' });
    expect(dialog).toHaveTextContent('12 emails and 1 other message that wait go out now.');
    expect(dialog).toHaveTextContent('What waited longer than a day is not sent any more.');
    fireEvent.click(screen.getByTestId('sending-yes'));
    await waitFor(() => expect(heading()).toHaveTextContent('Everything works'));
    expect(sent('/engage/settings/send-enabled').map((c) => c.body)).toEqual([{ enabled: true }]);
  });

  it('is refused with the reasons in plain words', async () => {
    state = shop({ sending: 'stopped', stopped: { at: new Date().toISOString(), by: 'you' } });
    answers['/engage/settings/send-enabled'] = () => json({ error: 'Not ready.', problems: [{ code: 'no_budget_cap', message: 'x' }] }, 409);
    show();
    fireEvent.click(await screen.findByTestId('state-action'));
    fireEvent.click(await screen.findByTestId('sending-yes'));
    expect(await screen.findByTestId('sending-problem')).toHaveTextContent('Emails cannot go out yet. This is missing:Your monthly limit is not set.');
  });

  it('names WhatsApp only when the shop has it', async () => {
    state = shop({ whatsapp: true });
    show();
    fireEvent.click(await screen.findByTestId('stop-emails'));
    expect(await screen.findByRole('dialog')).toHaveTextContent('WhatsApp messages and the notifications of your website wait too.');
  });
});

describe('a member', () => {
  it('sees the state and the connections, but nothing that would be refused', async () => {
    state = shop({ sending: 'stopped', stopped: { at: new Date().toISOString(), by: 'admin' } }, { email: LOST });
    show(false);
    expect(await screen.findByRole('heading', { level: 2, name: 'An admin stopped all emails' })).toBeInTheDocument();
    expect(screen.getByText('Only an admin can change the settings.')).toBeInTheDocument();
    for (const id of ['state-action', 'stop-emails', 'settings-rules', 'settings-website']) expect(screen.queryByTestId(id)).toBeNull();
    const panel = await openPanel('email');
    expect(panel).toHaveTextContent('Only an admin of your shop can change this.');
    for (const id of ['check-address', 'dkim-names', 'records-note']) expect(screen.queryByTestId(id)).toBeNull();
    expect(calls.some((c) => c.url.endsWith('/engage/settings/attention'))).toBe(false);
  });
});

describe('a connection at the side', () => {
  it('opens from its tile, and gives the focus back to it', async () => {
    show();
    const panel = await openPanel('store');
    expect(within(panel).getByTestId('connection-answer')).toHaveTextContent('It works');
    expect(within(panel).queryByTestId('store-note')).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.getByTestId('connection-store')).toHaveFocus());
  });

  it('the address: names the missing record, checks again, and shows what was found', async () => {
    state = shop({ missing: RECORDS_GONE, waiting: { email: 3, other: 0 } }, { email: LOST });
    answers['/engage/settings/email-domain/check'] = () => { state = GOOD; return json({ emailDomain: {} }); };
    show();
    fireEvent.click(await screen.findByTestId('state-action'));
    const panel = await screen.findByTestId('connection-panel');
    expect(within(panel).getByTestId('records')).toHaveTextContent('_dmarc.mail.shop.example');
    expect(within(panel).getByTestId('connection-answer')).toHaveTextContent('Your emails wait until this is solved.');
    fireEvent.click(within(panel).getByTestId('check-address'));
    expect(await within(panel).findByText('I looked just now. Everything is there.')).toBeInTheDocument();
    expect(within(panel).getByTestId('connection-answer')).toHaveTextContent('It works');
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ dkimSelectors: ['s1'] }]);
  });

  it('the address: asks for the names when it has none, and does not ask the server without them', async () => {
    state = shop({}, { email: { state: 'wait', reason: 'not_checked', checkedAt: null, records: null } });
    show();
    const panel = await openPanel('email');
    fireEvent.click(within(panel).getByTestId('check-address'));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Enter at least one name.');
    expect(within(panel).getByTestId('dkim-names')).toHaveFocus();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('the address: a second look right after the first one is explained', async () => {
    answers['/engage/settings/email-domain/check'] = () => json({ error: 'x' }, 429);
    show();
    const panel = await openPanel('email');
    fireEvent.click(within(panel).getByTestId('check-address'));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Wait ten seconds');
  });

  it('the store: a message for the person who looks after it, also when the browser does not copy', async () => {
    state = shop({}, { store: NONE.store });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('no')) } });
    show();
    const panel = await openPanel('store');
    fireEvent.click(within(panel).getByTestId('store-note'));
    const note = await within(panel).findByRole<HTMLTextAreaElement>('textbox', { name: 'The message for your colleague' });
    expect(note.value).toContain('order_completed');
  });

  it('the website: several addresses, the one that needs somebody first', async () => {
    state = shop({}, { website: { state: 'bad', sites: [site({}), site({ id: 'w2', origin: 'https://b.example', state: 'bad', reason: 'proof_ended', proof: { code: 'absent', method: 'dns', endsAt: new Date(Date.now() - 864e5).toISOString() } })] } });
    show();
    const panel = await openPanel('website');
    expect(within(panel).getByTestId('connection-answer')).toHaveTextContent('The proof is gone');
    expect(panel).toHaveTextContent('2 addresses');
    expect(within(panel).getByRole('heading', { level: 3, name: 'Your other addresses' }).nextElementSibling).toHaveTextContent('www.shop.example');
    fireEvent.click(within(panel).getByTestId('connection-set-up'));
    expect(go).toHaveBeenCalledWith('site-setup');
  });

  it('İYS: asks now and says what it answered', async () => {
    answers['/engage/settings/iys/check'] = () => json({ ok: false, code: 'brand_not_found', message: null, brandFound: false });
    show();
    const panel = await openPanel('iys');
    fireEvent.click(within(panel).getByTestId('check-iys'));
    expect(await within(panel).findByText(/does not know your brand number/)).toBeInTheDocument();
  });

  it('nothing connected: every one says what it will do, and İYS has nothing to check', async () => {
    state = shop({ sending: 'never', missing: [{ code: 'no_email_account', message: 'x' }] }, NONE);
    show();
    for (const id of ['website', 'store', 'email', 'iys']) {
      const panel = await openPanel(id);
      expect(within(panel).getByTestId('connection-answer')).toHaveTextContent('Not connected yet');
      expect(within(panel).queryByTestId('check-iys')).toBeNull();
      fireEvent.click(within(panel).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByTestId('connection-panel')).toBeNull());
    }
  });
});

describe('the notice on the other pages', () => {
  const notice = (isAdmin = true) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><HoldNotice isAdmin={isAdmin} go={go} /></QueryClientProvider>);
  it('is there only while nothing goes out, and leads to Settings', async () => {
    notice();
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByTestId('hold-notice')).toBeNull();
  });
  it('says why', async () => {
    state = shop({ missing: RECORDS_GONE }, { email: LOST });
    notice(false);
    expect(await screen.findByTestId('hold-notice')).toHaveTextContent('Your emails are on hold.');
    fireEvent.click(screen.getByRole('button', { name: 'See why' }));
    expect(go).toHaveBeenCalledWith('settings');
  });
});
