import type { CSSProperties, ReactNode } from 'react';
import type { PopupFormat } from '../websiteApi';

/**
 * Format-aware canvas framing (Phase 8D.2, requirement §5): the editing surface reflects where and how
 * the selected format actually appears, instead of showing every campaign as a centered modal. This is
 * editor chrome only — a simulated "page" to design against — never the real renderer; the production
 * placement CSS (overlay, bars, slide-in, focus trap, …) lives in `popupPlacement.ts` and is what 8D.7's
 * shared-renderer preview will show pixel-for-picture-accurate. Full responsive behavior (breakpoint-
 * specific property overrides) is 8D.5 — the viewport width toggle here only resizes the simulated page,
 * a real and useful approximation that doesn't reach into the schema's `responsive` overrides yet.
 *
 * `VIEWPORT_WIDTH` is a *logical* page width for all three modes, deliberately independent of how much room
 * the three-panel editor shell actually has free (Phase 8D.3 Finalization §7): a laptop-width window with
 * the component library and property inspector both open can leave less than 768px for this canvas even in
 * "desktop" mode, and the simulated page must not silently shrink to fit that — a shrunk page that renders
 * "desktop" no larger than "tablet", or "tablet" the same as "mobile", defeats the entire point of the
 * toggle. That is also why "desktop" has a fixed width here (1100) rather than `'100%'` of the available
 * canvas: a fill-to-container width is exactly the kind of workspace-dependent sizing the other two modes
 * deliberately avoid, and on a narrow-enough window it can resolve smaller than "tablet"'s fixed 768,
 * putting the three modes out of order. `flex-shrink-0` on the simulated page is what enforces the fixed
 * width in every mode: the page keeps its logical width exactly, and the surrounding `overflow-auto`
 * scrolls to reveal the rest when the workspace is narrower than that. Centering is done with `mx-auto` on
 * the child, not `justify-center` on the parent, specifically so that case scrolls correctly — a flex
 * parent's `justify-content: center` clips the *start* of a child wider than it once centered, leaving no
 * way to scroll back to see the clipped edge; `margin: auto` on the child instead collapses to its minimum
 * (effectively `flex-start`) once the child no longer fits, so the whole logical page stays reachable by
 * scrolling right, never cut off on the left.
 */

export type EditorViewport = 'desktop' | 'tablet' | 'mobile';
export const VIEWPORT_WIDTH: Record<EditorViewport, number> = { desktop: 1100, tablet: 768, mobile: 375 };

/** Phase 8D.4C: auto-scroll this scroll container — never the window — while a native Craft.js drag's
 * pointer nears an edge. `dragover` fires repeatedly for the whole duration of a drag (unlike `dragenter`),
 * so nudging `scrollTop`/`scrollLeft` here on every event is enough; this reads the event passively and
 * never calls `preventDefault`, so it can't interfere with Craft's own drop-target/indicator resolution,
 * which runs in its own `dragover` listeners on the connected node elements further down this same tree. */
const AUTO_SCROLL_EDGE_PX = 48;
const AUTO_SCROLL_STEP_PX = 16;

function autoScrollOnDragOver(e: React.DragEvent<HTMLDivElement>): void {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  if (e.clientY - rect.top < AUTO_SCROLL_EDGE_PX) el.scrollTop -= AUTO_SCROLL_STEP_PX;
  else if (rect.bottom - e.clientY < AUTO_SCROLL_EDGE_PX) el.scrollTop += AUTO_SCROLL_STEP_PX;
  if (e.clientX - rect.left < AUTO_SCROLL_EDGE_PX) el.scrollLeft -= AUTO_SCROLL_STEP_PX;
  else if (rect.right - e.clientX < AUTO_SCROLL_EDGE_PX) el.scrollLeft += AUTO_SCROLL_STEP_PX;
}

export function FormatCanvas({ format, viewport, children }: { format: PopupFormat; viewport: EditorViewport; children: ReactNode }): JSX.Element {
  const width = VIEWPORT_WIDTH[viewport];
  return (
    <div
      data-testid="format-canvas"
      onDragOver={autoScrollOnDragOver}
      className="flex h-full items-start overflow-auto bg-[repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6_10px,#e5e7eb_10px,#e5e7eb_20px)] p-8"
    >
      <div
        data-testid="simulated-page"
        data-viewport={viewport}
        style={{ width, maxWidth: width, color: '#111' }}
        className="relative mx-auto min-h-[600px] shrink-0 rounded-md border border-app-border bg-white shadow-sm [&_button:has(+button)]:mr-3"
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

/** Bars are dark, so their buttons are light, as on the website (`.ms-bar` in popupPlacement.ts). */
const BAR_COLORS = { color: '#fff', '--popup-button-bg': '#fff', '--popup-button-text': '#111', '--popup-link-text': '#fff' } as CSSProperties;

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
        <div data-testid="format-frame-top_announcement_bar" className="absolute inset-x-0 top-0 bg-[#111] p-3" style={BAR_COLORS}>
          {children}
        </div>
      );
    case 'bottom_announcement_bar':
      return (
        <div data-testid="format-frame-bottom_announcement_bar" className="absolute inset-x-0 bottom-0 bg-[#111] p-3" style={BAR_COLORS}>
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
