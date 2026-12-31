import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MarketingEntry } from '@/engage/MarketingEntry';
import { sendList } from '@/engage/addCustomers/importsApi';
import { doneText } from '@/engage/shell/ListProgress';
import { useLookStore } from '@/engage/shell/look';
import { setEngageLeaveGuard } from '@/engage/leaveGuard';
import { setSessionSurface } from '@/lib/productSurface';
import { useAuthStore } from '@/stores/authStore';

vi.mock('@/features/email-studio/EmailStudioRoute', () => ({ EmailStudioRoute: () => <div /> }));

/** Adding customers from a file, from the button on the Customers page to "they are in" (LW-03, ADR-063). */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const COUNTS = { rows: 3, rows_rejected: 0, merged_duplicates: 0, problems: {}, people: { added: 3, known: 0, emailable: 2, stopped: 0 } };
type Counts = Omit<typeof COUNTS, 'problems'> & { problems: Record<string, { rows: number; lines: number[] }> };
interface Sent { url: URL; body: string }
interface Server {
  /** What a check answers; an Error stands for a check that did not finish. */
  check?: (csv: string) => Partial<Counts> | Error;
  /** What the server answers when a list is really sent. */
  send?: () => Response;
  imports?: () => unknown[];
  people?: () => unknown[];
}
let sent: Sent[] = [];
let asked: string[] = [];
const checks = () => sent.filter((s) => s.url.searchParams.get('dry_run') === '1');
const lists = () => sent.filter((s) => !s.url.searchParams.has('dry_run'));

function mockApi({ check = () => ({}), send = () => json({ id: 'real-1' }, 202), imports = () => [], people = () => [] }: Server = {}): void {
  sent = []; asked = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (init?.method === 'POST' && url.pathname.endsWith('/engage/imports')) {
      sent.push({ url, body: String(init.body) });
      return url.searchParams.has('dry_run') ? json({ id: `check-${sent.length - 1}` }, 202) : send();
    }
    asked.push(url.pathname);
    const checked = /\/engage\/imports\/check-(\d+)$/.exec(url.pathname);
    if (checked) {
      const r = check(sent[Number(checked[1])]!.body);
      return json(r instanceof Error ? { status: 'failed', counts: {}, errorMessage: r.message } : { status: 'completed', counts: { ...COUNTS, ...r } });
    }
    if (url.pathname.endsWith('/engage/imports')) return json({ imports: imports() });
    if (url.pathname.endsWith('/engage/profiles')) return json({ profiles: people(), nextCursor: null });
    if (url.pathname.endsWith('/engage/segments')) return json({ segments: [] });
    if (url.pathname.includes('/installations')) return json({ installations: [], environment: 'production' });
    return json({}, 404);
  }) as typeof fetch;
}

let address = '';
function Address(): null { const l = useLocation(); address = l.pathname + l.search; return null; }
const show = (section: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[`/marketing?section=${section}`]}><Address /><MarketingEntry lucy={<div />} hub={<div />} /></MemoryRouter>
  </QueryClientProvider>,
);
const HEADER = 'E-posta;Ad Soyad;E-posta izni;İzin tarihi;Gizli not';
const FILE = `${HEADER}\na@example.com;Ayşe Kaya;evet;14.03.2026;vip\nb@example.com;Mert Polat;evet;02.05.2026;\nc@example.com;Ece Tekin;hayır;;\n`;
const give = (text: string, name = 'liste.csv') => fireEvent.change(screen.getByTestId('list-file'), { target: { files: [new File([text], name)] } });
const choose = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const line = (id: string) => screen.findByTestId(`outcome-${id}`);
const title = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
async function open(text = FILE): Promise<void> { show('customers-add'); await title('Add your customers'); give(text); await title(/Did I read them right/); }

const person = { id: 'p1', externalId: 'list_0b8e1c5e-1111-4222-8333-444455556666', name: 'Ayşe Kaya', email: 'a@example.com', emailConsent: 'granted', erased: false, createdAt: '2026-12-31T10:00:00Z', lastEventAt: null };
const record = (o: object) => ({ id: 'real-1', kind: 'profiles', status: 'running', dryRun: false, rowsTotal: 3, rowsProcessed: 0, counts: {}, errorMessage: null, createdAt: new Date().toISOString(), finishedAt: null, ...o });

