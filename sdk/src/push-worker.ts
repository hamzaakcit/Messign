/**
 * Messign website push service worker (Phase 7b). The tenant hosts this file at their own origin's root
 * (a Web Push platform requirement — a service worker can only control pages on its own origin, and the
 * main SDK runtime is loaded cross-origin from Messign). Self-contained on purpose: no imports, no bundling
 * surprises, since this is the one SDK file a tenant copies onto their own site rather than loading from us.
 *
 * Scope for this phase: show a notification when a push arrives, and open/focus the right tab on a click.
 * No network calls from here yet (`pushsubscriptionchange` renewal and click-analytics are left for when
 * the full send pipeline exists — see docs/engagement-platform/website-push-architecture.md §15, sessions
 * 7c/7d — so there is nothing here that has to be guessed at ahead of being end-to-end testable).
 */

export {}; // Marks this a module, so `self` below shadows the ambient global instead of conflicting with it.
declare const self: ServiceWorkerGlobalScope;

const MAX_ACTIONS = 2;

interface PushPayload {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  url?: string;
  actions?: Array<{ action: string; title: string }>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Only plain strings for everything shown to the user — nothing here is ever interpreted as markup or code. */
function parsePushPayload(value: unknown): PushPayload | null {
  if (!isPlainObject(value)) return null;
  if (typeof value.title !== 'string' || value.title.length < 1) return null;
  const payload: PushPayload = { title: value.title };
  if (typeof value.body === 'string') payload.body = value.body;
  if (typeof value.icon === 'string') payload.icon = value.icon;
  if (typeof value.image === 'string') payload.image = value.image;
  if (typeof value.url === 'string') payload.url = value.url;
  if (Array.isArray(value.actions)) {
    const actions = value.actions
      .filter((a): a is { action: string; title: string } => isPlainObject(a) && typeof a.action === 'string' && typeof a.title === 'string')
      .slice(0, MAX_ACTIONS);
    if (actions.length > 0) payload.actions = actions;
  }
  return payload;
}

self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload: PushPayload | null = null;
  try {
    payload = event.data ? parsePushPayload(event.data.json()) : null;
  } catch {
    payload = null;
  }
  if (!payload) return; // A malformed or empty push shows nothing rather than a confusing blank notification.
  // `image` and `actions` are real, supported NotificationOptions fields that TypeScript's bundled webworker
  // lib hasn't caught up with yet — the type additions are for TypeScript only; the browser reads both
  // fields from this object regardless.
  const options: NotificationOptions & { image?: string; actions?: Array<{ action: string; title: string }> } = {
    body: payload.body,
    icon: payload.icon,
    data: { url: payload.url },
  };
  if (payload.image) options.image = payload.image;
  if (payload.actions) options.actions = payload.actions;
  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | undefined)?.url;
  if (!url) return;
  event.waitUntil(focusOrOpen(url));
});

async function focusOrOpen(url: string): Promise<void> {
  let target: URL;
  try {
    target = new URL(url, self.location.origin);
  } catch {
    return;
  }
  if (target.origin !== self.location.origin) return; // Never navigate to a cross-origin destination.
  const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clientsList) {
    if (client.url === target.href && 'focus' in client) {
      await client.focus();
      return;
    }
  }
  for (const client of clientsList) {
    if ('navigate' in client && 'focus' in client) {
      await client.focus();
      await (client as WindowClient).navigate(target.href);
      return;
    }
  }
  await self.clients.openWindow(target.href);
}
