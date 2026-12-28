import { CREATION_ID_RE, VISITOR_TOKEN_RE } from './ids.js';

export interface ResolveBody {
  installationId: string;
  environment: 'development' | 'staging' | 'production';
  mode: 'test' | 'live';
  audience: 'test' | 'live' | 'none';
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Accepts a resolve JSON value only when the four published fields are present
 * and well typed. Extra properties, including any organization id, are dropped.
 * A cached or caller-supplied audience cannot arrive through this function
 * unless it was part of a body that already matched the schema.
 */
export function parseResolveBody(value: unknown): ResolveBody | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.installationId !== 'string' || !UUID_RE.test(body.installationId)) return null;
  if (body.environment !== 'development' && body.environment !== 'staging' && body.environment !== 'production') return null;
  if (body.mode !== 'test' && body.mode !== 'live') return null;
  if (body.audience !== 'test' && body.audience !== 'live' && body.audience !== 'none') return null;
  return {
    installationId: body.installationId,
    environment: body.environment,
    mode: body.mode,
    audience: body.audience,
  };
}

export interface VisitorIssued {
  visitorToken: string;
  expiresAt: string;
  creationId: string;
}

export interface VisitorActive {
  status: 'active';
  expiresAt: string;
}

function expiresAt(value: unknown): string | null {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  return value;
}

/**
 * A create or recovery body. The token is the server's `mvi_` credential.
 * A body without that token is not this result.
 */
export function parseVisitorIssued(value: unknown): VisitorIssued | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.visitorToken !== 'string' || !VISITOR_TOKEN_RE.test(body.visitorToken)) return null;
  if (typeof body.creationId !== 'string' || !CREATION_ID_RE.test(body.creationId)) return null;
  const expires = expiresAt(body.expiresAt);
  if (!expires) return null;
  return { visitorToken: body.visitorToken, expiresAt: expires, creationId: body.creationId };
}

export interface ConsentPolicyBody {
  version: number;
  categories: string[];
  textHash: string;
  policyText: string;
}

export interface ConsentReceiptBody {
  receiptId: string;
  recordedAt: string;
}

const CATEGORIES = ['essential', 'analytics', 'personalization', 'website_marketing'] as const;

/**
 * A published policy. The text is kept for a later banner and is not logged.
 * Extra fields, including an organization id, are dropped.
 */
export function parseConsentPolicy(value: unknown): ConsentPolicyBody | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.version !== 'number' || !Number.isInteger(body.version) || body.version < 1) return null;
  if (!Array.isArray(body.categories) || body.categories.length < 1 || body.categories.length > CATEGORIES.length) return null;
  const categories: string[] = [];
  for (const category of body.categories) {
    if (typeof category !== 'string' || !(CATEGORIES as readonly string[]).includes(category) || categories.includes(category)) return null;
    categories.push(category);
  }
  if (typeof body.textHash !== 'string' || !/^[0-9a-f]{64}$/.test(body.textHash)) return null;
  if (typeof body.policyText !== 'string' || body.policyText.trim() === '' || body.policyText.length > 20000) return null;
  return { version: body.version, categories, textHash: body.textHash, policyText: body.policyText };
}

/** A consent submission result. It carries no visitor token. */
export function parseConsentReceipt(value: unknown): ConsentReceiptBody | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.receiptId !== 'string' || !UUID_RE.test(body.receiptId)) return null;
  if (typeof body.recordedAt !== 'string' || !Number.isFinite(Date.parse(body.recordedAt))) return null;
  return { receiptId: body.receiptId.toLowerCase(), recordedAt: body.recordedAt };
}

/**
 * `Messign('consent', payload)` argument.
 * `get` has no other fields. `set` requires `choices`. `withdraw` takes no choices.
 * `policyVersion`, when present, must be a positive integer. Unknown fields are rejected.
 */
export type ConsentCommand =
  | { action: 'get' }
  | { action: 'set'; choices: Array<{ category: string; decision: 'granted' | 'denied' }>; policyVersion: number | null }
  | { action: 'withdraw'; policyVersion: number | null };

