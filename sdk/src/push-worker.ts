/**
 * Messign website push service worker (Phase 7b). The tenant hosts this file at their own origin's root
 * (a Web Push platform requirement — a service worker can only control pages on its own origin, and the
 * main SDK runtime is loaded cross-origin from Messign). The built file is self-contained, since it is the one SDK file
 * a tenant copies onto their own site rather than loading from us.
 *
 * Scope for this phase: show a notification when a push arrives, and open/focus the right tab on a click,
 * reporting that click back (Phase 7.1) when the push payload carried somewhere to report it to. With `receipts` in the
 * payload it also reports that this browser received the push and was told to show it, and that the visitor closed it
 * (ADR-040). A server from before that would count those reports as clicks, so without the flag nothing is sent.
 * A button can open a page of its own (`actions[].url`, ADR-045); a file from before that opens the notification's page.
 * When the browser replaces its subscription, `pushsubscriptionchange` tells the server the new address (ADR-048). Safari
 * never sends that event and Chrome only since version 138, so the page checks too (runtime.ts, keepPushSubscription).
 */

import { readPushRecord, renewPush } from './pushRecord.js';

declare const self: ServiceWorkerGlobalScope;

const MAX_ACTIONS = 2;

interface PushPayload {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  url?: string;
  actions?: Array<{ action: string; title: string; url?: string }>;
  clickEndpoint?: string;
  clickToken?: string;
  receipts?: true;
}

/** What a shown notification carries for its click and close. */
type NotificationData = Pick<PushPayload, 'url' | 'clickEndpoint' | 'clickToken' | 'receipts'> & {
  /** The page of each button that has one, by the button's id. */
  pages?: Array<[action: string, url: string]>;
};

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
      .slice(0, MAX_ACTIONS)
      .map((a) => {
        const { url } = a as { url?: unknown };
        return { action: a.action, title: a.title, ...(typeof url === 'string' ? { url } : {}) };
      });
    if (actions.length > 0) payload.actions = actions;
  }
  // Both or neither — a click endpoint with no token (or vice versa) can never report anything, so it is
  // dropped the same as if the server hadn't sent either; the notification still shows and still opens.
  if (typeof value.clickEndpoint === 'string' && typeof value.clickToken === 'string') {
    payload.clickEndpoint = value.clickEndpoint;
    payload.clickToken = value.clickToken;
    if (value.receipts === true) payload.receipts = true;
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
    data: {
      url: payload.url, clickEndpoint: payload.clickEndpoint, clickToken: payload.clickToken, receipts: payload.receipts,
      pages: payload.actions?.flatMap((a): Array<[string, string]> => (a.url ? [[a.action, a.url]] : [])),
    } satisfies NotificationData,
  };
  if (payload.image) options.image = payload.image;
  if (payload.actions) options.actions = payload.actions.map(({ action, title }) => ({ action, title }));
  const { receipts, clickEndpoint, clickToken } = payload;
  // Only after the browser took it: a browser that refuses to show it has not received it in any useful sense.
  event.waitUntil(self.registration.showNotification(payload.title, options)
    .then(() => (receipts ? report(clickEndpoint, clickToken, { event: 'received' }) : undefined)));
});

self.addEventListener('notificationclose', (event) => {
  const data = event.notification.data as NotificationData | undefined;
  if (data?.receipts) event.waitUntil(report(data.clickEndpoint, data.clickToken, { event: 'closed' }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data as NotificationData | undefined;
  const page = data?.pages?.find(([action]) => action === event.action)?.[1] ?? data?.url;
  // Reporting the click and opening the destination are independent — report swallows its own errors
  // (a network failure, a slow response, CORS) and never delays or blocks openWindow below. Even
  // event.waitUntil only has to wait for whichever of the two finishes last; it never makes one depend on
  // the other succeeding.
  event.waitUntil(Promise.all([
    report(data?.clickEndpoint, data?.clickToken, event.action ? { action: event.action } : {}),
    page ? focusOrOpen(page) : Promise.resolve(),
  ]));
});

interface SubscriptionChange extends ExtendableEvent { oldSubscription?: PushSubscription | null; newSubscription?: PushSubscription | null }

self.addEventListener('pushsubscriptionchange', (event) => {
  (event as SubscriptionChange).waitUntil(renew(event as SubscriptionChange));
});

async function renew(event: SubscriptionChange): Promise<void> {
  const record = await readPushRecord();
  if (!record?.token) return; // Never subscribed through Messign, or unsubscribed: nothing to renew.
  try {
    let next = event.newSubscription ?? await self.registration.pushManager.getSubscription();
    const applicationServerKey = event.oldSubscription?.options.applicationServerKey;
    if (!next && applicationServerKey) next = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    if (next) await renewPush(record, next.toJSON());
  } catch {
    // Permission was taken away, or the push service is out of reach. The page tries again if it is ever allowed.
  }
}

/** Best-effort only — the push service already accepted this notification; a report that fails is a missed
 * metric, never a reason to keep the destination from opening. */
async function report(endpoint: string | undefined, token: string | undefined, what: { action?: string; event?: 'received' | 'closed' }): Promise<void> {
  if (!endpoint || !token) return;
  try {
    await fetch(endpoint, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, ...what }),
    });
  } catch {
    // Offline, blocked, or the endpoint rejected it — nothing to recover here.
  }
}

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
  // Only a page that this worker controls can be sent elsewhere: none, except for who subscribed before PX-14 (ADR-053).
  const [page] = await self.clients.matchAll({ type: 'window' });
  if (page) {
    await page.focus();
    await page.navigate(target.href);
    return;
  }
  await self.clients.openWindow(target.href);
}
