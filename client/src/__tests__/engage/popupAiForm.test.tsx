import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupAiForm, aiProblemText } from '@/engage/popupEditor/PopupAiForm';
import type { WebsiteInstallation } from '@/engage/websiteApi';

/** "Write with AI" for pop-ups (WP 8K): what is sent, what happens with the draft, and what a refusal says. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });
const installation: WebsiteInstallation = {
  id: '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f', label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};

function show(answer: Response, look: unknown = null) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => answer);
  // The website's saved look is read when the form opens, and is not part of what these tests count.
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => (String(input).endsWith('/brand-look') ? json({ look }) : fetchMock(input, init))) as typeof fetch;
  const onCreated = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <PopupAiForm installation={installation} onCreated={onCreated} onCancel={vi.fn()} />
    </QueryClientProvider>,
  );
  return { fetchMock, onCreated };
}
const describeIt = (text: string) => fireEvent.change(screen.getByTestId('popup-ai-brief'), { target: { value: text } });

describe('PopupAiForm', () => {
  it('sends the description and opens the draft', async () => {
    const { fetchMock, onCreated } = show(json({ id: 'new', status: 'draft' }, 201));
    expect(screen.getByTestId('popup-ai-create')).toBeDisabled();
    describeIt('  Free shipping this week  ');
    fireEvent.change(screen.getByTestId('popup-ai-link'), { target: { value: 'https://shop.example/sale' } });
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onCreated.mock.calls[0]![0]).toMatchObject({ id: 'new' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain(`/engage/website/installations/${installation.id}/popup-campaigns/ai-draft`);
    expect(JSON.parse(String(init?.body))).toEqual({ brief: 'Free shipping this week', language: 'tr', link: 'https://shop.example/sale' });
  });

  it('a chosen picture goes along, as its address only', async () => {
    const asset = { url: 'https://cdn.example/summer.jpg', name: 'summer.jpg' };
    const { fetchMock, onCreated } = show(json({ id: 'new', status: 'draft' }, 201));
    fetchMock.mockImplementation(async (url) => (String(url).endsWith('/assets') ? json({ assets: [asset] }) : json({ id: 'new', status: 'draft' }, 201)));
    describeIt('Summer sale on linen dresses');
    fireEvent.click(screen.getByTestId('popup-ai-picture'));
    fireEvent.click(await screen.findByTestId('popup-ai-picture-asset-summer.jpg'));
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)![1]?.body))).toEqual({ brief: 'Summer sale on linen dresses', language: 'tr', imageUrl: asset.url });
  });

  it('says whether the website has a look of its own', async () => {
    show(json({}), { background: '#ffffff' });
    expect(await screen.findByTestId('popup-ai-look')).toHaveTextContent('It uses the look you saved');
  });

  it('points to Setup when there is no look yet', async () => {
    show(json({}));
    expect(await screen.findByTestId('popup-ai-look')).toHaveTextContent('save it once in Setup');
  });

  it('a description that is too short cannot be sent', () => {
    show(json({}));
    describeIt('short');
    expect(screen.getByTestId('popup-ai-problem')).toBeInTheDocument();
    expect(screen.getByTestId('popup-ai-create')).toBeDisabled();
  });

  it('says why an answer was refused and keeps the description', async () => {
    const { onCreated } = show(json({ error: 'The AI answer did not pass the checks and was not saved', code: 'ai_rejected', reasons: ['number_not_in_brief'] }, 422));
    describeIt('A discount for new customers');
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    expect(await screen.findByTestId('popup-ai-reasons')).toHaveTextContent('a number that is not in your description');
    expect(screen.getByTestId('popup-ai-brief')).toHaveValue('A discount for new customers');
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('every refusal has its own words', () => {
    const texts = ['number_not_in_brief', 'coupon_not_in_brief', 'link_not_allowed', 'markup_not_allowed', 'output_not_valid', 'personal_data:email'].map(aiProblemText);
    expect(new Set(texts).size).toBe(texts.length);
  });
});
