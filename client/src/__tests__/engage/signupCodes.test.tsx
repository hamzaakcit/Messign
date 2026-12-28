import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CodeListsPanel } from '@/engage/CodeListsView';
import { readCodes, type CodeList } from '@/engage/codeListsApi';
import { JourneyEditor } from '@/engage/JourneyEditor';
import { CampaignResults } from '@/engage/popupEditor/CampaignResults';
import type { EmailPermission, PopupCampaign, SignupCode, WebsiteInstallation } from '@/engage/websiteApi';

/** PX-11: discount codes, the journey that sends them, and what a sign-up says about emails. */

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const POPUP = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const LIST = 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const installation: WebsiteInstallation = { id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified' };
const draft = { id: 'v1', version: 1, revision: 1, format: 'centered_modal', designDocument: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } }, publishedAt: null, isDraft: true, isCurrent: false };
const campaign = {
  id: POPUP, name: 'Bulten', status: 'active', audienceRule: { all: true }, trigger: { type: 'page_load' }, frequencyCaps: {}, scheduledAt: null, endsAt: null,
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', draft, current: null, variants: [],
} as unknown as PopupCampaign;
const list = (over: Partial<CodeList> = {}): CodeList => ({
  id: LIST, name: 'Hoş geldin', validDays: 14, endsOn: null, ended: false, total: 10, given: 4, left: 6, waiting: 0, createdAt: '2026-12-01T00:00:00.000Z', ...over });
const signup = (over: Partial<SignupCode> = {}): SignupCode => ({ asks: { email: true, permission: true }, journey: null, entered: 0, codes: 0, ...over });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
let calls: Array<{ url: string; method: string; body: Record<string, unknown> }>;
function mockApi(answers: Record<string, unknown>): void {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method, body: typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {} });
    const key = Object.keys(answers).find((k) => { const [m, end] = k.split(' '); return m === method && url.endsWith(end!); });
    return key ? json(answers[key]) : json({ error: 'not found' }, 404);
  }) as typeof fetch;
}
afterEach(() => { globalThis.fetch = original; });
const show = (ui: JSX.Element) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>{ui}</QueryClientProvider>);
const sent = (method: string, end: string) => calls.filter((c) => c.method === method && c.url.endsWith(end)).map((c) => c.body);

describe('discount codes', () => {
  it('reads codes as people paste them, each once', () => {
    expect(readCodes('A-1\nB-2\r\n"C-3";D-4, A-1\n\n')).toEqual(['A-1', 'B-2', 'C-3', 'D-4']);
  });

  it('adds a list, with its end as days, a day or nothing', async () => {
    mockApi({ 'GET /code-lists': { lists: [] }, 'POST /code-lists': { list: list(), added: 2, alreadyThere: 1 } });
    show(<CodeListsPanel isAdmin />);
    fireEvent.click(await screen.findByTestId('code-list-new'));
    fireEvent.change(screen.getByTestId('code-list-name'), { target: { value: 'Hoş geldin' } });
    expect(screen.getByTestId('code-list-save')).toBeDisabled();
    fireEvent.change(screen.getByTestId('code-list-codes'), { target: { value: 'A-1\nA-2\nA-3' } });
    fireEvent.change(screen.getByTestId('code-list-days'), { target: { value: '400' } });
    expect(screen.getByTestId('code-list-save')).toBeDisabled();
    fireEvent.change(screen.getByTestId('code-list-days'), { target: { value: '7' } });
    fireEvent.click(screen.getByTestId('code-list-save'));
    expect(await screen.findByText('2 codes added. 1 was already in one of your lists.')).toBeInTheDocument();
    expect(sent('POST', '/code-lists')).toEqual([{ name: 'Hoş geldin', validDays: 7, codes: ['A-1', 'A-2', 'A-3'] }]);
  });

  it('says who waits when a list is empty, and asks before removing unused codes', async () => {
    mockApi({ 'GET /code-lists': { lists: [list({ left: 0, given: 10, waiting: 3 }), list({ id: SHOP, name: 'Other' })] }, [`DELETE /code-lists/${SHOP}/unused`]: { list: list(), removed: 6 } });
    show(<CodeListsPanel isAdmin />);
    expect(await screen.findByTestId(`code-list-${LIST}`)).toHaveTextContent('3 customers are waiting for a code');
    const other = within(screen.getByTestId(`code-list-${SHOP}`));
    fireEvent.click(other.getByText('Remove unused'));
    expect(sent('DELETE', '/unused')).toEqual([]);
    fireEvent.click(other.getByTestId('code-list-remove-confirm'));
    expect(await other.findByText('6 codes removed.')).toBeInTheDocument();
  });

  it('someone who is not an admin only reads', async () => {
    mockApi({ 'GET /code-lists': { lists: [list()] } });
    show(<CodeListsPanel isAdmin={false} />);
    expect(await screen.findByTestId(`code-list-${LIST}`)).toHaveTextContent('4 given · 6 left · each code works for 14 days');
    expect(screen.queryByText('Add codes')).toBeNull();
    expect(screen.queryByTestId('code-list-new')).toBeNull();
  });
});