export function parseConsentCommand(value: unknown): ConsentCommand | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  const version = record.policyVersion;
  const policyVersion = version === undefined ? null : typeof version === 'number' && Number.isInteger(version) && version >= 1 ? version : undefined;
  if (policyVersion === undefined) return null;
  if (record.action === 'get') {
    if (keys.length !== 1 || keys[0] !== 'action') return null;
    return { action: 'get' };
  }
  if (record.action === 'withdraw') {
    if (keys.some((key) => key !== 'action' && key !== 'policyVersion')) return null;
    return { action: 'withdraw', policyVersion };
  }
  if (record.action !== 'set') return null;
  if (keys.some((key) => key !== 'action' && key !== 'choices' && key !== 'policyVersion')) return null;
  if (!Array.isArray(record.choices) || record.choices.length < 1 || record.choices.length > CATEGORIES.length) return null;
  const choices: Array<{ category: string; decision: 'granted' | 'denied' }> = [];
  const seen = new Set<string>();
  for (const item of record.choices) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const choice = item as Record<string, unknown>;
    if (Object.keys(choice).length !== 2 || typeof choice.category !== 'string' || typeof choice.decision !== 'string') return null;
    if (!(CATEGORIES as readonly string[]).includes(choice.category) || seen.has(choice.category)) return null;
    if (choice.decision !== 'granted' && choice.decision !== 'denied') return null;
    seen.add(choice.category);
    choices.push({ category: choice.category, decision: choice.decision });
  }
  return { action: 'set', choices, policyVersion };
}

const NON_ESSENTIAL_CATEGORIES = ['analytics', 'personalization', 'website_marketing'] as const;
const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;
const MAX_PROPERTIES_JSON = 4000;

/**
 * `Messign('track', payload)` argument. `category` is optional: when absent the runtime fills in a
 * default from the event name (the SDK's own taxonomy convenience — see runtime.ts's classifyEvent).
 * Server-side, server/src/engage/website/events.ts enforces whatever category is actually submitted;
 * this parser only has to agree with the server on shape (name pattern, properties size), the same way
 * CONSENT_CATEGORIES already has to agree on category ids — both are checked by
 * server/src/__tests__/engage/engageWebsiteCategoriesSync.test.ts.
 */
export interface TrackCommand {
  name: string;
  properties: Record<string, unknown>;
  category: (typeof NON_ESSENTIAL_CATEGORIES)[number] | null;
}

export function parseTrackCommand(value: unknown): TrackCommand | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (!keys.includes('name') || keys.some((key) => key !== 'name' && key !== 'properties' && key !== 'category')) return null;
  if (typeof record.name !== 'string' || !EVENT_NAME_RE.test(record.name)) return null;
  const properties = record.properties === undefined ? {} : record.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return null;
  if (JSON.stringify(properties).length > MAX_PROPERTIES_JSON) return null;
  let category: TrackCommand['category'] = null;
  if (record.category !== undefined) {
    if (typeof record.category !== 'string' || !(NON_ESSENTIAL_CATEGORIES as readonly string[]).includes(record.category)) return null;
    category = record.category as TrackCommand['category'];
  }
  return { name: record.name, properties: properties as Record<string, unknown>, category };
}

export interface EventOutcome {
  clientEventId: string;
  accepted: boolean;
  code: string | null;
}

/** POST /events response. An unknown shape yields null, the same as every other wire parser here. */
export function parseEventsResult(value: unknown): EventOutcome[] | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (!Array.isArray(body.results)) return null;
  const out: EventOutcome[] = [];
  for (const item of body.results) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (typeof row.clientEventId !== 'string') return null;
    if (typeof row.accepted !== 'boolean') return null;
    if (row.code !== undefined && typeof row.code !== 'string') return null;
    out.push({ clientEventId: row.clientEventId, accepted: row.accepted, code: typeof row.code === 'string' ? row.code : null });
  }
  return out;
}

