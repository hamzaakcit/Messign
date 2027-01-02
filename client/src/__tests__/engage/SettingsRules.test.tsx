import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HoldNotice } from '@/engage/shell/HoldNotice';
import { InFrameProvider } from '@/engage/shell/frameContext';
import { SettingsPage } from '@/engage/shell/SettingsPage';
import { SettingsSection } from '@/engage/SettingsView';
import type { ShopState } from '@/engage/settingsApi';
import { useAuthStore } from '@/stores/authStore';
import { GOOD, shop } from './helpers/shopState';

/** The three rules as rows of Settings (LW-07): read in one line, opened, changed, and back at the same row. */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
let puts: Array<{ url: string; body: unknown }>;
let state: ShopState;
let onPut: () => Response;
const SETTINGS = {
  sendEnabled: true, senderName: 'Shop', timezone: 'Europe/Istanbul', quietHours: { start: '21:00', end: '09:00' }, frequencyCap: { max: 3, windowHours: 168 },
  readiness: { sendMode: 'live', ready: true, problems: [] }, requiredItems: { email: [], sms: [], whatsapp: [] }, readinessItems: [], budgetCaps: [], rateCards: [], channelAccounts: [],
};

const withRules = (over: Partial<ShopState['rules']>, rest: Partial<Omit<ShopState, 'connections'>> = {}): ShopState => shop({ ...rest, rules: { ...GOOD.rules, ...over } });
function wrap(ui: JSX.Element) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
}
const show = (isAdmin = true) => wrap(<SettingsPage isAdmin={isAdmin} go={vi.fn()} />);
const openRow = async (id: string) => { fireEvent.click(await screen.findByTestId(`rule-${id}-open`)); return screen.getByTestId(`rule-${id}`); };
const saveIt = () => fireEvent.click(screen.getByTestId('rule-save'));
const limitField = () => screen.getByLabelText('The most you want to spend on emails in a month');

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
  puts = [];
  state = GOOD;
  onPut = () => json(SETTINGS);
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace(/^.*\/engage/, '').split('?')[0]!;
    if (init?.method === 'PUT') { puts.push({ url, body: JSON.parse(String(init.body)) }); return onPut(); }
    if (url === '/settings/state') return json(state);
    if (url === '/settings/attention') return json({ items: [] });
    return url === '/settings' ? json(SETTINGS) : json({}, 404);
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = original; vi.restoreAllMocks(); });

describe('the rows', () => {
  it('say each rule in one line, closed; one is open at a time', async () => {
    show();
    expect(await screen.findByTestId('rule-limit')).toHaveTextContent('Monthly limit1,500 TL. 224 TL used in DecemberChange');
    expect(screen.getByTestId('rule-quiet')).toHaveTextContent('No campaigns or reminders between 21:00 and 09:00. They go out at 09:00');
    expect(screen.getByTestId('rule-often')).toHaveTextContent('At most three emails a week for each person');
    expect(document.querySelector('form')).toBeNull();
    await openRow('limit');
    expect(screen.getByTestId('rule-limit-open')).toHaveAttribute('aria-expanded', 'true');
    await openRow('often');
    expect(screen.getByTestId('rule-limit-open')).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelectorAll('form')).toHaveLength(1);
    await openRow('often');
    expect(document.querySelector('form')).toBeNull();
  });

  it('a member reads them, and can open none', async () => {
    show(false);
    const row = await screen.findByTestId('rule-limit');
    expect(row).toHaveTextContent('1,500 TL. 224 TL used in December');
    expect(within(document.querySelector<HTMLElement>('#settings-emails')!).queryAllByRole('button')).toEqual([]);
  });

  it('a member sees that the limit is reached, without a button that would be refused', async () => {
    state = withRules({ limit: { ...GOOD.rules.limit!, spentMinor: 150_000, reached: true } });
    show(false);
    expect(await screen.findByRole('heading', { level: 2, name: 'Your monthly limit is reached' })).toBeInTheDocument();
    expect(screen.queryByTestId('state-action')).toBeNull();
  });
});

