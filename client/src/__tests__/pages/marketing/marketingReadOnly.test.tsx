/** Screens of the Company-OS marketing area for a role that may read but not change (the server refuses changes). */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketingAPI } from '@/lib/marketingApi';
import { useAuthStore } from '@/stores/authStore';
import { BrandProfileManager } from '@/pages/marketing/components/BrandProfileManager';
import { LeadDetailPanel } from '@/pages/marketing/components/LeadDetailPanel';
import { BuilderSection } from '@/pages/marketing/sections/BuilderSection';

vi.mock('@/components/dora/DoraInsightBar', () => ({ DoraInsightBar: () => null }));
vi.mock('@/pages/marketing/components/UnlayerEditor', () => ({ UnlayerEditor: () => <div data-testid="editor" /> }));
vi.mock('@/pages/marketing/components/CampaignMetricsPanel', () => ({ CampaignMetricsPanel: () => null }));
vi.mock('@/lib/marketingApi', () => ({
  marketingAPI: {
    listBrandProfiles: vi.fn(async () => ({ profiles: [{ id: 'b1', brand_name: 'Lilyana', tone_keywords: [] }] })),
    getBrandProfileStats: vi.fn(async () => ({ stats: [] })),
    getLead: vi.fn(async () => ({ id: 'l1', name: 'Reader', email: 'reader@example.test', status: 'new', score: 10, source: 'web', tags: [], created_at: '2026-11-20T00:00:00Z' })),
    listEmailCampaigns: vi.fn(async () => ({ data: [{ id: 'e1', name: 'Window week', subject: 'New in', status: 'draft', body_html: '<p>Hello</p>', updated_at: '2026-11-20T00:00:00Z' }] })),
    updateEmailCampaign: vi.fn(),
  },
}));

const signIn = (role: string) => useAuthStore.setState({ user: { id: 'u1', authUserId: 'u1', role } as never });
const show = (ui: JSX.Element) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe.each(['manager', 'admin'])('for the role %s', (role) => {
  beforeEach(() => signIn(role));

  it('offers to create a brand', async () => {
    show(<BrandProfileManager />);
    expect(await screen.findByRole('button', { name: '+ Create Brand' })).toBeInTheDocument();
  });

  it('opens a saved email in the editor', async () => {
    show(<BuilderSection />);
    fireEvent.click(await screen.findByText('Window week'));
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});

describe('for another role', () => {
  beforeEach(() => signIn('member'));

  it('lists the brands and opens none for editing', async () => {
    show(<BrandProfileManager />);
    expect(await screen.findByRole('button', { name: /Lilyana/ })).toBeDisabled();
    expect(screen.queryByRole('button', { name: '+ Create Brand' })).not.toBeInTheDocument();
  });

  it('shows a lead without the actions on it', async () => {
    show(<LeadDetailPanel leadId="l1" onUpdated={() => undefined} />);
    expect(await screen.findByTestId('marketing-read-only')).toBeInTheDocument();
    for (const name of ['Score', 'Qualify', 'Convert to CRM', 'Disqualify']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('shows a saved email as a preview, with no editor and no Save', async () => {
    show(<BuilderSection />);
    expect(screen.getByTestId('marketing-read-only')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open AI Email Studio' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByText('Window week'));
    expect(screen.getByTitle('Email preview')).toHaveAttribute('sandbox', '');
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(marketingAPI.updateEmailCampaign).not.toHaveBeenCalled();
  });
});
