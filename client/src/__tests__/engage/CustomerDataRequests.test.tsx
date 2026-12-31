import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomerDetailPage } from '@/engage/CustomerDetailPage';
import { CustomersSection } from '@/engage/CustomersPage';

const ID = '00000000-0000-0000-0000-000000000001';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const trail = (erasedAt: string | null) => ({
  profile: { id: ID, externalId: erasedAt ? `erased:${ID}` : 'Kitap 1/a', attributes: {}, timezone: null, locale: null, createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-01T10:00:00Z',
    erasedAt, identifiers: { email: erasedAt ? null : 'ayse@example.com', phone: null }, consents: {} },
  identifiers: [], consents: [], suppressions: [], enrollments: [], messages: [], events: [],
});

describe('a customer\'s data requests (WP-35)', () => {
  const original = globalThis.fetch;
  let calls: Array<{ path: string; body: unknown }>;
  let erased: boolean;
  let answer: (path: string) => Response;
  let saved: Array<{ name: string; blob: Blob }>;

  beforeEach(() => {
    calls = []; erased = false; saved = [];
    answer = (path) => { if (path.endsWith('/erase')) erased = true; return json(path.endsWith('/erase') ? { erasedAt: '2026-12-24T10:00:00Z' } : { customer: { customerId: 'Kitap 1/a' }, incomplete: [] }); };
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), 'http://localhost').pathname;
      if (init?.method !== 'POST') return json(trail(erased ? '2026-12-24T10:00:00Z' : null));
      calls.push({ path: path.replace('/api/engage/profiles/', ''), body: JSON.parse(String(init.body)) });
      return answer(path);
    }) as typeof fetch;
    let blob: Blob;
    URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x'; }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, blob }); });
  });
  afterEach(() => { globalThis.fetch = original; vi.restoreAllMocks(); });

  const open = (isAdmin = true) => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><CustomerDetailPage id={ID} isAdmin={isAdmin} /></MemoryRouter>
    </QueryClientProvider>);

  it('downloads everything as a file named after the customer', async () => {
    open();
    fireEvent.click(await screen.findByTestId('customer-export'));
    expect(await screen.findByRole('status')).toHaveTextContent(/holds personal data/);
    expect(calls).toEqual([{ path: `${ID}/export`, body: {} }]);
    expect(saved.map((s) => s.name)).toEqual(['customer-Kitap_1_a.json']);
    expect(saved[0]!.blob.size).toBeGreaterThan(20);
  });

  it('says when the file is not complete', async () => {
    answer = () => json({ incomplete: ['events'] });
    open();
    fireEvent.click(await screen.findByTestId('customer-export'));
    expect(await screen.findByRole('status')).toHaveTextContent(/not complete.*events/);
  });

  it('deletes only after the exact customer ID is typed, and then shows a deleted customer without the buttons', async () => {
    open();
    fireEvent.click(await screen.findByTestId('customer-erase'));
    const form = within(screen.getByTestId('customer-erase-form'));
    expect(form.getByText(/cannot be undone/)).toBeInTheDocument();
    for (const wrong of ['', 'kitap 1/a', 'Kitap 1/a ']) {
      fireEvent.change(screen.getByTestId('customer-erase-confirm'), { target: { value: wrong } });
      expect(screen.getByTestId('customer-erase-submit')).toBeDisabled();
      fireEvent.submit(screen.getByTestId('customer-erase-form'));
    }
    expect(calls).toEqual([]);
    fireEvent.change(screen.getByTestId('customer-erase-confirm'), { target: { value: 'Kitap 1/a' } });
    fireEvent.click(screen.getByTestId('customer-erase-submit'));
    expect(await screen.findByRole('heading', { name: 'Deleted customer' })).toBeInTheDocument();
    expect(calls).toEqual([{ path: `${ID}/erase`, body: { confirm: 'Kitap 1/a' } }]);
    expect(screen.getByTestId('customer-erased')).toHaveTextContent(/was deleted on/);
    expect(screen.queryByTestId('customer-data-requests')).toBeNull();
  });

  it('somebody without a customer number is deleted by typing their email address, and our own ID is never on the screen (LW-03)', async () => {
    const own = 'list_0b8e1c5e-1111-4222-8333-444455556666';
    const post = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') return post(input, init);
      const t = trail(erased ? '2026-12-24T10:00:00Z' : null);
      return json(erased ? t : { ...t, profile: { ...t.profile, externalId: own, attributes: { first_name: 'Ayşe', last_name: 'Kaya' } } });
    }) as typeof fetch;
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ayşe Kaya' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('customer-export'));
    await waitFor(() => expect(saved.map((s) => s.name)).toEqual(['customer.json']));
    fireEvent.click(screen.getByTestId('customer-erase'));
    expect(document.body.textContent).not.toContain('list_');
    expect(screen.getByTestId('customer-erase-submit')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Type the email address to confirm'), { target: { value: 'ayse@example.com' } });
    fireEvent.click(screen.getByTestId('customer-erase-submit'));
    expect(await screen.findByRole('heading', { name: 'Deleted customer' })).toBeInTheDocument();
    expect(calls[1]).toEqual({ path: `${ID}/erase`, body: { confirm: own } });
  });

  it('shows why a deletion was refused, and closing the form forgets what was typed', async () => {
    answer = () => json({ error: 'This customer\'s data is in use right now. Nothing was deleted. Try again in a minute.', code: 'busy' }, 409);
    open();
    fireEvent.click(await screen.findByTestId('customer-erase'));
    fireEvent.change(screen.getByTestId('customer-erase-confirm'), { target: { value: 'Kitap 1/a' } });
    fireEvent.click(screen.getByTestId('customer-erase-submit'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/in use right now/);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByTestId('customer-erase'));
    expect(screen.getByTestId('customer-erase-confirm')).toHaveValue('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a member sees neither button', async () => {
    open(false);
    await screen.findByRole('heading', { name: 'Kitap 1/a' });
    expect(screen.queryByTestId('customer-data-requests')).toBeNull();
  });

  it('the list shows a deleted customer in words, not as an internal id', async () => {
    globalThis.fetch = vi.fn(async () => json({ nextCursor: null, profiles: [
      { id: ID, externalId: `erased:${ID}`, email: null, emailConsent: 'granted', suppressed: false, erased: true, createdAt: '2026-11-01T10:00:00Z', lastEventAt: null }] })) as typeof fetch;
    render(<QueryClientProvider client={new QueryClient()}><CustomersSection onOpen={vi.fn()} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByText('Deleted customer')).toBeInTheDocument());
    expect(screen.queryByText(/erased:/)).toBeNull();
  });
});
