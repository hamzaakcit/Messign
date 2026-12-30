import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ROOT_NODE, useEditor } from '@craftjs/core';
import { panelDress, panelMedia } from '../../../../sdk/src/popupLook.js';
import { stepCount } from '../../../../sdk/src/popupRender.js';
import type { PopupFormat } from '../websiteApi';
import { CANVAS_CSS } from './canvasCss';
import { useStepIsolation } from './stepIsolation';

/**
 * The simulated page of the editor (Phase 8D.2): the pop-up where and as the chosen format shows it, dressed by the
 * website's own style sheet (canvasCss.ts). It is still not the website: the preview (8D.7) is, with the real renderer.
 *
 * The page has a fixed width per view and does not shrink with the space between the two side panels, or "desktop" could
 * end up narrower than "tablet" (Phase 8D.3 Finalization §7). When that space is too small, the whole page is drawn
 * smaller instead, like a drawing that is zoomed out, so the pop-up is never cut off. Below half size it scrolls.
 */

export type EditorViewport = 'desktop' | 'tablet' | 'mobile';
/** What the components need to know of the canvas: it is not a window of its own, so `@media` cannot tell them. */
interface CanvasFacts { viewport: EditorViewport; format?: PopupFormat; language: 'tr' | 'en' }
const Canvas = createContext<CanvasFacts>({ viewport: 'desktop', language: 'en' });
export const useCanvas = (): CanvasFacts => useContext(Canvas);
/** The website adds a few words of its own ("5 gün", "Adım 1 / 2") in the language of its page. The editor does not know
 * that page, so it goes by the pop-up's own words. */
export const languageOf = (design: unknown): 'tr' | 'en' => (/[ğışĞİŞ]/.test(JSON.stringify(design)) ? 'tr' : 'en');
/** The window of the preview. */
export const VIEWPORT_WIDTH: Record<EditorViewport, number> = { desktop: 1100, tablet: 768, mobile: 375 };
/** The simulated page: "desktop" has the least width that is clearly a computer and holds the widest pop-up. */
const PAGE_WIDTH: Record<EditorViewport, number> = { desktop: 900, tablet: 768, mobile: 375 };
const PAGE_MIN_HEIGHT = 600;
const ROOM_AROUND = 32;
const MIN_SCALE = 0.5;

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

/** The size of an element, kept up to date. Null where it cannot be measured (tests without a layout). */
function useSize<T extends HTMLElement>(): [React.RefObject<T>, { width: number; height: number } | null] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    // clientWidth and offsetHeight do not know of the scale, unlike getBoundingClientRect.
    const measure = (): void => setSize((old) => {
      const next = { width: el.clientWidth, height: el.offsetHeight };
      return next.width === 0 || (old && old.width === next.width && old.height === next.height) ? old : next;
    });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

export function FormatCanvas({ format, viewport, language = 'en', rootProps = {}, children }: {
  format: PopupFormat; viewport: EditorViewport; language?: 'tr' | 'en'; rootProps?: Record<string, unknown>; children: ReactNode;
}): JSX.Element {
  const width = PAGE_WIDTH[viewport];
  const [canvasRef, canvas] = useSize<HTMLDivElement>();
  const [pageRef, page] = useSize<HTMLDivElement>();
  // One scale for "desktop" and "tablet", so that one stays wider than the other. A phone fits as it is.
  const scale = canvas && viewport !== 'mobile' ? Math.min(1, Math.max(MIN_SCALE, (canvas.width - ROOM_AROUND) / PAGE_WIDTH.desktop)) : 1;
  const minHeight = canvas ? Math.max(PAGE_MIN_HEIGHT, Math.floor((canvas.height - ROOM_AROUND) / scale)) : PAGE_MIN_HEIGHT;
  return (
    <div
      ref={canvasRef}
      data-testid="format-canvas"
      onDragOver={autoScrollOnDragOver}
      className="flex h-full items-start overflow-auto bg-[repeating-linear-gradient(45deg,#f3f4f6,#f3f4f6_10px,#e5e7eb_10px,#e5e7eb_20px)] p-4"
    >
      <style>{CANVAS_CSS}</style>
      {/* Takes the room of the page as it is drawn; the scale of a transform does not change what an element takes up.
          Centred with a margin and not by the parent, or a page wider than the canvas could not be scrolled to its start. */}
      <div className="mx-auto shrink-0" style={{ width: width * scale, ...(page ? { height: page.height * scale } : {}) }}>
        <div
          ref={pageRef}
          data-testid="simulated-page"
          data-viewport={viewport}
          style={{ width, minHeight, color: '#111', ...(scale < 1 ? { transform: `scale(${scale})`, transformOrigin: '0 0' } : {}) }}
          className={`ms-canvas relative rounded-md bg-white shadow-sm ring-1 ring-app-border ${viewport === 'mobile' ? 'ms-phone' : ''}`}
        >
          <PageChrome />
          <Canvas.Provider value={{ viewport, format, language }}>
            <FormatFrame format={format} rootProps={rootProps}>{children}</FormatFrame>
          </Canvas.Provider>
        </div>
      </div>
    </div>
  );
}

