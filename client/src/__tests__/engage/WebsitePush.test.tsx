import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EngageHub } from '@/engage/EngageHub';
import { trackCode } from '@/engage/websiteApi';
import { useAuthStore } from '@/stores/authStore';
import { parseTrackCommand } from '../../../../sdk/src/schema';

/**
 * Phase 7e: the push campaign builder and reporting view. The API is faked.
 */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
interface Call { url: string; method: string; body: unknown }
let calls: Call[];
const original = globalThis.fetch;

function mockApi(handler: (url: string, method: string, body: unknown) => Response | Promise<Response>) {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as unknown : undefined;
    calls.push({ url, method, body });
    return handler(url, method, body);
  }) as typeof fetch;
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
function renderHub() {
  return render(
    <QueryClientProvider client={client()}>
      <MemoryRouter initialEntries={['/marketing']}><EngageHub /></MemoryRouter>
    </QueryClientProvider>,
  );
}

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const shopInstallation = { id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified' };

function campaign(over: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111', name: 'Sale', title: 'Big sale', body: null,
    iconUrl: null, imageUrl: null, destinationUrl: null, actions: [], audienceRule: { all: true },
    status: 'scheduled', scheduledAt: '2026-01-01T00:00:00.000Z', timezone: 'UTC', createdAt: '2026-01-01T00:00:00.000Z',
    sendCounts: { queued: 3, sending: 0, accepted: 0, failed: 0, clicked: 0 },
    clicks: { totalClicks: 0, uniqueClickedSends: 0, clickThroughRate: null, byAction: {} },
    receipts: { received: 0, closed: 0 },
    heldReason: null, expiredSends: 0, limitedSends: 0, quietSends: 0, visitorTime: false,
    ...over,
  };
}

const LIMITS = { quietHours: { start: '22:00', end: '09:00' }, weeklyMax: 3, timeZone: 'Europe/Istanbul' };

const ENDS = { subscribed: 0, refused: 0, unanswered: 0, home_screen: 0, no_file: 0, failed: 0, unknown: 0 };
const NOBODY = { shown: 0, pressed: 0, ends: ENDS };
const OPT_IN = { days: 30, askAgainDays: 14, subscribers: { now: 0, added: 0, ended: 0, renewed: 0 }, total: NOBODY, popups: [], ownButton: null };

const NO_WELCOME = { on: false, journeyId: null, content: null, simple: true, results: { waiting: 0, sent: 0, received: 0, clicked: 0, notSent: 0 }, heldReason: null };

const NO_REMINDER = { ...NO_WELCOME, afterMinutes: null, reports: { cart: null, order: null }, closedFirst: 0 };

function lists(url: string, method: string): Response | null {
  if (url.includes('/push-audience-estimate') && method === 'POST') return json({ estimate: 3, atLimit: 0, quiet: 0 });
  if (method !== 'GET') return null;
  if (url.includes('/engage/profiles')) return json({ profiles: [], nextCursor: null });
  if (url.endsWith('/engage/templates')) return json({ templates: [] });
  if (url.endsWith('/engage/segments')) return json({ segments: [] });
  if (url.endsWith('/engage/journeys')) return json({ journeys: [] });
  if (url.includes('/engage/settings/attention')) return json({ items: [] });
  if (url.includes('/engage/website/visitors')) return json({ visitors: [], nextCursor: null });
  if (url.endsWith('/push-limits')) return json(LIMITS);
  if (url.includes('/push-opt-in')) return json(OPT_IN);
  if (url.endsWith('/push-welcome')) return json(NO_WELCOME);
  if (url.endsWith('/push-cart')) return json(NO_REMINDER);
  if (url.includes('/engage/website/installations')) return json({ installations: [shopInstallation] });
  return null;
}

async function openPush(): Promise<void> {
  fireEvent.click(screen.getByTestId('hub-tab-website'));
  fireEvent.click(await screen.findByTestId('website-area-push'));
  fireEvent.click(await screen.findByTestId(`installation-${SHOP}`));
  await screen.findByTestId('website-push');
}

beforeEach(() => { useAuthStore.setState({ isAdmin: true }); });
afterEach(() => { globalThis.fetch = original; });

