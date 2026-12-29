import {
  cacheStorageKey,
  consentStorageKey,
  denyRecord,
  enrollmentRecord,
  enrollmentStorageKey,
  parseCacheEntry,
  parseEnrollment,
  readConsentRecord,
  readVisitorRecord,
  serializeConsentRecord,
  serializeVisitorRecord,
  successRecord,
  VISITOR_DISABLED_MS,
  visitorStorageKey,
  type ConsentChoice,
  type ConsentDecisions,
  type ConsentPending,
  type ConsentRecord,
  type VisitorRead,
  type VisitorRecord,
} from './cache.js';
import { BROWSER_ID_RE, CREATION_ID_RE, siteKeyPrefix } from './ids.js';
import {
  parseConsentCommand,
  parseConsentPolicy,
  type ConsentCommand,
  parseConsentReceipt,
  parseEventsResult,
  parsePopupCampaignsBody,
  parsePopupPreviewBody,
  parsePushConfigBody,
  parsePushStatusBody,
  parsePushSubscribeBody,
  parseResolveBody,
  parseTrackCommand,
  parseVisitorActive,
  parseVisitorIssued,
  type ConsentPolicyBody,
  type ConsentReceiptBody,
  type EventOutcome,
  type PushConfigBody,
  type PushStatusBody,
  type PushSubscribeBody,
  type ResolveBody,
  type TrackCommand,
  type VisitorIssued,
} from './schema.js';
import { bannerLocaleOf, mountConsentBanner, parseBannerOptions, type BannerHost } from './banner.js';
import { clearPushRecord, readPushRecord, renewPush, RETRY_MS, writePushRecord } from './pushRecord.js';
import { findPushPlaces, registerPushWorker, type PushSubscriptionLike, type ServiceWorkerContainerLike, type ServiceWorkerRegistrationLike } from './pushRegistration.js';
import { detectPushSupport, homeScreenAppWorks, urlBase64ToUint8Array } from './pushSupport.js';
import type { LeadOutcome, PushOptInOutcome } from './popupPlacement.js';
import type { FetchCampaignsOutcome, FetchPreviewOutcome, PopupFrequencyState, PopupHost, PreviewPopupHost } from './popup.js';

declare const __MESSIGN_API_ORIGIN__: string;
declare const __MESSIGN_SDK_MAJOR__: string;
declare const __MESSIGN_POPUP_CHUNK__: string;

const API_ORIGIN: string = __MESSIGN_API_ORIGIN__;
const SDK_MAJOR: string = __MESSIGN_SDK_MAJOR__;
const POPUP_CHUNK: string = __MESSIGN_POPUP_CHUNK__;
/**
 * The newest pop-up chunk, under a name that never changes. A deploy removes the file `POPUP_CHUNK` names, while a browser
 * can keep this runtime for as long as it keeps the loader (five minutes), and an open page for longer. So the global in
 * popup-entry.ts must keep working with the runtime of the release before.
 */
const POPUP_CHUNK_CURRENT = 'messign-popups.js';
/** Resolved from the loader's own `<script data-messign-runtime="1" src="...">` tag, which stays in the
 * DOM after it runs — so the lazily-loaded popup chunk can be resolved relative to wherever *this*
 * runtime file was actually served from, not a hardcoded host. Reading the tagged element rather than
 * `document.currentScript` avoids depending on exactly when this code runs relative to script execution
 * (inline-execution test harnesses in particular can leave `currentScript.src` empty even though the
 * real tag, with its real `src`, is sitting right there in the DOM). */
const RUNTIME_BASE: string | null = (() => {
  try {
    return document.querySelector<HTMLScriptElement>('script[data-messign-runtime="1"]')?.src || null;
  } catch {
    return null;
  }
})();
const RESOLVE_PATH = '/api/engage/website/v1/resolve';
const VISITOR_PATH = '/api/engage/website/v1/visitors';
const POLICY_PATH = '/api/engage/website/v1/consent/policy';
const CONSENT_PATH = '/api/engage/website/v1/consent';
const EVENTS_PATH = '/api/engage/website/v1/events';
const PUSH_CONFIG_PATH = '/api/engage/website/v1/push/config';
const PUSH_SUBSCRIBE_PATH = '/api/engage/website/v1/push/subscribe';
const PUSH_UNSUBSCRIBE_PATH = '/api/engage/website/v1/push/unsubscribe';
const PUSH_STATUS_PATH = '/api/engage/website/v1/push/status';
const PUSH_RENEW_PATH = '/api/engage/website/v1/push/renew';
const POPUP_CAMPAIGNS_PATH = '/api/engage/website/v1/popup-campaigns';
const popupLeadsPath = (campaignId: string): string => `${POPUP_CAMPAIGNS_PATH}/${encodeURIComponent(campaignId)}/leads`;
const popupPreviewPath = (campaignId: string): string => `${POPUP_CAMPAIGNS_PATH}/${encodeURIComponent(campaignId)}/preview`;
/** Query params an admin's "Preview on site" link carries (§12 of the MVP journey). Read once at boot,
 * same as `pageUrl()`/`pageReferrer()` already read `location` unconditionally for the real pop-up flow —
 * this is not the "automatic production campaign activation" requirement §7 forbids (see onPopupPreview's
 * own comment): it can never surface a real, live campaign, only the one draft named by a token that only
 * an authenticated admin could have minted. */
const POPUP_PREVIEW_CAMPAIGN_PARAM = 'messign_popup_preview';
const POPUP_PREVIEW_TOKEN_PARAM = 'messign_popup_preview_token';
/**
 * An enrollment link ("Test browsers" on the Setup screen) carries the browser id after the `#`, so the id never
 * reaches the shop's own server or its logs. Read once at boot and then taken off the address, before any page URL is
 * reported. The id is one an admin created: a made-up one is stored but the server gives it nothing.
 */
const TEST_BROWSER_LINK_RE = /(^#|&)messign_test_browser=(mbt_[A-Za-z0-9_-]{43})(?=&|$)/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Loose shape check only (7 dot-separated parts: campaignId.organizationId.installationId.variantId.expiresAt.
 * keyId.sig, as popupPreviewToken.ts on the server issues it; popupPreviewToken.test.ts holds the two together) — the server is the one that actually verifies the signature and expiry; this just avoids a
 * wasted network round trip for an obviously-garbage query string. */
const PREVIEW_TOKEN_SHAPE_RE = /^(?:[0-9a-f-]{36}\.){4}[0-9]{1,20}\.[a-z0-9_-]{1,16}\.[A-Za-z0-9_-]{16,64}$/i;
const TIMEOUT_MS = 8000;
const MAX_ATTEMPTS = 3;
const MAX_QUEUED_EVENTS = 100;
const EVENTS_BATCH_MAX = 20;
const EVENTS_FLUSH_DELAY_MS = 2000;
const VISITOR_WAIT_MS = 3000;
const MAX_EVENT_PROPERTIES_JSON = 4000;

interface MessignFn {
  (...args: unknown[]): void;
  q?: unknown[];
}

interface Host {
  Messign?: MessignFn;
  __messignRuntimeV1?: boolean;
  location?: { origin?: string; href?: string; hash?: string };
  history?: { state?: unknown; replaceState?: (state: unknown, title: string, url: string) => void };
  document?: { referrer?: string; title?: string; visibilityState?: string; addEventListener?: (type: string, listener: () => void) => void };
  localStorage?: Storage;
  sessionStorage?: Storage;
  fetch?: typeof fetch;
}

type Outcome =
  | { type: 'ok'; body: ResolveBody }
  | { type: 'malformed' }
  | { type: 'timeout' }
  | { type: 'network' }
  | { type: 'http'; status: number; code?: string | null };

const memory: { current: ResolveBody | null } = { current: null };
let started = false;
let activePrefix: string | null = null;
let activeSiteKey: string | null = null;
let pendingBrowserId: string | null = null;
let essentialDenied = false;

/**
 * Boots the command queue. `init`, `enroll`, and the explicit `visitor`
 * command are recognized. `init` and `enroll` do not create a visitor.
 * A second copy of the runtime returns immediately.
 */
function boot(): void {
  try {
    const host = globalThis as Host;
    if (host.__messignRuntimeV1) return;
    host.__messignRuntimeV1 = true;
    watchStorage();
    watchUnload();
    readTestBrowserLink(host);
    const queued = queueOf(host.Messign);
    const live: MessignFn = (...args: unknown[]) => {
      dispatch(args);
    };
    live.q = [];
    host.Messign = live;
    for (const item of queued) dispatch(argsOf(item));
    maybeStartPopupPreview();
  } catch {
    /* The host page must not see an SDK exception. */
  }
}

function readTestBrowserLink(host: Host): void {
  try {
    const hash = host.location?.hash ?? '';
    const found = TEST_BROWSER_LINK_RE.exec(hash);
    if (!found) return;
    pendingBrowserId = found[2] ?? null; // `init` stores it once the site key is known
    const rest = hash.replace(TEST_BROWSER_LINK_RE, '').replace(/^[#&]+/, '');
    const href = host.location?.href ?? '';
    host.history?.replaceState?.(host.history.state, '', `${href.slice(0, href.length - hash.length)}${rest ? `#${rest}` : ''}`);
  } catch {
    /* The host page must not see an SDK exception. */
  }
}

function queueOf(fn: MessignFn | undefined): unknown[] {
  if (!fn || !Array.isArray(fn.q)) return [];
  return fn.q.slice();
}

function argsOf(item: unknown): unknown[] {
  if (Array.isArray(item)) return item;
  if (item && typeof item === 'object' && typeof (item as { length?: unknown }).length === 'number') {
    try {
      return Array.prototype.slice.call(item as ArrayLike<unknown>);
    } catch {
      return [];
    }
  }
  return [];
}

function dispatch(args: unknown[]): void {
  try {
    const name = args[0];
    if (name === 'init') onInit(args[1]);
    else if (name === 'enroll') onEnroll(args[1]);
    else if (name === 'visitor') onVisitor();
    else if (name === 'consent') onConsent(args[1]);
    else if (name === 'consentBanner') onConsentBanner(args[1]);
    else if (name === 'track') onTrack(args[1]);
    else if (name === 'page') onPage(args[1]);
    else if (name === 'pushSubscribe') onPushSubscribe(args[1]);
    else if (name === 'pushUnsubscribe') onPushUnsubscribe(args[1]);
    else if (name === 'pushStatus') onPushStatus(args[1]);
    else if (name === 'popups') onPopups();
    else debug('unsupported command', { command: commandName(name) });
  } catch {
    debug('command failed');
  }
}

/**
 * Validates the site key and starts one resolve. A second valid init does
 * not fetch again and does not load another script. Fields other than
 * `siteKey` are ignored, including a caller-supplied audience or organization id.
 */
function onInit(payload: unknown): void {
  const siteKey = readSiteKey(payload);
  if (!siteKey) {
    debug('ignored init');
    return;
  }
  const prefix = siteKeyPrefix(siteKey);
  if (!prefix || started) {
    debug('ignored duplicate init', { prefix: prefix ?? 'invalid' });
    return;
  }
  started = true;
  activePrefix = prefix;
  activeSiteKey = siteKey;
  const origin = pageOrigin();
  const stored = pendingBrowserId ?? (origin ? readStoredEnrollment(origin, prefix) : null);
  const browserId = stored && BROWSER_ID_RE.test(stored) ? stored : null;
  pendingBrowserId = browserId;
  if (browserId && origin) writeEnrollment(origin, prefix, browserId);
  void runResolve(siteKey, origin, prefix, browserId);
}

/**
 * Stores a test enrollment for the next resolve. The id must already match
 * the server's `mbt_` plus 43-character base64url rule. This does not call
 * the API and does not generate an id. An enroll that arrives after init
 * has started waits for the following resolve.
 */
function onEnroll(payload: unknown): void {
  const browserId = readBrowserId(payload);
  if (!browserId) {
    debug('ignored enroll');
    return;
  }
  pendingBrowserId = browserId;
  const origin = pageOrigin();
  if (origin && activePrefix) {
    writeEnrollment(origin, activePrefix, browserId);
    clearCache(origin, activePrefix);
  }
}

async function runResolve(siteKey: string, origin: string | null, prefix: string, browserId: string | null): Promise<void> {
  try {
    const cached = browserId || !origin ? null : readCache(origin, prefix);
    if (cached?.kind === 'ok') {
      hold(cached.body);
      return;
    }
    if (cached?.kind === 'deny') {
      debug('cached deny', { code: cached.code });
      return;
    }
    const outcome = await resolveWithRetry(siteKey, browserId);
    if (outcome.type === 'ok') {
      if (origin) writeCache(origin, prefix, JSON.stringify(successRecord(outcome.body, Date.now())));
      hold(outcome.body);
      return;
    }
    if (outcome.type === 'http' && outcome.status === 403) {
      if (origin) writeCache(origin, prefix, JSON.stringify(denyRecord(outcome.code ?? null, Date.now())));
      debug('denied', { status: 403, code: outcome.code ?? null });
      return;
    }
    if (outcome.type === 'http') debug('http', { status: outcome.status });
    else debug(outcome.type);
  } catch {
    debug('resolve failed');
  }
}

/**
 * Keeps the four response fields in memory and stops. `audience: none` is a
 * successful stop. No further request is made. The cached audience is not
 * an authorization decision for any later operation: the server decides again
 * on each one, from the id `siteHeaders` sends.
 */
function hold(body: ResolveBody): void {
  memory.current = body;
  const current = memory.current;
  debug('resolved', { audience: current.audience, mode: current.mode, environment: current.environment });
  if (activeSiteKey && activePrefix) {
    pushKept = keepPushSubscription(activeSiteKey, activePrefix).then((result) => { if (result) debug('push kept', { result }); }, () => debug('push check failed'));
  }
}

async function resolveWithRetry(siteKey: string, browserId: string | null): Promise<Outcome> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetchOnce(siteKey, browserId);
    } catch (err) {
      if (attempt === MAX_ATTEMPTS) return { type: isAbort(err) ? 'timeout' : 'network' };
      debug('retry', { detail: errorLabel(err) });
      await wait(backoffMs(attempt));
      continue;
    }
    if (response.status === 200) {
      const parsed = await readJson(response);
      if (parsed === undefined) return { type: 'malformed' };
      const body = parseResolveBody(parsed);
      if (!body) return { type: 'malformed' };
      return { type: 'ok', body };
    }
    if (response.status === 429 || response.status === 503) {
      const asked = retryAfterMs(response);
      release(response);
      if (attempt === MAX_ATTEMPTS || (response.status === 429 && stillClosed(asked))) return { type: 'http', status: response.status };
      await wait(Math.min(asked ?? backoffMs(attempt), RETRY_WAIT_MAX_MS));
      continue;
    }
    if (response.status === 403) {
      const parsed = await readJson(response);
      return { type: 'http', status: 403, code: errorCode(parsed) };
    }
    release(response);
    return { type: 'http', status: response.status };
  }
  return { type: 'network' };
}

