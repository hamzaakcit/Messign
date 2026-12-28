import { useEffect, useRef, useState } from 'react';
import { mountCampaign, type CampaignFormat } from '../../../../sdk/src/popupPlacement.js';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';

/**
 * A small picture of what the visitor sees: the website's own renderer in a frame of the real size, scaled down
 * (see PopupPreview.tsx for why it is a frame). It is only looked at: no clicks, no keyboard, hidden from screen readers.
 */

const SIZE = { desktop: { width: 780, height: 600 }, mobile: { width: 375, height: 640 } } as const;

/** A page with nothing to read behind the pop-up. An embedded form gets a place in it, as on a real page. */
const bar = (width: string, height: number): string => `<div style="width:${width};height:${height}px;margin-bottom:16px;border-radius:6px;background:#e7e9ee"></div>`;
const PAGE = `<div style="padding:28px 24px">${bar('38%', 26)}${bar('92%', 12)}${bar('84%', 12)}<div data-messign-popup-embed="thumbnail" style="margin:24px 0"></div>${bar('100%', 150)}${bar('88%', 12)}${bar('62%', 12)}</div>`;

export function PopupThumbnail({ format, designDocument, device, language = 'en' }: {
  format: CampaignFormat; designDocument: PopupDesignDocument; device: keyof typeof SIZE;
  /** Of the page it would open on: the website adds a few words of its own, such as "gün" in a countdown. */
  language?: 'tr' | 'en';
}): JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [room, setRoom] = useState(320);
  const { width, height } = SIZE[device];
  // Side by side with a computer page, a phone at the same scale would be too small to read.
  const scale = Math.min(1, (room / SIZE.desktop.width) * (device === 'mobile' ? 1.7 : 1));

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => { if (entry && entry.contentRect.width > 0) setRoom(entry.contentRect.width); });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    let dismiss: (() => void) | null = null;
    const mount = (): void => {
      const doc = frame.contentDocument;
      if (!doc) return;
      dismiss = mountCampaign({ campaignId: 'thumbnail', versionId: 'thumbnail', format, designDocument },
        { onImpression: () => {}, onOpen: () => {}, onDismiss: () => {}, onAction: () => {} }, { previewMode: true, leaveFocus: true, targetDocument: doc }).dismiss;
    };
    // The empty page a frame starts with is thrown away a moment later (PopupPreview.tsx).
    const loaded = frame.contentDocument;
    if (loaded && loaded.URL === 'about:srcdoc' && loaded.readyState === 'complete') mount();
    else frame.addEventListener('load', mount, { once: true });
    return () => { frame.removeEventListener('load', mount); dismiss?.(); };
  }, [format, designDocument, language]);

  return (
    <div ref={boxRef} aria-hidden="true" className="flex justify-center overflow-hidden rounded-md bg-app-muted/15">
      <div className="shrink-0 overflow-hidden rounded-md" style={{ width: width * scale, height: height * scale }}>
        {/* Another language is another page: without the key it would load over the pop-up that was just put in. */}
        <iframe
          key={language} ref={frameRef} title="" tabIndex={-1} data-testid="popup-thumbnail"
          srcDoc={`<!DOCTYPE html><html lang="${language}"><head><meta charset="utf-8"></head><body style="margin:0;overflow:hidden">${PAGE}</body></html>`}
          style={{ width, height, maxWidth: 'none', transform: `scale(${scale})`, transformOrigin: '0 0', pointerEvents: 'none', border: 0, background: '#ffffff' }}
        />
      </div>
    </div>
  );
}
