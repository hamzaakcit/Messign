/**
 * Browser/platform detection for Web Push (Phase 7b). Pure, DOM-dependent but side-effect-free, so it can be
 * unit-tested directly instead of only through the built runtime bundle.
 *
 * Chrome, Edge, Firefox (desktop and Android) and Safari on macOS support the standard Push API directly.
 * Safari on iOS/iPadOS supports it only for a web app added to the Home Screen (iOS 16.4+) — regular mobile
 * Safari browsing can never receive push, which is a platform rule, not something this SDK can work around.
 * See docs/engagement-platform/website-push-architecture.md §9.
 */

export type PushSupportStatus = 'supported' | 'needs_home_screen_install' | 'unsupported';

interface SupportHost {
  navigator?: { serviceWorker?: unknown; standalone?: boolean; userAgent?: string; maxTouchPoints?: number };
  PushManager?: unknown;
  Notification?: unknown;
  matchMedia?: (query: string) => { matches: boolean };
}

/** iPadOS 13+ reports as "Macintosh" in the user agent but exposes touch points a real Mac does not. */
function isAppleTouchDevice(ua: string, host: SupportHost): boolean {
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  return /Macintosh/.test(ua) && (host.navigator?.maxTouchPoints ?? 0) > 1;
}

function isSafari(ua: string): boolean {
  return /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

function isStandalone(host: SupportHost): boolean {
  if (host.navigator?.standalone === true) return true; // legacy iOS Home Screen flag
  try {
    return host.matchMedia?.('(display-mode: standalone)').matches === true;
  } catch {
    return false;
  }
}

/**
 * `supported`: the Push API works directly. `needs_home_screen_install`: this is Safari on an Apple touch
 * device, not running as a Home Screen web app yet — push could work, but only after that one extra step.
 * `unsupported`: no path to push on this browser at all.
 */
export function detectPushSupport(host: SupportHost = globalThis as SupportHost): PushSupportStatus {
  const hasCore = !!host.navigator?.serviceWorker && !!host.PushManager && !!host.Notification;
  const ua = host.navigator?.userAgent ?? '';
  if (isAppleTouchDevice(ua, host) && isSafari(ua) && !isStandalone(host)) {
    // iOS/iPadOS Safari lacks PushManager entirely until installed, so hasCore is already false here —
    // this branch exists to give that specific case its own, more useful status than plain "unsupported".
    return 'needs_home_screen_install';
  }
  return hasCore ? 'supported' : 'unsupported';
}

/** What `homeScreenAppWorks` looks at in the page. */
interface PageHost extends SupportHost {
  document?: { querySelector(selector: string): { getAttribute(name: string): string | null } | null; baseURI?: string };
  fetch?: (url: string, init?: { signal?: AbortSignal }) => Promise<{ json(): Promise<unknown> }>;
}

/**
 * For a browser that `needs_home_screen_install`: whether adding this site to the Home Screen gives an app that can get
 * notifications. That takes iOS 16.4. Up to iOS 18 the site must also say that it is an app, in its manifest or a meta tag:
 * without that the icon only opens Safari, and the visitor did it for nothing. From iOS 26 every site opens as an app.
 * Safari keeps its own version in the user agent; the one of iOS stands still at 18.
 */
export async function homeScreenAppWorks(host: PageHost = globalThis as unknown as PageHost): Promise<boolean> {
  const version = /Version\/(\d+)\.(\d+)/.exec(host.navigator?.userAgent ?? '');
  const major = Number(version?.[1] ?? 0);
  if (major >= 26) return true;
  if (major < 16 || (major === 16 && Number(version?.[2]) < 4)) return false;
  const page = host.document;
  if (page?.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute('content')?.trim().toLowerCase() === 'yes') return true;
  const href = page?.querySelector('link[rel~="manifest"]')?.getAttribute('href');
  if (!href || !host.fetch) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const manifest = await (await host.fetch(new URL(href, page?.baseURI).href, { signal: controller.signal })).json() as { display?: unknown } | null;
    return manifest?.display === 'standalone' || manifest?.display === 'fullscreen';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** RFC 4648 §5 base64url, as the VAPID public key is published, decoded to the raw bytes
 * `PushManager.subscribe`'s `applicationServerKey` needs. */
export function urlBase64ToUint8Array(base64url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
