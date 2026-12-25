import { render, screen } from '@testing-library/react';
import { FormatCanvas } from '@/engage/popupEditor/FormatCanvas';
import { PROPERTY_REGISTRY } from '@/engage/popupEditor/propertyRegistry';

/** The editor's canvas dresses the pop-up as the website does (sdk/src/popupLook.ts), and the colours can be edited. */

const show = (format: 'centered_modal' | 'top_announcement_bar' | 'fullscreen_overlay', rootProps?: Record<string, unknown>) =>
  render(<FormatCanvas format={format} viewport="desktop" rootProps={rootProps}><p>Hi</p></FormatCanvas>);

describe('the look of a pop-up on the canvas', () => {
  it('colours the whole pop-up, with light buttons on a dark one', () => {
    show('centered_modal', { background: '#0b0b0b', borderRadius: 0 });
    const panel = screen.getByTestId('format-panel');
    expect(panel).toHaveStyle({ backgroundColor: 'rgb(11, 11, 11)', color: 'rgb(255, 255, 255)', borderRadius: '0px' });
    expect(panel.style.getPropertyValue('--popup-button-bg')).toBe('#fff');
  });
  it('keeps the plain look without one: a window as it was, a bar dark', () => {
    const { unmount } = show('centered_modal');
    expect(screen.getByTestId('format-panel').getAttribute('style')).toBeNull();
    unmount();
    show('top_announcement_bar');
    expect(screen.getByTestId('format-frame-top_announcement_bar')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  });
  it('gives a light bar dark buttons, and rounds no corners at the edges of the page', () => {
    show('top_announcement_bar', { background: '#ffe066', borderRadius: 24 });
    const bar = screen.getByTestId('format-frame-top_announcement_bar');
    expect(bar.style.getPropertyValue('--popup-button-bg')).toBe('');
    expect(bar.style.borderRadius).toBe('');
  });
  it('offers every colour the AI can set, so a person can change it', () => {
    const keys = (type: string) => PROPERTY_REGISTRY[type]!.map((field) => field.key);
    expect(keys('button')).toEqual(expect.arrayContaining(['background', 'color', 'borderRadius']));
    expect(keys('container')).toEqual(expect.arrayContaining(['background', 'color', 'borderRadius']));
  });
});
