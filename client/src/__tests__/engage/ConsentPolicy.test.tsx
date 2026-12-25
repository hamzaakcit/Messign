import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EngageHub } from '@/engage/EngageHub';
import { useAuthStore } from '@/stores/authStore';

/**
 * Website consent policy administration. The API is faked. A member never sees the controls.
 */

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

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
function renderHub() {
  return render(
    <QueryClientProvider client={client()}>
      <MemoryRouter initialEntries={['/marketing']}><EngageHub /></MemoryRouter>
    </QueryClientProvider>,
  );
}

const SHOP = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const OTHER = '7a1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const DRAFT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PUBLISHED_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const RETIRED_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SECRET_SUBJECT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const SECRET_RECEIPT = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const TOKEN = `mvi_${'a'.repeat(43)}`;
const HASH = 'ab'.repeat(32);

const shopInstallation = {
  id: SHOP, label: 'Shop', origin: 'https://shop.example', environment: 'production', status: 'active', verificationStatus: 'verified',
};
const otherInstallation = {
  id: OTHER, label: 'Other', origin: 'https://other.example', environment: 'staging', status: 'disabled', verificationStatus: 'expired',
};

interface PolicyVersion {
  id: string;
  status: 'draft' | 'published' | 'retired';
  version: number | null;
  policyText: string;
  textHash: string | null;
  categories: string[];
  publishedAt: string | null;
  retiredAt: string | null;
}

interface PolicyView {
  draft: PolicyVersion | null;
  published: PolicyVersion | null;
  versions: PolicyVersion[];
  clientConsentId?: string;
  receiptId?: string;
  visitorToken?: string;
}

function version(over: PolicyVersion): PolicyVersion {
  return over;
}

function emptyPolicy(): PolicyView {
  return { draft: null, published: null, versions: [], clientConsentId: SECRET_SUBJECT, receiptId: SECRET_RECEIPT, visitorToken: TOKEN };
}

let shopPolicy: PolicyView;
let otherPolicy: PolicyView;
let putStatus: number;
let publishStatus: number;
let publishedView: PolicyView | null;

function lists(url: string, method: string): Response | null {
  if (method !== 'GET') return null;
  if (url.includes('/engage/profiles')) return json({ profiles: [], nextCursor: null });
  if (url.endsWith('/engage/templates')) return json({ templates: [] });
  if (url.endsWith('/engage/segments')) return json({ segments: [] });
  if (url.endsWith('/engage/journeys')) return json({ journeys: [] });
  if (url.includes('/engage/settings/attention')) return json({ items: [] });
  if (url.includes('/engage/website/visitors')) return json({ visitors: [], nextCursor: null });
  if (url.includes('/engage/website/installations')) return json({ installations: [shopInstallation, otherInstallation] });
  return null;
}

function route(url: string, method: string, body: string): Response {
  if (url.includes('/consent-policy')) {
    const installation = url.includes(OTHER) ? OTHER : SHOP;
    const current = installation === OTHER ? otherPolicy : shopPolicy;
    if (method === 'PUT') {
      if (putStatus !== 200) return json({ error: 'Request failed' }, putStatus);
      const parsed = JSON.parse(body) as { policyText: string; categories: string[] };
      const next: PolicyView = {
        ...current,
        draft: version({
          id: DRAFT_ID, status: 'draft', version: null, policyText: parsed.policyText, textHash: null,
          categories: parsed.categories, publishedAt: null, retiredAt: null,
        }),
      };
      if (installation === OTHER) otherPolicy = next;
      else shopPolicy = next;
      return json(next);
    }
    if (method === 'POST' && url.includes('/publish')) {
      if (publishStatus !== 200 || !publishedView) return json({ error: 'Draft policy is incomplete' }, publishStatus === 200 ? 409 : publishStatus);
      if (installation === OTHER) otherPolicy = publishedView;
      else shopPolicy = publishedView;
      return json(publishedView);
    }
    return json(current);
  }
  return lists(url, method) ?? json({}, 404);
}

