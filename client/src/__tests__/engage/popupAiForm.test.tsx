import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PopupAiForm } from '@/engage/popupEditor/PopupAiForm';
import { aiProblemText } from '@/engage/popupEditor/AiProblem';
import type { WebsiteInstallation } from '@/engage/websiteApi';

/** "Write with AI" for pop-ups (WP 8K): what is sent, what happens with the draft, and what a refusal says. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });
const installation: WebsiteInstallation = {
  id: '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f', label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};

const version = (n: number, over: object = {}) => ({
  name: `Idea ${n}`, format: 'centered_modal', trigger: { type: 'exit_intent' }, endsAt: null, idea: { heading: `Heading ${n}` }, changes: [],
  document: { schemaVersion: 1, root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h', type: 'heading', props: { text: `Heading ${n}`, level: 2 } }] } }, ...over,
});
const three = () => ({ versions: [version(1), version(2), version(3)], leftOut: 0 });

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
  it('sends the description and shows what comes back, without saving anything', async () => {
    const { fetchMock, onCreated } = show(json(three()));
    expect(screen.getByTestId('popup-ai-create')).toBeDisabled();
    describeIt('  Free shipping this week  ');
    fireEvent.change(screen.getByTestId('popup-ai-link'), { target: { value: 'https://shop.example/sale' } });
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    expect(await screen.findAllByTestId('popup-thumbnail')).toHaveLength(3);
    expect(onCreated).not.toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain(`/engage/website/installations/${installation.id}/popup-ai/versions`);
    expect(JSON.parse(String(init?.body))).toEqual({ brief: 'Free shipping this week', language: 'tr', link: 'https://shop.example/sale' });
  });

  it('a chosen picture goes along, as its address only', async () => {
    const asset = { url: 'https://cdn.example/summer.jpg', name: 'summer.jpg' };
    const { fetchMock } = show(json({}));
    fetchMock.mockImplementation(async (url) => (String(url).endsWith('/assets') ? json({ assets: [asset] }) : json(three())));
    describeIt('Summer sale on linen dresses');
    fireEvent.click(screen.getByTestId('popup-ai-picture'));
    fireEvent.click(await screen.findByTestId('popup-ai-picture-asset-summer.jpg'));
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await screen.findByTestId('popup-ai-versions');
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

describe('choosing and changing a version', () => {
  const request = { brief: 'Free shipping this week', language: 'tr' };
  async function open(answer: (path: string, body: Record<string, unknown>) => Response, first: object = three()) {
    const shown = show(json({}));
    const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
    shown.fetchMock.mockImplementation(async (url, init) => {
      const path = String(url).replace(/^.*installations\/[^/]+/, '');
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      calls.push({ path, body });
      return path === '/popup-ai/versions' ? json(first) : answer(path, body);
    });
    describeIt(request.brief);
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await screen.findByTestId('popup-ai-versions');
    calls.length = 0;
    return { ...shown, calls };
  }
  const changeTo = (text: string) => { fireEvent.change(screen.getByTestId('popup-ai-change'), { target: { value: text } }); fireEvent.click(screen.getByTestId('popup-ai-apply')); };

  it('saves the chosen version, and only that one', async () => {
    const { calls, onCreated } = await open(() => json({ id: 'new', status: 'draft' }, 201));
    fireEvent.click(screen.getByTestId('popup-ai-version-2'));
    expect(screen.getByTestId('popup-ai-version-2')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('popup-ai-use'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(calls).toEqual([{ path: '/popup-campaigns/ai-draft', body: { ...request, idea: { heading: 'Heading 2' }, changes: [] } }]);
  });

  it('changes a version in words, sends the earlier changes along, and can take one back', async () => {
    const { calls } = await open((_path, body) => json({ version: version(1, { name: `After ${String(body.change)}`, idea: { heading: String(body.change) }, changes: [...(body.changes as string[]), body.change] }), unchanged: false }));
    expect(screen.queryByTestId('popup-ai-undo')).not.toBeInTheDocument();
    changeTo('make it darker');
    expect(await screen.findByText('After make it darker')).toBeInTheDocument();
    expect(screen.getByTestId('popup-ai-change')).toHaveValue('');
    changeTo('shorter');
    expect(await screen.findByText('After shorter')).toBeInTheDocument();
    expect(calls.map((c) => c.body)).toEqual([
      { ...request, idea: { heading: 'Heading 1' }, changes: [], change: 'make it darker' },
      { ...request, idea: { heading: 'make it darker' }, changes: ['make it darker'], change: 'shorter' },
    ]);
    fireEvent.click(screen.getByTestId('popup-ai-undo'));
    expect(screen.getByText('After make it darker')).toBeInTheDocument();
    expect(screen.getByText('Idea 2')).toBeInTheDocument();
  });

  it('says when nothing changed, and why a change was refused, and keeps the words that were typed', async () => {
    let answer = json({ version: version(1), unchanged: true });
    await open(() => answer);
    changeTo('add a countdown');
    expect(await screen.findByTestId('popup-ai-unchanged')).toHaveTextContent('A countdown needs the day it ends');
    expect(screen.getByTestId('popup-ai-change')).toHaveValue('add a countdown');
    answer = json({ error: 'x', code: 'ai_rejected', reasons: ['coupon_not_in_brief'] }, 422);
    changeTo('add a code');
    expect(await screen.findByTestId('popup-ai-reasons')).toHaveTextContent('made up a discount code');
    expect(screen.queryByTestId('popup-ai-unchanged')).not.toBeInTheDocument();
  });

  it('shows the end of a countdown, and how many versions were left out', async () => {
    await open(() => json({}), { versions: [version(1, { endsAt: '2026-12-31T20:59:00.000Z' })], leftOut: 2 });
    expect(screen.getByText(/Countdown ends 31 December 2026 at 23:59/)).toBeInTheDocument();
    expect(screen.getByTestId('popup-ai-left-out')).toHaveTextContent('2 versions did not pass');
  });

  it('goes back to the description without losing it', async () => {
    await open(() => json({}));
    fireEvent.click(screen.getByTestId('popup-ai-back'));
    expect(await screen.findByTestId('popup-ai-brief')).toHaveValue(request.brief);
  });
});