/** A validate body. It carries no visitor token. */
export function parseVisitorActive(value: unknown): VisitorActive | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (body.status !== 'active') return null;
  const expires = expiresAt(body.expiresAt);
  if (!expires) return null;
  if (typeof body.visitorToken === 'string') return null;
  return { status: 'active', expiresAt: expires };
}

/** `GET /push/config` response (Phase 7b). The key is public — not a secret — and is reused as-is across
 * calls for one installation. */
export interface PushConfigBody {
  publicKey: string;
  /** This server takes the browser's time zone on subscribe. An older one refuses a request that has it. */
  timeZone: boolean;
}

export function parsePushConfigBody(value: unknown): PushConfigBody | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.publicKey !== 'string' || body.publicKey.length < 1 || body.publicKey.length > 200) return null;
  return { publicKey: body.publicKey, timeZone: body.timeZone === true };
}

/** `POST /push/subscribe` response. */
export interface PushSubscribeBody {
  subscriptionId: string;
  /** For pushRecord.ts. Absent from a server before PX-08. */
  renewToken?: string;
}

/** Opaque here; the server checks it. */
function renewTokenOf(body: Record<string, unknown>): { renewToken?: string } {
  return typeof body.renewToken === 'string' && body.renewToken.length > 0 && body.renewToken.length <= 300 ? { renewToken: body.renewToken } : {};
}

export function parsePushSubscribeBody(value: unknown): PushSubscribeBody | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.subscriptionId !== 'string' || body.subscriptionId.length < 1) return null;
  if (body.status !== 'active') return null;
  return { subscriptionId: body.subscriptionId, ...renewTokenOf(body) };
}

/** `POST /push/status` response. */
export interface PushStatusBody {
  eligible: boolean;
  subscribed: boolean;
  /** For pushRecord.ts. With `subscribed: false`: the push service has ended this address, and a new one can take its place. */
  renewToken?: string;
}

export function parsePushStatusBody(value: unknown): PushStatusBody | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.eligible !== 'boolean' || typeof body.subscribed !== 'boolean') return null;
  return { eligible: body.eligible, subscribed: body.subscribed, ...renewTokenOf(body) };
}

/**
 * `POST /popup-campaigns` response (Phase 8C, extended Phase 8J for A/B testing). Shallow only — this
 * checks the wire envelope, not whether `designDocument` is a safe component tree; that's
 * `popupSchema.ts`'s job, called separately so a malformed document in one variant never discards the
 * whole response.
 */
export interface PopupVariantWire {
  variantId: string;
  /** A RELATIVE share among this campaign's variants in this response (see migration 166's comment on the
   * server): `pickVariant` normalizes by the sum of all variants present here, never assumes they sum to
   * 100. The server only ever sends `running` variants with an actual current published version, so every
   * variant in this array is always eligible to be picked. */
  trafficWeight: number;
  versionId: string;
  format: string;
  designDocument: unknown;
}
export interface PopupCampaignWire {
  campaignId: string;
  trigger: { type: string; [key: string]: unknown } | null;
  /** Phase 8G. Kept whole (not narrowed to any particular known key) for the same reason `trigger` is:
   * `popup.ts`'s frequency-cap enforcement reads whichever of `maxImpressionsPerSession`,
   * `maxImpressionsPerDay`, `maxImpressionsPerVisitor`, `cooldownMinutes`, `suppressAfterConversion` and
   * `suppressAfterDismiss` the admin configured, and an unrecognized key is simply never read — never a
   * reason to drop the rest of the object, the exact bug this file already shipped once for `trigger`. */
  frequencyCaps: Record<string, unknown>;
  /** Phase 8G arbitration. Rows already arrive highest-priority-first from the server; kept here too so
   * the client-side arbitration logic (mount only the first campaign it is actually able to mount) never
   * has to assume the array stays in that order through any later client-side filtering or re-sorting. */
  priority: number;
  /** Phase 8J: one or more concurrently-live variants of this campaign's A/B experiment. Always at least
   * one element — a campaign with no eligible variant simply isn't in this array at all (the server's own
   * `loadEligibleCampaigns` drops it). Which variant a given visitor sees is a client-side decision, made
   * by `pickVariant` from this array, never by the server. */
  variants: PopupVariantWire[];
}
export interface PopupCampaignsBody {
  campaigns: PopupCampaignWire[];
  /** How long nobody is offered notifications again after closing such an offer (PX-08). */
  pushAskAgainDays: number;
}

