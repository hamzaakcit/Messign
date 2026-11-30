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
