import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstagramConnectionCard } from '@/engage/InstagramConnectionCard';
import { marketingAPI } from '@/lib/marketingApi';
import { useAuthStore } from '@/stores/authStore';

vi.mock('@/lib/marketingApi', () => ({
  marketingAPI: {
    getInstagramConnection: vi.fn(),
    saveInstagramConnection: vi.fn(),
    deleteInstagramConnection: vi.fn(),
  },
}));

describe('InstagramConnectionCard', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: { id: 'user-1', authUserId: 'user-1', role: 'admin' } as never,
    });
    vi.mocked(marketingAPI.getInstagramConnection).mockReset();
    vi.mocked(marketingAPI.saveInstagramConnection).mockReset();
    vi.mocked(marketingAPI.deleteInstagramConnection).mockReset();
  });

  it('opens reconnect form when the saved token cannot be read', async () => {
    vi.mocked(marketingAPI.getInstagramConnection).mockResolvedValue({
      connected: false,
      accountId: '17841400000000000',
      username: 'messign',
      needsReconnect: true,
    });

    render(<InstagramConnectionCard />);

    expect(await screen.findByText(/cannot be read after a server secret change/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Instagram business account id/i)).toHaveValue('17841400000000000');
    expect(screen.getByRole('button', { name: /Reconnect Instagram/i })).toBeInTheDocument();
  });

  it('disconnects then shows the connect form', async () => {
    vi.mocked(marketingAPI.getInstagramConnection).mockResolvedValue({
      connected: true,
      accountId: '17841400000000000',
      username: 'messign',
      needsReconnect: false,
    });
    vi.mocked(marketingAPI.deleteInstagramConnection).mockResolvedValue({
      connected: false,
      accountId: null,
      username: null,
      needsReconnect: false,
    });

    render(<InstagramConnectionCard />);

    expect(await screen.findByText(/Instagram connected as @messign/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Disconnect/i }));

    await waitFor(() => expect(marketingAPI.deleteInstagramConnection).toHaveBeenCalledWith('user-1'));
    expect(await screen.findByRole('button', { name: /Connect Instagram/i })).toBeInTheDocument();
  });
});
