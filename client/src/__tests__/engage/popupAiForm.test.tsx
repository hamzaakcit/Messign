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

const days = [
  { id: 'valentines-day', name: "Valentine's Day", when: '14 February 2027', about: 'Gift ideas.', sale: false, line: "Occasion: Valentine's Day, 14 February 2027. Gift ideas." },
  { id: 'bayram', name: 'Ramazan or Kurban Bayramı', when: null, about: 'A greeting.', sale: false, line: 'Occasion: Bayram. A greeting.' },
];
function show(answer: Response, look: unknown = null, { help = { days: [], voice: [] } as unknown, questions = false } = {}) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => answer);
  // The website's saved look and the help for the form are read when it opens, and are not part of what these tests count.
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/brand-look')) return json({ look });
    return url.endsWith('/popup-ai/form') ? (help ? json(help) : json({ error: 'Not found' }, 404)) : fetchMock(input, init);
  }) as typeof fetch;
  const onCreated = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <PopupAiForm installation={installation} onCreated={onCreated} onCancel={vi.fn()} />
    </QueryClientProvider>,
  );
  if (!questions) fireEvent.click(screen.getByTestId('popup-ai-own-words'));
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
    const texts = ['number_not_in_brief', 'coupon_not_in_brief', 'coupon_missing', 'link_not_allowed', 'markup_not_allowed', 'output_not_valid', 'more_than_the_piece', 'personal_data:email'].map(aiProblemText);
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

