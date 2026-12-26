import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupDisplaySettings, displaySummary, startingFrequency } from '@/engage/popupEditor/PopupDisplaySettings';
import type { AudienceRule, PopupCampaign, WebsiteInstallation } from '@/engage/websiteApi';

/** When, who and how often: the form over PUT /popup-campaigns/:id/settings, which the server validates. */
const original = globalThis.fetch;
let sent: Array<{ url: string; body: Record<string, unknown> }>;
beforeEach(() => {
  sent = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = original; });

const installation = { id: 'site-1' } as WebsiteInstallation;
const base = { id: 'c1', status: 'draft', trigger: { type: 'page_load' }, audienceRule: { all: true }, frequencyCaps: {}, priority: 0, draft: { format: 'centered_modal' } } as unknown as PopupCampaign;

function open(fields: Partial<PopupCampaign> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PopupDisplaySettings installation={installation} campaign={{ ...base, ...fields }} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByTestId('popup-display-edit'));
}
const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
async function save(): Promise<Record<string, unknown>> {
  fireEvent.click(screen.getByTestId('popup-display-save'));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.url).toContain('/engage/website/installations/site-1/popup-campaigns/c1/settings');
  return sent[0]!.body;
}

describe('PopupDisplaySettings', () => {
  it('says in one line when, to whom and how often it shows', () => {
    expect(displaySummary(base)).toBe('When the page opens · everyone · every time');
    expect(displaySummary({
      trigger: { type: 'delay', afterSeconds: 10 }, audienceRule: { device: { type: 'mobile' } }, frequencyCaps: { maxImpressionsPerSession: 1, cooldownMinutes: 60 },
    })).toBe('After some time on the page (seconds: 10) · a chosen audience · once per visit, 60 minutes apart');
    expect(displaySummary({ ...base, frequencyCaps: { maxImpressionsPerSession: 1, maxImpressionsPerVisitor: 3, cooldownMinutes: 4320 } })).toContain('once per visit, 3 times in total, not again for 3 days');
  });

  it('saves the moment, the limits, the audience and the priority together', async () => {
    open();
    type('popup-display-trigger', 'scroll_percentage');
    type('popup-display-number', '40');
    type('popup-display-maxImpressionsPerDay', '2');
    type('popup-display-cooldown', '30');
    type('popup-display-priority', '5');
    fireEvent.click(screen.getByTestId('popup-display-after-close'));
    fireEvent.click(screen.getByTestId('audience-custom'));
    fireEvent.click(screen.getByTestId('audience-add-condition'));
    fireEvent.change(screen.getByLabelText('Page address'), { target: { value: 'https://shop.example/sale*' } });
    fireEvent.click(screen.getByTestId('audience-add-condition'));
    fireEvent.change(screen.getAllByLabelText('Condition type')[1]!, { target: { value: 'device' } });
    fireEvent.change(screen.getByLabelText('Device'), { target: { value: 'mobile' } });
    expect(await save()).toEqual({
      trigger: { type: 'scroll_percentage', percent: 40 },
      frequencyCaps: { maxImpressionsPerDay: 2, cooldownMinutes: 30, suppressAfterDismiss: true },
      audienceRule: { and: [{ current_page: { pattern: 'https://shop.example/sale*' } }, { device: { type: 'mobile' } }] },
      priority: 5,
    });
  });

  it('shows what is saved and saves the same again', async () => {
    const audienceRule: AudienceRule = { or: [{ referrer: { pattern: 'https://www.google.com/*' } }, { new_visitors: { sinceDays: 3 } }, { performed_event: { name: 'cart_add', withinDays: 14 } }] };
    const settings = { trigger: { type: 'custom_event', eventName: 'wishlist_add' }, audienceRule, frequencyCaps: { maxImpressionsPerVisitor: 3, suppressAfterConversion: true }, priority: 7 };
    open(settings);
    expect(await save()).toEqual(settings);
  });

  it('blocks a value the server would refuse, and says which one', () => {
    open();
    type('popup-display-trigger', 'specific_url');
    type('popup-display-text', '/sale');
    expect(screen.getByRole('alert').textContent).toContain('https://');
    expect(screen.getByTestId('popup-display-save')).toBeDisabled();
    type('popup-display-text', '*/sale*');
    expect(screen.getByTestId('popup-display-save')).toBeEnabled();
    type('popup-display-maxImpressionsPerSession', '0');
    expect(screen.getByRole('alert').textContent).toContain('Times per visit');
    expect(screen.getByTestId('popup-display-save')).toBeDisabled();
  });

  it('leaves an audience it cannot show untouched', async () => {
    open({ audienceRule: { or: [{ and: [{ returning_visitors: true }, { device: { type: 'mobile' } }] }, { device: { type: 'tablet' } }] } });
    expect(screen.getByTestId('popup-display-audience-fixed')).toBeInTheDocument();
    expect(await save()).not.toHaveProperty('audienceRule');
  });

  it('starts a window with once per visit, and leaves a bar in place until it is closed', () => {
    expect(startingFrequency('centered_modal')).toEqual({ maxImpressionsPerSession: 1, suppressAfterConversion: true });
    expect(startingFrequency('top_announcement_bar')).toEqual({ suppressAfterConversion: true, suppressAfterDismiss: true });
  });

  it('gives the code that puts an embedded form in the page', () => {
    open({ draft: { format: 'embedded_form' } as PopupCampaign['draft'] });
    expect(screen.getByTestId('popup-display-embed').textContent).toContain('<div data-messign-popup-embed="c1"></div>');
  });

  it('an archived campaign cannot be changed', () => {
    render(<QueryClientProvider client={new QueryClient()}><PopupDisplaySettings installation={installation} campaign={{ ...base, status: 'archived' }} /></QueryClientProvider>);
    expect(screen.queryByTestId('popup-display-edit')).toBeNull();
  });
});