async function openConsent(installationId: string): Promise<void> {
  fireEvent.click(screen.getByTestId('hub-tab-website'));
  fireEvent.click(await screen.findByTestId('website-area-consent'));
  fireEvent.click(await screen.findByTestId(`installation-${installationId}`));
  await screen.findByTestId('consent-text');
}

function puts(): Call[] {
  return calls.filter((call) => call.method === 'PUT' && call.url.includes('/consent-policy') && !call.url.includes('/publish'));
}

function publishes(): Call[] {
  return calls.filter((call) => call.method === 'POST' && call.url.includes('/consent-policy/publish'));
}

beforeEach(() => {
  useAuthStore.setState({ isAdmin: true });
  shopPolicy = emptyPolicy();
  otherPolicy = emptyPolicy();
  putStatus = 200;
  publishStatus = 200;
  publishedView = null;
});
afterEach(() => { globalThis.fetch = original; });

describe('consent policy access', () => {
  it('lets an admin open policy management for an installation', async () => {
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    expect(screen.getByRole('heading', { name: 'Shop' })).toBeInTheDocument();
    expect(within(screen.getByTestId('consent-policy')).getByText('https://shop.example')).toBeInTheDocument();
    expect(screen.getByTestId('consent-text')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();
  });

  it('does not show policy management to a member', async () => {
    mockApi(route);
    useAuthStore.setState({ isAdmin: false });
    renderHub();
    expect(screen.getByTestId('hub-tab-customers')).toBeInTheDocument();
    expect(screen.queryByTestId('hub-tab-website')).toBeNull();
    expect(screen.queryByTestId('website-area-consent')).toBeNull();
    expect(screen.queryByTestId('consent-publish')).toBeNull();
    expect(screen.queryByTestId('consent-save')).toBeNull();
  });
});

describe('consent policy editor', () => {
  it('shows an empty policy without inventing a subject count or identifiers', async () => {
    mockApi(route);
    renderHub();
    fireEvent.click(screen.getByTestId('hub-tab-website'));
    fireEvent.click(await screen.findByTestId('website-area-consent'));
    expect(await screen.findByTestId('consent-choose-installation')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`installation-${SHOP}`));
    expect(await screen.findByTestId('consent-status')).toHaveTextContent('No policy published.');
    expect(screen.getByText('No versions yet. A saved draft will appear here, and publishing gives it a version number.')).toBeInTheDocument();
    expect(screen.getByTestId('consent-subject-count')).toHaveTextContent('The policy API does not include a consent subject count.');
    expect(screen.getByTestId('consent-subject-count').textContent).not.toMatch(/\d/);
    expect(screen.getByTestId('consent-save')).toHaveTextContent('Create draft');
    expect(screen.getByTestId('consent-save')).toBeDisabled();
    const text = document.body.textContent ?? '';
    expect(text).not.toContain(SECRET_SUBJECT);
    expect(text).not.toContain(SECRET_RECEIPT);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(DRAFT_ID);
    expect(text).not.toContain(HASH);
  });

  it('creates a draft from the editor', async () => {
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    fireEvent.change(screen.getByTestId('consent-text'), { target: { value: 'We store a visitor identifier.' } });
    fireEvent.click(screen.getByTestId('consent-category-essential'));
    fireEvent.click(screen.getByTestId('consent-save'));
    expect(await screen.findByTestId('consent-saved')).toHaveTextContent('Draft saved.');
    expect(screen.getByTestId('consent-save')).toHaveTextContent('Save draft');
    expect(puts()).toHaveLength(1);
    expect(JSON.parse(puts()[0]!.body)).toEqual({ policyText: 'We store a visitor identifier.', categories: ['essential'] });
    expect(Object.keys(JSON.parse(puts()[0]!.body)).sort()).toEqual(['categories', 'policyText']);
    expect(puts()[0]!.url).toContain(SHOP);
    expect(puts()[0]!.url).not.toContain(OTHER);
  });

  it('edits the saved draft and shows unsaved changes until the save succeeds', async () => {
    shopPolicy = {
      ...emptyPolicy(),
      draft: version({
        id: DRAFT_ID, status: 'draft', version: null, policyText: 'Old policy', textHash: null,
        categories: ['essential'], publishedAt: null, retiredAt: null,
      }),
    };
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    expect(await screen.findByDisplayValue('Old policy')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('consent-text'), { target: { value: 'Updated policy' } });
    expect(screen.getByTestId('consent-unsaved')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('consent-save'));
    expect(await screen.findByTestId('consent-saved')).toBeInTheDocument();
    expect(screen.queryByTestId('consent-unsaved')).toBeNull();
    expect(JSON.parse(puts()[0]!.body).policyText).toBe('Updated policy');
  });

  it('writes one text per language and saves both as one policy', async () => {
    shopPolicy = {
      ...emptyPolicy(),
      draft: version({
        id: DRAFT_ID, status: 'draft', version: null, policyText: 'We keep your choice.', textHash: null,
        categories: ['essential'], publishedAt: null, retiredAt: null,
      }),
    };
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    await screen.findByDisplayValue('We keep your choice.');
    fireEvent.click(screen.getByTestId('consent-per-language'));
    expect(screen.queryByTestId('consent-text')).toBeNull();
    expect(screen.getByLabelText('English text')).toHaveValue('We keep your choice.');
    fireEvent.click(screen.getByTestId('consent-save'));
    await screen.findByTestId('consent-saved');
    expect(screen.getByLabelText('English text')).toHaveValue('We keep your choice.');
    expect(screen.getByTestId('consent-publish')).toBeDisabled();
    expect(screen.getByTestId('consent-publish-reason')).toHaveTextContent('Add the Turkish text before publishing.');

    fireEvent.change(screen.getByLabelText('Turkish text'), { target: { value: 'Seçiminizi saklarız.' } });
    fireEvent.click(screen.getByTestId('consent-save'));
    await waitFor(() => expect(screen.getByTestId('consent-publish')).toBeEnabled());
    expect(JSON.parse(puts().at(-1)!.body).policyText).toBe('[tr]\nSeçiminizi saklarız.\n\n[en]\nWe keep your choice.');
    expect(screen.getByTestId('consent-preview')).toHaveTextContent('Turkish textSeçiminizi saklarız.English textWe keep your choice.');

    fireEvent.click(screen.getByTestId('consent-per-language'));
    expect(screen.getByTestId('consent-text')).toHaveValue('Seçiminizi saklarız.\n\nWe keep your choice.');
  });

  it('keeps the editor unchanged when saving fails', async () => {
    putStatus = 500;
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    fireEvent.change(screen.getByTestId('consent-text'), { target: { value: 'Unsaved policy' } });
    fireEvent.click(screen.getByTestId('consent-category-essential'));
    fireEvent.click(screen.getByTestId('consent-save'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed');
    expect(screen.queryByTestId('consent-saved')).toBeNull();
    expect(screen.getByTestId('consent-text')).toHaveValue('Unsaved policy');
    expect(screen.getByTestId('consent-unsaved')).toBeInTheDocument();
    expect(screen.getByTestId('consent-status')).toHaveTextContent('No policy published.');
  });

  it('asks before leaving unsaved changes and registers a page leave warning', async () => {
    otherPolicy = {
      ...emptyPolicy(),
      draft: version({
        id: DRAFT_ID, status: 'draft', version: null, policyText: 'Other only policy', textHash: null,
        categories: ['essential'], publishedAt: null, retiredAt: null,
      }),
    };
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    fireEvent.change(screen.getByTestId('consent-text'), { target: { value: 'Shop draft in progress' } });
    expect(await screen.findByTestId('consent-unsaved')).toBeInTheDocument();
    const leaving = new Event('beforeunload', { cancelable: true });
    expect(window.dispatchEvent(leaving)).toBe(false);

    fireEvent.click(screen.getByTestId(`installation-${OTHER}`));
    expect(await screen.findByTestId('consent-discard-guard')).toBeInTheDocument();
    expect(screen.getByTestId('consent-text')).toHaveValue('Shop draft in progress');
    expect(calls.some((call) => call.url.includes(OTHER) && call.url.includes('consent-policy'))).toBe(false);
    fireEvent.click(screen.getByTestId('consent-keep'));
    expect(screen.queryByTestId('consent-discard-guard')).toBeNull();
    expect(screen.getByTestId('consent-text')).toHaveValue('Shop draft in progress');

    fireEvent.click(screen.getByTestId('hub-tab-customers'));
    expect(screen.getByTestId('consent-discard-guard')).toBeInTheDocument();
    expect(screen.getByTestId('hub-tab-website')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('consent-text')).toHaveValue('Shop draft in progress');
    fireEvent.click(screen.getByTestId('consent-keep'));
    expect(screen.queryByTestId('consent-discard-guard')).toBeNull();

    fireEvent.click(screen.getByTestId('website-area-visitors'));
    expect(screen.getByTestId('consent-discard-guard')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('consent-discard'));
    await waitFor(() => expect(screen.queryByTestId('consent-text')).toBeNull());
    expect(screen.getByTestId('website-area-visitors')).toHaveAttribute('aria-selected', 'true');
  });

  it('sends the four category identifiers and explains Essential and website marketing', async () => {
    shopPolicy = {
      ...emptyPolicy(),
      draft: version({
        id: DRAFT_ID, status: 'draft', version: null, policyText: 'Category policy', textHash: null,
        categories: ['essential'], publishedAt: null, retiredAt: null,
      }),
    };
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    await screen.findByDisplayValue('Category policy');
    expect(screen.queryByTestId('consent-essential-note')).toBeNull();
    expect(screen.getByText(/email, SMS, calls, or WhatsApp/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('consent-category-essential'));
    fireEvent.click(screen.getByTestId('consent-category-analytics'));
    fireEvent.click(screen.getByTestId('consent-category-personalization'));
    fireEvent.click(screen.getByTestId('consent-category-website_marketing'));
    expect(screen.getByTestId('consent-essential-note')).toHaveTextContent(/cannot authorize a new website visitor/);
    fireEvent.click(screen.getByTestId('consent-save'));
    await screen.findByTestId('consent-saved');
    expect(JSON.parse(puts()[0]!.body).categories).toEqual(['analytics', 'personalization', 'website_marketing']);
  });

  it('validates empty policy text and text past the limit', async () => {
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    expect(screen.getByTestId('consent-text-empty')).toBeInTheDocument();
    expect(screen.getByTestId('consent-categories-empty')).toBeInTheDocument();
    expect(screen.getByTestId('consent-publish-reason')).toHaveTextContent('Save a draft before publishing.');
    fireEvent.change(screen.getByTestId('consent-text'), { target: { value: '   ' } });
    expect(screen.getByTestId('consent-text-empty')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('consent-text'), { target: { value: 'x'.repeat(20_001) } });
    expect(screen.getByTestId('consent-text-error')).toHaveTextContent((20_000).toLocaleString());
    expect(screen.getByTestId('consent-char-count')).toHaveTextContent((20_001).toLocaleString());
    expect(screen.getByTestId('consent-save')).toBeDisabled();
    fireEvent.click(screen.getByTestId('consent-save'));
    expect(puts()).toHaveLength(0);
  });

  it('loads only the selected installation policy', async () => {
    shopPolicy = {
      ...emptyPolicy(),
      draft: version({
        id: DRAFT_ID, status: 'draft', version: null, policyText: 'Shop only policy', textHash: null,
        categories: ['essential'], publishedAt: null, retiredAt: null,
      }),
    };
    otherPolicy = {
      ...emptyPolicy(),
      draft: version({
        id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', status: 'draft', version: null, policyText: 'Other only policy', textHash: null,
        categories: ['analytics'], publishedAt: null, retiredAt: null,
      }),
    };
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    expect(await screen.findByDisplayValue('Shop only policy')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`installation-${OTHER}`));
    expect(await screen.findByDisplayValue('Other only policy')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Shop only policy')).toBeNull();
    const loaded = calls.filter((call) => call.method === 'GET' && call.url.includes('/consent-policy'));
    expect(loaded.at(-1)?.url).toContain(OTHER);
    expect(loaded.at(-1)?.url).not.toContain(SHOP);
    expect(screen.getByTestId('consent-category-analytics')).toBeChecked();
    expect(screen.getByTestId('consent-category-essential')).not.toBeChecked();
  });

  it('stacks the editor and preview on a narrow layout', async () => {
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    const layout = screen.getByTestId('consent-layout');
    expect(layout.className).toContain('grid-cols-1');
    expect(layout.className).toContain('md:grid-cols-2');
    expect(screen.getByTestId('consent-preview')).toBeInTheDocument();
  });
});

describe('consent policy versions', () => {
  const publishedText = 'Published policy text';
  const retiredText = 'Retired policy text';

  beforeEach(() => {
    shopPolicy = {
      ...emptyPolicy(),
      draft: version({
        id: DRAFT_ID, status: 'draft', version: null, policyText: 'Draft policy text', textHash: null,
        categories: ['essential'], publishedAt: null, retiredAt: null,
      }),
      published: version({
        id: PUBLISHED_ID, status: 'published', version: 2, policyText: publishedText, textHash: HASH,
        categories: ['essential'], publishedAt: '2026-06-02T00:00:00.000Z', retiredAt: null,
      }),
      versions: [
        version({
          id: PUBLISHED_ID, status: 'published', version: 2, policyText: publishedText, textHash: HASH,
          categories: ['essential'], publishedAt: '2026-06-02T00:00:00.000Z', retiredAt: null,
        }),
        version({
          id: RETIRED_ID, status: 'retired', version: 1, policyText: retiredText, textHash: HASH,
          categories: ['essential'], publishedAt: '2026-05-01T00:00:00.000Z', retiredAt: '2026-06-02T00:00:00.000Z',
        }),
      ],
    };
  });

  it('shows version history and keeps the published version read-only', async () => {
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    await screen.findByDisplayValue('Draft policy text');
    expect(within(screen.getByTestId('consent-history-row-draft')).getByText('Working draft')).toBeInTheDocument();
    expect(within(screen.getByTestId('consent-history-row-draft')).getByText('Draft')).toBeInTheDocument();
    expect(within(screen.getByTestId('consent-history-row-2')).getByText('Published')).toBeInTheDocument();
    expect(within(screen.getByTestId('consent-history-row-1')).getByText('Retired')).toBeInTheDocument();
    expect(screen.getByTestId('consent-history-row-2')).toHaveAttribute('data-current', 'true');
    expect(screen.getByTestId('consent-history-row-1')).toHaveAttribute('data-current', 'false');
    expect(within(screen.getByTestId('consent-history-row-2')).getByText('Current published version')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(HASH);

    fireEvent.click(within(screen.getByTestId('consent-history-row-2')).getByRole('button'));
    const publishedBox = screen.getByTestId('consent-version-text');
    expect(publishedBox).toHaveAttribute('readonly');
    expect(publishedBox).toHaveValue(publishedText);
    fireEvent.change(publishedBox, { target: { value: 'Changed published text' } });
    expect(publishedBox).toHaveValue(publishedText);
    expect(screen.getByTestId('consent-text')).toHaveValue('Draft policy text');
    expect(screen.getByTestId('consent-text')).not.toHaveAttribute('readonly');
    expect(document.body.textContent).not.toContain(PUBLISHED_ID);
  });

  it('keeps a retired version read-only', async () => {
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    await screen.findByDisplayValue('Draft policy text');
    fireEvent.click(within(screen.getByTestId('consent-history-row-1')).getByRole('button'));
    const retiredBox = screen.getByTestId('consent-version-text');
    expect(retiredBox).toHaveAttribute('readonly');
    expect(retiredBox).toHaveValue(retiredText);
    expect(screen.getByText(/cannot be edited/)).toBeInTheDocument();
    fireEvent.change(retiredBox, { target: { value: 'Changed retired text' } });
    expect(retiredBox).toHaveValue(retiredText);
    expect(screen.getByTestId('consent-text')).toHaveValue('Draft policy text');
  });

  it('explains publishing and does not publish when confirmation is cancelled', async () => {
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    await screen.findByDisplayValue('Draft policy text');
    expect(screen.getByTestId('consent-status')).toHaveTextContent('Version 2 remains published. A newer draft is not live.');
    fireEvent.click(screen.getByTestId('consent-publish'));
    const dialog = await screen.findByTestId('consent-publish-dialog');
    expect(within(dialog).getByText(/Shop/)).toBeInTheDocument();
    expect(within(dialog).getByText(/https:\/\/shop\.example/)).toBeInTheDocument();
    expect(within(dialog).getByText('This will be published as version 3.')).toBeInTheDocument();
    expect(within(dialog).getByText('This publishes a new immutable policy version.')).toBeInTheDocument();
    expect(within(dialog).getByText('Version 2 becomes retired.')).toBeInTheDocument();
    expect(within(dialog).getByText('Existing browsers must make their consent choices again.')).toBeInTheDocument();
    expect(within(dialog).getByText('Previous grants are not carried forward to the new version.')).toBeInTheDocument();
    expect(within(dialog).getByText('Visitor issuance will require a valid receipt for the newly published policy.')).toBeInTheDocument();
    expect(within(dialog).getByText(/server-side feature flag/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('consent-publish-cancel'));
    expect(screen.queryByTestId('consent-publish-dialog')).toBeNull();
    expect(publishes()).toHaveLength(0);
    expect(screen.getByTestId('consent-status')).toHaveTextContent('Version 2 remains published. A newer draft is not live.');
  });

  it('refreshes the overview and history after a successful publication', async () => {
    publishedView = {
      ...emptyPolicy(),
      draft: null,
      published: version({
        id: '99999999-9999-4999-8999-999999999999', status: 'published', version: 3, policyText: 'Draft policy text', textHash: HASH,
        categories: ['essential'], publishedAt: '2026-07-01T00:00:00.000Z', retiredAt: null,
      }),
      versions: [
        version({
          id: '99999999-9999-4999-8999-999999999999', status: 'published', version: 3, policyText: 'Draft policy text', textHash: HASH,
          categories: ['essential'], publishedAt: '2026-07-01T00:00:00.000Z', retiredAt: null,
        }),
        version({
          id: PUBLISHED_ID, status: 'retired', version: 2, policyText: publishedText, textHash: HASH,
          categories: ['essential'], publishedAt: '2026-06-02T00:00:00.000Z', retiredAt: '2026-07-01T00:00:00.000Z',
        }),
      ],
    };
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    await screen.findByDisplayValue('Draft policy text');
    fireEvent.click(screen.getByTestId('consent-publish'));
    fireEvent.click(await screen.findByTestId('consent-confirm-publish'));
    expect(await screen.findByTestId('consent-published')).toHaveTextContent('Version 3 is now published. Version 2 is retired.');
    expect(publishes()).toHaveLength(1);
    expect(publishes()[0]!.body).toBe('{}');
    expect(publishes()[0]!.url).toContain(`/installations/${SHOP}/consent-policy/publish`);
    expect(screen.getByTestId('consent-status')).toHaveTextContent('Version 3 is published.');
    expect(screen.getByTestId('consent-history-row-3')).toHaveAttribute('data-current', 'true');
    expect(within(screen.getByTestId('consent-history-row-2')).getByText('Retired')).toBeInTheDocument();
    expect(screen.queryByTestId('consent-publish-dialog')).toBeNull();
    expect(screen.getByTestId('consent-text')).toHaveValue('');
    expect(screen.getByTestId('consent-text')).not.toHaveAttribute('readonly');
  });

  it('does not show success when publication fails', async () => {
    publishStatus = 409;
    mockApi(route);
    renderHub();
    await openConsent(SHOP);
    await screen.findByDisplayValue('Draft policy text');
    fireEvent.click(screen.getByTestId('consent-publish'));
    fireEvent.click(await screen.findByTestId('consent-confirm-publish'));
    expect(await screen.findByText('Draft policy is incomplete')).toBeInTheDocument();
    expect(screen.queryByTestId('consent-published')).toBeNull();
    expect(screen.getByTestId('consent-publish-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('consent-status')).toHaveTextContent('Version 2 remains published. A newer draft is not live.');
    expect(screen.getByTestId('consent-history-row-2')).toHaveAttribute('data-current', 'true');
    expect(within(screen.getByTestId('consent-history-row-2')).getByText('Published')).toBeInTheDocument();
  });
});