describe('a pop-up\'s results', () => {
  const base = { [`GET /${POPUP}/stats`]: { campaignId: POPUP, impressions: 0, uniqueImpressions: 0, clicks: 0, leads: 0, conversionRate: 0, assistedLeadCount: 0, assistedByOtherCampaigns: [], variants: [] } };
  const results = () => show(<CampaignResults installation={installation} campaign={campaign} onClose={() => undefined} onEditVariant={() => undefined} />);

  it('says for each sign-up whether it can be emailed, or why not', async () => {
    const lead = (id: string, emailPermission: EmailPermission | null) => ({ id, versionId: 'v', profileId: 'p', fields: { email: `${id}@example.com` }, createdAt: '2026-12-01T00:00:00.000Z', emailPermission });
    mockApi({ ...base, 'GET /signup-code': signup(), 'GET /leads': { leads: [lead('a', 'given'), lead('b', 'not_ticked'), lead('c', 'unsubscribed'), lead('d', null)] } });
    results();
    expect(await screen.findByTestId('popup-lead-permission-a')).toHaveTextContent('Can be emailed: ticked the box');
    expect(screen.getByTestId('popup-lead-permission-b')).toHaveTextContent('No emails: left the box empty');
    expect(screen.getByTestId('popup-lead-permission-c')).toHaveTextContent('No emails: this address unsubscribed or cannot be reached');
    expect(screen.queryByTestId('popup-lead-permission-d')).toBeNull();
    expect(screen.getByTestId('popup-results-no-permission')).toBeInTheDocument();
  });

  it('prepares the journey as a draft, and says what comes next', async () => {
    mockApi({ ...base, 'GET /leads': { leads: [] }, 'GET /signup-code': signup(), 'GET /code-lists': { lists: [list({ id: SHOP, name: 'Old', ended: true }), list()] }, 'POST /signup-code': signup({ journey: { id: 'j', running: false } }) });
    results();
    fireEvent.click(await screen.findByTestId('signup-code-set-up'));
    const lists = await screen.findByTestId('signup-code-list');
    expect(within(lists).getAllByRole('option').map((o) => o.textContent)).toEqual(['Hoş geldin: 6 left, each code works for 14 days']);
    fireEvent.click(screen.getByTestId('signup-code-save'));
    expect(await screen.findByTestId('signup-code-next')).toHaveTextContent('Nothing is sent before that.');
    expect(sent('POST', '/signup-code')).toEqual([{ listId: LIST, reminderDays: 2 }]);
  });

  it('without the permission box it says why nobody can be emailed, and offers no set-up', async () => {
    mockApi({ ...base, 'GET /leads': { leads: [] }, 'GET /signup-code': signup({ asks: { email: true, permission: false } }) });
    results();
    expect(await screen.findByTestId('signup-code-no-box')).toHaveTextContent('nobody can get an email');
    expect(screen.queryByTestId('signup-code-set-up')).toBeNull();
  });
});

describe('the journey editor', () => {
  it('starts from a pop-up, gives a code and waits until before it ends', async () => {
    mockApi({
      'GET /installations': { installations: [installation] }, 'GET /popup-campaigns': { campaigns: [campaign] }, 'GET /code-lists': { lists: [list()] },
      'GET /templates': { templates: [] }, 'GET /segments': { segments: [] }, 'POST /journeys/validate': { ok: true, errors: [] },
    });
    show(<JourneyEditor target={{ kind: 'create' }} onSaved={() => undefined} />);
    fireEvent.change(screen.getByTestId('trigger-type'), { target: { value: 'popup_answered' } });
    await waitFor(() => expect(within(screen.getByTestId('trigger-website')).getAllByRole('option')).toHaveLength(2));
    fireEvent.change(screen.getByTestId('trigger-website'), { target: { value: SHOP } });
    await waitFor(() => expect(within(screen.getByTestId('trigger-popup')).getAllByRole('option')).toHaveLength(2));
    fireEvent.change(screen.getByTestId('trigger-popup'), { target: { value: POPUP } });
    expect(screen.queryByLabelText('Holdout percent')).toBeNull();
    expect(screen.queryByTestId('add-push')).toBeNull();
    fireEvent.click(screen.getByTestId('add-code'));
    await waitFor(() => expect(within(screen.getByTestId('step-1-list')).getAllByRole('option')).toHaveLength(2));
    fireEvent.change(screen.getByTestId('step-1-list'), { target: { value: LIST } });
    fireEvent.click(screen.getByTestId('add-wait_code_end'));
    fireEvent.click(screen.getByText('Check'));
    expect(await screen.findByText('The journey is valid.')).toBeInTheDocument();
    expect(sent('POST', '/journeys/validate')[0]!.definition).toMatchObject({
      trigger: { type: 'popup_answered', website: SHOP, popup: POPUP }, holdout_percent: 0,
      steps: [{ type: 'delay' }, { type: 'code', list: LIST }, { type: 'wait_code_end', days_before: 2, at_local_time: '10:00' }] });
  });
});
