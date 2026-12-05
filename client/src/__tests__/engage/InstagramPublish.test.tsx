import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstagramPublish } from '@/engage/InstagramPublish';
import { marketingAPI } from '@/lib/marketingApi';
import { marketingRequest } from '@/lib/marketingApi/helpers';
import { useAuthStore } from '@/stores/authStore';

vi.mock('@/lib/marketingApi', () => ({
  marketingAPI: { instagramPublishMode: vi.fn(), getInstagramConnection: vi.fn() },
}));
vi.mock('@/lib/marketingApi/helpers', () => ({ marketingRequest: vi.fn() }));

describe('InstagramPublish', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: { id: 'user-1', authUserId: 'user-1', role: 'admin' } as never });
    vi.mocked(marketingRequest).mockReset();
    vi.mocked(marketingAPI.instagramPublishMode).mockResolvedValue({ mode: 'live' });
    vi.mocked(marketingAPI.getInstagramConnection).mockResolvedValue({
      connected: true, accountId: '17841400000000000', username: 'shop', needsReconnect: false,
    });
  });

  it('asks before posting, then links to the live post', async () => {
    vi.mocked(marketingRequest).mockResolvedValue({ state: 'published', mediaId: '1', permalink: 'https://www.instagram.com/p/abc/' });
    render(<InstagramPublish contentId="c1" kind="photo" caption="Fresh tulips" />);
    await screen.findByText(/connected as @shop/);
    fireEvent.click(screen.getByRole('button', { name: 'Publish post to Instagram' }));
    expect(marketingRequest).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Confirm publishing' })).toHaveTextContent('Publish this post now to @shop?');
    fireEvent.click(screen.getByRole('button', { name: 'Publish now' }));
    expect(await screen.findByRole('link', { name: 'View on Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/p/abc/');
    expect(marketingRequest).toHaveBeenCalledWith('/content/c1/publish-instagram', { method: 'POST', body: '{}' }, 'user-1', 150_000);
  });

  it('explains why nothing can be posted while the server is not live', async () => {
    vi.mocked(marketingAPI.instagramPublishMode).mockResolvedValue({ mode: 'mock' });
    render(<InstagramPublish contentId="c1" kind="reel" />);
    expect(await screen.findByText(/Live publishing is turned off/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish Reel to Instagram' })).toBeDisabled();
  });

  it('keeps the reason on screen and offers another try', async () => {
    vi.mocked(marketingRequest).mockRejectedValue(new Error('Instagram rejected the request: bad media'));
    render(<InstagramPublish contentId="c1" kind="story" />);
    fireEvent.click(screen.getByRole('button', { name: 'Publish story to Instagram' }));
    expect(screen.getByText('Stories are published without a caption.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publish now' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('bad media'));
    expect(screen.getByRole('button', { name: 'Try publishing again' })).toBeEnabled();
  });
});
