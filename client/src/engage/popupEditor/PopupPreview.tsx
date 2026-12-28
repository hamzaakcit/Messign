import { useEffect, useRef, useState } from 'react';
import { X, Monitor, Tablet, Smartphone } from 'lucide-react';
import { mountCampaign, type CampaignInstance, type CampaignFormat, type MountableCampaign } from '../../../../sdk/src/popupPlacement.js';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import { VIEWPORT_WIDTH, type EditorViewport } from './FormatCanvas';

/**
 * Phase 8D.7: a real preview of the campaign, rendered by the actual production SDK engine
 * (`sdk/src/popupPlacement.ts`'s `mountCampaign` + `popupRender.ts`) — not a second renderer, so whatever
 * a marketer sees here is byte-for-byte what a real visitor's browser would build from the same document.
 *
 * The one thing that engine can't share with a plain in-page mount: real responsive-override CSS
 * (`@media (max-width: …)`, deliberately not a container query — popupRender.ts's own comment explains
 * why) only ever matches against the browsing context's own viewport, never a parent element's width. An
 * iframe is a real, separate browsing context with its own viewport, so `mountCampaign` is given the
 * iframe's own `contentDocument` (`options.targetDocument`) and the iframe element itself is resized to
 * the chosen breakpoint's pixel width — the exact same numbers the editing canvas already simulates
 * (`FormatCanvas.tsx`'s `VIEWPORT_WIDTH`), so "preview" and "edit" always agree on what each breakpoint
 * means. Resizing the iframe needs no remount: it is CSS, so the content's own `@media` rules re-evaluate
 * live, exactly as a real visitor's window resizing would.
 *
 * `previewMode: true` is the one SDK-level change this required (`popupPlacement.ts`) — it suppresses the
 * one real external side effect `mountCampaign` can trigger on its own initiative, `open_url`'s actual
 * navigation, so clicking a button here never navigates the admin's own tab or opens a real external one.
 * `submit_form` needs no such flag: `mountCampaign` sends nothing itself. This component supplies its own
 * `onAction`, which returns no outcome, so the form shows its thank-you message and nothing is sent.
 */

interface Notice { id: number; text: string; }

const VIEWPORT_ICON: Record<EditorViewport, typeof Monitor> = { desktop: Monitor, tablet: Tablet, mobile: Smartphone };

export function PopupPreview({
  format, designDocument, viewport, onViewportChange, onClose, language = 'en',
}: {
  format: CampaignFormat;
  designDocument: PopupDesignDocument;
  viewport: EditorViewport;
  onViewportChange: (v: EditorViewport) => void;
  onClose: () => void;
  /** Of the page it would open on (PopupThumbnail.tsx). */
  language?: 'tr' | 'en';
}): JSX.Element {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const instanceRef = useRef<CampaignInstance | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const noticeSeqRef = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function notify(text: string): void {
    const id = ++noticeSeqRef.current;
    setNotices((prev) => [...prev, { id, text }]);
    window.setTimeout(() => setNotices((prev) => prev.filter((n) => n.id !== id)), 4000);
  }

  // Mounts exactly once per preview session (`format`/`designDocument` are a snapshot taken when Preview
  // was opened — see PopupEditorShell.tsx's `onOpenPreview` — so this never refires just because the
  // marketer keeps editing behind the preview). Deliberately excludes `viewport`: resizing the iframe
  // element is plain CSS and needs no remount, see file header.
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return undefined;
    let cancelled = false;
    const campaign: MountableCampaign = { campaignId: 'preview', versionId: 'preview', format, designDocument };
    function mount(): void {
      if (cancelled) return;
      const doc = iframe!.contentDocument;
      if (!doc) return;
      instanceRef.current = mountCampaign(campaign, {
        onImpression: () => {},
        onOpen: () => {},
        // Only the visitor's own close closes the preview, not the cleanup below (React's StrictMode runs it once on opening).
        onDismiss: () => { if (!cancelled) onCloseRef.current(); },
        onAction: (action) => {
          if (action.type === 'open_url' && typeof action.url === 'string') {
            notify(`Would open ${action.url} (preview — navigation is disabled)`);
          } else if (action.type === 'submit_form') {
            notify('Form would submit here (preview only — nothing was sent)');
          } else if (action.type === 'enable_push') {
            notify('The browser would ask to allow notifications here (preview only)');
          }
        },
      }, { previewMode: true, targetDocument: doc });
    }
    // Until the frame's own page has loaded it holds an empty about:blank, which also says 'complete': a pop-up put there
    // is thrown away with it a moment later.
    const loaded = iframe.contentDocument;
    if (loaded && loaded.URL === 'about:srcdoc' && loaded.readyState === 'complete') mount();
    else iframe.addEventListener('load', mount, { once: true });
    return () => {
      cancelled = true;
      instanceRef.current?.dismiss();
      instanceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, designDocument]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-app-text/40 backdrop-blur-sm" data-testid="popup-preview-overlay">
      <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-app-border bg-app-card px-4">
        <p className="text-sm font-medium text-app-text">
          Preview <span className="font-normal text-app-muted">— nothing here is sent, saved, or tracked</span>
        </p>
        <div className="flex items-center gap-1 rounded-md border border-app-border p-0.5" role="group" aria-label="Preview viewport">
          {(['desktop', 'tablet', 'mobile'] as const).map((v) => {
            const Icon = VIEWPORT_ICON[v];
            return (
              <button
                key={v}
                type="button"
                aria-pressed={viewport === v}
                onClick={() => onViewportChange(v)}
                data-testid={`preview-viewport-${v}`}
                title={`${v[0]!.toUpperCase()}${v.slice(1)} preview`}
                className={`rounded px-2 py-1 ${viewport === v ? 'bg-primary-500/15 text-primary-600' : 'text-app-muted hover:bg-app-muted/10'}`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          data-testid="preview-close"
          aria-label="Close preview"
          className="rounded-md border border-app-border p-1.5 text-app-muted hover:bg-app-muted/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-1 items-start justify-center overflow-auto p-8">
        <iframe
          ref={iframeRef}
          title="Campaign preview"
          data-testid="preview-frame"
          srcDoc={`<!DOCTYPE html><html lang="${language}"><head><meta charset="utf-8"></head><body style="margin:0"></body></html>`}
          style={{ width: VIEWPORT_WIDTH[viewport], height: 'min(720px, calc(100vh - 7.5rem))', maxWidth: '100%', boxSizing: 'content-box' }}
          className="rounded-lg border border-app-border bg-white shadow-xl"
        />
      </div>
      <div className="pointer-events-none fixed bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        {notices.map((n) => (
          <div key={n.id} className="rounded-md bg-app-text px-3 py-2 text-xs text-app-bg shadow-lg" data-testid="preview-notice">
            {n.text}
          </div>
        ))}
      </div>
    </div>
  );
}