beforeEach(() => {
  vi.stubEnv('VITE_PRODUCT_SURFACE', 'engage');
  localStorage.clear();
  useLookStore.setState({ look: 'new' });
  useAuthStore.setState({ isAdmin: true, user: { id: 'u1', name: 'Elif Demir', email: 'elif@example.com' } as never });
  mockApi();
});
afterEach(() => { globalThis.fetch = original; setEngageLeaveGuard(null); setSessionSurface(null); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('the way in', () => {
  it('a shop with nobody is told what to do, and gets there', async () => {
    show('customers');
    expect(await screen.findByTestId('nobody-yet')).toHaveTextContent('Nobody here yet.');
    expect(screen.queryByTestId('new-customer')).toBeNull();
    fireEvent.click(screen.getByTestId('add-your-customers'));
    expect(await title('Add your customers')).toHaveFocus();
    expect(address).toBe('/marketing?section=customers-add');
    fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Customers' }));
    await title('Customers');
  });

  it('the button offers three ways, and each leads somewhere', async () => {
    mockApi({ people: () => [person] });
    show('customers');
    const ask = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Add people' })); return within(await screen.findByRole('dialog', { name: 'Add people' })); };
    fireEvent.click((await ask()).getByTestId('add-one'));
    expect(await screen.findByTestId('customer-external-id')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    fireEvent.click((await ask()).getByTestId('add-website'));
    await waitFor(() => expect(address).toBe('/marketing?section=site-popups'));
    fireEvent.click(screen.getByTestId('menu-customers'));
    fireEvent.click((await ask()).getByTestId('add-file'));
    await title('Add your customers');
  });

  it('somebody who is not an admin can neither add nor open the address', async () => {
    useAuthStore.setState({ isAdmin: false });
    const page = show('customers');
    expect(await screen.findByTestId('nobody-yet')).toHaveTextContent('An admin of your shop can add your customers.');
    expect(screen.queryByTestId('add-your-customers')).toBeNull();
    page.unmount();
    show('customers-add');
    expect(await screen.findByTestId('admin-only')).toBeInTheDocument();
    expect(screen.queryByTestId('list-file')).toBeNull();
    expect(asked.some((a) => a.endsWith('/engage/imports')), 'the lists are for admins').toBe(false);
  });

  it('a person in the list has a name, and never an ID that Messign made up', async () => {
    mockApi({ people: () => [person, { ...person, id: 'p2', externalId: 'shop-7', name: null }, { ...person, id: 'p3', name: null }] });
    show('customers');
    const rows = (await screen.findAllByRole('row')).slice(1).map((r) => r.querySelector('td')!.textContent);
    expect(rows).toEqual(['Ayşe Kaya', 'shop-7', 'No name']);
  });
});

describe('choosing the file', () => {
  it('says what is wrong, and takes the next file', async () => {
    show('customers-add');
    await title('Add your customers');
    give('PK\u0003\u0004', 'liste.xlsx');
    expect(await screen.findByTestId('list-problem')).toHaveTextContent('save it as CSV');
    fireEvent.drop(screen.getByTestId('list-drop'), { dataTransfer: { files: [new File([FILE], 'liste.csv')] } });
    expect(await title('3 rows. Did I read them right?')).toHaveFocus();
    fireEvent.click(screen.getByTestId('list-other'));
    expect(await title('Add your customers')).toHaveFocus();
    expect(lists()).toHaveLength(0);
  });
});

describe('checking and adding', () => {
  it('shows what will happen before anything is added, and then does it', async () => {
    let imports: unknown[] = [];
    let people: unknown[] = [];
    mockApi({ imports: () => imports, people: () => people });
    await open();
    expect(screen.getByTestId('list-add')).toBeDisabled();
    expect(await line('emailable')).toHaveTextContent('2get your emailsThey said yes, with a date.');
    expect(await line('silent')).toHaveTextContent('1is added, but gets no emails');
    expect(screen.getByTestId('day-hint')).toHaveTextContent('I read “14.03.2026” as 14 March 2026.');
    expect(checks()).toHaveLength(1);
    expect(checks()[0]!.url.searchParams.get('match')).toBe('email');
    expect(checks()[0]!.body).not.toMatch(/vip|Gizli/);

    expect(screen.getByTestId('list-add')).toBeDisabled();
    expect(screen.getByTestId('list-add')).toHaveAccessibleDescription('Choose where they said yes first.');
    fireEvent.click(screen.getByLabelText('On a sign-up form'));
    expect(screen.getByTestId('list-add')).toBeEnabled();
    expect(lists(), 'nothing is added before the button').toHaveLength(0);

    imports = [record({ rowsProcessed: 1 })];
    fireEvent.click(screen.getByRole('button', { name: 'Add 3 people' }));
    await title('Customers');
    expect(lists()).toHaveLength(1);
    expect(lists()[0]!.body).toContain('a@example.com,Ayşe,Kaya,granted,');
    expect(lists()[0]!.body).toContain('On a sign-up form. File: liste.csv');
    expect(lists()[0]!.body).not.toMatch(/vip|Gizli|To be chosen/);
    expect(await screen.findByTestId('list-working')).toHaveTextContent('Adding your customers: 1 of 3');

    imports = [record({ status: 'completed', rowsProcessed: 3, counts: COUNTS })];
    people = [person];
    expect(await screen.findByTestId('list-done', undefined, { timeout: 3000 })).toHaveTextContent('3 people are in. 2 of them get your emails.');
    expect(await screen.findByText('Ayşe Kaya')).toBeInTheDocument();
  });

  it('explains every number', async () => {
    mockApi({ check: () => ({
      rows_rejected: 7, merged_duplicates: 2, people: { added: 1200, known: 1, emailable: 900, stopped: 1 },
      problems: {
        consent_evidence_missing: { rows: 1, lines: [3] }, consent_in_future: { rows: 2, lines: [4, 5] }, consent_said_no: { rows: 1, lines: [6] },
        invalid_email: { rows: 5, lines: [9, 11, 12, 13, 14] }, missing_email: { rows: 1, lines: [10] }, profile_erased: { rows: 1, lines: [1200] },
      },
    }) });
    await open(FILE.replace('hayır', 'belki'));
    const silent = await line('silent');
    for (const t of ['301are added, but get no emails', '1 yes has no date I can read.', '2 dates are in the future.', '1 person said no before', '1 answer is not clear to me, such as “belki”.']) expect(silent).toHaveTextContent(t);
    expect(await line('known')).toHaveTextContent('1of them is already here');
    expect(await line('stopped')).toHaveTextContent('1stops getting your emails');
    expect(await line('repeated')).toHaveTextContent('2rows repeat a person');
    expect(await line('left-out')).toHaveTextContent('rows 9, 10, 11, 12 and 2 more. You deleted their data before: row 1,200.');
    expect(screen.getByTestId('list-add')).toHaveTextContent('Add 1,200 people');
  });

  it('counts again after a change, and cannot add on old numbers', async () => {
    mockApi({ check: (csv) => ({ people: { added: 3, known: 0, emailable: csv.includes('granted') ? 2 : 0, stopped: 0 } }) });
    await open();
    await line('silent');
    fireEvent.click(screen.getByLabelText('At checkout in our shop'));
    expect(screen.getByTestId('list-add')).toBeEnabled();
    choose('column-yes', '');
    expect(screen.getByTestId('list-add')).toBeDisabled();
    expect(screen.getByTestId('list-outcome')).toHaveAttribute('aria-busy', 'true');
    await waitFor(() => expect(screen.getByTestId('outcome-emailable')).toHaveTextContent('0get your emailsWithout a yes I write to nobody.'));
    expect(screen.queryByLabelText('At checkout in our shop'), 'nobody said yes, so there is no "where"').toBeNull();
    expect(screen.getByTestId('list-add')).toBeEnabled();
    expect(checks()).toHaveLength(2);
  });

  it('one day for everybody: needed for a yes, and never in the future', async () => {
    await open();
    choose('column-when', '');
    expect(screen.queryByText('Where did they say yes?')).toBeNull();
    choose('list-day', '2999-01-01');
    expect(screen.getByText('This day has not come yet.')).toBeInTheDocument();
    expect(screen.queryByText('Where did they say yes?')).toBeNull();
    choose('list-day', '2026-05-01');
    expect(await screen.findByText('Where did they say yes?')).toBeInTheDocument();
    await waitFor(() => expect(checks()[checks().length - 1]!.body).toContain(`a@example.com,Ayşe,Kaya,granted,${new Date(2026, 4, 1).toISOString()}`));
    expect(checks()[checks().length - 1]!.body).toContain('c@example.com,Ece,Tekin,not_given,,');
  });

  it('a column has one meaning', async () => {
    await open();
    choose('column-name', '0');
    expect(screen.getByTestId('column-email')).toHaveValue('');
    expect(screen.getByTestId('list-missing')).toHaveTextContent('Choose the column with the email addresses first.');
    expect(screen.getByTestId('list-add')).toBeDisabled();
  });

  it('a file with nobody in it adds nobody', async () => {
    mockApi({ check: () => ({ rows_rejected: 3, people: { added: 0, known: 0, emailable: 0, stopped: 0 }, problems: { invalid_email: { rows: 3, lines: [2, 3, 4] } } }) });
    await open();
    expect(await line('left-out')).toHaveTextContent('rows 2, 3 and 4.');
    fireEvent.click(screen.getByLabelText('On a sign-up form'));
    expect(screen.getByTestId('list-missing')).toHaveTextContent('There is nobody to add in this file.');
    expect(screen.getByTestId('list-add')).toBeDisabled();
  });

  it('a check that fails says so and can be repeated', async () => {
    let broken = true;
    mockApi({ check: () => (broken ? new Error('The server stopped.') : {}) });
    await open();
    fireEvent.click(screen.getByLabelText('On a sign-up form'));
    expect(await screen.findByText(/I could not check this list/)).toHaveTextContent('The server stopped.');
    expect(screen.getByTestId('list-add')).toBeDisabled();
    broken = false;
    fireEvent.click(screen.getByTestId('list-check-again'));
    await line('emailable');
    expect(screen.getByTestId('list-add')).toBeEnabled();
  });

  it('a list that is too long for the server is not sent', async () => {
    await expect(sendList('x'.repeat(25 * 1024 * 1024 + 1), false)).rejects.toThrow('Split the file in two.');
    expect(sent).toHaveLength(0);
  });

  it('a list that did not go through stays on the screen', async () => {
    mockApi({ send: () => json({ error: 'The job queue is not available; try again shortly' }, 503) });
    await open();
    await line('emailable');
    fireEvent.click(screen.getByLabelText('On a sign-up form'));
    fireEvent.click(screen.getByTestId('list-add'));
    expect(await screen.findByText(/Your list did not go through/)).toHaveTextContent('nobody is added twice');
    expect(screen.getByTestId('list-add')).toBeEnabled();
    expect(address).toBe('/marketing?section=customers-add');
  });
});

describe('how the list is doing, for somebody who comes back', () => {
  it('shows one at work, not one that ended before', async () => {
    let imports = [record({ status: 'completed', counts: COUNTS })];
    mockApi({ imports: () => imports, people: () => [person] });
    const page = show('customers');
    await screen.findByText('Ayşe Kaya');
    await waitFor(() => expect(asked.some((a) => a.endsWith('/engage/imports'))).toBe(true));
    expect(screen.queryByTestId('list-done')).toBeNull();
    page.unmount();
    imports = [record({ dryRun: true, id: 'check-1' }), record({ rowsTotal: 2680, rowsProcessed: 1500 })];
    show('customers');
    expect(await screen.findByTestId('list-working')).toHaveTextContent('1,500 of 2,680');
  });

  it('right after sending, does not take an older list for the new one', async () => {
    let imports = [record({ id: 'old', status: 'completed', rowsTotal: 99, rowsProcessed: 99, counts: COUNTS })];
    let answer = (): void => {};
    mockApi({ imports: () => imports, people: () => [person] });
    show('customers');
    await screen.findByText('Ayşe Kaya');
    fireEvent.click(await screen.findByRole('button', { name: 'Add people' }));
    fireEvent.click(await screen.findByTestId('add-file'));
    await title('Add your customers');
    give(FILE);
    await line('emailable');
    fireEvent.click(screen.getByLabelText('On a sign-up form'));
    const answered = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method !== 'POST' && String(input).endsWith('/engage/imports')) await new Promise<void>((r) => { answer = r; });
      return answered(input, init);
    }) as typeof fetch;
    fireEvent.click(screen.getByTestId('list-add'));
    expect(await screen.findByTestId('list-working')).toHaveTextContent('Adding your customers…');
    // Somebody else's list came in after ours: the note is still about ours.
    imports = [record({ id: 'other', rowsProcessed: 0 }), record({ status: 'completed', counts: COUNTS }), ...imports];
    answer();
    expect(await screen.findByTestId('list-done')).toHaveTextContent('3 people are in.');
  });

  it('says for a day that a list is not completely in', async () => {
    const failed = (hoursAgo: number) => record({ status: 'failed', finishedAt: new Date(Date.now() - hoursAgo * 3600_000).toISOString() });
    let imports = [failed(2)];
    mockApi({ imports: () => imports, people: () => [person] });
    const page = show('customers');
    expect(await screen.findByTestId('list-failed')).toHaveTextContent('Add the same file again');
    page.unmount();
    imports = [failed(30)];
    asked = [];
    show('customers');
    await screen.findByText('Ayşe Kaya');
    await waitFor(() => expect(asked.some((a) => a.endsWith('/engage/imports'))).toBe(true));
    expect(screen.queryByTestId('list-failed')).toBeNull();
  });

  it.each([
    [{ added: 2680, known: 0, emailable: 2310 }, '2,680 people are in. 2,310 of them get your emails.'],
    [{ added: 1, known: 0, emailable: 1 }, '1 person is in. They get your emails.'],
    [{ added: 0, known: 5, emailable: 5 }, '5 people are up to date. All of them get your emails.'],
    [{ added: 1, known: 1, emailable: 1 }, '1 new person is in, and 1 person you already had is up to date. 1 of them gets your emails.'],
    [{ added: 3, known: 0, emailable: 0 }, '3 people are in. Nobody in this list gets your emails yet.'],
  ])('%j', (people, text) => { expect(doneText(people)).toBe(text); });
});
