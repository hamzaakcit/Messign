import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { POPUP_WIDTHS, popupLook, type PopupLook } from '../../../../sdk/src/popupLook.js';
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
/** True while the canvas shows a phone: the canvas is not a window of its own, so `@media` cannot tell it. */
const PhoneCanvas = createContext(false);
export const useCanvasIsPhone = (): boolean => useContext(PhoneCanvas);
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

export function FormatCanvas({ format, viewport, rootProps = {}, children }: {
  format: PopupFormat; viewport: EditorViewport; rootProps?: Record<string, unknown>; children: ReactNode;
}): JSX.Element {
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
        <PhoneCanvas.Provider value={viewport === 'mobile'}>
          <FormatFrame format={format} look={popupLook(rootProps)}>{children}</FormatFrame>
        </PhoneCanvas.Provider>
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

/** The website's colours (popupPlacement.ts): bars are dark until the marketer chooses a background, and buttons follow it. */
function frameStyle(format: PopupFormat, look: PopupLook): CSSProperties {
  const bar = format === 'top_announcement_bar' || format === 'bottom_announcement_bar';
  const dark = look.tone ? look.tone === 'dark' : bar;
  return {
    ...(dark ? { '--popup-button-bg': '#fff', '--popup-button-text': '#111' } : {}),
    ...(look.tone || bar ? { '--popup-link-text': 'inherit' } : {}),
    ...(bar ? { color: '#fff' } : {}),
    ...(look.color ? { color: look.color } : {}),
    ...(look.background ? { backgroundColor: look.background } : {}),
    ...(look.background && look.backgroundEnd ? { backgroundImage: `linear-gradient(135deg, ${look.background}, ${look.backgroundEnd})` } : {}),
    ...look.vars,
    ...(look.vars['--ms-font'] ? { fontFamily: look.vars['--ms-font'] } : {}),
    ...(look.width && !bar && format !== 'fullscreen_overlay' ? { maxWidth: POPUP_WIDTHS[look.width], width: `min(${POPUP_WIDTHS[look.width]}px, calc(100% - 16px))` } : {}),
    ...(look.edgeToEdge ? { padding: 0, overflow: 'hidden' } : {}),
    ...(look.borderRadius !== undefined && !bar && format !== 'fullscreen_overlay' ? { borderRadius: look.borderRadius } : {}),
  } as CSSProperties;
}

const BAR_ROW = '[&>*]:flex [&>*]:flex-wrap [&>*]:items-center [&>*]:justify-center [&>*]:gap-x-4';
const FRAME_CLASS: Partial<Record<PopupFormat, string>> = {
  slide_in: 'absolute bottom-4 right-4 max-w-xs rounded-lg bg-white p-4 shadow-xl ring-1 ring-app-border',
  floating_notification: 'absolute bottom-4 left-4 max-w-[260px] rounded-lg bg-white p-3 shadow-xl ring-1 ring-app-border',
  top_announcement_bar: `absolute inset-x-0 top-0 bg-[#111] p-3 ${BAR_ROW}`,
  bottom_announcement_bar: `absolute inset-x-0 bottom-0 bg-[#111] p-3 ${BAR_ROW}`,
  embedded_form: 'relative mx-6 my-10 rounded-lg border border-dashed border-app-border p-4',
  floating_button: 'absolute bottom-4 right-4 rounded-full bg-white p-3 shadow-xl ring-1 ring-app-border',
};

function FormatFrame({ format, look, children }: { format: PopupFormat; look: PopupLook; children: ReactNode }): JSX.Element {
  const style = frameStyle(format, look);
  if (format === 'centered_modal' || format === 'fullscreen_overlay' || format === 'multi_step') {
    return (
      <div data-testid={`format-frame-${format}`} className="absolute inset-0 flex items-center justify-center rounded-md bg-black/30">
        <div data-testid="format-panel" className={format === 'fullscreen_overlay' ? 'h-full w-full bg-white' : 'max-w-sm rounded-lg bg-white p-4 shadow-xl'} style={style}>{children}</div>
      </div>
    );
  }
  const className = FRAME_CLASS[format];
  if (!className) return <div data-testid="format-frame-unknown">{children}</div>;
  return <div data-testid={`format-frame-${format}`} className={className} style={style}>{children}</div>;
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
