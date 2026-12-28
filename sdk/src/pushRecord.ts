/**
 * What a subscribed browser keeps so that its subscription can be renewed (PX-08, ADR-048). It is in Cache Storage, the
 * one store that a page and its service worker share without a database, so both bundles use this file.
 *
 * The token names the subscription on the server and only lets it move to a new address of the push service. Nothing is
 * stored before the visitor has subscribed, and it goes when the visitor unsubscribes or withdraws consent.
 */

export interface PushRecord {
  v: 1;
  renewUrl: string;
  siteKey: string;
  /** Empty: the server knows no subscription of this browser that could be renewed. Asked again after `retryAt`. */
  token: string;
  /** The address the server knows. */
  endpoint: string;
  checkedAt: number;
  /** After a failure: nothing is tried before this. */
  retryAt?: number;
}

export interface PushAddress { endpoint?: string; keys?: { p256dh?: string; auth?: string } }

const CACHE = 'messign-push';
const KEY = '/messign-push-record';
const TIMEOUT_MS = 10_000;
export const RETRY_MS = 24 * 60 * 60 * 1000;

export async function readPushRecord(): Promise<PushRecord | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const found = await caches.match(KEY, { cacheName: CACHE });
    const record = found ? await found.json() as PushRecord : null;
    return record && record.v === 1 && typeof record.renewUrl === 'string' && typeof record.siteKey === 'string'
      && typeof record.token === 'string' && typeof record.endpoint === 'string' && typeof record.checkedAt === 'number' ? record : null;
  } catch {
    return null;
  }
}

export async function writePushRecord(record: PushRecord): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    await (await caches.open(CACHE)).put(KEY, new Response(JSON.stringify(record), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* Storage is full or off: the subscription works, it only cannot be renewed. */ }
}

export async function clearPushRecord(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') await caches.delete(CACHE);
  } catch { /* nothing to clear */ }
}

/** Tells the server the browser's new address, and keeps what it answers. Never rejects. `ended`: the visitor has
 * unsubscribed or withdrawn consent, so there is nothing left to renew. */
export async function renewPush(record: PushRecord, address: PushAddress): Promise<'renewed' | 'ended' | 'later'> {
  const { endpoint, keys } = address;
  let status = 0;
  if (endpoint && keys?.p256dh && keys.auth) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(record.renewUrl, {
        method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-Site-Key': record.siteKey },
        body: JSON.stringify({ token: record.token, subscription: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } } }),
      });
      status = response.status;
      if (status === 200) {
        await writePushRecord({ v: 1, renewUrl: record.renewUrl, siteKey: record.siteKey, token: record.token, endpoint, checkedAt: Date.now() });
        return 'renewed';
      }
    } catch { /* offline, or the server is away */ } finally {
      clearTimeout(timer);
    }
  }
  if (status === 410) {
    await clearPushRecord();
    return 'ended';
  }
  await writePushRecord({ ...record, retryAt: Date.now() + RETRY_MS });
  return 'later';
}