function PageChrome(): JSX.Element {
  return (
    <div aria-hidden="true" className="absolute inset-x-0 top-0 space-y-2 p-6 opacity-30">
      <div className="h-4 w-1/3 rounded bg-gray-300" />
      <div className="h-3 w-full rounded bg-gray-200" />
      <div className="h-3 w-5/6 rounded bg-gray-200" />
      <div className="h-3 w-2/3 rounded bg-gray-200" />
    </div>
  );
}

/** The class each format has on the website (popupPlacement.ts). A floating button shows what it opens. */
const FRAME_CLASS: Partial<Record<PopupFormat, string>> = {
  slide_in: 'ms-anchored ms-slide-in',
  floating_notification: 'ms-anchored ms-floating-notification',
  top_announcement_bar: 'ms-bar ms-top',
  bottom_announcement_bar: 'ms-bar ms-bottom',
  embedded_form: 'ms-embedded',
  floating_button: 'ms-anchored ms-slide-in',
};

/** Which step the canvas shows, and whether a step progress stands next to the steps. */
export function useSteps(): { at: number; of: number; progress: boolean } {
  const { activeStepId } = useStepIsolation();
  const { steps, progress } = useEditor((state) => {
    const of = (type: string): string[] => (state.nodes[ROOT_NODE]?.data.nodes ?? []).filter((id) => (state.nodes[id]?.data.custom as { msType?: string } | undefined)?.msType === type);
    return { steps: of('step').join(' '), progress: of('step_progress').length > 0 };
  });
  const ids = steps ? steps.split(' ') : [];
  return { at: Math.max(0, ids.indexOf(activeStepId ?? '')) + 1, of: ids.length, progress };
}

/** "Step 1 of 2", which the website puts under the steps when no step progress says it. */
function StepCount(): JSX.Element | null {
  const { language } = useCanvas();
  const { at, of, progress } = useSteps();
  return of > 1 && !progress ? <div className="ms-step-nav">{stepCount(at, of, language)}</div> : null;
}

/** What is behind the pop-up. The still picture only: the preview plays the video, as the website does. */
function Behind({ rootProps, panelClass }: { rootProps: Record<string, unknown>; panelClass: string }): JSX.Element | null {
  const media = panelMedia(rootProps, panelClass);
  return media && <div className="ms-media" aria-hidden="true">{media.picture && <img src={media.picture} alt="" />}<div className="ms-veil" style={{ opacity: media.veil }} /></div>;
}

function FormatFrame({ format, rootProps, children }: { format: PopupFormat; rootProps: Record<string, unknown>; children: ReactNode }): JSX.Element {
  const dressed = (panelClass: string): { className: string; style: CSSProperties } => {
    const { className, style } = panelDress(rootProps, panelClass);
    return { className: `ms-doc ${className}`, style: style as CSSProperties };
  };
  if (format === 'centered_modal' || format === 'fullscreen_overlay' || format === 'multi_step') {
    const panelClass = format === 'fullscreen_overlay' ? 'ms-panel ms-fullscreen' : 'ms-panel';
    return (
      <div data-testid={`format-frame-${format}`} className="ms-overlay">
        <div data-testid="format-panel" {...dressed(panelClass)}><Behind rootProps={rootProps} panelClass={panelClass} />{children}{format === 'multi_step' && <StepCount />}</div>
      </div>
    );
  }
  const panelClass = FRAME_CLASS[format];
  if (!panelClass) return <div data-testid="format-frame-unknown">{children}</div>;
  return <div data-testid={`format-frame-${format}`} {...dressed(panelClass)}><Behind rootProps={rootProps} panelClass={panelClass} />{children}</div>;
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
