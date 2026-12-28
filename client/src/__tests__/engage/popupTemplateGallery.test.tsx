import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TemplateGallery } from '@/engage/popupEditor/TemplateGallery';
import type { WebsiteInstallation, PopupCampaign } from '@/engage/websiteApi';

/** The template gallery on its own: real pictures, the settings in words, and a campaign that is what the card showed. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const original = globalThis.fetch;
const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const installation: WebsiteInstallation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};
const template = (id: string, category: string, over: object = {}) => ({
  id, category, name: `Template ${id}`, description: 'A template', language: 'tr', format: 'centered_modal',
  document: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [{ id: 'h', type: 'heading', props: { text: `Heading ${id}`, level: 2 } }] } },
  trigger: { type: 'delay', afterSeconds: 8 }, audienceRule: { new_visitors: { sinceDays: 30 } },
  frequencyCaps: { maxImpressionsPerSession: 1, maxImpressionsPerVisitor: 3, cooldownMinutes: 4320, suppressAfterConversion: true }, ...over,
});

let asked: URL[];
let created: Array<Record<string, unknown>>;
function show(templates: object[], over: { hasLook?: boolean; status?: number } = {}) {
  asked = []; created = [];
  let status = over.status ?? 200;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname.endsWith('/engage/website/popup-templates')) {
      asked.push(url);
      if (status !== 200) { const s = status; status = 200; return json({ error: 'No' }, s); }
      return json({ templates, hasLook: over.hasLook ?? false });
    }
    if (init?.method === 'POST' && url.pathname.endsWith(`/installations/${SHOP}/popup-campaigns`)) {
      created.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return json({ id: 'new-campaign', status: 'draft' });
    }
    return json({}, 404);
  }) as typeof fetch;
  const onCreated = vi.fn<(c: PopupCampaign) => void>();
  const onCancel = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <TemplateGallery installation={installation} onCreated={onCreated} onCancel={onCancel} />
    </QueryClientProvider>,
  );
  return { onCreated, onCancel };
}
// The test setup has an observer that never reports anything.
beforeEach(() => { vi.stubGlobal('IntersectionObserver', undefined); });
afterEach(() => { globalThis.fetch = original; vi.unstubAllGlobals(); });

describe('TemplateGallery', () => {
  it('shows a picture of every pop-up, and when, for whom and how often it opens', async () => {
    show([template('a', 'acquisition', { check: 'The code is an example.' }), template('b', 'conversion', { trigger: { type: 'exit_intent' }, audienceRule: { all: true } })]);
    const a = within(await screen.findByTestId('template-card-a'));
    expect(a.getByTestId('popup-thumbnail')).toBeInTheDocument();
    expect(a.getByTestId('template-settings-a')).toHaveTextContent('OpensAfter some time on the page (seconds: 8)ForNew visitorsShownOnce per visit, 3 times in total, not again for 3 days');
    expect(a.getByTestId('template-check-a')).toHaveTextContent('Before you publish: The code is an example.');
    const b = within(screen.getByTestId('template-card-b'));
    expect(b.getByTestId('template-settings-b')).toHaveTextContent('ForEveryone');
    expect(b.getByText(/Works on computers only/)).toBeInTheDocument();
    expect(b.queryByTestId('template-check-b')).toBeNull();
  });

  it('makes a picture only when its card comes into view', async () => {
    let seen: (entries: Array<{ isIntersecting: boolean }>) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof seen) { seen = cb; } observe() {} disconnect() {} });
    show([template('a', 'acquisition')]);
    await screen.findByTestId('template-card-a');
    expect(screen.queryByTestId('popup-thumbnail')).toBeNull();
    seen([{ isIntersecting: true }]);
    expect(await screen.findByTestId('popup-thumbnail')).toBeInTheDocument();
  });

  it('filters by goal, and shows the day of a shopping day', async () => {
    show([template('a', 'acquisition'), template('b', 'occasions', { when: '14 February 2027' })]);
    await screen.findByTestId('template-card-a');
    fireEvent.click(screen.getByTestId('template-category-occasions'));
    expect(screen.queryByTestId('template-card-a')).toBeNull();
    expect(screen.getByTestId('template-card-b')).toHaveTextContent('14 February 2027');
    fireEvent.click(screen.getByTestId('template-category-retention'));
    expect(screen.getByText('No templates in this category.')).toBeInTheDocument();
  });

  it('asks for the language, and for other colours only when the shop has a look', async () => {
    show([template('a', 'acquisition')]);
    await screen.findByTestId('template-card-a');
    expect(Object.fromEntries(asked[0]!.searchParams)).toEqual({ installation: SHOP, language: 'tr', colours: 'shop' });
    expect(screen.queryByTestId('template-colours-template')).toBeNull();
    fireEvent.click(screen.getByTestId('template-language-en'));
    await waitFor(() => expect(asked.at(-1)!.searchParams.get('language')).toBe('en'));
  });

  it('a template becomes the campaign that the card showed', async () => {
    const day = template('a', 'occasions', { when: '14 February 2027' });
    const { onCreated } = show([day], { hasLook: true });
    fireEvent.click(await screen.findByTestId('template-use-a'));
    await waitFor(() => expect(onCreated.mock.calls[0]?.[0]).toMatchObject({ id: 'new-campaign' }));
    expect(created).toEqual([{
      name: 'Template a (14 February 2027)', format: 'centered_modal', designDocument: day.document, useBrandLook: true,
      trigger: day.trigger, audienceRule: day.audienceRule, frequencyCaps: day.frequencyCaps,
    }]);
  });

  it('keeps the colours of the template when those were chosen', async () => {
    show([template('a', 'acquisition')], { hasLook: true });
    fireEvent.click(await screen.findByTestId('template-colours-template'));
    await waitFor(() => expect(asked.at(-1)!.searchParams.get('colours')).toBe('template'));
    await waitFor(() => expect(screen.getByTestId('template-use-a')).toBeEnabled());
    fireEvent.click(screen.getByTestId('template-use-a'));
    await waitFor(() => expect(created[0]).toMatchObject({ useBrandLook: false }));
  });

  it('works with a server that does not send the settings yet', async () => {
    show([template('a', 'acquisition', { trigger: undefined, audienceRule: undefined, frequencyCaps: undefined, language: undefined })]);
    fireEvent.click(await screen.findByTestId('template-use-a'));
    await waitFor(() => expect(created[0]).toMatchObject({ frequencyCaps: { maxImpressionsPerSession: 1, suppressAfterConversion: true } }));
  });

  it('opens one in full size', async () => {
    show([template('a', 'acquisition')]);
    fireEvent.click(await screen.findByTestId('template-look-a'));
    expect(await screen.findByTestId('preview-frame')).toBeInTheDocument();
  });

  it('offers to try again, and goes back', async () => {
    const { onCancel } = show([template('a', 'acquisition')], { status: 500 });
    fireEvent.click(await screen.findByTestId('template-gallery-retry'));
    expect(await screen.findByTestId('template-card-a')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('template-gallery-cancel'));
    expect(onCancel).toHaveBeenCalled();
  });
});