describe('the questions (PX-15)', () => {
  const choose = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
  const sent = (mock: ReturnType<typeof show>['fetchMock']) => mock.mock.calls.map(([url, init]) => ({ path: String(url).replace(/^.*installations\/[^/]+/, ''), body: JSON.parse(String(init?.body)) as Record<string, unknown> }));

  it('write the description, which the marketer sees before it is sent', async () => {
    const { fetchMock } = show(json(three()), null, { questions: true, help: { days, voice: [] } });
    fireEvent.click(screen.getByTestId('popup-ai-goal-code'));
    expect(screen.getByTestId('popup-ai-create')).toBeDisabled();
    expect(screen.getByTestId('popup-ai-problem')).toHaveTextContent('as it is in your shop');
    choose('popup-ai-offer', 'percent'); choose('popup-ai-amount', '10'); choose('popup-ai-code', 'YENI10'); choose('popup-ai-audience', 'new');
    await screen.findByTestId('popup-ai-day');
    choose('popup-ai-day', 'valentines-day');
    const text = screen.getByTestId('popup-ai-guided-text');
    for (const part of ['10% off', 'YENI10', "Valentine's Day, 14 February 2027"]) expect(text).toHaveTextContent(part);
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await screen.findByTestId('popup-ai-versions');
    const [call] = sent(fetchMock);
    expect(call).toMatchObject({ path: '/popup-ai/versions', body: { goal: 'code', audience: 'new', language: 'tr' } });
    expect(call!.body.brief).toContain('The code is YENI10.');
    expect(call!.body).not.toHaveProperty('useVoice');
  });

  it('can be left for your own text at any time, with what the answers decided', async () => {
    const { fetchMock } = show(json(three()), null, { questions: true });
    fireEvent.click(screen.getByTestId('popup-ai-goal-push'));
    expect(screen.queryByTestId('popup-ai-offer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('popup-ai-link')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('popup-ai-take-over'));
    expect(screen.getByTestId('popup-ai-brief')).toHaveValue('Invite the visitor to turn on browser notifications.\nDo not promise a discount or a gift.');
    expect(screen.getByTestId('popup-ai-kept')).toHaveTextContent('Ask for browser notifications');
    fireEvent.click(screen.getByTestId('popup-ai-kept-remove'));
    describeIt('Tell visitors about our new store');
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await screen.findByTestId('popup-ai-versions');
    expect(sent(fetchMock)[0]!.body).toEqual({ brief: 'Tell visitors about our new store', language: 'tr' });
  });

  it('say what a cart reminder needs, and that no shop system does it yet', () => {
    show(json({}), null, { questions: true });
    fireEvent.click(screen.getByTestId('popup-ai-goal-cart'));
    expect(screen.getByTestId('popup-ai-goal-note')).toHaveTextContent("Messign('track', { name: 'cart_add' });");
    expect(screen.getByTestId('popup-ai-goal-note')).toHaveTextContent('No shop system does that by itself yet');
  });

  it('take the tone of earlier pop-ups only when there are some, and only when wanted', async () => {
    const { fetchMock } = show(json({}), null, { questions: true, help: { days: [], voice: ['Sizi yeniden görmek güzel'] } });
    fetchMock.mockImplementation(async () => json(three()));
    expect(await screen.findByTestId('popup-ai-voice')).toHaveTextContent('Sizi yeniden görmek güzel');
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await screen.findByTestId('popup-ai-versions');
    fireEvent.click(screen.getByTestId('popup-ai-back'));
    fireEvent.click(screen.getByTestId('popup-ai-voice-on'));
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await waitFor(() => expect(sent(fetchMock)).toHaveLength(2));
    expect(sent(fetchMock).map((c) => c.body.useVoice)).toEqual([true, undefined]);
  });

  it('still work with a server that knows no days and no tone', () => {
    show(json({}), null, { questions: true, help: null });
    expect(screen.queryByTestId('popup-ai-day')).not.toBeInTheDocument();
    expect(screen.queryByTestId('popup-ai-voice')).not.toBeInTheDocument();
    expect(screen.getByTestId('popup-ai-create')).toBeEnabled();
  });

  it('keep every set of versions, also after another one was made', async () => {
    const { fetchMock } = show(json({}));
    let n = 0;
    fetchMock.mockImplementation(async () => { n += 1; return json({ versions: [version(1, { name: `Set ${n}` })], leftOut: 0 }); });
    for (const text of ['The first description', 'The second description']) {
      describeIt(text);
      fireEvent.click(screen.getByTestId('popup-ai-create'));
      await waitFor(() => expect(screen.getByTestId('popup-ai-form')).not.toBeVisible());
      fireEvent.click(screen.getAllByTestId('popup-ai-back').at(-1)!);
    }
    fireEvent.click(screen.getByTestId('popup-ai-made-1'));
    expect(screen.getByText('Set 1')).toBeVisible();
    expect(screen.getByText('Set 2')).not.toBeVisible();
  });
});

describe('Surprise me (PX-15)', () => {
  const idea = (n: number, over: object = {}) => version(n, { basis: { brief: `Our description ${n}`, goal: n === 1 ? 'push' : null, audience: null, imageUrl: null }, ...over });

  it('says what it costs, needs no description, and keeps the ideas when more are asked for', async () => {
    const { fetchMock, onCreated } = show(json({}), null, { questions: true });
    const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
    fetchMock.mockImplementation(async (url, init) => {
      const path = String(url).replace(/^.*installations\/[^/]+/, '');
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      calls.push({ path, body });
      if (path === '/popup-ai/surprise') return json({ versions: body.round === 0 ? [idea(1), idea(2)] : [idea(3)], leftOut: body.round === 0 ? 1 : 0 });
      return json({ id: 'new', status: 'draft' }, 201);
    });
    expect(screen.getByTestId('popup-ai-form')).toHaveTextContent('three AI requests, which count toward your monthly AI budget. Nothing is saved');
    fireEvent.click(screen.getByTestId('popup-ai-surprise'));
    await screen.findByTestId('popup-ai-versions');
    fireEvent.click(screen.getByTestId('popup-ai-more'));
    await screen.findByTestId('popup-ai-version-3');
    expect(screen.getByText('Idea 1')).toBeInTheDocument();
    expect(calls.map((c) => c.body)).toEqual([{ language: 'tr', round: 0 }, { language: 'tr', round: 1 }]);
    // Each idea has its own description, which goes back with it.
    fireEvent.click(screen.getByTestId('popup-ai-use'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(calls.at(-1)).toEqual({ path: '/popup-campaigns/ai-draft', body: { language: 'tr', brief: 'Our description 1', goal: 'push', audience: null, imageUrl: null, idea: { heading: 'Heading 1' }, changes: [] } });
  });

  it('shows a refusal, for example an empty budget, next to its button', async () => {
    show(json({ error: 'The monthly AI budget is used up', code: 'ai_budget' }, 429), null, { questions: true });
    fireEvent.click(screen.getByTestId('popup-ai-surprise'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The monthly AI budget is used up');
    expect(screen.getByTestId('popup-ai-create')).toBeEnabled();
  });
});

describe('one piece, and the steps (PX-15)', () => {
  const basis = { brief: 'Free shipping this week', goal: null, audience: null, imageUrl: 'https://cdn.example/a.jpg' };
  async function open() {
    const shown = show(json({}));
    const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
    let n = 0;
    shown.fetchMock.mockImplementation(async (url, init) => {
      const path = String(url).replace(/^.*installations\/[^/]+/, '');
      if (path === '/assets') return json({ assets: [{ url: 'https://cdn.example/b.jpg', name: 'b.jpg' }] });
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      if (path === '/popup-ai/versions') return json({ versions: [version(1, { basis, pieces: ['heading', 'button', 'picture'] })], leftOut: 0 });
      calls.push({ path, body });
      n += 1;
      return json({ version: version(1, { name: `State ${n}`, idea: { heading: `State ${n}` }, basis: { ...basis, imageUrl: body.picture ?? basis.imageUrl }, pieces: ['heading', 'button', 'picture'] }), unchanged: false });
    });
    describeIt(basis.brief);
    fireEvent.click(screen.getByTestId('popup-ai-create'));
    await screen.findByTestId('popup-ai-versions');
    return calls;
  }
  const only = (piece: string) => fireEvent.change(screen.getByTestId('popup-ai-scope'), { target: { value: piece } });

  it('offers only the pieces that the version has, and needs no wish for one of them', async () => {
    const calls = await open();
    expect(Array.from((screen.getByTestId('popup-ai-scope') as HTMLSelectElement).options).map((o) => o.value)).toEqual(['all', 'heading', 'button', 'picture']);
    expect(screen.getByTestId('popup-ai-apply')).toBeDisabled();
    only('heading');
    fireEvent.click(screen.getByTestId('popup-ai-apply'));
    expect(await screen.findByText('State 1')).toBeInTheDocument();
    expect(calls).toEqual([{ path: '/popup-ai/piece', body: { ...basis, language: 'tr', idea: { heading: 'Heading 1' }, changes: [], piece: 'heading', wish: '' } }]);
  });

  it('another picture goes to the server as soon as it is chosen', async () => {
    const calls = await open();
    only('picture');
    fireEvent.click(screen.getByTestId('popup-ai-other-picture'));
    fireEvent.click(await screen.findByTestId('popup-ai-other-picture-asset-b.jpg'));
    expect(await screen.findByText('State 1')).toBeInTheDocument();
    expect(calls[0]!.body).toMatchObject({ piece: 'picture', picture: 'https://cdn.example/b.jpg', imageUrl: basis.imageUrl });
    expect(calls[0]!.body).not.toHaveProperty('wish');
  });

  it('goes back to any step, and a change from there throws nothing away', async () => {
    const calls = await open();
    only('heading');
    for (const n of [1, 2]) { fireEvent.click(screen.getByTestId('popup-ai-apply')); await screen.findByText(`State ${n}`); }
    fireEvent.click(screen.getByTestId('popup-ai-step-1'));
    expect(screen.getByText('Idea 1')).toBeInTheDocument();
    expect(screen.queryByTestId('popup-ai-undo')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('popup-ai-apply'));
    await screen.findByText('State 3');
    expect(calls.at(-1)!.body.idea).toEqual({ heading: 'Heading 1' });
    expect(screen.getByTestId('popup-ai-step-4')).toHaveTextContent('(from step 1)');
    fireEvent.click(screen.getByTestId('popup-ai-step-3'));
    expect(screen.getByText('State 2')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('popup-ai-step-4'));
    fireEvent.click(screen.getByTestId('popup-ai-undo')); // back to where it came from, not to the step above it
    expect(screen.getByText('Idea 1')).toBeInTheDocument();
  });

  it('looks over the chosen version, and never stops it from being used', async () => {
    await open();
    expect(screen.getByTestId('design-check')).toHaveTextContent('No way to close it');
    expect(screen.getByTestId('design-check')).toHaveTextContent('This is advice');
    expect(screen.getByTestId('popup-ai-use')).toBeEnabled();
  });
});
