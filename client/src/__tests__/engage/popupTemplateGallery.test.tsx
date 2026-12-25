import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TemplateGallery } from '@/engage/popupEditor/TemplateGallery';
import type { WebsiteInstallation, PopupCampaign } from '@/engage/websiteApi';

/** Phase 8E template gallery — isolated component test (no hub, no Craft.js editor): fetch, filter by
 * category, and use-a-template creates a campaign via the same `createPopupCampaign` call the blank-form
 * path uses, with the template's own design document attached. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
interface Call { url: string; method: string; body: string }
let calls: Call[];
const original = globalThis.fetch;

function mockApi(handler: (url: string, method: string, body: string) => Response | Promise<Response>) {
  calls = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : '';
    calls.push({ url, method, body });
    return handler(url, method, body);
  }) as typeof fetch;
}

afterEach(() => { globalThis.fetch = original; });

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const installation: WebsiteInstallation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};

function template(id: string, category: 'acquisition' | 'conversion' | 'engagement' | 'retention') {
  return {
    id, category, name: `Template ${id}`, description: 'A template', format: 'centered_modal' as const,
    document: { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {} } },
  };
}

function render_() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const onCreated = vi.fn();
  const onCancel = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <TemplateGallery installation={installation} onCreated={onCreated as (c: PopupCampaign) => void} onCancel={onCancel} />
    </QueryClientProvider>,
  );
  return { onCreated, onCancel };
}

describe('TemplateGallery', () => {
  it('loads and lists templates from all categories', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith('/engage/website/popup-templates')) {
        return json({ templates: [template('a', 'acquisition'), template('b', 'conversion')] });
      }
      return json({}, 404);
    });
    render_();
    expect(await screen.findByTestId('template-card-a')).toBeInTheDocument();
    expect(screen.getByTestId('template-card-b')).toBeInTheDocument();
  });

  it('filters by category', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith('/engage/website/popup-templates')) {
        return json({ templates: [template('a', 'acquisition'), template('b', 'conversion')] });
      }
      return json({}, 404);
    });
    render_();
    await screen.findByTestId('template-card-a');
    fireEvent.click(screen.getByTestId('template-category-conversion'));
    expect(screen.queryByTestId('template-card-a')).toBeNull();
    expect(screen.getByTestId('template-card-b')).toBeInTheDocument();
  });

  it('using a template creates a campaign with the template\'s design document and calls onCreated', async () => {
    mockApi((url, method, body) => {
      if (method === 'GET' && url.endsWith('/engage/website/popup-templates')) {
        return json({ templates: [{ ...template('a', 'acquisition'), trigger: { type: 'exit_intent' } }] });
      }
      if (method === 'POST' && url.includes(`/engage/website/installations/${SHOP}/popup-campaigns`)) {
        const input = JSON.parse(body) as { name: string; format: string; designDocument: unknown };
        expect(input.name).toBe('Template a');
        expect(input.format).toBe('centered_modal');
        expect(input.designDocument).toEqual(template('a', 'acquisition').document);
        expect(input).toMatchObject({ useBrandLook: true });
        expect(JSON.parse(body)).toMatchObject({ frequencyCaps: { maxImpressionsPerSession: 1, suppressAfterConversion: true }, trigger: { type: 'exit_intent' } });
        return json({ id: 'new-campaign', name: input.name, status: 'draft' });
      }
      return json({}, 404);
    });
    const { onCreated } = render_();
    fireEvent.click(await screen.findByTestId('template-use-a'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onCreated.mock.calls[0]![0]).toEqual(expect.objectContaining({ id: 'new-campaign' }));
    expect(calls.some((c) => c.method === 'POST' && c.url.includes('popup-campaigns'))).toBe(true);
  });

  it('calling onCancel hides the gallery', async () => {
    mockApi((url, method) => {
      if (method === 'GET' && url.endsWith('/engage/website/popup-templates')) return json({ templates: [] });
      return json({}, 404);
    });
    const { onCancel } = render_();
    fireEvent.click(screen.getByTestId('template-gallery-cancel'));
    expect(onCancel).toHaveBeenCalled();
  });
});
