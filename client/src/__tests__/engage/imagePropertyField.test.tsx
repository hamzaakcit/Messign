import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImagePropertyField } from '../../engage/popupEditor/propertyControls.js';
import type { WebsiteAsset } from '../../engage/websiteApi.js';

/**
 * Phase 8D.6C: the popup editor's Image property control — a compact picker that lets an admin upload a
 * new image or reuse one already uploaded to this installation, instead of typing a storage URL by hand.
 * Tested directly (no Craft.js mounting needed): the field takes `value`/`onCommit` exactly like every
 * other control in propertyControls.tsx, so a plain render exercises the same contract.
 */

const { listWebsiteAssets, uploadWebsiteAsset } = vi.hoisted(() => ({
  listWebsiteAssets: vi.fn(),
  uploadWebsiteAsset: vi.fn(),
}));
vi.mock('../../engage/websiteApi.js', () => ({ listWebsiteAssets, uploadWebsiteAsset }));

const INSTALLATION_ID = '11111111-1111-1111-1111-111111111111';

function asset(name: string, url = `https://cdn.example.com/${name}`): WebsiteAsset {
  return { url, name, sizeBytes: 100, createdAt: '2026-01-01T00:00:00.000Z' };
}

describe('ImagePropertyField (8D.6C)', () => {
  beforeEach(() => {
    listWebsiteAssets.mockReset();
    uploadWebsiteAsset.mockReset();
  });

  it('shows "No image selected" and an icon placeholder when no src is set', () => {
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={vi.fn()} />);
    expect(screen.getByText('No image selected')).toBeInTheDocument();
  });

  it('shows the current URL as the trigger label when a src is already set', () => {
    render(<ImagePropertyField label="Image" value="https://cdn.example.com/a.png" installationId={INSTALLATION_ID} onCommit={vi.fn()} />);
    expect(screen.getByText('https://cdn.example.com/a.png')).toBeInTheDocument();
  });

  it('lazily fetches the installation\'s assets only once the picker is opened', async () => {
    listWebsiteAssets.mockResolvedValue([]);
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={vi.fn()} testId="prop-image-src" />);
    expect(listWebsiteAssets).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(listWebsiteAssets).toHaveBeenCalledWith(INSTALLATION_ID));
  });

  it('lists existing assets and selecting one commits its URL and closes the picker', async () => {
    listWebsiteAssets.mockResolvedValue([asset('a.png'), asset('b.jpg')]);
    const onCommit = vi.fn();
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={onCommit} testId="prop-image-src" />);
    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(screen.getByTestId('prop-image-src-asset-a.png')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('prop-image-src-asset-b.jpg'));

    expect(onCommit).toHaveBeenCalledWith('https://cdn.example.com/b.jpg');
    await waitFor(() => expect(screen.queryByTestId('prop-image-src-picker')).not.toBeInTheDocument());
  });

  it('shows "no images uploaded yet" when the installation has none', async () => {
    listWebsiteAssets.mockResolvedValue([]);
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={vi.fn()} testId="prop-image-src" />);
    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(screen.getByText(/no images uploaded yet/i)).toBeInTheDocument());
  });

  it('surfaces a load error without crashing', async () => {
    listWebsiteAssets.mockRejectedValue(new Error('Asset storage is not configured.'));
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={vi.fn()} testId="prop-image-src" />);
    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Asset storage is not configured.'));
  });

  it('uploading a file commits the returned URL, adds it to the gallery, and closes the picker', async () => {
    listWebsiteAssets.mockResolvedValue([asset('existing.png')]);
    uploadWebsiteAsset.mockResolvedValue(asset('fresh.png', 'https://cdn.example.com/fresh.png'));
    const onCommit = vi.fn();
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={onCommit} testId="prop-image-src" />);
    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(screen.getByTestId('prop-image-src-asset-existing.png')).toBeInTheDocument());

    const file = new File(['bytes'], 'fresh.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('prop-image-src-upload'), { target: { files: [file] } });

    await waitFor(() => expect(onCommit).toHaveBeenCalledWith('https://cdn.example.com/fresh.png'));
    expect(uploadWebsiteAsset).toHaveBeenCalledWith(INSTALLATION_ID, file);
    await waitFor(() => expect(screen.queryByTestId('prop-image-src-picker')).not.toBeInTheDocument());
  });

  it('shows an upload error and leaves the field uncommitted', async () => {
    listWebsiteAssets.mockResolvedValue([]);
    uploadWebsiteAsset.mockRejectedValue(new Error('Images must be 5MB or smaller.'));
    const onCommit = vi.fn();
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={onCommit} testId="prop-image-src" />);
    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(listWebsiteAssets).toHaveBeenCalled());

    const file = new File(['bytes'], 'big.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('prop-image-src-upload'), { target: { files: [file] } });

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Images must be 5MB or smaller.'));
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByTestId('prop-image-src-picker')).toBeInTheDocument();
  });

  it('a Reset button is rendered when onReset is given, and calls it', () => {
    const onReset = vi.fn();
    render(<ImagePropertyField label="Image" value="https://cdn.example.com/a.png" installationId={INSTALLATION_ID} onCommit={vi.fn()} onReset={onReset} />);
    fireEvent.click(screen.getByLabelText('Reset Image to default'));
    expect(onReset).toHaveBeenCalled();
  });

  it('closing the picker does not refetch assets on reopen', async () => {
    listWebsiteAssets.mockResolvedValue([asset('a.png')]);
    render(<ImagePropertyField label="Image" value="" installationId={INSTALLATION_ID} onCommit={vi.fn()} testId="prop-image-src" />);
    fireEvent.click(screen.getByTestId('prop-image-src'));
    await waitFor(() => expect(screen.getByTestId('prop-image-src-asset-a.png')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Close'));
    expect(screen.queryByTestId('prop-image-src-picker')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('prop-image-src'));
    expect(screen.getByTestId('prop-image-src-asset-a.png')).toBeInTheDocument();
    expect(listWebsiteAssets).toHaveBeenCalledTimes(1);
  });
});
