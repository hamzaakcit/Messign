import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReelVideoPanel } from '@/engage/ReelVideoPanel';
import { fetchAPI } from '@/lib/apiCore';

vi.mock('@/lib/apiCore', () => ({ fetchAPI: vi.fn() }));
vi.mock('@/stores/authStore', () => ({ useAuthStore: (select: (state: { user: { role: string } }) => unknown) => select({ user: { role: 'admin' } }) }));

describe('Reel video panel', () => {
  it('sends the visible estimate with the selected quality and opens the saved MP4', async () => {
    const fetch = vi.mocked(fetchAPI);
    fetch.mockResolvedValueOnce({
      configured: true, monthlyLimitCents: 2500, canConfigure: true, canGenerate: true, jobs: [],
      profiles: [
        { id: 'fast', seconds: 6, costCents: 60 }, { id: 'studio', seconds: 8, costCents: 160 },
        { id: 'extended_15', seconds: 15, costCents: 353 }, { id: 'extended_30', seconds: 30, costCents: 705 },
      ],
    }).mockResolvedValueOnce({ job: { id: 'video-1', profile: 'extended_30', seconds: 30, costCents: 705, status: 'ready' } })
      .mockResolvedValueOnce({ previewUrl: 'https://example.com/preview', downloadUrl: 'https://example.com/download' });
    render(<ReelVideoPanel contentId="reel-1" coverUrl="https://example.com/cover.jpg" />);
    expect(await screen.findByRole('button', { name: 'Generate video · est. $1.60' })).toBeEnabled();
    expect(screen.getByRole('img', { name: 'Reel cover' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Extended 15s Kling 4.0 · $3.53' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Extended 30s Kling 4.0 · $7.05' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generate video · est. $7.05' }));
    await waitFor(() => expect(fetch).toHaveBeenNthCalledWith(2, '/engage/reel-videos/reel-1', {
      method: 'POST', body: expect.stringContaining('"profile":"extended_30","motion":"push_in","costCents":705'),
    }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open video' }));
    expect(await screen.findByRole('link', { name: 'Download MP4' })).toHaveAttribute('href', 'https://example.com/download');
    expect(screen.getByLabelText('Reel video preview')).toHaveAttribute('src', 'https://example.com/preview');
  });
});
