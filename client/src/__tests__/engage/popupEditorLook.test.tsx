import { Editor, Frame } from '@craftjs/core';
import { act, render, screen } from '@testing-library/react';
import { CANVAS_CSS, scopeCss } from '@/engage/popupEditor/canvasCss';
import { FormatCanvas, languageOf } from '@/engage/popupEditor/FormatCanvas';
import { CRAFT_RESOLVER } from '@/engage/popupEditor/craftComponents';
import { popupDocumentToCraftNodes } from '@/engage/popupEditor/craftSchema';
import { PROPERTY_REGISTRY } from '@/engage/popupEditor/propertyRegistry';

/** The editor's canvas dresses the pop-up as the website does (sdk/src/popupLook.ts), and the colours can be edited. */

const show = (format: 'centered_modal' | 'top_announcement_bar' | 'fullscreen_overlay', rootProps?: Record<string, unknown>) =>
  render(<FormatCanvas format={format} viewport="desktop" rootProps={rootProps}><p>Hi</p></FormatCanvas>);

describe('the look of a pop-up on the canvas', () => {
  it('colours the whole pop-up, with light buttons on a dark one', () => {
    show('centered_modal', { background: '#0b0b0b', borderRadius: 0 });
    const panel = screen.getByTestId('format-panel');
    expect(panel.style).toMatchObject({ backgroundColor: 'rgb(11, 11, 11)', color: 'rgb(255, 255, 255)', borderRadius: '0px' });
    expect(panel).toHaveClass('ms-panel', 'ms-dark');
  });
  it('adds nothing without one', () => {
    const { unmount } = show('centered_modal');
    expect(screen.getByTestId('format-panel').getAttribute('style')).toBeNull();
    unmount();
    show('top_announcement_bar');
    expect(screen.getByTestId('format-frame-top_announcement_bar').className).toBe('ms-doc ms-bar ms-top');
  });
  it('gives a light bar dark buttons, and rounds no corners at the edges of the page', () => {
    show('top_announcement_bar', { background: '#ffe066', borderRadius: 24 });
    const bar = screen.getByTestId('format-frame-top_announcement_bar');
    expect(bar).toHaveClass('ms-light');
    expect(bar.style.borderRadius).toBe('');
  });
  it('offers every colour the AI can set, so a person can change it', () => {
    const keys = (type: string) => PROPERTY_REGISTRY[type]!.map((field) => field.key);
    expect(keys('button')).toEqual(expect.arrayContaining(['background', 'color', 'borderRadius']));
    expect(keys('container')).toEqual(expect.arrayContaining(['background', 'color', 'borderRadius']));
  });
});

describe('the style sheet of the website on the canvas', () => {
  it('keeps every rule inside the canvas, and phone rules inside its phone view', () => {
    expect(scopeCss(`/* a, b { } */ :host { all: initial; } .a, .b:has(+ .c, + .d) { color: red; }
      @media (max-width: 480px) { .a { left: 0; } } @media (prefers-reduced-motion: no-preference) { .a { animation: x; } }
      @keyframes x { from { opacity: 0; } to { opacity: 1; } } .e { top: 0; }`, '.c', '.c.p').replace(/\s+/g, ' ').trim())
      .toBe('.c .a, .c .b:has(+ .c, + .d) { color: red; } .c.p .a { left: 0; } .c .e { top: 0; }');
  });
  it('reaches nothing else in the app', () => {
    const selectors = CANVAS_CSS.split('}').map((rule) => rule.split('{')[0]!.trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(50);
    for (const selector of selectors) for (const one of selector.split(/,(?![^(]*\))/)) expect(one.trim()).toMatch(/^\.ms-canvas\b/);
  });
});

describe('the components on the canvas', () => {
  const draw = (viewport: 'desktop' | 'mobile', ...children: object[]) => render(
    <Editor resolver={CRAFT_RESOLVER}>
      <FormatCanvas format="centered_modal" viewport={viewport}>
        <Frame data={popupDocumentToCraftNodes({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children } } as never)} />
      </FormatCanvas>
    </Editor>);
  const text = { id: 't', type: 'text', props: { text: 'Only on computers' }, responsive: { mobile: { hidden: true, fontSize: 11 } } };

  it('follow the settings for a phone only in the phone view, and a hidden part stays faintly in sight', () => {
    const { unmount } = draw('desktop', text);
    expect(screen.getByText('Only on computers')).not.toHaveAttribute('data-ms-hidden');
    unmount();
    draw('mobile', text);
    const el = screen.getByText('Only on computers');
    expect(el).toHaveAttribute('data-ms-hidden');
    expect(el.style.fontSize).toBe('11px');
  });
  it('count the days in the language of the pop-up', () => {
    const root = (heading: string) => ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [
      { id: 'h', type: 'heading', props: { text: heading } },
      { id: 'c', type: 'countdown', props: { endsAt: new Date(Date.now() + 5.5 * 86_400_000).toISOString(), expiredBehavior: 'hide' } },
    ] } });
    for (const [design, days] of [[root('Yılbaşı fırsatları'), /^5 gün /], [root('New Year'), /^5d /]] as const) {
      const { unmount } = render(
        <Editor resolver={CRAFT_RESOLVER}>
          <FormatCanvas format="centered_modal" viewport="desktop" language={languageOf(design)}><Frame data={popupDocumentToCraftNodes(design as never)} /></FormatCanvas>
        </Editor>);
      expect(screen.getByRole('timer')).toHaveTextContent(days);
      unmount();
    }
  });
  it('run a countdown, and keep one that is over in sight', () => {
    vi.useFakeTimers({ now: new Date('2026-12-26T10:00:00Z') });
    try {
      const countdown = (id: string, props: object) => ({ id, type: 'countdown', props });
      draw('desktop', countdown('a', { endsAt: '2026-12-28T11:02:03Z', expiredBehavior: 'hide' }), countdown('b', { endsAt: '2026-12-01T00:00:00Z', expiredBehavior: 'hide' }),
        countdown('c', { endsAt: '2026-12-01T00:00:00Z', expiredBehavior: 'show_message', expiredMessage: 'Too late' }));
      const shown = () => screen.getAllByRole('timer').map((el) => el.textContent);
      expect(shown()).toEqual(['2d 01:02:03', '00:00:00', 'Too late']);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(shown()[0]).toBe('2d 01:02:02');
    } finally { vi.useRealTimers(); }
  });
});