describe('the monthly limit', () => {
  it('shows what is used and left, and what the new amount pays for while it is typed', async () => {
    show();
    const row = await openRow('limit');
    expect(within(row).getByRole('img', { name: '224 TL of 1,500 TL used this month' })).toBeInTheDocument();
    expect(screen.getByTestId('limit-left')).toHaveTextContent('1,276 TL left this month. That is about 25,500 emails.');
    expect(limitField()).toHaveValue('1,500');
    fireEvent.change(limitField(), { target: { value: '2.000,50' } });
    expect(screen.getByTestId('limit-is')).toHaveTextContent('2,000.50 TL a month. That is about 40,000 emails.');
    fireEvent.change(limitField(), { target: { value: 'a lot' } });
    expect(screen.getByTestId('limit-is').textContent!.trim()).toBe('');
  });

  it('saves it in the currency of the price, closes, and the row has the new amount and the focus', async () => {
    onPut = () => { state = withRules({ limit: { ...GOOD.rules.limit!, capMinor: 250_000 } }); return json(SETTINGS); };
    show();
    await openRow('limit');
    fireEvent.change(limitField(), { target: { value: '2.500' } });
    saveIt();
    await waitFor(() => expect(screen.getByTestId('rule-limit-open')).toHaveFocus());
    expect(puts).toEqual([{ url: '/settings/budget-caps/email', body: { monthlyCapMinor: 250_000, currency: 'TRY' } }]);
    expect(screen.getByTestId('rule-limit')).toHaveTextContent('2,500 TL. 224 TL used in DecemberSaved');
    expect(document.querySelector('form')).toBeNull();
    expect(screen.getByText('Your monthly limit is saved.')).toBeInTheDocument();
  });

  it('refuses what makes no sense before it asks the server, and goes back to the field', async () => {
    show();
    await openRow('limit');
    for (const [typed, why] of [['', 'Enter an amount'], ['0', 'Choose more than 0'], ['200', 'You already used 224 TL this month']] as const) {
      fireEvent.change(limitField(), { target: { value: typed } });
      expect(screen.queryByRole('alert')).toBeNull();
      saveIt();
      expect(screen.getByRole('alert')).toHaveTextContent(why);
      expect(limitField()).toHaveFocus();
      expect(limitField()).toBeInvalid();
    }
    expect(puts).toEqual([]);
  });

  it('keeps what was typed when saving did not work', async () => {
    onPut = () => json({ error: 'x' }, 500);
    show();
    await openRow('limit');
    fireEvent.change(limitField(), { target: { value: '3000' } });
    saveIt();
    expect(await screen.findByRole('alert')).toHaveTextContent('nothing has changed. Try again.');
    expect(limitField()).toHaveValue('3000');
  });

  it('a limit in another currency than the price is asked for again, in the right one', async () => {
    state = withRules({ price: { unitMinor: 2, currency: 'USD' } }, { missing: [{ code: 'currency_mismatch', message: 'x' }] });
    show();
    fireEvent.click(await screen.findByTestId('state-action'));
    expect(limitField()).toHaveValue('');
    fireEvent.change(limitField(), { target: { value: '90' } });
    expect(screen.getByTestId('limit-is')).toHaveTextContent('90 USD a month. That is about 4,500 emails.');
    saveIt();
    await waitFor(() => expect(puts).toEqual([{ url: '/settings/budget-caps/email', body: { monthlyCapMinor: 9000, currency: 'USD' } }]));
  });

  it('not set: the row says so, the sentence leads straight to the field, also twice', async () => {
    state = withRules({ limit: null, price: null }, { sending: 'never', missing: [{ code: 'no_budget_cap', message: 'x' }] });
    show();
    expect(await screen.findByTestId('rule-limit')).toHaveTextContent('Not set yet. No email goes out without oneSet it');
    const button = screen.getByRole('button', { name: 'Set the limit' });
    fireEvent.click(button);
    expect(limitField()).toHaveFocus();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByTestId('rule-limit')).toHaveTextContent('The price of an email is not set yet');
    button.focus();
    fireEvent.click(button);
    expect(limitField()).toHaveFocus();
  });
});

describe('quiet at night', () => {
  it('says between which hours emails go out, and saves both times', async () => {
    onPut = () => { state = withRules({ quiet: { start: '22:00', end: '08:00', now: false } }); return json(SETTINGS); };
    show();
    await openRow('quiet');
    expect(screen.getByTestId('quiet-is')).toHaveTextContent('Campaigns and reminders go out between 09:00 and 21:00, Istanbul time.');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '22:00' } });
    fireEvent.change(screen.getByLabelText('Until'), { target: { value: '08:00' } });
    expect(screen.getByTestId('quiet-is')).toHaveTextContent('between 08:00 and 22:00');
    saveIt();
    await waitFor(() => expect(screen.getByTestId('rule-quiet')).toHaveTextContent('between 22:00 and 08:00'));
    expect(puts).toEqual([{ url: '/settings/gate', body: { quietHours: { start: '22:00', end: '08:00' } } }]);
  });

  it('is turned off, and nothing else is changed with it', async () => {
    show();
    await openRow('quiet');
    fireEvent.click(screen.getByTestId('quiet-on'));
    expect(screen.queryByLabelText('From')).toBeNull();
    expect(screen.getByTestId('quiet-is')).toHaveTextContent('Emails can go out at any hour.');
    saveIt();
    await waitFor(() => expect(puts).toEqual([{ url: '/settings/gate', body: { quietHours: null } }]));
  });

  it('starts with the usual night when it was off, and refuses the same time twice', async () => {
    state = withRules({ quiet: null });
    show();
    await openRow('quiet');
    expect(screen.getByTestId('quiet-on')).not.toBeChecked();
    fireEvent.click(screen.getByTestId('quiet-on'));
    expect(screen.getByLabelText('From')).toHaveValue('21:00');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '09:00' } });
    saveIt();
    expect(screen.getByRole('alert')).toHaveTextContent('Choose two different times.');
    expect(puts).toEqual([]);
  });

  it('during the night says that what already waits stays until the morning', async () => {
    state = withRules({ quiet: { start: '21:00', end: '09:00', now: true } });
    show();
    await openRow('quiet');
    expect(screen.getByTestId('quiet-waits')).toHaveTextContent('What already waits goes out at 09:00 at the earliest');
  });

  it('keeps a time that is not a full hour, and speaks of WhatsApp only when the shop has it', async () => {
    state = withRules({ quiet: { start: '21:30', end: '09:00', now: false } }, { whatsapp: true });
    show();
    const row = await openRow('quiet');
    expect(screen.getByLabelText('From')).toHaveValue('21:30');
    expect(row).toHaveTextContent('The same hours hold for WhatsApp.');
    expect(screen.queryByTestId('quiet-waits')).toBeNull();
  });
});

