/**
 * Where the notification file lives in the browser (PX-14, ADR-053). A browser keeps one service worker for each scope.
 * Before PX-14 Messign took the whole site, "/", which is also what a shop's own worker (an app, another push tool) takes:
 * the two put each other out on every page, and a push that arrived meanwhile was shown by nobody. A scope of our own keeps
 * them apart. No page lives there, so the worker controls none, and needs none for a push.
 */

export interface PushSubscriptionLike {
  endpoint: string;
  toJSON(): { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  unsubscribe(): Promise<boolean>;
}
export interface PushManagerLike {
  getSubscription(): Promise<PushSubscriptionLike | null>;
  subscribe(options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }): Promise<PushSubscriptionLike>;
}
interface WorkerLike { scriptURL: string; state?: string; addEventListener?(type: 'statechange', listener: () => void): void }
export interface ServiceWorkerRegistrationLike {
  scope: string;
  active?: WorkerLike | null;
  waiting?: WorkerLike | null;
  installing?: WorkerLike | null;
  pushManager: PushManagerLike;
}
export interface ServiceWorkerContainerLike {
  register(url: string, options: { scope: string }): Promise<ServiceWorkerRegistrationLike>;
  getRegistration(url: string): Promise<ServiceWorkerRegistrationLike | undefined>;
}

/** The file a shop puts at its own root: a browser accepts a service worker only from the site itself. */
export const PUSH_SW_PATH = '/messign-push-sw.js';
export const PUSH_SCOPE = '/messign-push/';
const ACTIVE_WITHIN_MS = 15_000;

const pathOf = (url: string | undefined): string => {
  try { return new URL(url ?? '').pathname; } catch { return ''; }
};
const newest = (r: ServiceWorkerRegistrationLike): WorkerLike | null => r.installing ?? r.waiting ?? r.active ?? null;

export interface PushPlaces {
  /** The registration that shows Messign's notifications: in our scope, or at "/" for who subscribed before PX-14. */
  ours: ServiceWorkerRegistrationLike | null;
  /** At "/" with somebody else's worker. A subscription of ours can still be in it, from before that worker came. */
  shops: ServiceWorkerRegistrationLike | null;
}

/** Rejects only when the browser does. */
export async function findPushPlaces(container: ServiceWorkerContainerLike): Promise<PushPlaces> {
  // The browser answers with the closest scope that holds this address: ours, else the one of the whole site.
  const found = await container.getRegistration(PUSH_SCOPE) ?? null;
  if (!found) return { ours: null, shops: null };
  if (pathOf(found.scope) === PUSH_SCOPE) return { ours: found, shops: null };
  return pathOf(newest(found)?.scriptURL) === PUSH_SW_PATH ? { ours: found, shops: null } : { ours: null, shops: found };
}

/** Registers the file in our scope, and waits until it runs: a browser subscribes only a worker that is active. */
export async function registerPushWorker(container: ServiceWorkerContainerLike): Promise<ServiceWorkerRegistrationLike> {
  const registration = await container.register(PUSH_SW_PATH, { scope: PUSH_SCOPE });
  if (registration.active) return registration;
  const worker = newest(registration);
  if (!worker?.addEventListener) throw new Error('no worker');
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('worker is slow')), ACTIVE_WITHIN_MS);
    const look = (): void => {
      if (worker.state !== 'activated' && worker.state !== 'activating' && worker.state !== 'redundant') return;
      clearTimeout(timer);
      if (worker.state === 'redundant') reject(new Error('worker failed')); else resolve();
    };
    worker.addEventListener!('statechange', look);
    look();
  });
  return registration;
}
