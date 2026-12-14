import type { ReactNode } from 'react';
import type { PopupFormat } from '../websiteApi';

/**
 * Format-aware canvas framing (Phase 8D.2, requirement §5): the editing surface reflects where and how
 * the selected format actually appears, instead of showing every campaign as a centered modal. This is
 * editor chrome only — a simulated "page" to design against — never the real renderer; the production
 * placement CSS (overlay, bars, slide-in, focus trap, …) lives in `popupPlacement.ts` and is what 8D.7's
 * shared-renderer preview will show pixel-for-picture-accurate. Full responsive behavior (breakpoint-
 * specific property overrides) is 8D.5 — the viewport width toggle here only resizes the simulated page,
 * a real and useful approximation that doesn't reach into the schema's `responsive` overrides yet.
 */

export type EditorViewport = 'desktop' | 'tablet' | 'mobile';
export const VIEWPORT_WIDTH: Record<EditorViewport, number | null> = { desktop: null, tablet: 768, mobile: 375 };

export function FormatCanvas({ format, viewport, children }: { format: PopupFormat; viewport: EditorViewport; children: ReactNode }): JSX.Element {
  const width = VIEWPORT_WIDTH[viewport];
  return (
    <div data-testid="format-canvas" className="flex h-full items-start justify-center overflow-auto bg-[repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6_10px,#e5e7eb_10px,#e5e7eb_20px)] p-8">
      <div
        data-testid="simulated-page"
        data-viewport={viewport}
        style={{ width: width ?? '100%', maxWidth: width ?? 1100 }}
        className="relative min-h-[600px] rounded-md border border-app-border bg-white shadow-sm"
      >
        <PageChrome />
        <FormatFrame format={format}>{children}</FormatFrame>
      </div>
    </div>
  );
}

function PageChrome(): JSX.Element {
  return (
    <div aria-hidden="true" className="space-y-2 p-6 opacity-30">
      <div className="h-4 w-1/3 rounded bg-gray-300" />
      <div className="h-3 w-full rounded bg-gray-200" />
      <div className="h-3 w-5/6 rounded bg-gray-200" />
      <div className="h-3 w-2/3 rounded bg-gray-200" />
    </div>
  );
}

function FormatFrame({ format, children }: { format: PopupFormat; children: ReactNode }): JSX.Element {
  switch (format) {
    case 'centered_modal':
    case 'fullscreen_overlay':
    case 'multi_step':
      return (
        <div data-testid={`format-frame-${format}`} className="absolute inset-0 flex items-center justify-center rounded-md bg-black/30">
          <div className={format === 'fullscreen_overlay' ? 'h-full w-full bg-white' : 'max-w-sm rounded-lg bg-white p-4 shadow-xl'}>{children}</div>
        </div>
      );
    case 'slide_in':
      return (
        <div data-testid="format-frame-slide_in" className="absolute bottom-4 right-4 max-w-xs rounded-lg bg-white p-4 shadow-xl ring-1 ring-app-border">
          {children}
        </div>
      );
    case 'floating_notification':
      return (
        <div data-testid="format-frame-floating_notification" className="absolute bottom-4 left-4 max-w-[260px] rounded-lg bg-white p-3 shadow-xl ring-1 ring-app-border">
          {children}
        </div>
      );
    case 'top_announcement_bar':
      return (
        <div data-testid="format-frame-top_announcement_bar" className="absolute inset-x-0 top-0 bg-gray-900 p-3 text-white">
          {children}
        </div>
      );
    case 'bottom_announcement_bar':
      return (
        <div data-testid="format-frame-bottom_announcement_bar" className="absolute inset-x-0 bottom-0 bg-gray-900 p-3 text-white">
          {children}
        </div>
      );
    case 'embedded_form':
      return (
        <div data-testid="format-frame-embedded_form" className="relative mx-6 my-10 rounded-lg border border-dashed border-app-border p-4">
          {children}
        </div>
      );
    case 'floating_button':
      return (
        <div data-testid="format-frame-floating_button" className="absolute bottom-4 right-4 rounded-full bg-white p-3 shadow-xl ring-1 ring-app-border">
          {children}
        </div>
      );
    default:
      return <div data-testid="format-frame-unknown">{children}</div>;
  }
}

export const CAMPAIGN_FORMAT_LABELS: Record<PopupFormat, string> = {
  centered_modal: 'Centered modal',
  slide_in: 'Slide-in',
  floating_notification: 'Floating notification',
  top_announcement_bar: 'Top announcement bar',
  bottom_announcement_bar: 'Bottom announcement bar',
  fullscreen_overlay: 'Fullscreen overlay',
  embedded_form: 'Embedded form',
  floating_button: 'Floating button',
  multi_step: 'Multi-step',
};
