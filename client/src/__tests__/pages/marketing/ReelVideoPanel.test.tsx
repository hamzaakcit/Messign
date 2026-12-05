import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReelVideoPanel } from '@/engage/ReelVideoPanel';
import { fetchAPI } from '@/lib/apiCore';

vi.mock('@/lib/apiCore', () => ({ fetchAPI: vi.fn() }));
vi.mock('@/stores/authStore', () => ({ useAuthStore: (select: (state: { user: { role: string } }) => unknown) => select({ user: { role: 'admin' } }) }));

const profiles = [
  { id: 'fast', seconds: 6, costCents: 60, audioCostCents: 90 }, { id: 'studio', seconds: 8, costCents: 160, audioCostCents: 320 },
  { id: 'extended_15', seconds: 15, costCents: 353 }, { id: 'extended_30', seconds: 30, costCents: 705 },
];

describe('Reel video panel', () => {
  it('sends the visible estimate with the selected quality and opens the saved MP4', async () => {
    const fetch = vi.mocked(fetchAPI);
    fetch.mockResolvedValueOnce({
      configured: true, monthlyLimitCents: 2500, canConfigure: true, canGenerate: true, jobs: [],
      profiles,
    }).mockResolvedValueOnce({ job: { id: 'video-1', profile: 'extended_30', seconds: 30, costCents: 705, status: 'ready' } })
      .mockResolvedValueOnce({ previewUrl: 'https://example.com/preview', downloadUrl: 'https://example.com/download' });
    render(<ReelVideoPanel contentId="reel-1" coverUrl="https://example.com/cover.jpg" />);
    // The cheapest render is preselected, priced with its soundtrack; switching sound off changes the estimate.
    expect(await screen.findByRole('button', { name: 'Generate video · est. $0.90' })).toBeEnabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Generate audio (Veo)' }));
    expect(screen.getByRole('button', { name: 'Generate video · est. $0.60' })).toBeEnabled();
    expect(screen.getByRole('img', { name: 'Reel cover' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Extended 15s Kling 4.0 · $3.53' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Extended 30s Kling 4.0 · $7.05' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate video · est. $7.05' }));
    await waitFor(() => expect(fetch).toHaveBeenNthCalledWith(2, '/engage/reel-videos/reel-1', {
      method: 'POST', body: expect.stringContaining('"profile":"extended_30","motion":"push_in","costCents":705'),
    }));
    expect(await screen.findByRole('link', { name: 'Download MP4' })).toHaveAttribute('href', 'https://example.com/download');
    expect(screen.getByLabelText('Reel video preview')).toHaveAttribute('src', 'https://example.com/preview');
  });

  it('reloads persisted ready jobs even when Lucy seeds an in-flight job', async () => {
    const fetch = vi.mocked(fetchAPI);
    fetch.mockImplementation(async (url, init) => {
      const path = String(url);
      if (path.endsWith('/access')) {
        return { previewUrl: 'https://example.com/saved-preview', downloadUrl: 'https://example.com/saved-download' };
      }
      if (init && typeof init === 'object' && 'method' in init && init.method === 'POST' && path.includes('/refresh')) {
        return { job: { id: 'seed-1', profile: 'fast', seconds: 6, costCents: 60, status: 'queued', errorCode: null } };
      }
      return {
        configured: true, monthlyLimitCents: 2500, canConfigure: true, canGenerate: true, profiles,
        jobs: [
          { id: 'ready-1', profile: 'studio', seconds: 8, costCents: 160, status: 'ready', errorCode: null },
          { id: 'seed-1', profile: 'fast', seconds: 6, costCents: 60, status: 'queued', errorCode: null },
        ],
      };
    });
    render(
      <ReelVideoPanel
        contentId="reel-2"
        coverUrl="https://example.com/cover.jpg"
        initialJob={{ id: 'seed-1', profile: 'fast', seconds: 6, costCents: 60, status: 'queued', errorCode: null }}
      />,
    );
    expect(await screen.findByText('Video history')).toBeInTheDocument();
    expect(screen.getByText('Studio · 8s')).toBeInTheDocument();
    expect(screen.getByText('Fast · 6s')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Download MP4' })).toHaveAttribute('href', 'https://example.com/saved-download');
    expect(screen.getByLabelText('Reel video preview')).toHaveAttribute('src', 'https://example.com/saved-preview');
    expect(fetch).toHaveBeenCalledWith('/engage/reel-videos/reel-2');
    expect(fetch).toHaveBeenCalledWith('/engage/reel-videos/reel-2/ready-1/access');
  });

  it('says what to do when the workspace has no video account, and offers no generate button', async () => {
    vi.mocked(fetchAPI).mockReset().mockResolvedValueOnce({
      configured: false, monthlyLimitCents: null, canConfigure: true, canGenerate: true, jobs: [], profiles,
    });
    render(<ReelVideoPanel contentId="reel-3" coverUrl="https://example.com/cover.jpg" />);
    expect(await screen.findByText(/no video account yet\. Ask Messign to connect/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generate video/ })).not.toBeInTheDocument();
  });
});