const ASK_AGAIN_DAYS = 14;

function parsePopupVariantWire(item: unknown): PopupVariantWire | null {
  if (!item || typeof item !== 'object') return null;
  const v = item as Record<string, unknown>;
  if (typeof v.variantId !== 'string' || typeof v.versionId !== 'string' || typeof v.format !== 'string') return null;
  if (typeof v.trafficWeight !== 'number' || !Number.isFinite(v.trafficWeight) || v.trafficWeight < 0) return null;
  return { variantId: v.variantId, trafficWeight: v.trafficWeight, versionId: v.versionId, format: v.format, designDocument: v.designDocument };
}

export function parsePopupCampaignsBody(value: unknown): PopupCampaignsBody | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (!Array.isArray(body.campaigns) || body.campaigns.length > 50) return null;
  const campaigns: PopupCampaignWire[] = [];
  for (const item of body.campaigns) {
    if (!item || typeof item !== 'object') return null;
    const c = item as Record<string, unknown>;
    if (typeof c.campaignId !== 'string') return null;
    if (!Array.isArray(c.variants) || c.variants.length === 0 || c.variants.length > 20) return null;
    const variants: PopupVariantWire[] = [];
    for (const rawVariant of c.variants) {
      const variant = parsePopupVariantWire(rawVariant);
      if (!variant) return null;
      variants.push(variant);
    }
    // Kept whole, not narrowed to `{ type }`: Phase 8F's trigger types each carry their own extra params
    // (afterSeconds, percent, pattern, eventName, ...) that popupTriggers.ts needs on the client to decide
    // when to fire. Still shallow-validated only — createTriggerWatcher treats an unrecognized shape as a
    // no-op trigger, so a malformed trigger here never crashes the page.
    let trigger: { type: string; [key: string]: unknown } | null = null;
    if (c.trigger && typeof c.trigger === 'object' && typeof (c.trigger as Record<string, unknown>).type === 'string') {
      trigger = { ...(c.trigger as Record<string, unknown>) } as { type: string; [key: string]: unknown };
    }
    const frequencyCaps = c.frequencyCaps && typeof c.frequencyCaps === 'object' && !Array.isArray(c.frequencyCaps)
      ? { ...(c.frequencyCaps as Record<string, unknown>) }
      : {};
    const priority = typeof c.priority === 'number' && Number.isFinite(c.priority) ? c.priority : 0;
    campaigns.push({ campaignId: c.campaignId, trigger, frequencyCaps, priority, variants });
  }
  const days = body.pushAskAgainDays;
  return { campaigns, pushAskAgainDays: typeof days === 'number' && days >= 1 && days <= 365 ? days : ASK_AGAIN_DAYS };
}

/**
 * `GET /popup-campaigns/:id/preview` response (admin preview-on-site, §12 of the MVP journey). Always
 * exactly one campaign, no `trigger`/`frequencyCaps`/`priority` — the preview path never waits on a
 * trigger or checks caps, so the server never sends fields `previewPopup` (popup.ts) has no use for.
 */
export interface PopupPreviewWire { campaignId: string; versionId: string; format: string; designDocument: unknown }

export function parsePopupPreviewBody(value: unknown): PopupPreviewWire | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (typeof body.campaignId !== 'string' || typeof body.versionId !== 'string' || typeof body.format !== 'string') return null;
  return { campaignId: body.campaignId, versionId: body.versionId, format: body.format, designDocument: body.designDocument };
}