describe('website push campaigns', () => {
  it('asks to pick an installation first', async () => {
    mockApi((url, method) => lists(url, method) ?? json({}, 404));
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    fireEvent.click(await screen.findByTestId('website-area-push'));
    expect(await screen.findByTestId('push-choose-installation')).toBeInTheDocument();
  });

  it('shows an empty state with no campaigns, and the list once one exists', async () => {
    mockApi((url, method) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [campaign()] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    expect(await screen.findByTestId(`push-campaign-${campaign().id}`)).toHaveTextContent('Sale');
    expect(screen.getByTestId(`push-campaign-${campaign().id}`)).toHaveTextContent('Scheduled');
  });

  it('shows an empty state when there are no campaigns yet', async () => {
    mockApi((url, method) => {
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    expect(await screen.findByText(/No push campaigns yet/)).toBeInTheDocument();
  });

  // ---------------------------------------------------------------------------------------------------------------
  // The composer (PX-06): everything is kept as a draft, and only a confirmed "send" lets it go.
  // ---------------------------------------------------------------------------------------------------------------
  const DRAFT = campaign().id;
  const LOOK = { iconUrl: 'https://cdn.shop.com/icon.png' };
  /** Answers like the server: the saved content comes back as a draft. */
  function composerApi(over: { estimate?: number; atLimit?: number; quiet?: number; send?: () => Response; look?: object | null; drafts?: object[]; texts?: () => Response } = {}): void {
    let drafts = over.drafts ?? [];
    mockApi((url, method, body) => {
      if (url.includes('/push-audience-estimate')) return json({ estimate: over.estimate ?? 1240, atLimit: over.atLimit ?? 0, quiet: over.quiet ?? 0 });
      if (url.endsWith('/brand-look')) return json({ look: over.look ?? null });
      if (url.includes('/push-ai-texts')) return over.texts?.() ?? json({}, 404);
      if (url.endsWith(`/push-campaigns/${DRAFT}/send`)) return over.send?.() ?? json({ campaign: campaign(), recipientsQueued: 1240 });
      if (url.endsWith(`/push-campaigns/${DRAFT}`) && method === 'DELETE') { drafts = []; return json({ deleted: true }); }
      if (url.includes('/push-campaigns') && (method === 'POST' || method === 'PUT')) {
        const kept = campaign({ status: 'draft', scheduledAt: null, ...(body as object) });
        drafts = [kept];
        return method === 'PUT' ? json(kept) : json({ campaign: kept, recipientsQueued: 0 }, 201);
      }
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: drafts });
      return lists(url, method) ?? json({}, 404);
    });
  }
  const type = (id: string, value: string): void => { fireEvent.change(screen.getByTestId(id), { target: { value } }); };
  const click = (id: string): void => { fireEvent.click(screen.getByTestId(id)); };
  const posts = (part: string): Call[] => calls.filter((c) => (c.method === 'POST' || c.method === 'PUT') && c.url.endsWith(part));
  async function compose(title?: string): Promise<void> {
    renderHub();
    await openPush();
    click('push-new');
    await screen.findByTestId('push-title');
    if (title) type('push-title', title);
  }

  /** The button waits for the number. */
  async function sendIt(): Promise<void> {
    click('push-submit');
    await screen.findByText(/^Send to/);
    click('push-confirm-send');
  }

  it('asks before it sends, with the number of subscribers, and sends once', async () => {
    composerApi();
    await compose('Autumn sale is live');
    click('push-submit');
    expect(await screen.findByText('Send to 1,240 subscribers now?')).toBeInTheDocument();
    expect(posts('/push-campaigns')).toHaveLength(0); // the question alone does nothing
    click('push-confirm-send');
    expect(await screen.findByTestId('push-note')).toHaveTextContent('On its way to 1,240 subscribers.');
    expect(posts('/push-campaigns')[0]!.body).toEqual({
      draft: true, name: 'Autumn sale is live', title: 'Autumn sale is live', destinationUrl: 'https://shop.example/', actions: [],
    });
    expect(posts('/send')).toHaveLength(1);
  });

  it('sends two texts to a part, and says before that how much the test can show (PX-13)', async () => {
    composerApi();
    await compose('Autumn sale is live');
    click('push-test-add');
    expect(await screen.findByTestId('push-test-advice')).toHaveTextContent('About 310 get each text. If about 5 in 100 click.');
    click('push-submit');
    expect(screen.getByTestId('push-problem')).toHaveTextContent('Write the title of text B');
    type('push-test-title-b', '20% off every novel');
    type('push-test-percent', '20');
    type('push-test-wait', '8');
    click('push-show-b');
    expect(screen.getByTestId('push-show-b')).toHaveAttribute('aria-pressed', 'true');
    click('push-submit');
    expect(await screen.findByTestId('push-confirm-test')).toHaveTextContent('The other 992 wait. 8 hours after');
    click('push-confirm-send');
    expect(await screen.findByTestId('push-note')).toHaveTextContent('The test goes first, and the others get it after the result.');
    expect(posts('/push-campaigns')[0]!.body).toMatchObject({ title: 'Autumn sale is live', test: { title: '20% off every novel', percent: 20, waitHours: 8 } });
  });

  it('shows that a test is running while the rest waits for it (PX-13)', async () => {
    const fig = { sent: 5, clicked: 0 };
    const test = { title: 'B', body: null, percent: 50, waitHours: 4, a: fig, b: fig, rest: { waiting: 10, a: { sent: 0, clicked: 0 }, b: { sent: 0, clicked: 0 } }, decidesAt: '2031-01-01T10:00:00.000Z', decidedAt: null, result: null, laterWinner: null };
    const running = campaign({ test, sendCounts: { queued: 10, sending: 0, accepted: 10, failed: 0, clicked: 0 } });
    mockApi((url, method) => {
      if (url.endsWith(`/push-campaigns/${DRAFT}`)) return json(running);
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [running] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    const row = await screen.findByTestId(`push-campaign-${DRAFT}`);
    expect(row).toHaveTextContent('Two textsTest running');
    fireEvent.click(within(row).getByRole('button'));
    expect(await screen.findByTestId('push-test-outcome')).toHaveTextContent('Until then neither text counts as better.');
    expect(row).toHaveTextContent('Waiting for the test result10 · 50%');
    expect(row).not.toHaveTextContent('Waiting0');
    expect(row).toHaveTextContent('Big sale');
    fireEvent.click(within(row).getByTestId('push-show-b'));
    expect(within(row).getByTestId('push-show-b')).toHaveAttribute('aria-pressed', 'true');
  });

  it('fills both texts from one list of the AI, and tests the one in the preview', async () => {
    composerApi({ texts: () => json({ versions: [{ name: 'N', title: 'One', body: 'First', buttons: [] }, { name: 'M', title: 'Two', body: 'Second', buttons: ['Go'] }], leftOut: 0 }) });
    await compose();
    click('push-test-add');
    click('push-ai-open');
    type('push-ai-brief', 'All novels are cheaper until Sunday.');
    click('push-ai-write');
    fireEvent.click(await screen.findByTestId('push-ai-use-0'));
    click('push-ai-use-b-1');
    expect(screen.getByTestId('push-title')).toHaveValue('One');
    expect(screen.getByTestId('push-test-title-b')).toHaveValue('Two');
    expect(screen.queryByTestId('push-button-0')).toBeNull(); // the buttons belong to both texts, so B does not bring its own
    click('push-test-open');
    expect(screen.getByText('Send a test notification: text B')).toBeInTheDocument();
    click('push-test-remove');
    expect(screen.getByText('Send a test notification')).toBeInTheDocument();
  });

  it('takes the question back when the text changes', async () => {
    composerApi();
    await compose('Sale');
    click('push-submit');
    await screen.findByTestId('push-confirm-send');
    type('push-title', 'Another text');
    expect(screen.queryByTestId('push-confirm')).toBeNull();
  });

  it('does not offer to send to nobody', async () => {
    composerApi({ estimate: 0 });
    await compose('Sale');
    click('push-submit');
    expect(await screen.findByText('Nobody would get this now.')).toBeInTheDocument();
    expect(screen.queryByTestId('push-confirm-send')).toBeNull();
  });

  it('schedules on the clock of the person, and refuses a time that has passed', async () => {
    composerApi({ send: () => json({ campaign: campaign({ scheduledAt: '2031-05-04T07:30:00.000Z' }), recipientsQueued: 1 }) });
    await compose('Sale');
    click('push-later');
    click('push-submit');
    expect(screen.getByTestId('push-problem')).toHaveTextContent('Choose when it goes out.');
    type('push-scheduled-at', '2020-01-01T10:00');
    click('push-submit');
    expect(screen.getByTestId('push-problem')).toHaveTextContent('That time has passed.');
    type('push-scheduled-at', '2031-05-04T10:30');
    click('push-submit');
    expect(await screen.findByText(/^Send to 1,240 subscribers on .*2031/)).toBeInTheDocument();
    click('push-confirm-send');
    expect(await screen.findByTestId('push-note')).toHaveTextContent(/Scheduled for .*2031.*, to 1 subscriber\./);
    expect((posts('/push-campaigns')[0]!.body as { scheduledAt: string }).scheduledAt).toBe(new Date('2031-05-04T10:30').toISOString());
  });

  it('writes pages the short way, for the notification and for each button', async () => {
    composerApi();
    await compose('Sale');
    expect(screen.getByTestId('push-page-opens')).toHaveTextContent('Opens your home page.');
    type('push-page', 'sale');
    expect(screen.getByTestId('push-page-opens')).toHaveTextContent('Opens https://shop.example/sale');
    click('push-add-button');
    click('push-add-button');
    expect(screen.queryByTestId('push-add-button')).toBeNull(); // no browser shows more than two
    type('push-button-label-0', 'Shoes');
    type('push-button-page-0', 'https://shop.example/shoes?a=1');
    expect(screen.getByTestId('push-button-file')).toBeInTheDocument();
    click('push-save-draft');
    expect(screen.getByTestId('push-problem')).toHaveTextContent('Write what each button says, or remove it.');
    type('push-button-label-1', 'Everything');
    click('push-save-draft');
    expect(await screen.findByTestId('push-saved')).toHaveTextContent('Nobody gets it until you send it.');
    expect(posts('/push-campaigns')[0]!.body).toMatchObject({
      destinationUrl: 'https://shop.example/sale',
      actions: [{ action: 'button_1', title: 'Shoes', url: 'https://shop.example/shoes?a=1' }, { action: 'button_2', title: 'Everything' }],
    });
    expect(posts('/send')).toHaveLength(0);
  });

  it.each(['https://other.example/sale', 'www.other.example', '//other.example/x y', 'javascript:alert(1)'])('refuses the page %s', async (page) => {
    composerApi();
    await compose('Sale');
    type('push-page', page);
    expect(screen.getByTestId('push-page-opens')).toHaveTextContent('This must be a page on https://shop.example.');
    click('push-save-draft');
    expect(screen.getByTestId('push-problem')).toBeInTheDocument();
    expect(posts('/push-campaigns')).toHaveLength(0);
  });

  it("starts with the website's own icon, which can be left out", async () => {
    composerApi({ look: LOOK });
    await compose('Sale');
    expect(await screen.findByText("Website icon")).toBeInTheDocument();
    click('push-save-draft');
    await screen.findByTestId('push-saved');
    expect(posts('/push-campaigns')[0]!.body).toMatchObject(LOOK);
    click('push-icon-none');
    click('push-save-draft');
    await waitFor(() => expect(posts(DRAFT)).toHaveLength(1)); // the same draft, not a second one
    expect(posts(DRAFT)[0]!.body).not.toHaveProperty('iconUrl');
    await screen.findByTestId('push-icon-own');
  });

  it('opens a draft where it was left, and deletes it only after asking', async () => {
    composerApi({ drafts: [campaign({
      status: 'draft', scheduledAt: '2031-05-04T07:30:00.000Z', name: 'My list name', body: 'Text', destinationUrl: 'https://shop.example/sale',
      actions: [{ action: 'button_1', title: 'Shoes', url: 'https://shop.example/shoes' }, { action: 'button_2', title: 'All' }],
      audienceRule: { performed_event: { name: 'add_to_cart', withinDays: 5 } },
    })] });
    renderHub();
    await openPush();
    const row = await screen.findByTestId(`push-campaign-${DRAFT}`);
    expect(row).not.toHaveTextContent('recipient');
    fireEvent.click(within(row).getByRole('button'));
    expect(await screen.findByTestId('push-title')).toHaveValue('Big sale');
    expect(screen.getByTestId('push-name')).toHaveValue('My list name');
    expect(screen.getByTestId('push-page')).toHaveValue('/sale');
    expect(screen.getByTestId('push-button-page-0')).toHaveValue('/shoes');
    expect(screen.getByTestId('push-button-page-1')).toHaveValue('');
    expect(screen.getByLabelText('Event name')).toHaveValue('add_to_cart');
    expect(new Date((screen.getByTestId('push-scheduled-at') as HTMLInputElement).value).toISOString()).toBe('2031-05-04T07:30:00.000Z');
    expect(screen.getByTestId('push-save-draft')).toBeDisabled(); // nothing changed yet
    click('push-delete');
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    click('push-delete-confirm');
    expect(await screen.findByText(/No push campaigns yet/)).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
  });

  it('does not lose unsaved work by closing or by going to another area', async () => {
    composerApi();
    await compose('Sale');
    click('push-close');
    expect(screen.getByTestId('push-leave')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Keep writing'));
    click('website-area-setup');
    expect(await screen.findByTestId('consent-discard-guard')).toHaveTextContent('This notification has edits that are not saved.');
    click('consent-keep');
    expect(screen.getByTestId('push-title')).toHaveValue('Sale');
  });

  it('keeps the text as a draft when the server refuses to send, and says why', async () => {
    composerApi({ send: () => json({ error: 'nope', code: 'category_not_published' }, 409) });
    await compose('Sale');
    await sendIt();
    expect(await screen.findByText(/does not include website_marketing/)).toBeInTheDocument();
    expect(screen.getByText('It was not sent. Your text is kept as a draft.')).toBeInTheDocument();
    await sendIt();
    await waitFor(() => expect(posts('/send')).toHaveLength(2));
    expect(posts('/push-campaigns')).toHaveLength(1); // tried again with the same draft
  });

  it('puts the chosen AI text into the form, and keeps the pages', async () => {
    composerApi({ texts: () => json({ leftOut: 1, versions: [
      { name: 'Hafta sonu', title: 'Kitaplarda %20 indirim', body: 'Hafta sonu bütün kitaplar.', buttons: [] },
      { name: 'Romanlar', title: 'Kitap zamanı', body: '', buttons: ['Romanlar', 'Çocuk'] },
    ] }) });
    await compose();
    click('push-add-button');
    type('push-button-page-0', '/romanlar');
    click('push-ai-open');
    type('push-ai-brief', 'Hafta sonu tüm kitaplarda %20 indirim');
    click('push-ai-write');
    expect(await screen.findByTestId('push-ai-versions')).toHaveTextContent('Buttons: Romanlar, Çocuk');
    expect(screen.getByText(/One text was left out/)).toBeInTheDocument();
    click('push-ai-use-1');
    expect(screen.getByTestId('push-title')).toHaveValue('Kitap zamanı');
    expect(screen.getByTestId('push-name')).toHaveValue('Romanlar');
    expect(screen.getByTestId('push-button-label-1')).toHaveValue('Çocuk');
    expect(screen.getByTestId('push-button-page-0')).toHaveValue('/romanlar');
    expect(posts('/push-ai-texts')[0]!.body).toEqual({ brief: 'Hafta sonu tüm kitaplarda %20 indirim', language: 'tr' });
    expect(posts('/push-campaigns')).toHaveLength(0);
  });

  it('shows on each device only what that device shows', async () => {
    composerApi({ drafts: [campaign({ status: 'draft', imageUrl: 'https://cdn.shop.com/wide.png', actions: [{ action: 'button_1', title: 'Shoes' }] })] });
    renderHub();
    await openPush();
    fireEvent.click(within(await screen.findByTestId(`push-campaign-${DRAFT}`)).getByRole('button'));
    const seen = async (device: string): Promise<[boolean, boolean]> => {
      fireEvent.click(await screen.findByTestId(`push-preview-${device}`));
      const box = screen.getByTestId('push-preview');
      expect(box).toHaveTextContent('Big sale');
      return [box.querySelector('img[src*="wide"]') !== null, box.textContent!.includes('Shoes')];
    };
    expect(await seen('mac')).toEqual([false, true]);
    expect(await seen('windows')).toEqual([true, true]);
    expect(await seen('android')).toEqual([true, true]);
    expect(await seen('iphone')).toEqual([false, false]);
  });

  it('builds a custom audience and counts it while it changes', async () => {
    composerApi({ estimate: 7 });
    await compose('Still thinking it over?');
    expect(await screen.findByTestId('push-audience-estimate')).toHaveTextContent('7 subscribers right now');
    click('audience-custom');
    click('audience-add-condition');
    const row = screen.getByTestId('audience-condition');
    fireEvent.change(within(row).getByLabelText('Condition type'), { target: { value: 'performed_event' } });
    click('push-save-draft');
    expect(screen.getByTestId('push-problem')).toHaveTextContent('Fix the audience condition');
    fireEvent.change(within(row).getByLabelText('Event name'), { target: { value: 'add_to_cart' } });
    fireEvent.change(within(row).getByLabelText('Days'), { target: { value: '5' } });
    const rule = { performed_event: { name: 'add_to_cart', withinDays: 5 } };
    await waitFor(() => expect(posts('/push-audience-estimate').at(-1)!.body).toEqual({ audienceRule: rule }), { timeout: 2000 });
    click('push-save-draft');
    await screen.findByTestId('push-saved');
    expect(posts('/push-campaigns')[0]!.body).toMatchObject({ audienceRule: rule });
  });

  it('needs a title', async () => {
    composerApi();
    await compose();
    click('push-submit');
    expect(screen.getByTestId('push-problem')).toHaveTextContent('Write a title first.');
    expect(posts('/push-campaigns')).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------------------------------------------
  // Quiet hours and the weekly limit (PX-07)
  // ---------------------------------------------------------------------------------------------------------------
  it('says before it sends who is left out and who gets it later', async () => {
    composerApi({ atLimit: 40, quiet: 1000 });
    await compose('Sale');
    click('push-submit');
    expect(await screen.findByText('Send to 1,200 subscribers now?')).toBeInTheDocument();
    expect(screen.getByTestId('push-confirm-limit')).toHaveTextContent('40 subscribers more would fit, but already got 3 notifications within a week, so they are left out.');
    expect(screen.getByTestId('push-confirm-quiet')).toHaveTextContent('It is quiet time for 1,000 of them now. They get it at 09:00, on their own clock.');
    click('push-confirm-send');
    expect(await screen.findByTestId('push-note')).toHaveTextContent('On its way to 1,200 subscribers. For 1,000 of them it arrives when their quiet hours end.');
  });

  it('does not offer to send when everyone already got enough', async () => {
    composerApi({ estimate: 5, atLimit: 5 });
    await compose('Sale');
    click('push-submit');
    expect(await screen.findByText('Nobody would get this now.')).toBeInTheDocument();
    expect(screen.getByTestId('push-confirm-limit')).toHaveTextContent('Everyone who fits already got 3 notifications within a week.');
    expect(screen.queryByTestId('push-confirm-send')).toBeNull();
  });

  it('can mean the hour on the clock of each visitor', async () => {
    composerApi({ send: () => json({ campaign: campaign({ visitorTime: true }), recipientsQueued: 1240 }) });
    await compose('Sale');
    click('push-later');
    type('push-scheduled-at', '2031-05-04T10:30');
    click('push-visitor-time');
    click('push-submit');
    expect(await screen.findByText(/^Send to 1,240 subscribers on .*, on their own clock\?$/)).toBeInTheDocument();
    const when = { scheduledAt: new Date('2031-05-04T10:30').toISOString(), visitorTime: true, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    expect(posts('/push-audience-estimate').at(-1)!.body).toMatchObject(when);
    click('push-confirm-send');
    expect(await screen.findByTestId('push-note')).toHaveTextContent('on each visitor’s own clock, to 1,240 subscribers.');
    expect(posts('/push-campaigns')[0]!.body).toMatchObject(when);
  });

  it('shows on a campaign who waits and who was left out, apart from what failed', async () => {
    const mixed = campaign({ sendCounts: { queued: 2, sending: 0, accepted: 5, failed: 3, clicked: 0 }, limitedSends: 2, quietSends: 2 });
    mockApi((url, method) => {
      if (url.includes(`/push-campaigns/${mixed.id}`)) return json(mixed);
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [mixed] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    const row = await screen.findByTestId(`push-campaign-${mixed.id}`);
    expect(row).toHaveTextContent('Quiet hours');
    fireEvent.click(within(row).getByRole('button'));
    const detail = await screen.findByTestId('push-detail');
    expect(detail).toHaveTextContent('Left out by the weekly limit2 · 20%');
    expect(detail).toHaveTextContent('Not sent1 · 10%');
    expect(screen.getByTestId('push-quiet-sends')).toHaveTextContent('2 subscribers in quiet hours: they get it when those end.');
  });

  it('changes quiet hours and the weekly limit, and keeps the form open when the server refuses', async () => {
    let limits: object = LIMITS;
    let refuse = true;
    mockApi((url, method, body) => {
      if (url.endsWith('/push-limits') && method === 'PUT') {
        if (refuse) return json({ error: 'Not now', code: 'x' }, 400);
        limits = { ...(body as object), timeZone: 'Europe/Istanbul' };
        return json(limits);
      }
      if (url.includes('/push-campaigns')) return json({ campaigns: [] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    expect(await screen.findByTestId('push-limits-summary')).toHaveTextContent("Nothing arrives from 22:00 to 09:00, on each visitor's own clock · at most 3 a week for one subscriber");
    click('push-limits-edit');
    type('push-weekly-max', '0');
    expect(screen.getByTestId('push-limits-problem')).toHaveTextContent('Choose a number from 1 to 50.');
    expect(screen.getByTestId('push-limits-save')).toBeDisabled();
    type('push-weekly-max', '5');
    type('push-quiet-end', '22:00');
    expect(screen.getByTestId('push-limits-problem')).toHaveTextContent('Choose two different hours.');
    type('push-quiet-end', '08:30');
    click('push-limits-save');
    expect(await screen.findByText('Not now')).toBeInTheDocument();
    refuse = false;
    click('push-limits-save');
    await waitFor(() => expect(screen.queryByTestId('push-limits-save')).toBeNull());
    expect(screen.getByTestId('push-limits-summary')).toHaveTextContent('from 22:00 to 08:30');
    click('push-limits-edit');
    click('push-quiet');
    click('push-limited');
    click('push-limits-save');
    await waitFor(() => expect(screen.getByTestId('push-limits-summary')).toHaveTextContent('Notifications arrive at any hour · no weekly limit'));
    expect(calls.filter((c) => c.method === 'PUT').at(-1)!.body).toEqual({ quietHours: null, weeklyMax: null });
  });

  it('names the buttons in the figures', async () => {
    const done = campaign({ status: 'completed', actions: [{ action: 'button_1', title: 'Shoes' }], sendCounts: { queued: 0, sending: 0, accepted: 0, failed: 0, clicked: 2 }, clicks: { totalClicks: 2, uniqueClickedSends: 2, clickThroughRate: 1, byAction: { button_1: 2 } } });
    mockApi((url, method) => {
      if (url.includes(`/push-campaigns/${done.id}`)) return json(done);
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [done] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(within(await screen.findByTestId(`push-campaign-${done.id}`)).getByRole('button'));
    expect(await screen.findByTestId('push-click-metrics')).toHaveTextContent('Button “Shoes”: 2 clicks');
  });

  it('expands a campaign to show its send breakdown', async () => {
    mockApi((url, method) => {
      if (url.includes(`/push-campaigns/${campaign().id}`) && method === 'GET') return json(campaign({ sendCounts: { queued: 1, sending: 0, accepted: 2, failed: 0, clicked: 1 }, receipts: { received: 2, closed: 1 } }));
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [campaign()] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(within(await screen.findByTestId(`push-campaign-${campaign().id}`)).getByRole('button'));
    const detail = await screen.findByTestId('push-detail');
    expect(detail).toHaveTextContent('Waiting1 · 25%');
    expect(detail).toHaveTextContent('Sent3 · 75%');
    expect(detail).toHaveTextContent('Reached the browser2 · 67%');
    expect(detail).toHaveTextContent('Clicked1 · 33%');
    expect(detail).toHaveTextContent('Closed without a click1 · 33%');
    expect(screen.getByTestId('push-delivery-note')).toHaveTextContent('can still hide');
    fireEvent.click(screen.getByTestId('push-help-toggle'));
    fireEvent.click(screen.getByTestId('push-help-windows'));
    expect(screen.getByTestId('push-help')).toHaveTextContent('Do not disturb');
    expect(screen.getByTestId('push-cancel')).toBeInTheDocument();
  });

  it('cancels a campaign after confirming', async () => {
    let status = 'scheduled';
    mockApi((url, method) => {
      if (url.includes('/cancel') && method === 'POST') { status = 'canceled'; return json(campaign({ status })); }
      if (url.includes(`/push-campaigns/${campaign().id}`) && method === 'GET') return json(campaign({ status }));
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [campaign({ status })] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    fireEvent.click(within(await screen.findByTestId(`push-campaign-${campaign().id}`)).getByRole('button'));
    fireEvent.click(await screen.findByTestId('push-cancel'));
    fireEvent.click(await screen.findByTestId('push-cancel-confirm'));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.includes('/cancel'))).toBe(true));
  });

  it('says that a campaign is on hold and why, and how many sends expired', async () => {
    const held = campaign({ heldReason: 'tenant_send_disabled', expiredSends: 2 });
    mockApi((url, method) => {
      if (url.includes(`/push-campaigns/${held.id}`) && method === 'GET') return json(held);
      if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [held] });
      return lists(url, method) ?? json({}, 404);
    });
    renderHub();
    await openPush();
    const row = await screen.findByTestId(`push-campaign-${held.id}`);
    expect(row).toHaveTextContent('On hold');
    fireEvent.click(within(row).getByRole('button'));

    expect(await screen.findByTestId('push-held')).toHaveTextContent('Sending is off for your organization');
    expect(screen.getByTestId('push-expired')).toHaveTextContent('2 not sent');
  });

  describe('after a test', () => {
    const SUB = '22222222-2222-4222-8222-222222222222';
    const TEST = '33333333-3333-4333-8333-333333333333';
    type Progress = { receivedAt: string | null; clickedAt: string | null; closedAt: string | null };
    const none: Progress = { receivedAt: null, clickedAt: null, closedAt: null };

    async function sendTest(progress: () => Progress, testId: string | null = TEST): Promise<void> {
      mockApi((url, method) => {
        if (url.includes('/push-test-candidates')) return json({ candidates: [{ id: SUB, browserHint: 'chrome', createdAt: '2026-01-01T00:00:00.000Z', lastDeliveredAt: null }] });
        if (url.includes('/push-test-send') && method === 'POST') return json({ status: 'accepted', testId });
        if (url.includes(`/push-tests/${TEST}`)) return json(progress());
        if (url.includes('/push-campaigns') && method === 'GET') return json({ campaigns: [] });
        return lists(url, method) ?? json({}, 404);
      });
      renderHub();
      await openPush();
      fireEvent.click(screen.getByTestId('push-new'));
      fireEvent.change(await screen.findByTestId('push-title'), { target: { value: 'Sale' } });
      fireEvent.click(screen.getByTestId('push-test-open'));
      fireEvent.change(await screen.findByTestId('push-test-subscription'), { target: { value: SUB } });
      fireEvent.click(screen.getByTestId('push-test-send'));
      await screen.findByTestId('push-test-result');
    }

    it('says when the browser received it, asks whether it was visible, and explains what hides it', async () => {
      await sendTest(() => ({ ...none, receivedAt: '2026-01-01T00:00:00.000Z' }));
      await waitFor(() => expect(screen.getByTestId('push-test-result')).toHaveTextContent('The browser received it'));
      fireEvent.click(await screen.findByTestId('push-seen-no'));
      fireEvent.click(screen.getByTestId('push-help-mac'));
      expect(screen.getByTestId('push-help')).toHaveTextContent('System Settings');
      expect(screen.queryByTestId('push-help-unconfirmed')).not.toBeInTheDocument(); // the browser did its part
    });

    it('needs no question when the notification was clicked', async () => {
      await sendTest(() => ({ ...none, receivedAt: '2026-01-01T00:00:00.000Z', clickedAt: '2026-01-01T00:00:05.000Z' }));
      await waitFor(() => expect(screen.getByTestId('push-test-result')).toHaveTextContent('It works'));
      expect(screen.queryByTestId('push-seen-no')).not.toBeInTheDocument();
    });

    it('still asks when nothing can be followed', async () => {
      await sendTest(() => none, null);
      expect(screen.getByTestId('push-test-result')).toHaveTextContent('cannot follow');
      fireEvent.click(screen.getByTestId('push-seen-yes'));
      expect(screen.getByTestId('push-test-result')).toHaveTextContent('It works');
      expect(calls.some((c) => c.url.includes('/push-tests/'))).toBe(false);
    });

    it('does not claim that a silent browser received it, and names the older file', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        await sendTest(() => none);
        expect(screen.getByTestId('push-test-result')).toHaveTextContent('Waiting for the browser');
        expect(screen.queryByTestId('push-seen-no')).not.toBeInTheDocument();
        await vi.advanceTimersByTimeAsync(16_000);
        await waitFor(() => expect(screen.getByTestId('push-test-result')).toHaveTextContent('has not confirmed'));
        fireEvent.click(screen.getByTestId('push-seen-no'));
        expect(screen.getByTestId('push-help-unconfirmed')).toHaveTextContent('current notification file');
      } finally {
        vi.useRealTimers();
      }
    });
  });
});

describe('how visitors subscribe', () => {
  const A = { campaignId: 'a', name: 'Welcome offer', shown: 180, pressed: 36, ends: { ...ENDS, subscribed: 20, refused: 9, unanswered: 5, unknown: 2 } };
  const B = { campaignId: 'b', name: 'Footer offer', shown: 20, pressed: 4, ends: { ...ENDS, subscribed: 1, home_screen: 3 } };
  const total = { shown: 200, pressed: 40, ends: { ...ENDS, subscribed: 21, refused: 9, unanswered: 5, home_screen: 3, unknown: 2 } };
  const FULL = { ...OPT_IN, subscribers: { now: 1204, added: 30, ended: 4, renewed: 2 }, total, popups: [A, B], ownButton: { shown: 1, pressed: 1, ends: { ...ENDS, no_file: 1 } } };
  const serve = (optIn: object) => mockApi((url, method, body) => {
    if (url.endsWith('/push-opt-in') && method === 'PUT') return json(body);
    if (url.includes('/push-opt-in')) return json(optIn);
    if (url.endsWith('/push-campaigns')) return json({ campaigns: [] });
    return lists(url, method) ?? json({}, 404);
  });

  it('shows each step, and where the others stopped, the biggest group first', async () => {
    serve(FULL);
    renderHub();
    await openPush();
    const card = await screen.findByTestId('push-opt-in');
    expect(within(card).getByTestId('push-opt-in-subscribers')).toHaveTextContent('1,204 subscribers now · 30 new and 4 ended in 30 days · 2 renewed without the visitor doing anything');
    expect(within(card).getByTestId('push-opt-in-steps')).toHaveTextContent('Saw the offer200Pressed the button40 · 20%Subscribed21 · 11%');
    const drops = within(card).getByTestId('push-opt-in-drops').querySelectorAll('li');
    expect(Array.from(drops, (li) => li.lastElementChild!.textContent)).toEqual(['160', '9', '5', '3', '2']);
    expect(drops[0]).toHaveTextContent('Did not press the button');
    expect(drops[2]).toHaveTextContent('asked again after 14 days');
  });

  it('shows one pop-up or the website\'s own button', async () => {
    serve(FULL);
    renderHub();
    await openPush();
    fireEvent.change(await screen.findByTestId('push-opt-in-source'), { target: { value: 'b' } });
    expect(screen.getByTestId('push-opt-in-steps')).toHaveTextContent('Saw the offer20Pressed the button4 · 20%Subscribed1 · 5%');
    fireEvent.change(screen.getByTestId('push-opt-in-source'), { target: { value: 'own' } });
    expect(screen.getByTestId('push-opt-in-steps')).not.toHaveTextContent('Saw the offer');
    expect(screen.getByTestId('push-opt-in-drops')).toHaveTextContent('https://shop.example/messign-push-sw.js');
    fireEvent.change(screen.getByTestId('push-opt-in-days'), { target: { value: '7' } });
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/push-opt-in?days=7'))).toBe(true));
  });

  it('says what to do when nobody was asked', async () => {
    serve(OPT_IN);
    renderHub();
    await openPush();
    expect(await screen.findByTestId('push-opt-in-empty')).toHaveTextContent('Push opt-in prompt');
    expect(screen.queryByTestId('push-opt-in-source')).toBeNull();
  });

  it('changes when a visitor is asked again, and refuses what the server would', async () => {
    serve(FULL);
    renderHub();
    await openPush();
    fireEvent.click(await screen.findByTestId('push-ask-again-edit'));
    const input = screen.getByTestId('push-ask-again-days');
    fireEvent.change(input, { target: { value: '0' } });
    expect(screen.getByTestId('push-ask-again-save')).toBeDisabled();
    fireEvent.change(input, { target: { value: '30' } });
    fireEvent.click(screen.getByTestId('push-ask-again-save'));
    await waitFor(() => expect(screen.getByTestId('push-ask-again-summary')).toHaveTextContent('for 30 days'));
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ body: { askAgainDays: 30 } });
  });
});

describe('the welcome push (PX-09)', () => {
  const CONTENT = { title: 'Merhaba', body: 'Iyi ki geldiniz', destinationUrl: 'https://shop.example/yeni', iconUrl: null, imageUrl: null };
  const ON = { ...NO_WELCOME, on: true, journeyId: 'j1', content: CONTENT, results: { waiting: 1, sent: 1204, received: 900, clicked: 80, notSent: 3 } };
  const serve = (first: object, afterSave: () => Response = () => json(ON)) => {
    let now = first;
    mockApi((url, method) => {
      if (url.endsWith('/push-welcome') && method === 'PUT') { now = ON; return afterSave(); }
      if (url.endsWith('/push-welcome/stop')) { now = { ...ON, on: false }; return json(now); }
      if (url.endsWith('/push-welcome')) return json(now);
      if (url.endsWith('/brand-look')) return json({ look: null });
      if (url.endsWith('/push-campaigns')) return json({ campaigns: [] });
      return lists(url, method) ?? json({}, 404);
    });
  };
  const press = (id: string) => fireEvent.click(screen.getByTestId(id));

  it('starts with a suggested text and is switched on with one button', async () => {
    serve(NO_WELCOME);
    renderHub();
    await openPush();
    expect(await screen.findByTestId('push-welcome-state')).toHaveTextContent('Off');
    expect(screen.queryByTestId('push-welcome-results')).toBeNull();
    press('push-welcome-edit');
    expect(screen.getByTestId('push-welcome-title-input')).toHaveValue('Aramıza hoş geldiniz');
    press('push-welcome-English');
    expect(screen.getByTestId('push-welcome-title-input')).toHaveValue('Welcome');
    fireEvent.change(screen.getByTestId('push-welcome-page'), { target: { value: 'https://other.example/x' } });
    expect(screen.getByTestId('push-welcome-save')).toBeDisabled();
    fireEvent.change(screen.getByTestId('push-welcome-page'), { target: { value: 'yeni' } });
    press('push-welcome-save');
    await waitFor(() => expect(screen.getByTestId('push-welcome-state')).toHaveTextContent('On'));
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ title: 'Welcome', destinationUrl: 'https://shop.example/yeni', actions: [] });
    expect(screen.getByTestId('push-welcome-results')).toHaveTextContent('1,204 sent · 900 reached the browser · 80 clicked · 1 waiting · 3 not sent');
  });

  it('keeps the text when the server refuses it', async () => {
    serve(NO_WELCOME, () => json({ error: 'Installation is not active', code: 'not_active' }, 409));
    renderHub();
    await openPush();
    await screen.findByTestId('push-welcome');
    press('push-welcome-edit');
    fireEvent.change(screen.getByTestId('push-welcome-title-input'), { target: { value: 'Selam' } });
    press('push-welcome-save');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByTestId('push-welcome-title-input')).toHaveValue('Selam');
    expect(screen.getByTestId('push-welcome-state')).toHaveTextContent('Off');
  });

  it('says why it waits, and asks before it is turned off', async () => {
    serve({ ...ON, heldReason: 'website_test_mode' });
    renderHub();
    await openPush();
    expect(await screen.findByTestId('push-welcome-held')).toHaveTextContent('This website is in test mode.');
    press('push-welcome-stop');
    expect(calls.some((c) => c.url.endsWith('/stop'))).toBe(false);
    press('push-welcome-stop-confirm');
    await waitFor(() => expect(screen.getByTestId('push-welcome-state')).toHaveTextContent('Off'));
  });

  it('leaves one with more steps to Journeys', async () => {
    serve({ ...ON, simple: false });
    renderHub();
    await openPush();
    expect(await screen.findByTestId('push-welcome-journeys')).toHaveTextContent('its texts are changed there');
    expect(screen.queryByTestId('push-welcome-edit')).toBeNull();
    expect(screen.getByTestId('push-welcome-stop')).toBeInTheDocument();
  });
});

describe('the cart reminder (PX-10)', () => {
  it('shows code that the website script takes', () => {
    const messign = vi.fn();
    new Function('Messign', trackCode('order_completed'))(messign);
    expect(messign.mock.calls).toEqual([['track', expect.anything()]]);
    expect(parseTrackCommand(messign.mock.calls[0]![1])).toMatchObject({ name: 'order_completed' });
  });

  const now = () => new Date().toISOString();
  const CONTENT = { title: 'Sepetiniz', body: null, destinationUrl: 'https://shop.example/sepet', iconUrl: null, imageUrl: null };
  const READY = () => ({ ...NO_REMINDER, reports: { cart: now(), order: now() } });
  const ON = () => ({ ...READY(), on: true, journeyId: 'j2', content: CONTENT, afterMinutes: 180, closedFirst: 12, results: { waiting: 0, sent: 40, received: 30, clicked: 5, notSent: 0 } });
  const serve = (answers: object[], afterSave: () => object = ON) => {
    let last = answers[0]!;
    mockApi((url, method) => {
      if (url.endsWith('/push-cart') && method === 'PUT') { last = afterSave(); return json(last); }
      if (url.endsWith('/push-cart/stop')) { last = { ...ON(), on: false }; return json(last); }
      if (url.endsWith('/push-cart')) { last = answers.shift() ?? last; return json(last); }
      if (url.endsWith('/brand-look')) return json({ look: null });
      if (url.endsWith('/push-campaigns')) return json({ campaigns: [] });
      return lists(url, method) ?? json({}, 404);
    });
  };
  const press = (id: string) => fireEvent.click(screen.getByTestId(id));

  it('says what the website has to report first, and can be set up once it did', async () => {
    serve([{ ...NO_REMINDER, reports: { cart: now(), order: null } }, READY()]);
    renderHub();
    await openPush();
    expect(await screen.findByTestId('push-cart-report-order')).toHaveTextContent("not reported yetMessign('track', { name: 'order_completed' });");
    expect(screen.getByTestId('push-cart-report-cart')).not.toHaveTextContent('Messign(');
    expect(screen.queryByTestId('push-cart-edit')).toBeNull();
    press('push-cart-again');
    expect(await screen.findByTestId('push-cart-edit')).toBeInTheDocument();
    expect(screen.queryByTestId('push-cart-reports')).toBeNull();
  });

  it('is switched on with a text and a wait, and says what became of it', async () => {
    serve([READY()]);
    renderHub();
    await openPush();
    await screen.findByTestId('push-cart-edit');
    press('push-cart-edit');
    expect(screen.getByTestId('push-cart-title-input')).toHaveValue('Sepetiniz sizi bekliyor');
    expect(screen.getByTestId('push-cart-wait')).toHaveValue('60');
    fireEvent.change(screen.getByTestId('push-cart-wait'), { target: { value: '180' } });
    fireEvent.change(screen.getByTestId('push-cart-page'), { target: { value: 'sepet' } });
    press('push-cart-save');
    await waitFor(() => expect(screen.getByTestId('push-cart-state')).toHaveTextContent('On'));
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ title: 'Sepetiniz sizi bekliyor', destinationUrl: 'https://shop.example/sepet', afterMinutes: 180 });
    expect(screen.getByTestId('push-cart-summary')).toHaveTextContent('3 hours after their last visit. An order cancels it.');
    expect(screen.getByTestId('push-cart-results')).toHaveTextContent('40 sent · 30 reached the browser · 5 clicked · 12 ordered or emptied the cart first');
    expect(screen.queryByTestId('push-cart-quiet')).toBeNull();
  });

  it.each([[null, 'No order was reported in the last 30 days'], [new Date(Date.now() - 9 * 86_400_000).toISOString(), 'The last order was reported']])('warns when no order was reported for a week (%s)', async (order, text) => {
    serve([{ ...ON(), reports: { cart: now(), order } }]);
    renderHub();
    await openPush();
    expect(await screen.findByTestId('push-cart-quiet')).toHaveTextContent(text);
    expect(screen.getByTestId('push-cart-stop')).toBeInTheDocument();
    expect(screen.queryByTestId('push-cart-reports')).toBeNull();
  });

  it('asks before it is turned off', async () => {
    serve([ON()]);
    renderHub();
    await openPush();
    await screen.findByTestId('push-cart-stop');
    press('push-cart-stop');
    expect(calls.some((c) => c.url.endsWith('/push-cart/stop'))).toBe(false);
    press('push-cart-stop-confirm');
    await waitFor(() => expect(screen.getByTestId('push-cart-state')).toHaveTextContent('Off'));
  });
});