function release(response: Response): void {
  try {
    void response.body?.cancel();
  } catch {
    /* The status was already read. */
  }
}

function fetchOnce(siteKey: string, browserId: string | null): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const body = browserId ? JSON.stringify({ browserId }) : '{}';
  return fetch(`${API_ORIGIN}${RESOLVE_PATH}`, {
    method: 'POST',
    credentials: 'omit',
    mode: 'cors',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Site-Key': siteKey,
    },
    body,
    signal: controller.signal,
  }).finally(() => {
    clearTimeout(timer);
  });
}

function backoffMs(attempt: number): number {
  return attempt <= 1 ? 200 : 400;
}

function retryAfterMs(response: Response): number | null {
  const raw = response.headers.get('Retry-After');
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(Math.floor(seconds * 1000), 60_000);
  const when = Date.parse(raw);
  if (Number.isFinite(when)) return Math.min(Math.max(0, when - Date.now()), 60_000);
  return null;
}

/** A request is tried again within the same call only when the server asks for no more than this. */
const RETRY_WAIT_MAX_MS = 5000;

/** The server's limit stays closed longer than a call waits: trying again now would only be refused again. */
function stillClosed(retryAfter: number | null): boolean {
  return retryAfter != null && retryAfter > RETRY_WAIT_MAX_MS;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function readJson(response: Response): Promise<unknown> {
  try {
    const text = await response.text();
    if (!text) return null;
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function errorCode(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const code = (value as { code?: unknown }).code;
  if (typeof code !== 'string' || !/^[a-z0-9_]{1,64}$/.test(code)) return null;
  return code;
}

function isAbort(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError';
}

function errorLabel(err: unknown): string {
  if (!err || typeof err !== 'object') return 'unknown';
  const name = (err as { name?: string }).name ?? 'error';
  const message = (err as { message?: string }).message ?? '';
  return `${name}:${redact(message).slice(0, 80)}`;
}

function redact(value: string): string {
  return value
    .replace(/mvi_[A-Za-z0-9_-]+/g, 'mvi_redacted')
    .replace(/msk_[A-Za-z0-9_-]+/g, 'msk_redacted')
    .replace(/mbt_[A-Za-z0-9_-]+/g, 'mbt_redacted')
    .replace(/mke_[A-Za-z0-9_-]+/g, 'mke_redacted');
}

/** A test browser also says which one it is, so the server can serve it a site that is still in test mode. */
function siteHeaders(siteKey: string): Record<string, string> {
  return pendingBrowserId ? { 'X-Site-Key': siteKey, 'X-Test-Browser': pendingBrowserId } : { 'X-Site-Key': siteKey };
}

function readSiteKey(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const siteKey = (payload as { siteKey?: unknown }).siteKey;
  if (typeof siteKey !== 'string') return null;
  const trimmed = siteKey.trim();
  return siteKeyPrefix(trimmed) ? trimmed : null;
}

function readBrowserId(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const browserId = (payload as { browserId?: unknown }).browserId;
  if (typeof browserId !== 'string' || !BROWSER_ID_RE.test(browserId)) return null;
  return browserId;
}

function pageOrigin(): string | null {
  try {
    const origin = (globalThis as Host).location?.origin;
    if (typeof origin !== 'string' || origin === '' || origin === 'null') return null;
    return origin;
  } catch {
    return null;
  }
}

function store(): Storage | null {
  try {
    const storage = (globalThis as Host).localStorage;
    if (!storage) return null;
    const probe = 'msdk:v1:probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

/** sessionStorage-backed, not localStorage: Phase 8F trigger state (`page_count`, "has this named event
 * fired yet") is deliberately per-browser-session, not persisted across visits like the visitor token is. */
function sessionStore(): Storage | null {
  try {
    const storage = (globalThis as Host).sessionStorage;
    if (!storage) return null;
    const probe = 'msdk:v1:probe';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

function popupPageCountKey(siteKey: string): string {
  return `msdk:v1:popup:pagecount:${siteKey}`;
}

/** Bumped once per `Messign('page', ...)` call — the same call sites that already auto-fire `page_view` —
 * so `page_count` trigger reads a real "pages visited this session" count without any new instrumentation. */
function bumpPopupPageCount(siteKey: string): void {
  const storage = sessionStore();
  if (!storage) return;
  try {
    const current = Number(storage.getItem(popupPageCountKey(siteKey)) ?? '0');
    storage.setItem(popupPageCountKey(siteKey), String((Number.isFinite(current) ? current : 0) + 1));
  } catch {
    /* best effort only — page_count simply reads as 1 (its floor) if this failed */
  }
}

function readPopupPageCount(siteKey: string): number {
  const storage = sessionStore();
  if (!storage) return 1;
  try {
    const current = Number(storage.getItem(popupPageCountKey(siteKey)) ?? '0');
    return Number.isFinite(current) && current > 0 ? current : 1;
  } catch {
    return 1;
  }
}

function popupEventSeenKey(siteKey: string, name: string): string {
  return `msdk:v1:popup:evt:${siteKey}:${name}`;
}

/** Marks a named `Messign('track', name, ...)` event as having fired this session — read back by
 * `cart_abandonment`'s `cart_add`/`checkout_started` check, which must survive a full navigation from the
 * product page to checkout (an in-memory flag in the popup chunk alone would not). */
function markPopupEventSeen(siteKey: string, name: string): void {
  const storage = sessionStore();
  if (!storage) return;
  try {
    storage.setItem(popupEventSeenKey(siteKey, name), '1');
  } catch {
    /* best effort only */
  }
}

function wasPopupEventSeen(siteKey: string, name: string): boolean {
  const storage = sessionStore();
  if (!storage) return false;
  try {
    return storage.getItem(popupEventSeenKey(siteKey, name)) === '1';
  } catch {
    return false;
  }
}

/** Phase 8G frequency-cap/suppression state. localStorage-backed (not sessionStorage) because
 * `maxImpressionsPerDay`/`maxImpressionsPerVisitor`/`cooldownMinutes`/suppression all need to survive past
 * one browser session — only the per-session count (below) is intentionally session-scoped. */
function popupFrequencyKey(siteKey: string, campaignId: string): string {
  return `msdk:v1:popup:freq:${siteKey}:${campaignId}`;
}
function popupFrequencySessionKey(siteKey: string, campaignId: string): string {
  return `msdk:v1:popup:freqsession:${siteKey}:${campaignId}`;
}

interface PopupFrequencyRecord { day: string; dayCount: number; totalCount: number; lastShownAt: number | null; suppressed: boolean }

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function readFrequencyRecord(siteKey: string, campaignId: string): PopupFrequencyRecord {
  const today = todayKey();
  const empty: PopupFrequencyRecord = { day: today, dayCount: 0, totalCount: 0, lastShownAt: null, suppressed: false };
  const storage = store();
  if (!storage) return empty;
  try {
    const raw = storage.getItem(popupFrequencyKey(siteKey, campaignId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<PopupFrequencyRecord>;
    // A stored day-count from a previous calendar day resets to 0 — the whole point of "per day" — while
    // the lifetime total and suppression flag never reset on their own.
    const dayCount = parsed.day === today && typeof parsed.dayCount === 'number' ? parsed.dayCount : 0;
    const totalCount = typeof parsed.totalCount === 'number' ? parsed.totalCount : 0;
    const lastShownAt = typeof parsed.lastShownAt === 'number' ? parsed.lastShownAt : null;
    return { day: today, dayCount, totalCount, lastShownAt, suppressed: parsed.suppressed === true };
  } catch {
    return empty;
  }
}

function writeFrequencyRecord(siteKey: string, campaignId: string, record: PopupFrequencyRecord): void {
  const storage = store();
  if (!storage) return;
  try {
    storage.setItem(popupFrequencyKey(siteKey, campaignId), JSON.stringify(record));
  } catch {
    /* best effort only */
  }
}

function readPopupFrequencyState(siteKey: string, campaignId: string): PopupFrequencyState {
  const record = readFrequencyRecord(siteKey, campaignId);
  let sessionImpressions = 0;
  const session = sessionStore();
  if (session) {
    try {
      const raw = Number(session.getItem(popupFrequencySessionKey(siteKey, campaignId)) ?? '0');
      sessionImpressions = Number.isFinite(raw) && raw > 0 ? raw : 0;
    } catch {
      /* leave at 0 */
    }
  }
  return {
    sessionImpressions, dayImpressions: record.dayCount, totalImpressions: record.totalCount,
    lastShownAt: record.lastShownAt, suppressed: record.suppressed,
  };
}

/** Called from `popup.ts`'s `onImpression` — the moment a campaign actually becomes visible, not when
 * `mount()` merely starts the attempt (arbitration can still turn that into a no-op). */
function recordPopupImpression(siteKey: string, campaignId: string): void {
  const record = readFrequencyRecord(siteKey, campaignId);
  writeFrequencyRecord(siteKey, campaignId, {
    ...record, dayCount: record.dayCount + 1, totalCount: record.totalCount + 1, lastShownAt: Date.now(),
  });
  const session = sessionStore();
  if (!session) return;
  try {
    const key = popupFrequencySessionKey(siteKey, campaignId);
    const current = Number(session.getItem(key) ?? '0');
    session.setItem(key, String((Number.isFinite(current) ? current : 0) + 1));
  } catch {
    /* best effort only */
  }
}

/** Permanent (until storage is cleared) — `suppressAfterDismiss`/`suppressAfterConversion` in `popup.ts`. */
function recordPopupSuppression(siteKey: string, campaignId: string): void {
  writeFrequencyRecord(siteKey, campaignId, { ...readFrequencyRecord(siteKey, campaignId), suppressed: true });
}

/** When the visitor last closed an offer of notifications, whichever pop-up it was in (PX-08, ADR-048). The time is kept and
 * not the end of the pause, so a shop that changes the pause changes it for everyone. */
const pushRestKey = (siteKey: string): string => `msdk:v1:popup:pushrest:${siteKey}`;
let pushAskAgainDays = 14;

function restPush(siteKey: string): void {
  try {
    store()?.setItem(pushRestKey(siteKey), String(Date.now()));
  } catch {
    /* best effort only */
  }
}

function pushResting(siteKey: string): boolean {
  try {
    const at = Number(store()?.getItem(pushRestKey(siteKey)) ?? '0');
    return at > 0 && Date.now() - at < pushAskAgainDays * 86_400_000;
  } catch {
    return false;
  }
}

/** Phase 8J A/B testing: this visitor's stable `[0, 1)` bucket fraction per `(siteKey, campaignId)`,
 * generated once on first eligibility check and reused forever (localStorage, mirroring the frequency-cap
 * state above) so `pickVariant` (popup.ts) always lands the same visitor in the same variant, across
 * reloads and the debounced SPA-navigation `refresh()`. Never re-rolled once stored, even if the stored
 * value looks stale — a visitor's bucket must not change mid-experiment. */
function popupVariantAssignmentKey(siteKey: string, campaignId: string): string {
  return `msdk:v1:popup:variant:${siteKey}:${campaignId}`;
}

function readPopupVariantAssignment(siteKey: string, campaignId: string): number {
  const storage = store();
  const key = popupVariantAssignmentKey(siteKey, campaignId);
  if (storage) {
    try {
      const raw = Number(storage.getItem(key));
      if (Number.isFinite(raw) && raw >= 0 && raw < 1) return raw;
    } catch {
      /* fall through to a fresh fraction, best effort only */
    }
  }
  const fraction = Math.random();
  if (storage) {
    try {
      storage.setItem(key, String(fraction));
    } catch {
      /* A blocked/full store just means this fraction won't persist past this page view. */
    }
  }
  return fraction;
}

/** Phase 8F trigger engine's hook into the generic track pipeline: `custom_event` and its fixed-name
 * sugar (`product_viewed`/`cart_add`/`checkout_started`) need to know the moment a matching
 * `Messign('track', name, ...)` call happens, for as long as the popup chunk's watcher is listening —
 * this is a plain per-event-name pub/sub, notified from `onTrack` below, never a new network call. */
const trackEventSubscribers = new Map<string, Set<() => void>>();
function subscribeTrackEvent(name: string, cb: () => void): () => void {
  let subs = trackEventSubscribers.get(name);
  if (!subs) {
    subs = new Set();
    trackEventSubscribers.set(name, subs);
  }
  subs.add(cb);
  return () => {
    subs!.delete(cb);
    if (subs!.size === 0) trackEventSubscribers.delete(name);
  };
}
function notifyTrackEventSubscribers(name: string): void {
  const subs = trackEventSubscribers.get(name);
  if (!subs) return;
  for (const cb of [...subs]) cb();
}

function readCache(origin: string, prefix: string): ReturnType<typeof parseCacheEntry> {
  try {
    const raw = store()?.getItem(cacheStorageKey(SDK_MAJOR, origin, prefix)) ?? null;
    return parseCacheEntry(raw, Date.now());
  } catch {
    return null;
  }
}

function clearCache(origin: string, prefix: string): void {
  try {
    store()?.removeItem(cacheStorageKey(SDK_MAJOR, origin, prefix));
  } catch {
    /* A blocked store must not stop the command. */
  }
}

function writeCache(origin: string, prefix: string, raw: string): void {
  try {
    store()?.setItem(cacheStorageKey(SDK_MAJOR, origin, prefix), raw);
  } catch {
    /* A full or blocked store must not stop the resolve that already finished. */
  }
}

function readStoredEnrollment(origin: string, prefix: string): string | null {
  try {
    return parseEnrollment(store()?.getItem(enrollmentStorageKey(SDK_MAJOR, origin, prefix)) ?? null);
  } catch {
    return null;
  }
}

function writeEnrollment(origin: string, prefix: string, browserId: string): void {
  try {
    store()?.setItem(enrollmentStorageKey(SDK_MAJOR, origin, prefix), enrollmentRecord(browserId));
  } catch {
    /* The in-memory id is still used for this page's resolve. */
  }
}

function commandName(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) return 'invalid';
  return value.slice(0, 32);
}

/**
 * Explicit visitor command. The loader, `init`, and `enroll` never call it (an accepted event asks too: `recogniseVisitor`),
 * and a payload from the page is ignored. Nothing here schedules a later
 * request. An `issuance_disabled` answer waits an hour, then the next
 * explicit call may ask again. A stored visitor token is left in place.
 */
function onVisitor(): void {
  const siteKey = activeSiteKey;
  const prefix = activePrefix;
  const origin = pageOrigin();
  if (!started || !siteKey || !prefix || !origin) {
    debug('ignored visitor');
    return;
  }
  const key = visitorStorageKey(SDK_MAJOR, origin, prefix);
  const consentKey = consentStorageKey(SDK_MAJOR, origin, prefix);
  void withConsentLock(consentKey, () => withVisitorLock(key, () => visitorTurn(siteKey, key, origin, prefix)));
}

interface LockRequest {
  request(name: string, options: { mode: 'exclusive' }, callback: () => Promise<void>): Promise<unknown>;
}

function withVisitorLock(name: string, body: () => Promise<void>): Promise<void> {
  return withLock(name, body, 'visitor failed', 'visitor lock failed');
}

function withConsentLock(name: string, body: () => Promise<void>): Promise<void> {
  return withLock(name, body, 'consent failed', 'consent lock failed');
}

function withLock(name: string, body: () => Promise<void>, failed: string, lockFailed: string): Promise<void> {
  const run = (): Promise<void> => body().then(
    () => undefined,
    () => {
      debug(failed);
    },
  );
  const locks = locksOf();
  if (!locks) return run();
  return locks.request(name, { mode: 'exclusive' }, () => run()).then(
    () => undefined,
    () => {
      debug(lockFailed);
    },
  );
}

function locksOf(): LockRequest | null {
  try {
    const nav = globalThis.navigator as Navigator & { locks?: LockRequest };
    if (!nav.locks || typeof nav.locks.request !== 'function') return null;
    return nav.locks;
  } catch {
    return null;
  }
}

async function visitorTurn(siteKey: string, key: string, origin: string, prefix: string): Promise<void> {
  const policy = await fetchPolicy(siteKey);
  const read = readCurrent(key);
  if (read.kind === 'unavailable') {
    debug('visitor', { result: 'unavailable' });
    return;
  }
  if (read.kind === 'corrupt') {
    commitVisitor(key, { v: 1, state: 'blocked' });
    debug('visitor', { result: 'blocked' });
    return;
  }
  if (read.kind === 'empty') {
    await createVisitor(siteKey, key, origin, prefix, 0, policy);
    return;
  }
  const record = read.record;
  if (record.state === 'withdrawn') {
    debug('visitor', { result: 'withdrawn' });
    return;
  }
  if (record.state === 'blocked') {
    debug('visitor', { result: 'blocked' });
    return;
  }
  if (record.state === 'disabled') {
    if (record.until > Date.now()) {
      debug('visitor', { result: 'disabled' });
      return;
    }
    await recheckDisabled(siteKey, key, origin, prefix, record, policy);
    return;
  }
  if (record.state === 'stored') {
    if (Date.parse(record.expiresAt) <= Date.now()) {
      commitVisitor(key, { v: 1, state: 'blocked' });
      debug('visitor', { result: 'blocked' });
      return;
    }
    await validateVisitor(siteKey, key, record);
    return;
  }
  await resumeVisitor(siteKey, key, origin, prefix, record, policy);
}

async function createVisitor(
  siteKey: string,
  key: string,
  origin: string,
  prefix: string,
  reissues: number,
  policy: PolicyFetch,
): Promise<void> {
  const receiptId = receiptForCreate(origin, prefix, policy);
  if (receiptId === false) return;
  const creationId = newCreationId();
  if (!creationId) {
    debug('visitor', { result: 'unavailable' });
    return;
  }
  const pending: VisitorRecord = { v: 1, state: 'pending', creationId, reissues };
  if (!commitVisitor(key, pending)) {
    debug('visitor', { result: 'unpersisted' });
    return;
  }
  const confirmed = readCurrent(key);
  if (confirmed.kind !== 'record' || confirmed.record.state !== 'pending' || confirmed.record.creationId !== creationId) {
    debug('visitor', { result: 'unpersisted' });
    return;
  }
  await resumeVisitor(siteKey, key, origin, prefix, confirmed.record, policy);
}

async function resumeVisitor(
  siteKey: string,
  key: string,
  origin: string,
  prefix: string,
  pending: Extract<VisitorRecord, { state: 'pending' }>,
  policy: PolicyFetch,
): Promise<void> {
  const receiptId = receiptForCreate(origin, prefix, policy);
  if (receiptId === false) return;
  const outcome = await visitorCall(siteKey, receiptId ? { creationId: pending.creationId, receiptId } : { creationId: pending.creationId });
  if (outcome.type === 'issued') {
    if (outcome.body.creationId !== pending.creationId) {
      debug('visitor', { result: 'pending' });
      return;
    }
    persistIssued(key, pending, outcome.body);
    return;
  }
  if (outcome.type === 'http' && outcome.status === 409 && (outcome.code === 'creation_expired' || outcome.code === 'creation_unrecoverable')) {
    await reissueOnce(siteKey, key, origin, prefix, pending, policy);
    return;
  }
  if (outcome.type === 'http' && outcome.status === 403 && outcome.code === 'issuance_disabled') {
    rememberDisabled(key, pending);
    return;
  }
  if (outcome.type === 'http' && outcome.status === 403 && outcome.code === 'visitor_unknown') {
    commitVisitor(key, { v: 1, state: 'blocked' });
    debug('visitor', { result: 'blocked' });
    return;
  }
  debug('visitor', { result: 'pending' });
}

async function reissueOnce(
  siteKey: string,
  key: string,
  origin: string,
  prefix: string,
  previous: Extract<VisitorRecord, { state: 'pending' }>,
  policy: PolicyFetch,
): Promise<void> {
  if (previous.reissues >= 1) {
    commitVisitor(key, { v: 1, state: 'blocked' });
    debug('visitor', { result: 'blocked' });
    return;
  }
  await createVisitor(siteKey, key, origin, prefix, previous.reissues + 1, policy);
}

async function validateVisitor(
  siteKey: string,
  key: string,
  stored: Extract<VisitorRecord, { state: 'stored' }>,
): Promise<void> {
  const outcome = await visitorCall(siteKey, { visitorToken: stored.visitorToken });
  if (outcome.type === 'active') {
    const next: VisitorRecord = { ...stored, expiresAt: outcome.expiresAt };
    if (!commitVisitor(key, next)) commitVisitor(key, stored);
    debug('visitor', { result: 'active' });
    return;
  }
  if (outcome.type === 'issued' && outcome.body.creationId === stored.creationId) {
    persistIssued(key, { v: 1, state: 'pending', creationId: stored.creationId, reissues: 1 }, outcome.body);
    return;
  }
  if (outcome.type === 'http' && outcome.status === 403 && outcome.code === 'visitor_unknown') {
    commitVisitor(key, { v: 1, state: 'blocked' });
    debug('visitor', { result: 'blocked' });
    return;
  }
  debug('visitor', { result: 'stored' });
}

/**
 * Asks again after the cooldown. The saved creation id is posted when there
 * is one, so a refused attempt stays idempotent. No timer calls this.
 */
async function recheckDisabled(
  siteKey: string,
  key: string,
  origin: string,
  prefix: string,
  disabled: Extract<VisitorRecord, { state: 'disabled' }>,
  policy: PolicyFetch,
): Promise<void> {
  if (!disabled.creationId) {
    await createVisitor(siteKey, key, origin, prefix, 0, policy);
    return;
  }
  const pending: VisitorRecord = {
    v: 1,
    state: 'pending',
    creationId: disabled.creationId,
    reissues: disabled.reissues === 1 ? 1 : 0,
  };
  if (!commitVisitor(key, pending)) {
    debug('visitor', { result: 'unpersisted' });
    return;
  }
  const confirmed = readCurrent(key);
  if (confirmed.kind !== 'record' || confirmed.record.state !== 'pending' || confirmed.record.creationId !== pending.creationId) {
    debug('visitor', { result: 'unpersisted' });
    return;
  }
  await resumeVisitor(siteKey, key, origin, prefix, confirmed.record, policy);
}

function rememberDisabled(key: string, pending: Extract<VisitorRecord, { state: 'pending' }>): void {
  const disabled: VisitorRecord = {
    v: 1,
    state: 'disabled',
    until: Date.now() + VISITOR_DISABLED_MS,
    creationId: pending.creationId,
    reissues: pending.reissues,
  };
  commitVisitor(key, disabled);
  debug('visitor', { result: 'disabled' });
}

function persistIssued(
  key: string,
  pending: Extract<VisitorRecord, { state: 'pending' }>,
  issued: VisitorIssued,
): void {
  const stored: VisitorRecord = {
    v: 1,
    state: 'stored',
    creationId: issued.creationId,
    visitorToken: issued.visitorToken,
    expiresAt: issued.expiresAt,
  };
  if (commitVisitor(key, stored)) {
    debug('visitor', { result: 'stored' });
    return;
  }
  commitVisitor(key, pending);
  debug('visitor', { result: 'pending' });
}

type VisitorCall =
  | { type: 'issued'; body: VisitorIssued }
  | { type: 'active'; expiresAt: string }
  | { type: 'malformed' }
  | { type: 'timeout' }
  | { type: 'network' }
  | { type: 'http'; status: number; code: string | null; retryAfter: number | null };

async function visitorCall(
  siteKey: string,
  body: { creationId: string; receiptId?: string } | { visitorToken: string },
): Promise<VisitorCall> {
  let last: VisitorCall = { type: 'network' };
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const outcome = await postVisitor(siteKey, body);
    last = outcome;
    const retry = outcome.type === 'timeout' || outcome.type === 'network'
      || (outcome.type === 'http' && outcome.status === 429 && !stillClosed(outcome.retryAfter));
    if (!retry || attempt === MAX_ATTEMPTS) return outcome;
    const delay = outcome.type === 'http' && outcome.retryAfter != null ? outcome.retryAfter : 200 * attempt;
    await wait(delay);
  }
  return last;
}

async function postVisitor(
  siteKey: string,
  body: { creationId: string; receiptId?: string } | { visitorToken: string },
): Promise<VisitorCall> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { type: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${VISITOR_PATH}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Site-Key': siteKey,
      },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const parsed = await readJson(response);
    if (response.status === 201 || response.status === 200) {
      const issued = parseVisitorIssued(parsed);
      if (issued) return { type: 'issued', body: issued };
      if (response.status === 200) {
        const active = parseVisitorActive(parsed);
        if (active) return { type: 'active', expiresAt: active.expiresAt };
      }
      return { type: 'malformed' };
    }
    return { type: 'http', status: response.status, code: errorCode(parsed), retryAfter: retryAfterMs(response) };
  } catch (err) {
    debug('visitor failed', { error: redact(errorLabel(err)) });
    return isAbort(err) ? { type: 'timeout' } : { type: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function readCurrent(key: string): VisitorRead | { kind: 'unavailable' } {
  const storage = store();
  if (!storage) return { kind: 'unavailable' };
  try {
    return readVisitorRecord(storage.getItem(key));
  } catch {
    return { kind: 'unavailable' };
  }
}

function commitVisitor(key: string, record: VisitorRecord): boolean {
  const storage = store();
  if (!storage) return false;
  const raw = serializeVisitorRecord(record);
  try {
    storage.setItem(key, raw);
    return storage.getItem(key) === raw;
  } catch {
    return false;
  }
}

function newCreationId(): string | null {
  try {
    const cryptoObj = globalThis.crypto;
    if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
      const id = cryptoObj.randomUUID().toLowerCase();
      return CREATION_ID_RE.test(id) ? id : null;
    }
    if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') return null;
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    const sixth = bytes[6] ?? 0;
    const eighth = bytes[8] ?? 0;
    bytes[6] = (sixth & 0x0f) | 0x40;
    bytes[8] = (eighth & 0x3f) | 0x80;
    const hex = Array.from(bytes, (part) => part.toString(16).padStart(2, '0')).join('');
    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    return CREATION_ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

function debug(message: string, fields?: Record<string, string | number | null>): void {
  try {
    if (store()?.getItem('messign_debug') !== '1') return;
    const safe: Record<string, string | number | null> = {};
    if (fields) {
      for (const [key, value] of Object.entries(fields)) {
        if (
          key === 'siteKey' ||
          key === 'browserId' ||
          key === 'visitorToken' ||
          key === 'creationId' ||
          key === 'organizationId' ||
          key === 'installationId' ||
          key === 'clientConsentId' ||
          key === 'receiptId' ||
          key === 'requestId' ||
          key === 'policyText' ||
          key === 'choices'
        ) {
          continue;
        }
        safe[key] = typeof value === 'string' ? redact(value) : value;
      }
    }
    console.info('[messign]', redact(message), safe);
  } catch {
    /* Logging is optional. */
  }
}

export type PolicyFetch =
  | { kind: 'absent' }
  /** `passing`: refused for now, or not reached. The same request may work a little later. */
  | { kind: 'unavailable'; passing: boolean }
  | { kind: 'published'; policy: ConsentPolicyBody };

export type ConsentSlot =
  | { kind: 'unavailable' }
  | { kind: 'empty' }
  | { kind: 'corrupt' }
  | { kind: 'record'; record: ConsentRecord };

/**
 * A published policy supplies the receipt for a new visitor. No published policy
 * keeps the create body as `{ creationId }` only. A failed policy read does not create one.
 */
function receiptForCreate(origin: string, prefix: string, policy: PolicyFetch): string | null | false {
  if (policy.kind === 'absent') return null;
  if (policy.kind === 'unavailable') {
    debug('visitor', { result: 'policy_unavailable' });
    return false;
  }
  if (essentialDenied) {
    debug('visitor', { result: 'consent_required' });
    return false;
  }
  const slot = readConsentSlot(consentStorageKey(SDK_MAJOR, origin, prefix));
  if (slot.kind === 'unavailable') {
    debug('visitor', { result: 'unavailable' });
    return false;
  }
  const record = slot.kind === 'record' ? slot.record : null;
  if (!record || record.policyVersion !== policy.policy.version || record.decisions.essential !== 'granted' || record.pending || !record.receiptId) {
    debug('visitor', { result: 'consent_required' });
    return false;
  }
  return record.receiptId;
}

function onConsent(payload: unknown): void {
  void runConsentCommand(payload);
}

/**
 * Same path as the public `consent` command, awaitable. The banner uses this
 * to know when a submission has settled, instead of a second state machine.
 */
export function runConsentCommand(payload: unknown): Promise<void> {
  const command = parseConsentCommand(payload);
  const siteKey = activeSiteKey;
  const prefix = activePrefix;
  const origin = pageOrigin();
  if (!command || !started || !siteKey || !prefix || !origin) {
    debug('ignored consent');
    return Promise.resolve();
  }
  const key = consentStorageKey(SDK_MAJOR, origin, prefix);
  return withConsentLock(key, () => consentTurn(siteKey, origin, prefix, key, command));
}

/**
 * Context for the explicit `consentBanner` command. Null before `init`, so the
 * banner never mounts without a resolved site, just like `visitor` and `consent`.
 */
function bannerContext(): { siteKey: string; origin: string; prefix: string } | null {
  const siteKey = activeSiteKey;
  const prefix = activePrefix;
  const origin = pageOrigin();
  if (!started || !siteKey || !prefix || !origin) return null;
  return { siteKey, origin, prefix };
}

let mountedBanner: ReturnType<typeof mountConsentBanner> | null = null;
let bannerStorageRefresh: (() => void) | null = null;

/**
 * Explicit integration point, same convention as `visitor`: the loader, `init`,
 * and `enroll` never call it. A second call never mounts a second bar; all it can
 * do is change the language, for a page that switches language without reloading.
 * All reads and writes go through the existing policy fetch and consent command;
 * this only adds presentation on top.
 */
function onConsentBanner(payload: unknown): void {
  const ctx = bannerContext();
  if (!ctx) {
    debug('ignored consentBanner');
    return;
  }
  if (mountedBanner) {
    const locale = bannerLocaleOf(payload);
    if (locale) void mountedBanner.then((setLocale) => setLocale?.(locale));
    else debug('ignored duplicate consentBanner');
    return;
  }
  const options = parseBannerOptions(payload);
  const key = consentStorageKey(SDK_MAJOR, ctx.origin, ctx.prefix);
  const host: BannerHost = {
    fetchPolicy: () => fetchPolicy(ctx.siteKey),
    readConsentSlot: () => readConsentSlot(key),
    alignConsent,
    runCommand: async (command) => {
      await runConsentCommand(command);
      // A pop-up that offers notifications can only show once the visitor has allowed marketing, so look again now.
      if (popupsRequested) void canOfferPush(ctx.siteKey).then((ok) => { if (ok) refreshPopupsNow(); });
    },
    essentialDeniedInMemory: () => essentialDenied,
    onStorageChange: (cb) => {
      bannerStorageRefresh = cb;
    },
    debug,
  };
  mountedBanner = mountConsentBanner(host, options);
}

/**
 * `Messign('popups')` (Phase 8C): fetches eligible published campaigns and mounts whichever have
 * `trigger.type === 'page_load'` — the only trigger with real meaning before 8F's trigger engine exists.
 * Deliberately not part of `init`: showing a campaign on a live customer page is exactly the kind of
 * "automatic production campaign activation" requirement §7 forbids, so a page must call this on
 * purpose. `onPage` re-runs it (debounced) so an SPA route change can surface a newly-eligible campaign.
 */
type PopupChunkGlobal = {
  init: (host: PopupHost) => Promise<void>;
  refresh: (host: PopupHost) => Promise<void>;
  preview: (host: PreviewPopupHost, campaignId: string) => Promise<void>;
};
let popupsRequested = false;
let popupChunkState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let popupsRefreshAt = 0;
const POPUPS_REFRESH_MIN_MS = 5000;

function onPopups(): void {
  if (!started || !activeSiteKey) {
    debug('ignored popups');
    return;
  }
  popupsRequested = true;
  ensurePopupChunk(() => {
    const chunk = (globalThis as unknown as { __messignPopupsV1?: PopupChunkGlobal }).__messignPopupsV1;
    const siteKey = activeSiteKey;
    if (chunk && siteKey) void chunk.init(buildPopupHost(siteKey));
  });
}

function maybeRefreshPopups(): void {
  if (!popupsRequested || !activeSiteKey) return;
  const now = Date.now();
  if (now - popupsRefreshAt < POPUPS_REFRESH_MIN_MS) return;
  popupsRefreshAt = now;
  refreshPopupsNow();
}

function refreshPopupsNow(): void {
  if (!popupsRequested || !activeSiteKey) return;
  const chunk = (globalThis as unknown as { __messignPopupsV1?: PopupChunkGlobal }).__messignPopupsV1;
  if (chunk) void chunk.refresh(buildPopupHost(activeSiteKey));
}

/**
 * Admin "Preview on site" (§12 of the MVP journey). Not the "automatic production campaign activation"
 * requirement §7 forbids (onPopups' own comment above): this can never surface a real, live campaign to
 * an ordinary visitor — only the one draft a signed, short-lived, single-campaign-scoped token names, and
 * that token only ever exists because an authenticated admin minted it from the dashboard a moment ago.
 * Called once, at boot, only when the page's own URL already carries both preview query params — a page
 * with neither (every ordinary visitor, always) runs none of this.
 */
function onPopupPreview(campaignId: string, token: string): void {
  if (!started || !activeSiteKey) {
    debug('ignored popup preview');
    return;
  }
  const siteKey = activeSiteKey;
  ensurePopupChunk(() => {
    const chunk = (globalThis as unknown as { __messignPopupsV1?: PopupChunkGlobal }).__messignPopupsV1;
    if (chunk) void chunk.preview(buildPreviewPopupHost(siteKey, token), campaignId);
  });
}

/** Reads the preview query params exactly once, at boot (`boot()` calls this after flushing the site's
 * own queued commands, so `init` — and therefore `activeSiteKey` — has already run). */
function maybeStartPopupPreview(): void {
  try {
    const host = globalThis as Host;
    const search = host.location?.href ? new URL(host.location.href).search : '';
    if (!search) return;
    const params = new URLSearchParams(search);
    const campaignId = params.get(POPUP_PREVIEW_CAMPAIGN_PARAM);
    const token = params.get(POPUP_PREVIEW_TOKEN_PARAM);
    if (!campaignId || !token || !UUID_RE.test(campaignId) || !PREVIEW_TOKEN_SHAPE_RE.test(token)) return;
    onPopupPreview(campaignId, token);
  } catch {
    /* The host page must not see an SDK exception. */
  }
}

/** Injects the popup chunk's `<script>` tag at most once per page, resolved relative to this runtime's
 * own URL (`RUNTIME_BASE`). `onReady` runs once the chunk has registered its global, immediately if it
 * already has (a second `Messign('popups')` call, or `onPage` racing the first load). */
function ensurePopupChunk(onReady: () => void): void {
  if (popupChunkState === 'ready') {
    onReady();
    return;
  }
  if (popupChunkState === 'loading') {
    pendingPopupChunkCallbacks.push(onReady);
    return;
  }
  if (popupChunkState === 'failed' || !RUNTIME_BASE) {
    debug('popups chunk unavailable');
    return;
  }
  popupChunkState = 'loading';
  pendingPopupChunkCallbacks.push(onReady);
  loadPopupFile(POPUP_CHUNK, () => {
    debug('popups chunk gone, loading the current one');
    loadPopupFile(POPUP_CHUNK_CURRENT, popupChunkFailed);
  });
}

function popupChunkFailed(): void {
  popupChunkState = 'failed';
  pendingPopupChunkCallbacks.length = 0;
  debug('popups chunk failed to load');
}

function loadPopupFile(file: string, onFail: () => void): void {
  try {
    const el = document.createElement('script');
    el.async = true;
    el.src = new URL(file, RUNTIME_BASE ?? undefined).href;
    el.setAttribute('data-messign-popup-chunk', '1');
    el.onload = () => {
      popupChunkState = 'ready';
      const callbacks = pendingPopupChunkCallbacks.splice(0);
      callbacks.forEach((cb) => cb());
    };
    el.onerror = onFail;
    (document.head || document.documentElement).appendChild(el);
  } catch {
    popupChunkFailed();
  }
}
const pendingPopupChunkCallbacks: Array<() => void> = [];

function visitorTokenPresentNow(): boolean {
  return currentVisitorTokenNow() !== '';
}

function buildPopupHost(siteKey: string): PopupHost {
  return {
    fetchCampaigns: () => fetchPopupCampaigns(siteKey),
    reportEvent: (name, category, properties) => { void enqueueEvent(name, category, properties); },
    debug,
    onTrackEvent: subscribeTrackEvent,
    pageCount: () => readPopupPageCount(siteKey),
    visitorTokenPresent: visitorTokenPresentNow,
    currentUrl: () => pageUrl() ?? '',
    wasEventSeen: (name) => wasPopupEventSeen(siteKey, name),
    getFrequencyState: (campaignId) => readPopupFrequencyState(siteKey, campaignId),
    recordImpression: (campaignId) => recordPopupImpression(siteKey, campaignId),
    recordSuppression: (campaignId) => recordPopupSuppression(siteKey, campaignId),
    getVariantAssignment: (campaignId) => readPopupVariantAssignment(siteKey, campaignId),
    submitLead: (campaignId, versionId, fields, submissionId) => submitPopupLead(siteKey, campaignId, versionId, fields, submissionId),
    newSubmissionId: () => newCreationId() ?? '',
    canOfferPush: () => canOfferPush(siteKey),
    enablePush: (campaignId, onAllowed) => enablePushFromPopup(siteKey, campaignId, onAllowed),
    restPush: () => restPush(siteKey),
    pushResting: () => pushResting(siteKey),
  };
}

/**
 * Whether a pop-up that offers notifications makes sense for this browser: they are supported and not refused, or the site
 * can become an app on this iPhone; it is not subscribed yet; no offer was closed lately; and the visitor has allowed
 * marketing. Without that last choice the click could only
 * fail, and asking for it is the consent bar's work. Reads only; never asks for permission.
 */
async function canOfferPush(siteKey: string): Promise<boolean> {
  try {
    if (pushResting(siteKey)) return false;
    const host = pushHost();
    const support = detectPushSupport();
    if (support === 'unsupported' || (support === 'supported' && (host.Notification?.permission ?? 'denied') === 'denied')) return false;
    const origin = pageOrigin();
    if (!origin || !activePrefix) return false;
    if (!(await marketingConsent(siteKey, origin, activePrefix))) return false;
    if (support === 'needs_home_screen_install') return await homeScreenAppWorks();
    const worker = host.navigator?.serviceWorker;
    return !(worker && await (await findPushPlaces(worker)).ours?.pushManager.getSubscription());
  } catch {
    return false;
  }
}

async function enablePushFromPopup(siteKey: string, campaignId: string, onAllowed?: () => void): Promise<PushOptInOutcome> {
  const prefix = activePrefix;
  const result = prefix ? await pushSubscribeAndReport(siteKey, prefix, campaignId, onAllowed) : 'error';
  debug('popup push', { result });
  switch (result) {
    case 'subscribed': return 'subscribed';
    case 'needs_home_screen_install': return 'home_screen';
    case 'permission_denied': return 'denied';
    case 'unanswered':
      restPush(siteKey);
      return 'unanswered';
    default: return 'failed';
  }
}

/** Preview-on-site host: just the one network call, plus `debug` — no storage read/write of any kind,
 * since a preview has no frequency state, impressions or leads of its own to keep. */
function buildPreviewPopupHost(siteKey: string, token: string): PreviewPopupHost {
  return {
    fetchPreviewCampaign: (campaignId) => fetchPreviewCampaign(siteKey, campaignId, token),
    debug,
  };
}

async function fetchPreviewCampaign(siteKey: string, campaignId: string, token: string): Promise<FetchPreviewOutcome> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { kind: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${popupPreviewPath(campaignId)}?token=${encodeURIComponent(token)}`, {
      method: 'GET', headers: { 'X-Site-Key': siteKey }, credentials: 'omit', mode: 'cors', cache: 'no-store', signal: controller.signal,
    });
    if (response.status !== 200) {
      release(response);
      return { kind: 'unavailable' };
    }
    const parsed = await readJson(response);
    const campaign = parsePopupPreviewBody(parsed);
    return campaign ? { kind: 'ok', campaign } : { kind: 'unavailable' };
  } catch (err) {
    return { kind: isAbort(err) ? 'unavailable' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Phase 8H: the one real network effect a pop-up form submission has. The outcome goes back to the form, which
 * thanks the visitor or asks them to try again. The answers are sent with or without a visitor token: most pages have
 * none (no `Messign('visitor')`, no consent, blocked storage), and what a visitor chose to send must not be dropped
 * for that. Nothing is stored in the browser for it.
 */
async function submitPopupLead(
  siteKey: string, campaignId: string, versionId: string, fields: Record<string, string | boolean>, submissionId: string,
): Promise<LeadOutcome> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return 'failed';
  const visitorToken = currentVisitorTokenNow();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${popupLeadsPath(campaignId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...siteHeaders(siteKey) },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify({ ...(visitorToken ? { visitorToken } : {}), submissionId, versionId, fields }),
      signal: controller.signal,
    });
    release(response);
    if (response.status === 200) return 'saved';
    debug('popup lead rejected', { campaignId, status: response.status });
    return response.status === 400 ? 'invalid' : 'failed';
  } catch (err) {
    debug('popup lead failed', { campaignId, result: isAbort(err) ? 'timeout' : 'network' });
    return 'failed';
  } finally {
    clearTimeout(timer);
  }
}

/** The visitor token read fresh at call time (not cached) — `visitorTokenPresentNow` below is this minus
 * the value, kept for the places that only need to know whether one exists. */
function currentVisitorTokenNow(): string {
  const origin = pageOrigin();
  if (!origin || !activePrefix) return '';
  return currentVisitorToken(visitorStorageKey(SDK_MAJOR, origin, activePrefix));
}

async function fetchPopupCampaigns(siteKey: string): Promise<FetchCampaignsOutcome> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { kind: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Context the server needs for Phase 8G audience targeting (current_page/referrer/device rules, and
    // returning_visitors/viewed_page/did_not_perform_event checks against a real visitor) — never sent for
    // anything beyond matching audience rules server-side; popupPublic.ts never echoes audience_rule back.
    // In the body, not the address: a query string ends up in access logs. An address longer than the server reads
    // counts as unknown there, so it is left out here.
    const short = (value: string | undefined) => (value && value.length <= 2000 ? value : undefined);
    const response = await host.fetch(`${API_ORIGIN}${POPUP_CAMPAIGNS_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...siteHeaders(siteKey) },
      credentials: 'omit', mode: 'cors', cache: 'no-store', signal: controller.signal,
      body: JSON.stringify({ url: short(pageUrl()), referrer: short(pageReferrer()), visitorToken: currentVisitorTokenNow() || undefined }),
    });
    if (response.status !== 200) {
      release(response);
      return { kind: 'unavailable' };
    }
    const parsed = await readJson(response);
    const body = parsePopupCampaignsBody(parsed);
    if (body) pushAskAgainDays = body.pushAskAgainDays;
    return body ? { kind: 'ok', campaigns: body.campaigns } : { kind: 'unavailable' };
  } catch (err) {
    return { kind: isAbort(err) ? 'unavailable' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

async function consentTurn(
  siteKey: string,
  origin: string,
  prefix: string,
  key: string,
  command: ConsentCommand,
): Promise<void> {
  if (command.action === 'get') {
    await showConsent(siteKey, key);
    return;
  }
  const policy = await fetchPolicy(siteKey);
  if (policy.kind === 'unavailable') {
    debug('consent', { result: 'unavailable' });
    return;
  }
  if (policy.kind === 'absent') {
    debug('consent', { result: 'unpublished' });
    return;
  }
  if (command.policyVersion != null && command.policyVersion !== policy.policy.version) {
    debug('consent', { result: 'stale_policy' });
    return;
  }
  if (command.action === 'withdraw') {
    await withdrawEssential(siteKey, origin, prefix, key, policy.policy);
    return;
  }
  if (command.choices.some((choice) => choice.category === 'essential' && choice.decision === 'denied')) {
    denyEssential(key, policy.policy.version);
    return;
  }
  const choices = acceptedChoices(command.choices, policy.policy.categories);
  if (!choices) {
    debug('consent', { result: 'invalid' });
    return;
  }
  await submitChoices(siteKey, key, policy.policy, choices);
}

async function showConsent(siteKey: string, key: string): Promise<void> {
  const policy = await fetchPolicy(siteKey);
  const slot = readConsentSlot(key);
  if (slot.kind === 'unavailable' || policy.kind === 'unavailable') {
    debug('consent', { result: 'unavailable' });
    return;
  }
  if (policy.kind === 'absent') {
    debug('consent', { result: 'unpublished' });
    return;
  }
  if (essentialDenied) {
    debug('consent', { result: 'denied', version: policy.policy.version });
    return;
  }
  const record = slot.kind === 'record' ? slot.record : null;
  const current = record && record.policyVersion === policy.policy.version ? record.decisions.essential ?? 'unset' : 'unset';
  debug('consent', { result: current, version: policy.policy.version });
}

function denyEssential(key: string, version: number): void {
  if (!store()) {
    essentialDenied = true;
    debug('consent', { result: 'unavailable' });
    return;
  }
  const slot = readConsentSlot(key);
  if (slot.kind === 'unavailable') {
    essentialDenied = true;
    debug('consent', { result: 'unavailable' });
    return;
  }
  if (slot.kind === 'record' && slot.record.policyVersion === version && slot.record.decisions.essential === 'granted') {
    debug('consent', { result: 'invalid_transition' });
    return;
  }
  essentialDenied = true;
  debug('consent', { result: 'denied', version });
}

async function submitChoices(siteKey: string, key: string, policy: ConsentPolicyBody, asked: ConsentChoice[]): Promise<void> {
  if (!store()) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const slot = readConsentSlot(key);
  if (slot.kind === 'unavailable') {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const record = slot.kind === 'record' ? alignConsent(slot.record, policy.version) : null;
  const choices = asRecorded(record?.decisions ?? {}, asked);
  if (record?.pending && record.pending.policyVersion === policy.version) {
    if (!sameChoices(record.pending.choices, choices)) debug('consent', { result: 'pending' });
    await sendConsent(siteKey, key, record);
    return;
  }
  const grantsEssential = choices.some((choice) => choice.category === 'essential' && choice.decision === 'granted');
  if ((!record || record.decisions.essential !== 'granted') && !grantsEssential) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const clientConsentId = record?.clientConsentId ?? newCreationId();
  const requestId = newCreationId();
  if (!clientConsentId || !requestId) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const next: ConsentRecord = {
    v: 1,
    clientConsentId,
    policyVersion: policy.version,
    decisions: record?.decisions ?? {},
    pending: { requestId, policyVersion: policy.version, choices },
    receiptId: record?.receiptId ?? null,
    recordedAt: record?.recordedAt ?? null,
    previous: record?.previous ?? null,
  };
  if (!commitConsent(key, next)) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const confirmed = readConsentSlot(key);
  if (confirmed.kind !== 'record' || confirmed.record.pending?.requestId !== requestId) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  await sendConsent(siteKey, key, confirmed.record);
}

async function withdrawEssential(
  siteKey: string,
  origin: string,
  prefix: string,
  key: string,
  policy: ConsentPolicyBody,
): Promise<void> {
  if (!store()) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const slot = readConsentSlot(key);
  if (slot.kind === 'unavailable') {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const record = slot.kind === 'record' ? alignConsent(slot.record, policy.version) : null;
  if (!record || record.policyVersion !== policy.version || record.decisions.essential !== 'granted') {
    debug('consent', { result: 'invalid_transition' });
    return;
  }
  if (record.pending) {
    await sendConsent(siteKey, key, record);
    return;
  }
  const requestId = newCreationId();
  if (!requestId) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  const visitorKey = visitorStorageKey(SDK_MAJOR, origin, prefix);
  const heldToken = currentVisitorToken(visitorKey);
  const marker: VisitorRecord = {
    v: 1,
    state: 'withdrawn',
    clientConsentId: record.clientConsentId,
    requestId,
    policyVersion: policy.version,
  };
  if (!commitVisitor(visitorKey, marker)) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  if (heldToken.length < 0) return;
  void pushKept.then(clearPushRecord);
  const pending: ConsentPending = {
    requestId,
    policyVersion: policy.version,
    choices: [{ category: 'essential', decision: 'withdrawn' }],
  };
  const next: ConsentRecord = { ...record, pending };
  if (!commitConsent(key, next)) {
    debug('consent', { result: 'unavailable' });
    return;
  }
  await sendConsent(siteKey, key, next);
}

async function sendConsent(siteKey: string, key: string, record: ConsentRecord): Promise<void> {
  const pending = record.pending;
  if (!pending) {
    debug('consent', { result: 'invalid' });
    return;
  }
  const outcome = await consentCall(siteKey, {
    requestId: pending.requestId,
    clientConsentId: record.clientConsentId,
    policyVersion: pending.policyVersion,
    choices: pending.choices,
  });
  if (outcome.type === 'ok') {
    if (pending.policyVersion !== record.policyVersion) {
      debug('consent', { result: 'stale_policy' });
      return;
    }
    const saved: ConsentRecord = {
      ...record,
      decisions: applyChoices(record.decisions, pending.choices),
      pending: null,
      receiptId: outcome.body.receiptId,
      recordedAt: outcome.body.recordedAt,
    };
    commitConsent(key, saved);
    debug('consent', { result: 'recorded', version: saved.policyVersion });
    return;
  }
  if (outcome.type === 'http' && outcome.code === 'stale_policy') {
    const again = await fetchPolicy(siteKey);
    const version = again.kind === 'published' ? again.policy.version : record.policyVersion + 1;
    const cleared: ConsentRecord = {
      ...record,
      policyVersion: version,
      decisions: {},
      pending: null,
      receiptId: null,
      recordedAt: null,
      previous: Object.keys(record.decisions).length > 0
        ? { policyVersion: record.policyVersion, decisions: record.decisions }
        : record.previous,
    };
    commitConsent(key, cleared);
    debug('consent', { result: 'stale_policy', version });
    return;
  }
  if (outcome.type === 'http' && outcome.code === 'request_mismatch') {
    debug('consent', { result: 'integrity' });
    return;
  }
  if (outcome.type === 'http' && outcome.code === 'invalid_transition') {
    commitConsent(key, { ...record, pending: null });
    debug('consent', { result: 'invalid_transition' });
    return;
  }
  debug('consent', { result: 'pending' });
}

function alignConsent(record: ConsentRecord, version: number): ConsentRecord {
  if (record.policyVersion === version) return record;
  return {
    ...record,
    policyVersion: version,
    decisions: {},
    pending: record.pending && record.pending.policyVersion === version ? record.pending : null,
    receiptId: null,
    recordedAt: null,
    previous: { policyVersion: record.policyVersion, decisions: record.decisions },
  };
}

function acceptedChoices(
  choices: Array<{ category: string; decision: 'granted' | 'denied' }>,
  enabled: string[],
): ConsentChoice[] | null {
  if (choices.some((choice) => !enabled.includes(choice.category))) return null;
  return [...choices]
    .map((choice) => ({ category: choice.category as ConsentChoice['category'], decision: choice.decision }))
    .sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
}

/**
 * A no after a yes is a withdrawal. The server accepts `denied` only for a category that was never allowed, and refuses
 * the whole submission otherwise, so the yes would stay.
 */
function asRecorded(decisions: ConsentDecisions, choices: ConsentChoice[]): ConsentChoice[] {
  return choices.map((choice) => {
    const before = decisions[choice.category];
    return choice.decision === 'denied' && (before === 'granted' || before === 'withdrawn') ? { ...choice, decision: 'withdrawn' } : choice;
  });
}

function sameChoices(left: ConsentChoice[], right: ConsentChoice[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function applyChoices(decisions: ConsentDecisions, choices: ConsentChoice[]): ConsentDecisions {
  const next: ConsentDecisions = { ...decisions };
  for (const choice of choices) {
    if (choice.category === 'essential') {
      if (choice.decision === 'granted' || choice.decision === 'withdrawn') next.essential = choice.decision;
    } else {
      next[choice.category] = choice.decision;
    }
  }
  return next;
}

function currentVisitorToken(key: string): string {
  const read = readCurrent(key);
  if (read.kind === 'record' && read.record.state === 'stored') return read.record.visitorToken;
  return '';
}

function readConsentSlot(key: string): ConsentSlot {
  const storage = store();
  if (!storage) return { kind: 'unavailable' };
  try {
    const raw = storage.getItem(key);
    if (!raw) return { kind: 'empty' };
    const record = readConsentRecord(raw);
    return record ? { kind: 'record', record } : { kind: 'corrupt' };
  } catch {
    return { kind: 'unavailable' };
  }
}

function commitConsent(key: string, record: ConsentRecord): boolean {
  const storage = store();
  if (!storage) return false;
  const raw = serializeConsentRecord(record);
  try {
    storage.setItem(key, raw);
    return storage.getItem(key) === raw;
  } catch {
    return false;
  }
}

type ConsentCall =
  | { type: 'ok'; body: ConsentReceiptBody }
  | { type: 'malformed' }
  | { type: 'timeout' }
  | { type: 'network' }
  | { type: 'http'; status: number; code: string | null; retryAfter: number | null };

async function consentCall(siteKey: string, body: {
  requestId: string;
  clientConsentId: string;
  policyVersion: number;
  choices: ConsentChoice[];
}): Promise<ConsentCall> {
  let last: ConsentCall = { type: 'network' };
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const outcome = await postConsent(siteKey, body);
    last = outcome;
    const retry = outcome.type === 'timeout' || outcome.type === 'network'
      || (outcome.type === 'http' && outcome.status === 429 && !stillClosed(outcome.retryAfter));
    if (!retry || attempt === MAX_ATTEMPTS) return outcome;
    const delay = outcome.type === 'http' && outcome.retryAfter != null ? outcome.retryAfter : 200 * attempt;
    await wait(delay);
  }
  return last;
}

async function postConsent(siteKey: string, body: {
  requestId: string;
  clientConsentId: string;
  policyVersion: number;
  choices: ConsentChoice[];
}): Promise<ConsentCall> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { type: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${CONSENT_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Site-Key': siteKey },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const parsed = await readJson(response);
    if (response.status === 200) {
      const receipt = parseConsentReceipt(parsed);
      return receipt ? { type: 'ok', body: receipt } : { type: 'malformed' };
    }
    return { type: 'http', status: response.status, code: errorCode(parsed), retryAfter: retryAfterMs(response) };
  } catch (err) {
    return isAbort(err) ? { type: 'timeout' } : { type: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPolicy(siteKey: string): Promise<PolicyFetch> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { kind: 'unavailable', passing: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${POLICY_PATH}`, {
      method: 'GET',
      headers: { 'X-Site-Key': siteKey },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    const parsed = await readJson(response);
    if (response.status === 404 && errorCode(parsed) === 'policy_unpublished') return { kind: 'absent' };
    if (response.status !== 200) return { kind: 'unavailable', passing: response.status === 429 || response.status >= 500 };
    const policy = parseConsentPolicy(parsed);
    return policy ? { kind: 'published', policy } : { kind: 'unavailable', passing: false };
  } catch {
    // A refused preflight ends up here too: the browser reports it as a network error, without the 429.
    return { kind: 'unavailable', passing: true };
  } finally {
    clearTimeout(timer);
  }
}

function watchStorage(): void {
  try {
    const target = globalThis as Host & {
      addEventListener?: (type: string, listener: (event: StorageEvent) => void) => void;
    };
    if (typeof target.addEventListener !== 'function') return;
    target.addEventListener('storage', (event) => {
      try {
        const origin = pageOrigin();
        const prefix = activePrefix;
        if (!origin || !prefix || event.key !== consentStorageKey(SDK_MAJOR, origin, prefix)) return;
        essentialDenied = false;
        bannerStorageRefresh?.();
      } catch {
        /* Another tab's write must not throw on this page. */
      }
    });
  } catch {
    /* The next command still reads localStorage under the consent lock. */
  }
}

/**
 * Website events (Phase 6a server, 6b here). `track`/`page` never fire before `init`, same convention
 * as `visitor`/`consent`/`consentBanner`. The consent check happens once, at enqueue time, against the
 * same policy fetch and consent record the banner already reads — a browser-side check is a courtesy
 * (avoids a network call the server would refuse anyway), not the authorization: server/src/engage/website/events.ts
 * re-checks the same category, and essential, independently.
 */

interface QueuedEvent {
  clientEventId: string;
  name: string;
  category: NonNullable<TrackCommand['category']>;
  properties: Record<string, unknown>;
  occurredAt: string;
  clientConsentId: string;
  policyVersion: number;
}

let eventQueue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushInFlight = false;
let eventsPolicyPromise: Promise<PolicyFetch> | null = null;

function onTrack(payload: unknown): void {
  const command = parseTrackCommand(payload);
  if (!command || !started || !activeSiteKey || !activePrefix) {
    debug('ignored track');
    return;
  }
  void enqueueEvent(command.name, command.category, command.properties);
  markPopupEventSeen(activeSiteKey, command.name);
  notifyTrackEventSubscribers(command.name);
}

function onPage(payload: unknown): void {
  if (!started || !activeSiteKey || !activePrefix) {
    debug('ignored page');
    return;
  }
  const extra = readPageProperties(payload);
  if (extra === undefined) {
    debug('ignored page');
    return;
  }
  const properties: Record<string, unknown> = {
    url: pageUrl(),
    referrer: pageReferrer(),
    title: pageTitle(),
    ...extra,
  };
  void enqueueEvent('page_view', null, properties);
  if (activeSiteKey) bumpPopupPageCount(activeSiteKey);
  maybeRefreshPopups();
}

function readPageProperties(payload: unknown): Record<string, unknown> | undefined {
  if (payload === undefined) return {};
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return undefined;
  const record = payload as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length > 1 || (keys.length === 1 && keys[0] !== 'properties')) return undefined;
  if (!('properties' in record)) return {};
  const properties = record.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return undefined;
  return properties as Record<string, unknown>;
}

function pageUrl(): string | undefined {
  try {
    return (globalThis as Host).location?.href;
  } catch {
    return undefined;
  }
}

function pageReferrer(): string | undefined {
  try {
    return (globalThis as Host).document?.referrer;
  } catch {
    return undefined;
  }
}

function pageTitle(): string | undefined {
  try {
    return (globalThis as Host).document?.title;
  } catch {
    return undefined;
  }
}

/**
 * Every standard event name defaults to 'analytics' ("measures how this website is used" is exactly
 * what this does) — there is no per-name taxonomy table to keep in sync with the server, because the
 * server never infers category from name (server/src/engage/website/events.ts). personalization and
 * website_marketing are reached only by an explicit category on Messign('track', ...), for a tenant's
 * own custom events.
 */
function classifyEvent(_name: string): 'analytics' | 'personalization' | 'website_marketing' {
  return 'analytics';
}

function loadEventsPolicy(siteKey: string): Promise<PolicyFetch> {
  if (!eventsPolicyPromise) eventsPolicyPromise = fetchPolicy(siteKey);
  return eventsPolicyPromise;
}

async function enqueueEvent(
  name: string,
  explicitCategory: TrackCommand['category'],
  properties: Record<string, unknown>,
): Promise<void> {
  if (!propertiesFit(properties)) {
    debug('track', { result: 'invalid' });
    return;
  }
  const siteKey = activeSiteKey;
  const prefix = activePrefix;
  const origin = pageOrigin();
  if (!siteKey || !prefix || !origin) {
    debug('track', { result: 'unavailable' });
    return;
  }
  const policy = await loadEventsPolicy(siteKey);
  if (policy.kind !== 'published') {
    debug('track', { result: policy.kind === 'absent' ? 'unpublished' : 'unavailable' });
    return;
  }
  const key = consentStorageKey(SDK_MAJOR, origin, prefix);
  const slot = readConsentSlot(key);
  if (slot.kind === 'unavailable') {
    debug('track', { result: 'unavailable' });
    return;
  }
  const record = slot.kind === 'record' ? alignConsent(slot.record, policy.policy.version) : null;
  const category = explicitCategory ?? classifyEvent(name);
  const essentialOk = record?.decisions.essential === 'granted';
  const categoryOk = record ? record.decisions[category] === 'granted' : false;
  if (!essentialOk || !categoryOk) {
    debug('track', { result: 'consent_required', name });
    return;
  }
  const clientEventId = newCreationId();
  if (!clientEventId) {
    debug('track', { result: 'unavailable' });
    return;
  }
  if (eventQueue.length >= MAX_QUEUED_EVENTS) eventQueue.shift();
  eventQueue.push({
    clientEventId, name, category, properties, occurredAt: new Date().toISOString(),
    clientConsentId: record!.clientConsentId, policyVersion: policy.policy.version,
  });
  if (record!.decisions.analytics === 'granted' && record!.receiptId && !record!.pending) recogniseVisitor(siteKey, origin, prefix);
  scheduleFlush();
}

/**
 * Whoever accepted analytics becomes a visitor with their first event (ADR-057): without that, nothing can tell two people
 * apart. Not without that yes, and not again after a withdrawal. Two tries for each page; the next page tries again.
 */
let recognising: Promise<void> | null = null;
let recogniseTries = 0;
function recogniseVisitor(siteKey: string, origin: string, prefix: string): void {
  const key = visitorStorageKey(SDK_MAJOR, origin, prefix);
  if (recognising || recogniseTries >= 2 || currentVisitorToken(key) || noVisitorPossible(key)) return;
  recogniseTries += 1;
  recognising = withConsentLock(consentStorageKey(SDK_MAJOR, origin, prefix), () => withVisitorLock(key, () => visitorTurn(siteKey, key, origin, prefix)))
    .then(() => { recognising = null; });
}

function propertiesFit(properties: Record<string, unknown>): boolean {
  try {
    return JSON.stringify(properties).length <= MAX_EVENT_PROPERTIES_JSON;
  } catch {
    return false;
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    // So that the first events already say whose they are. A page that closes does not wait (`flushNow`).
    if (recognising) void Promise.race([recognising, wait(VISITOR_WAIT_MS)]).then(() => flushEvents());
    else void flushEvents();
  }, EVENTS_FLUSH_DELAY_MS);
}

/** Bypasses the debounce timer for an immediate, best-effort send (tab hidden, page unloading). */
function flushNow(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  void flushEvents();
}

/** Set by a refusal for the website's request limit: nothing is sent before this. */
let eventsHeldUntil = 0;
/** Set when the website's events for the day are used up: this page sends no more. */
let eventsDayFull = false;

async function flushEvents(): Promise<void> {
  if (eventsDayFull) eventQueue = [];
  if (flushInFlight || eventQueue.length === 0) return;
  if (Date.now() < eventsHeldUntil) return void scheduleFlush();
  const siteKey = activeSiteKey;
  const prefix = activePrefix;
  const origin = pageOrigin();
  if (!siteKey || !prefix || !origin) return;
  const first = eventQueue[0]!;
  const batch: QueuedEvent[] = [];
  // A batch is one (clientConsentId, policyVersion) pair, matching the wire format. Events enqueued
  // under a different pair (consent changed mid-queue) wait for their own, later flush.
  while (
    eventQueue.length > 0 && batch.length < EVENTS_BATCH_MAX
    && eventQueue[0]!.clientConsentId === first.clientConsentId && eventQueue[0]!.policyVersion === first.policyVersion
  ) {
    batch.push(eventQueue.shift()!);
  }
  flushInFlight = true;
  try {
    const visitorToken = currentVisitorToken(visitorStorageKey(SDK_MAJOR, origin, prefix));
    const outcome = await sendEvents(siteKey, first.clientConsentId, first.policyVersion, visitorToken, batch);
    if (outcome.type === 'ok') {
      debug('track', { result: 'sent', count: batch.length });
      return;
    }
    if (outcome.type === 'http' && outcome.code === 'stale_policy') {
      eventsPolicyPromise = null;
      debug('track', { result: 'stale_policy' });
      return;
    }
    if (outcome.type === 'http' && outcome.code === 'quota_exceeded') {
      eventsDayFull = true;
      eventQueue = [];
      debug('track', { result: 'quota_exceeded' });
      return;
    }
    if (outcome.type === 'http' && outcome.status === 429) eventsHeldUntil = Date.now() + (outcome.retryAfter ?? 0);
    const retryable = outcome.type === 'network' || outcome.type === 'timeout'
      || (outcome.type === 'http' && (outcome.status === 429 || outcome.status === 503));
    debug('track', { result: outcome.type === 'http' ? `http_${outcome.status}` : outcome.type });
    if (retryable) eventQueue = batch.concat(eventQueue).slice(0, MAX_QUEUED_EVENTS);
  } finally {
    flushInFlight = false;
    if (eventQueue.length > 0) scheduleFlush();
  }
}

type EventsCall =
  | { type: 'ok'; outcomes: EventOutcome[] }
  | { type: 'malformed' }
  | { type: 'timeout' }
  | { type: 'network' }
  | { type: 'http'; status: number; code: string | null; retryAfter: number | null };

async function sendEvents(
  siteKey: string, clientConsentId: string, policyVersion: number, visitorToken: string, batch: QueuedEvent[],
): Promise<EventsCall> {
  let last: EventsCall = { type: 'network' };
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const outcome = await postEvents(siteKey, clientConsentId, policyVersion, visitorToken, batch);
    last = outcome;
    const retry = outcome.type === 'timeout' || outcome.type === 'network'
      || (outcome.type === 'http' && outcome.status === 429 && outcome.code !== 'quota_exceeded' && !stillClosed(outcome.retryAfter));
    if (!retry || attempt === MAX_ATTEMPTS) return outcome;
    const delay = outcome.type === 'http' && outcome.retryAfter != null ? outcome.retryAfter : 200 * attempt;
    await wait(delay);
  }
  return last;
}

async function postEvents(
  siteKey: string, clientConsentId: string, policyVersion: number, visitorToken: string, batch: QueuedEvent[],
): Promise<EventsCall> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { type: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const body: Record<string, unknown> = {
      clientConsentId,
      policyVersion,
      events: batch.map((event) => ({
        clientEventId: event.clientEventId, name: event.name, category: event.category,
        properties: event.properties, occurredAt: event.occurredAt,
      })),
    };
    if (visitorToken) body.visitorToken = visitorToken;
    const response = await host.fetch(`${API_ORIGIN}${EVENTS_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Site-Key': siteKey },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      keepalive: true,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const parsed = await readJson(response);
    if (response.status === 200) {
      const outcomes = parseEventsResult(parsed);
      return outcomes ? { type: 'ok', outcomes } : { type: 'malformed' };
    }
    return { type: 'http', status: response.status, code: errorCode(parsed), retryAfter: retryAfterMs(response) };
  } catch (err) {
    return isAbort(err) ? { type: 'timeout' } : { type: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/** Flushes immediately when the tab is hidden or the page is unloading; `keepalive` keeps the request
 * alive past that point in evergreen browsers, without the complexity (and no-response-parsing limit)
 * of a separate sendBeacon path. */
// ---------------------------------------------------------------------------------------------------------------
// Web Push (Phase 7b): Messign('pushSubscribe'|'pushUnsubscribe'|'pushStatus', { onResult? }).
// Reuses the same cached policy fetch and consent/visitor storage reads track/page already use — a
// subscription is exactly as consent-gated as an event, just against 'website_marketing' specifically.
// No automatic subscribe anywhere in this file: the host page calls Messign('pushSubscribe', ...) from its
// own explicit user action (a button), which is what keeps the permission prompt from ever firing on load.
// ---------------------------------------------------------------------------------------------------------------

type PushSubscribeOutcome =
  | 'subscribed' | 'unsupported' | 'needs_home_screen_install'
  | 'permission_denied' | 'consent_required' | 'visitor_required' | 'test_mode' | 'error';
/** Two ends that a page hears as `permission_denied` and `error`, told apart for the shop's figures. */
type PushAttempt = PushSubscribeOutcome | 'unanswered' | 'worker_file';
type PushUnsubscribeOutcome = 'unsubscribed' | 'not_subscribed' | 'unsupported' | 'error';
interface PushStatusResult {
  supported: 'supported' | 'needs_home_screen_install' | 'unsupported';
  permission: 'default' | 'granted' | 'denied';
  subscribed: boolean;
  eligible: boolean;
}

interface NotificationLike {
  permission: 'default' | 'granted' | 'denied';
  requestPermission(): Promise<'default' | 'granted' | 'denied'>;
}
interface PushHost {
  navigator?: { serviceWorker?: ServiceWorkerContainerLike };
  Notification?: NotificationLike;
}
function pushHost(): PushHost {
  return globalThis as unknown as PushHost;
}

/** `{ onResult?: (result) => void }`, the one shape every push command accepts. A live function reference
 * survives the command queue fine — it is an in-memory array, never serialized. */
function parsePushPayload<T>(payload: unknown): { onResult?: (result: T) => void } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const record = payload as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length > 1 || (keys.length === 1 && keys[0] !== 'onResult')) return {};
  const onResult = typeof record.onResult === 'function' ? (record.onResult as (result: T) => void) : undefined;
  return { onResult };
}

function reportPush<T>(onResult: ((result: T) => void) | undefined, result: T): void {
  if (!onResult) return;
  try {
    onResult(result);
  } catch {
    /* The host page's own callback failed; that is their bug, not this SDK's to propagate. */
  }
}

function onPushSubscribe(payload: unknown): void {
  const { onResult } = parsePushPayload<PushSubscribeOutcome>(payload);
  if (!started || !activeSiteKey || !activePrefix) {
    debug('ignored pushSubscribe');
    reportPush(onResult, 'error');
    return;
  }
  void pushSubscribeTurn(activeSiteKey, activePrefix, onResult);
}

async function pushSubscribeTurn(siteKey: string, prefix: string, onResult: ((result: PushSubscribeOutcome) => void) | undefined): Promise<void> {
  const result = await pushSubscribeAndReport(siteKey, prefix);
  debug('pushSubscribe', { result });
  reportPush(onResult, result === 'unanswered' ? 'permission_denied' : result === 'worker_file' ? 'error' : result);
}

/** How an attempt is counted (server: pushOptIn.ts). The others never reach the browser's question. */
const OPT_IN_STEP: Partial<Record<PushAttempt, string>> = {
  subscribed: 'subscribed', permission_denied: 'refused', unanswered: 'unanswered', needs_home_screen_install: 'home_screen',
  worker_file: 'no_file', error: 'failed', visitor_required: 'failed',
};

/** Never rejects. `campaignId`: the pop-up whose button was pressed; without one it was the page's own button. */
async function pushSubscribeAndReport(siteKey: string, prefix: string, campaignId?: string, onAllowed?: () => void): Promise<PushAttempt> {
  const result = await runPushSubscribe(siteKey, prefix, onAllowed).catch((): PushAttempt => 'error');
  const step = OPT_IN_STEP[result];
  if (step) void enqueueEvent('push_opt_in', 'analytics', { step, ...(campaignId ? { campaignId } : {}) });
  return result;
}

/** The browser's current choice, when it allows both the visitor id and marketing under the published policy. */
async function marketingConsent(siteKey: string, origin: string, prefix: string): Promise<{ clientConsentId: string; policyVersion: number } | null> {
  const policy = await loadEventsPolicy(siteKey);
  if (policy.kind !== 'published') return null;
  const slot = readConsentSlot(consentStorageKey(SDK_MAJOR, origin, prefix));
  if (slot.kind !== 'record') return null;
  const record = alignConsent(slot.record, policy.policy.version);
  if (!marketingGranted({ kind: 'record', record })) return null;
  return { clientConsentId: record.clientConsentId, policyVersion: policy.policy.version };
}

/** The stored choice as it is, which can be about an older policy: `marketingConsent` has the last word. */
const marketingGranted = (slot: ConsentSlot): boolean =>
  slot.kind === 'record' && slot.record.decisions.essential === 'granted' && slot.record.decisions.website_marketing === 'granted';

/** What `visitorTurn` would not change: no visitor here, whatever the server says. */
function noVisitorPossible(key: string): boolean {
  const read = readCurrent(key);
  if (read.kind !== 'record') return read.kind !== 'empty';
  const { record } = read;
  return record.state === 'withdrawn' || record.state === 'blocked' || (record.state === 'disabled' && record.until > Date.now());
}

/** `onAllowed`: the browser allows notifications, and what follows can take many seconds (its push service answers when it wants). */
async function runPushSubscribe(siteKey: string, prefix: string, onAllowed?: () => void): Promise<PushAttempt> {
  const support = detectPushSupport();
  if (support !== 'supported') return support;
  // The server refuses this browser too. Stopping here keeps the one permission prompt for when the site is live.
  if (memory.current?.audience === 'none') return 'test_mode';

  const origin = pageOrigin();
  if (!origin) return 'error';

  const host = pushHost();
  const notification = host.Notification;
  const serviceWorker = host.navigator?.serviceWorker;
  if (!notification || !serviceWorker) return 'unsupported';

  // Up to the question nothing may wait, least of all for the server: Safari on an iPhone shows its question only while
  // the press counts, and answers "denied" by itself afterwards. So first only what this browser holds is looked at.
  if (!marketingGranted(readConsentSlot(consentStorageKey(SDK_MAJOR, origin, prefix)))) return 'consent_required';
  const visitorKey = visitorStorageKey(SDK_MAJOR, origin, prefix);
  if (noVisitorPossible(visitorKey)) return 'visitor_required';
  const asked = notification.permission === 'default';
  if (asked) {
    try {
      await notification.requestPermission();
    } catch {
      return 'error';
    }
  }
  // Not the answer itself: that is also "denied" when no question was shown.
  if (notification.permission !== 'granted') return notification.permission === 'denied' ? 'permission_denied' : 'unanswered';

  onAllowed?.();

  // The visitor is waiting now, so what does not need an earlier answer goes at the same time: the site's public key beside
  // the policy, and the browser's worker beside the visitor. Neither of the two rejects. Who was not asked just now may be
  // subscribed already, and then the key is not needed.
  const early = asked ? fetchPushConfig(siteKey) : null;
  const consent = await marketingConsent(siteKey, origin, prefix);
  if (!consent) return 'consent_required';
  const place = pushPlaceForNew(serviceWorker).catch(() => null);

  // A subscription belongs to a visitor. The visitor has allowed that storage and said yes, so create one if the page never did.
  if (!currentVisitorToken(visitorKey)) {
    await withConsentLock(consentStorageKey(SDK_MAJOR, origin, prefix), () => withVisitorLock(visitorKey, () => visitorTurn(siteKey, visitorKey, origin, prefix)));
  }
  const visitorToken = currentVisitorToken(visitorKey);
  if (!visitorToken) return 'visitor_required';

  const registration = await place;
  if (!registration) return 'worker_file';

  let subscription: PushSubscriptionLike | null;
  let timeZone: string | undefined;
  try {
    subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const fresh = await subscribeBrowser(registration, early ?? fetchPushConfig(siteKey));
      if (!fresh) return 'error';
      ({ subscription, timeZone } = fresh);
    }
  } catch {
    return 'error';
  }

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return 'error';

  const outcome = await postPushSubscribe(siteKey, {
    clientConsentId: consent.clientConsentId,
    policyVersion: consent.policyVersion,
    visitorToken,
    subscription: { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } },
    ...(timeZone ? { timeZone } : {}),
  });
  if (outcome.type !== 'ok') return 'error';
  if (outcome.body.renewToken) await keepPushRecord(siteKey, outcome.body.renewToken, json.endpoint);
  return 'subscribed';
}

/** Who subscribed before PX-14 keeps the place they have, as long as it is still ours. */
async function pushPlaceForNew(serviceWorker: ServiceWorkerContainerLike): Promise<ServiceWorkerRegistrationLike> {
  const { ours } = await findPushPlaces(serviceWorker);
  return ours?.active && await ours.pushManager.getSubscription() ? ours : registerPushWorker(serviceWorker);
}

/** A new subscription from the browser. It shows no question once permission is granted. */
async function subscribeBrowser(registration: ServiceWorkerRegistrationLike, answer: Promise<PushConfigFetch>): Promise<{ subscription: PushSubscriptionLike; timeZone?: string } | null> {
  const config = await answer;
  if (config.type !== 'ok') return null;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(config.body.publicKey),
  });
  return { subscription, ...(config.body.timeZone ? { timeZone: browserTimeZone() } : {}) };
}

/** An empty token: there is nothing to renew, and the server is not asked again before a week has passed. */
const keepPushRecord = (siteKey: string, token: string, endpoint: string): Promise<void> => writePushRecord({
  v: 1, renewUrl: `${API_ORIGIN}${PUSH_RENEW_PATH}`, siteKey, token, endpoint, checkedAt: Date.now(),
});

/** Ends with the check below. Unsubscribing and withdrawing wait for it, or it could write the record back after them. */
let pushKept: Promise<void> = Promise.resolve();
const PUSH_CHECK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Once per page, for a browser that has allowed notifications (PX-08, ADR-048). A browser can replace or drop its
 * subscription, and a push service can end one, without the visitor doing anything. Then this puts a new one in its place on
 * the server. It never shows a question and never brings back someone who unsubscribed: that takes the record away.
 * Most pages stop at the first lines, without a request.
 */
async function keepPushSubscription(siteKey: string, prefix: string): Promise<string | null> {
  const host = pushHost();
  if (host.Notification?.permission !== 'granted' || detectPushSupport() !== 'supported' || memory.current?.audience === 'none') return null;
  const origin = pageOrigin();
  const worker = host.navigator?.serviceWorker;
  if (!origin || !worker) return null;
  const held = await readPushRecord();
  let record = held?.siteKey === siteKey ? held : null;
  if (record?.retryAt && Date.now() < record.retryAt) return null;
  const { ours, shops } = await findPushPlaces(worker);
  // The shop's own worker took the place we had at "/", and shows nothing of ours: move to a place of our own.
  const lost = !ours && record?.token ? await shops?.pushManager.getSubscription() ?? null : null;
  const moving = !!lost && lost.endpoint === record?.endpoint;
  if (!ours && !moving) return null;
  if (moving && !(await marketingConsent(siteKey, origin, prefix))) return null;
  const registration = ours ?? await registerPushWorker(worker);
  if (moving) await lost.unsubscribe();
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription && !record?.token) return null;
  const known = !!record && subscription?.endpoint === record.endpoint;
  if (known && Date.now() - record!.checkedAt < PUSH_CHECK_MS) return null;
  const consent = await marketingConsent(siteKey, origin, prefix);
  if (!consent) return null;

  // The address the server knows, or a browser that subscribed before there was a record: does the server still have it?
  if (subscription && (known || !record?.token)) {
    const visitorToken = currentVisitorToken(visitorStorageKey(SDK_MAJOR, origin, prefix));
    if (!visitorToken) return null;
    const { endpoint } = subscription;
    const status = await postPushStatus(siteKey, { visitorToken, endpoint, clientConsentId: consent.clientConsentId });
    if (status.type !== 'ok') {
      if (record) await writePushRecord({ ...record, retryAt: Date.now() + RETRY_MS });
      return 'later';
    }
    const { subscribed, renewToken = '' } = status.body;
    await keepPushRecord(siteKey, renewToken, endpoint);
    if (subscribed || !renewToken) return subscribed ? 'checked' : 'ended';
    // The push service has ended this address. Only a new one helps.
    record = await readPushRecord();
    await subscription.unsubscribe();
    subscription = null;
  }
  if (!record?.token) return null;
  try {
    subscription ??= (await subscribeBrowser(registration, fetchPushConfig(siteKey)))?.subscription ?? null;
  } catch { /* the browser wants a click for it, or its push service is away */ }
  return renewPush(record, subscription?.toJSON() ?? {});
}

/** "Europe/Istanbul": so that no notification arrives at night. */
function browserTimeZone(): string | undefined {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

function onPushUnsubscribe(payload: unknown): void {
  const { onResult } = parsePushPayload<PushUnsubscribeOutcome>(payload);
  if (!started || !activeSiteKey || !activePrefix) {
    debug('ignored pushUnsubscribe');
    reportPush(onResult, 'error');
    return;
  }
  void pushUnsubscribeTurn(activeSiteKey, activePrefix, onResult);
}

async function pushUnsubscribeTurn(siteKey: string, prefix: string, onResult: ((result: PushUnsubscribeOutcome) => void) | undefined): Promise<void> {
  let result: PushUnsubscribeOutcome;
  try {
    result = await runPushUnsubscribe(siteKey, prefix);
  } catch {
    result = 'error';
  }
  debug('pushUnsubscribe', { result });
  reportPush(onResult, result);
}

async function runPushUnsubscribe(siteKey: string, prefix: string): Promise<PushUnsubscribeOutcome> {
  const serviceWorker = pushHost().navigator?.serviceWorker;
  if (!serviceWorker) return 'unsupported';

  await pushKept; // it may be moving the subscription just now
  let registration: ServiceWorkerRegistrationLike | null;
  try {
    registration = (await findPushPlaces(serviceWorker)).ours;
  } catch {
    return 'error';
  }
  if (!registration) return 'not_subscribed';

  let subscription: PushSubscriptionLike | null;
  try {
    subscription = await registration.pushManager.getSubscription();
  } catch {
    return 'error';
  }
  if (!subscription) return 'not_subscribed';

  const endpoint = subscription.endpoint;
  await clearPushRecord(); // before the browser's own part, or the next page would subscribe it again
  try {
    await subscription.unsubscribe();
  } catch {
    /* Still tell the server even if the browser-side call failed — best effort either way. */
  }

  const origin = pageOrigin();
  const visitorToken = origin ? currentVisitorToken(visitorStorageKey(SDK_MAJOR, origin, prefix)) : '';
  if (visitorToken) await postPushUnsubscribe(siteKey, { visitorToken, endpoint });
  return 'unsubscribed';
}

function onPushStatus(payload: unknown): void {
  const { onResult } = parsePushPayload<PushStatusResult>(payload);
  if (!started || !activeSiteKey || !activePrefix) {
    debug('ignored pushStatus');
    reportPush(onResult, { supported: 'unsupported', permission: 'default', subscribed: false, eligible: false });
    return;
  }
  void pushStatusTurn(activeSiteKey, activePrefix, onResult);
}

async function pushStatusTurn(siteKey: string, prefix: string, onResult: ((result: PushStatusResult) => void) | undefined): Promise<void> {
  let result: PushStatusResult;
  try {
    result = await runPushStatus(siteKey, prefix);
  } catch {
    result = { supported: 'unsupported', permission: 'default', subscribed: false, eligible: false };
  }
  reportPush(onResult, result);
}

async function runPushStatus(siteKey: string, prefix: string): Promise<PushStatusResult> {
  const support = detectPushSupport();
  const host = pushHost();
  const permission = host.Notification?.permission ?? 'default';
  if (support !== 'supported' || permission !== 'granted') {
    return { supported: support, permission, subscribed: false, eligible: false };
  }

  const origin = pageOrigin();
  const serviceWorker = host.navigator?.serviceWorker;
  let subscription: PushSubscriptionLike | null = null;
  if (origin && serviceWorker) {
    try {
      subscription = await (await findPushPlaces(serviceWorker)).ours?.pushManager.getSubscription() ?? null;
    } catch {
      subscription = null;
    }
  }
  const locallySubscribed = !!subscription;
  if (!subscription || !origin) return { supported: support, permission, subscribed: locallySubscribed, eligible: false };

  const policy = await loadEventsPolicy(siteKey);
  if (policy.kind !== 'published') return { supported: support, permission, subscribed: locallySubscribed, eligible: false };
  const consentKey = consentStorageKey(SDK_MAJOR, origin, prefix);
  const slot = readConsentSlot(consentKey);
  const record = slot.kind === 'record' ? alignConsent(slot.record, policy.policy.version) : null;
  if (!record) return { supported: support, permission, subscribed: locallySubscribed, eligible: false };

  const visitorToken = currentVisitorToken(visitorStorageKey(SDK_MAJOR, origin, prefix));
  if (!visitorToken) return { supported: support, permission, subscribed: locallySubscribed, eligible: false };

  const outcome = await postPushStatus(siteKey, { visitorToken, endpoint: subscription.endpoint, clientConsentId: record.clientConsentId });
  if (outcome.type !== 'ok') return { supported: support, permission, subscribed: locallySubscribed, eligible: false };
  return { supported: support, permission, subscribed: outcome.body.subscribed, eligible: outcome.body.eligible };
}

type PushConfigFetch =
  | { type: 'ok'; body: PushConfigBody } | { type: 'malformed' } | { type: 'timeout' } | { type: 'network' } | { type: 'http'; status: number; code: string | null };

async function fetchPushConfig(siteKey: string): Promise<PushConfigFetch> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { type: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${PUSH_CONFIG_PATH}`, {
      method: 'GET', headers: siteHeaders(siteKey), credentials: 'omit', mode: 'cors', cache: 'no-store', signal: controller.signal,
    });
    const parsed = await readJson(response);
    if (response.status !== 200) return { type: 'http', status: response.status, code: errorCode(parsed) };
    const body = parsePushConfigBody(parsed);
    return body ? { type: 'ok', body } : { type: 'malformed' };
  } catch (err) {
    return isAbort(err) ? { type: 'timeout' } : { type: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

type PushSubscribeFetch =
  | { type: 'ok'; body: PushSubscribeBody } | { type: 'malformed' } | { type: 'timeout' } | { type: 'network' } | { type: 'http'; status: number; code: string | null };

async function postPushSubscribe(siteKey: string, body: {
  clientConsentId: string; policyVersion: number; visitorToken: string;
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } }; timeZone?: string;
}): Promise<PushSubscribeFetch> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { type: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${PUSH_SUBSCRIBE_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...siteHeaders(siteKey) },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify(body),
      signal: controller.signal,
      // Arrives also when the visitor leaves now. Otherwise only the browser would know of this subscription.
      keepalive: true,
    });
    const parsed = await readJson(response);
    if (response.status !== 200) return { type: 'http', status: response.status, code: errorCode(parsed) };
    const parsedBody = parsePushSubscribeBody(parsed);
    return parsedBody ? { type: 'ok', body: parsedBody } : { type: 'malformed' };
  } catch (err) {
    return isAbort(err) ? { type: 'timeout' } : { type: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/** Fire-and-forget: the browser-side unsubscribe already happened by the time this is called, and a future
 * send attempt against a gone subscription gets cleaned up server-side regardless (7c). */
async function postPushUnsubscribe(siteKey: string, body: { visitorToken: string; endpoint: string }): Promise<void> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    await host.fetch(`${API_ORIGIN}${PUSH_UNSUBSCRIBE_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Site-Key': siteKey },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    /* best effort */
  } finally {
    clearTimeout(timer);
  }
}

type PushStatusFetch =
  | { type: 'ok'; body: PushStatusBody } | { type: 'malformed' } | { type: 'timeout' } | { type: 'network' } | { type: 'http'; status: number; code: string | null };

async function postPushStatus(siteKey: string, body: { visitorToken: string; endpoint: string; clientConsentId: string }): Promise<PushStatusFetch> {
  const host = globalThis as Host;
  if (typeof host.fetch !== 'function') return { type: 'network' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await host.fetch(`${API_ORIGIN}${PUSH_STATUS_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Site-Key': siteKey },
      credentials: 'omit',
      mode: 'cors',
      cache: 'no-store',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const parsed = await readJson(response);
    if (response.status !== 200) return { type: 'http', status: response.status, code: errorCode(parsed) };
    const parsedBody = parsePushStatusBody(parsed);
    return parsedBody ? { type: 'ok', body: parsedBody } : { type: 'malformed' };
  } catch (err) {
    return isAbort(err) ? { type: 'timeout' } : { type: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function watchUnload(): void {
  try {
    const target = globalThis as Host & { addEventListener?: (type: string, listener: () => void) => void };
    if (typeof target.addEventListener === 'function') {
      target.addEventListener('pagehide', flushNow);
    }
    const doc = (globalThis as Host).document;
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('visibilitychange', () => {
        if (doc.visibilityState === 'hidden') flushNow();
      });
    }
  } catch {
    /* Best effort: the next scheduled flush still runs if the page stays open. */
  }
}

boot();
