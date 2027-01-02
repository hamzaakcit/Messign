import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EmailCampaignDetailPanel } from '@/pages/marketing/components/EmailCampaignDetailPanel';

const { getEmailCampaign } = vi.hoisted(() => ({ getEmailCampaign: vi.fn() }));

vi.mock('@/lib/marketingApi', () => ({ marketingAPI: { getEmailCampaign } }));
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'u1' } }) }));

/** Stored email HTML is whatever a caller of the API saved, so the preview must treat it as untrusted. */
const STORED_HTML = [
  '<html><head><style>p { color: red; }</style></head><body>',
  '<p>Spring offer</p>',
  '<img src="x" onerror="window.__ran = true">',
  '<script>window.__ran = true</script>',
  '</body></html>',
].join('');

async function renderPreview(): Promise<HTMLElement> {
  const { container } = render(
    <MemoryRouter>
      <EmailCampaignDetailPanel emailId="e1" />
    </MemoryRouter>,
  );
  await screen.findByText('Spring');
  return container;
}

describe('EmailCampaignDetailPanel preview', () => {
  beforeEach(() => {
    getEmailCampaign.mockReset();
    getEmailCampaign.mockResolvedValue({
      id: 'e1',
      name: 'Spring',
      subject: 'Hello',
      status: 'draft',
      body_html: STORED_HTML,
    });
  });

  it('keeps the stored HTML out of the app document', async () => {
    const container = await renderPreview();
    expect(container.querySelector('[onerror]')).toBeNull();
    expect(container.querySelector('script, style, img')).toBeNull();
  });

  it('shows the email unchanged in a frame that may not run scripts or reach the app', async () => {
    await renderPreview();
    const frame = screen.getByTitle('Email campaign preview');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('srcdoc')).toBe(STORED_HTML);
  });
});