describe('how often', () => {
  it('saves the choice', async () => {
    show();
    const row = await openRow('often');
    expect(within(row).getAllByRole('radio').map((r) => (r as HTMLInputElement).checked)).toEqual([false, false, true, false]);
    expect(row).not.toHaveTextContent('WhatsApp');
    fireEvent.click(screen.getByLabelText('One email a week'));
    saveIt();
    await waitFor(() => expect(puts).toEqual([{ url: '/settings/gate', body: { frequencyCap: { max: 1, windowHours: 168 } } }]));
  });
  it('a rule that was set by hand stays a choice, and cancel changes nothing', async () => {
    state = withRules({ often: { max: 4, windowHours: 72 } });
    show();
    await openRow('often');
    expect(screen.getByLabelText('4 emails in 3 days')).toBeChecked();
    fireEvent.click(screen.getByLabelText('Two emails a week'));
    fireEvent.click(screen.getByTestId('rule-cancel'));
    expect(screen.getByTestId('rule-often-open')).toHaveFocus();
    expect(puts).toEqual([]);
    await openRow('often');
    expect(screen.getByLabelText('4 emails in 3 days')).toBeChecked();
  });
});

describe('around the rules', () => {
  it('a server that is still one release behind breaks nothing: it is asked again', async () => {
    const { rules, ...before } = GOOD;
    state = before as ShopState;
    show();
    const failed = await screen.findByTestId('state-failed', {}, { timeout: 4000 });
    expect(failed).toHaveTextContent('Your emails and pop-ups are not affected by this.');
    expect(screen.getByTestId('settings-rules')).toBeInTheDocument();
    state = { ...before, rules };
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('rule-limit')).toBeInTheDocument();
  });

  it('at night Campaigns says when emails go out, the first page does not', async () => {
    state = withRules({ quiet: { start: '21:00', end: '09:00', now: true } });
    const { unmount } = wrap(<HoldNotice isAdmin go={vi.fn()} quiet />);
    expect(await screen.findByTestId('night-notice')).toHaveTextContent('It is quiet until 09:00');
    unmount();
    wrap(<HoldNotice isAdmin go={vi.fn()} />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('night-notice')).toBeNull();
  });

  it('the page behind has only what has no row; the old look keeps everything', async () => {
    const { unmount } = wrap(<InFrameProvider value><SettingsSection /></InFrameProvider>);
    expect(await screen.findByTestId('settings-timezone')).toBeInTheDocument();
    for (const id of ['settings-sending', 'settings-gate']) expect(screen.queryByTestId(id)).toBeNull();
    expect(within(screen.getByTestId('cap-channel')).getAllByRole('option').map((o) => o.textContent)).toEqual(['sms', 'whatsapp']);
    fireEvent.change(screen.getByTestId('gate-timezone'), { target: { value: 'Europe/Berlin' } });
    fireEvent.click(screen.getByTestId('timezone-save'));
    await waitFor(() => expect(puts).toEqual([{ url: '/settings/gate', body: { timezone: 'Europe/Berlin' } }]));
    unmount();
    wrap(<SettingsSection />);
    expect(await screen.findByTestId('settings-gate')).toBeInTheDocument();
    expect(screen.getByTestId('settings-sending')).toBeInTheDocument();
    expect(screen.queryByTestId('settings-timezone')).toBeNull();
    expect(within(screen.getByTestId('cap-channel')).getAllByRole('option')).toHaveLength(3);
  });
});
