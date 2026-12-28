import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { applyBrandLook, loadBrandLook } from './brandLook.js';
import { WebsiteError } from './errors.js';
import { loadInstallationOrigin } from './pushCampaigns.js';
import { parseAudienceRule, type AudienceRule } from './pushAudience.js';
import { issuePreviewToken, PREVIEW_TOKEN_TTL_MS } from './popupPreviewToken.js';
import {
  POPUP_FORMATS, emptyPopupDesignDocument, stripEditorOnlyFields, validatePopupDesign,
  type PopupDesignDocument, type PopupFormat,
} from './popupSchema.js';

/**
 * Website pop-up campaign lifecycle (Phase 8B, phase8-popups-plan.md §3.5). Deliberately not the push
 * campaign model (pushCampaigns.ts): a pop-up has no per-recipient send ledger — it is rendered by the SDK
 * on request (8C), so "the campaign" is just a config row plus a versioned design document, not a queue of
 * individual sends. `status` (the admin-controlled serving dial: draft/scheduled/active/paused/archived) is
 * independent from version publishing (the content dial): a campaign can be `active` while a new draft is
 * being edited underneath it, and the live content only changes on an explicit publish. This is what makes
 * "editing an active campaign does not silently change the version currently displayed" true.
 *
 * The audience rule reuses pushAudience.ts's `AudienceRule` DSL unchanged, per the 8A decision to extend
 * that engine rather than build a second one.
 *
 * Trigger and frequency-cap config are validated here as plain, honest, currently-inert shapes: 8F (trigger
 * engine) and 8G (frequency-cap enforcement) read these same columns and extend the allowed trigger types —
 * nothing here is a stand-in for building those engines early.
 */

const NAME_MAX = 200;
const MAX_FREQUENCY_CAP = 1000;
const MAX_COOLDOWN_MINUTES = 365 * 24 * 60;
const MAX_PRIORITY = 1000;

/** Phase 8G arbitration: when several campaigns are eligible on the same page at once, only the
 * highest-priority one is allowed to actually mount (enforced client-side, sdk/src/popup.ts) — this is
 * the admin-settable tiebreaker. Default 0 means "no particular priority", matching migration 164's
 * column default, so a campaign created before 8G behaves exactly as it did before arbitration existed. */
export function parsePopupPriority(value: unknown): number {
  if (value === undefined || value === null) return 0;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_PRIORITY) {
    throw new WebsiteError(400, 'Invalid priority', 'invalid');
  }
  return value;
}

/**
 * Phase 8F trigger engine's allowed `type` values — additive, no migration, since `trigger` is already a
 * validated jsonb column. `page_load` and `manual` predate 8F (8B); the rest fall into two groups the
 * phase-8-popups-plan.md trigger-engine design split out:
 *  - Genuinely client-side timing/behavior triggers the SDK evaluates in the browser: `delay`,
 *    `scroll_percentage`, `exit_intent`, `page_count`, `specific_url`, `custom_event`, `inactivity`,
 *    `cart_abandonment`.
 *  - `returning_visitor` is evaluated client-side too (via the visitor-token presence the SDK already
 *    tracks), not folded into the server-side `AudienceRule` engine, because the eligibility fetch
 *    (`popupPublic.ts`) does not currently accept a visitor token at all — see 8G.
 *  - `product_viewed`, `cart_add`, `checkout_started` are deliberately NOT new SDK auto-instrumentation —
 *    they are sugar over the exact same "listen for a named `Messign('track', ...)` event" mechanism as
 *    `custom_event`, just with the event name fixed to the trigger's own name. A tenant's site must still
 *    call `Messign('track', 'cart_add', ...)` (or the matching name) itself; nothing here invents an event
 *    the SDK can collect on its own.
 */
export const POPUP_TRIGGER_TYPES = [
  'page_load', 'manual',
  'delay', 'scroll_percentage', 'exit_intent', 'page_count', 'returning_visitor', 'specific_url', 'custom_event',
  'inactivity', 'product_viewed', 'cart_add', 'checkout_started', 'cart_abandonment',
] as const;
export type PopupTriggerType = (typeof POPUP_TRIGGER_TYPES)[number];

/** Event names fixed by the trigger type itself, for the three "sugar over custom_event" types — the SDK
 * trigger evaluator (sdk/src/popupTriggers.ts) uses this same mapping so there is exactly one place that
 * decides what each of these trigger types actually listens for. */
export const FIXED_TRIGGER_EVENT_NAMES: Partial<Record<PopupTriggerType, string>> = {
  product_viewed: 'product_viewed',
  cart_add: 'cart_add',
  checkout_started: 'checkout_started',
};

export type PopupTrigger =
  | { type: 'page_load' }
  | { type: 'manual' }
  | { type: 'delay'; afterSeconds: number }
  | { type: 'scroll_percentage'; percent: number }
  | { type: 'exit_intent' }
  | { type: 'page_count'; minPages: number }
  | { type: 'returning_visitor' }
  | { type: 'specific_url'; pattern: string }
  | { type: 'custom_event'; eventName: string }
  | { type: 'inactivity'; afterSeconds: number }
  | { type: 'product_viewed' }
  | { type: 'cart_add' }
  | { type: 'checkout_started' }
  | { type: 'cart_abandonment'; inactivityMinutes: number };

export interface PopupFrequencyCaps {
  maxImpressionsPerSession?: number;
  maxImpressionsPerDay?: number;
  maxImpressionsPerVisitor?: number;
  cooldownMinutes?: number;
  suppressAfterConversion?: boolean;
  suppressAfterDismiss?: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function isCapNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_FREQUENCY_CAP;
}

const MAX_DELAY_SECONDS = 600;
const MAX_INACTIVITY_SECONDS = 3600;
const MAX_CART_ABANDONMENT_MINUTES = 180;
const MAX_PAGE_COUNT = 100;
const EVENT_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/;

function isCapInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function parsePopupTrigger(value: unknown): PopupTrigger {
  if (value === undefined || value === null) return { type: 'page_load' };
  if (!isPlainObject(value)) throw new WebsiteError(400, 'Invalid trigger', 'invalid');
  const type = value.type;
  if (typeof type !== 'string' || !(POPUP_TRIGGER_TYPES as readonly string[]).includes(type)) {
    throw new WebsiteError(400, `trigger.type must be one of ${POPUP_TRIGGER_TYPES.join(', ')}`, 'invalid');
  }
  const extra = new Set(Object.keys(value));
  extra.delete('type');

  function takeInt(key: string, min: number, max: number): number {
    if (!extra.has(key)) throw new WebsiteError(400, `trigger.${key} is required for type "${type}"`, 'invalid');
    extra.delete(key);
    const v = (value as Record<string, unknown>)[key];
    if (!isCapInt(v, min, max)) throw new WebsiteError(400, `Invalid trigger.${key}`, 'invalid');
    return v;
  }
  function takeEventName(key: string): string {
    if (!extra.has(key)) throw new WebsiteError(400, `trigger.${key} is required for type "${type}"`, 'invalid');
    extra.delete(key);
    const v = (value as Record<string, unknown>)[key];
    if (typeof v !== 'string' || !EVENT_NAME_RE.test(v)) throw new WebsiteError(400, `Invalid trigger.${key}`, 'invalid');
    return v;
  }
  function takeUrlPattern(key: string): string {
    if (!extra.has(key)) throw new WebsiteError(400, `trigger.${key} is required for type "${type}"`, 'invalid');
    extra.delete(key);
    const v = (value as Record<string, unknown>)[key];
    if (!isNonEmptyString(v, 2048)) throw new WebsiteError(400, `Invalid trigger.${key}`, 'invalid');
    return v;
  }

  const t = type as PopupTriggerType;
  let trigger: PopupTrigger;
  switch (t) {
    case 'page_load': case 'manual': case 'exit_intent': case 'returning_visitor':
    case 'product_viewed': case 'cart_add': case 'checkout_started':
      trigger = { type: t };
      break;
    case 'delay':
      trigger = { type: t, afterSeconds: takeInt('afterSeconds', 1, MAX_DELAY_SECONDS) };
      break;
    case 'inactivity':
      trigger = { type: t, afterSeconds: takeInt('afterSeconds', 5, MAX_INACTIVITY_SECONDS) };
      break;
    case 'scroll_percentage':
      trigger = { type: t, percent: takeInt('percent', 1, 100) };
      break;
    case 'page_count':
      trigger = { type: t, minPages: takeInt('minPages', 2, MAX_PAGE_COUNT) };
      break;
    case 'specific_url':
      trigger = { type: t, pattern: takeUrlPattern('pattern') };
      break;
    case 'custom_event':
      trigger = { type: t, eventName: takeEventName('eventName') };
      break;
    case 'cart_abandonment':
      trigger = { type: t, inactivityMinutes: takeInt('inactivityMinutes', 1, MAX_CART_ABANDONMENT_MINUTES) };
      break;
  }
  if (extra.size > 0) throw new WebsiteError(400, `trigger.type "${type}" does not accept: ${[...extra].join(', ')}`, 'invalid');
  return trigger;
}

export function parsePopupFrequencyCaps(value: unknown): PopupFrequencyCaps {
  if (value === undefined || value === null) return {};
  if (!isPlainObject(value)) throw new WebsiteError(400, 'Invalid frequencyCaps', 'invalid');
  const out: PopupFrequencyCaps = {};
  const allowed = new Set(['maxImpressionsPerSession', 'maxImpressionsPerDay', 'maxImpressionsPerVisitor', 'cooldownMinutes', 'suppressAfterConversion', 'suppressAfterDismiss']);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw new WebsiteError(400, `Unknown frequencyCaps field "${key}"`, 'invalid');
  }
  for (const key of ['maxImpressionsPerSession', 'maxImpressionsPerDay', 'maxImpressionsPerVisitor'] as const) {
    if (value[key] !== undefined) {
      if (!isCapNumber(value[key])) throw new WebsiteError(400, `Invalid frequencyCaps.${key}`, 'invalid');
      out[key] = value[key] as number;
    }
  }
  if (value.cooldownMinutes !== undefined) {
    if (typeof value.cooldownMinutes !== 'number' || !Number.isInteger(value.cooldownMinutes) || value.cooldownMinutes < 0 || value.cooldownMinutes > MAX_COOLDOWN_MINUTES) {
      throw new WebsiteError(400, 'Invalid frequencyCaps.cooldownMinutes', 'invalid');
    }
    out.cooldownMinutes = value.cooldownMinutes;
  }
  for (const key of ['suppressAfterConversion', 'suppressAfterDismiss'] as const) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== 'boolean') throw new WebsiteError(400, `Invalid frequencyCaps.${key}`, 'invalid');
      out[key] = value[key] as boolean;
    }
  }
  return out;
}

function isNonEmptyString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= 1 && value.length <= max;
}
function validateFormat(value: unknown): PopupFormat {
  if (typeof value !== 'string' || !(POPUP_FORMATS as readonly string[]).includes(value)) {
    throw new WebsiteError(400, `format must be one of ${POPUP_FORMATS.join(', ')}`, 'invalid');
  }
  return value as PopupFormat;
}
function validateDesignDocument(value: unknown): PopupDesignDocument {
  if (value === undefined || value === null) return emptyPopupDesignDocument();
  const result = validatePopupDesign(value);
  if (!result.ok) throw new WebsiteError(400, `Invalid designDocument: ${result.errors[0]?.message ?? 'invalid shape'}`, 'invalid_design');
  return result.document;
}
/** Optimistic-concurrency token for `savePopupDraft` (checkpoint 8D.3G): the draft row's own `revision`
 * counter (migration 163), not `updated_at` — a timestamp is not a safe revision identifier (two distinct
 * accepted UPDATEs can legitimately share one once truncated to millisecond resolution), while `revision`
 * is a plain integer the lifecycle trigger increments by exactly 1 per accepted UPDATE, so it can never
 * collide between two different successful saves. Omitted means "save unconditionally" (every caller that
 * predates this checkpoint); given, it must be a non-negative integer — anything else is a caller bug
 * (400), not a conflict (409), so it is rejected distinctly from a stale-but-well-formed one. */
export function validateExpectedRevision(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new WebsiteError(400, 'Invalid expectedRevision', 'invalid');
  }
  return value;
}

/** Companion token to `expectedRevision`, required alongside it: the id of the draft row the caller read
 * `expectedRevision` from. `revision` alone is NOT a safe token across draft rows — it resets to 1 every
 * time publish() rotates to a new draft row, so a stale revision read from a row that has since been
 * published can coincidentally equal the brand-new open draft's current revision and wrongly be accepted
 * as a match. Pairing it with the row's own id closes that gap: if the open draft has rotated since the
 * caller last read it, `expectedDraftId` can never match the new row's id, so the UPDATE is refused
 * regardless of what the revision numbers happen to be. */
export function validateExpectedDraftId(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.length === 0) {
    throw new WebsiteError(400, 'Invalid expectedDraftId', 'invalid');
  }
  return value;
}

export interface CreatePopupCampaignInput {
  name: unknown;
  format: unknown;
  audienceRule?: unknown;
  trigger?: unknown;
  frequencyCaps?: unknown;
  priority?: unknown;
  designDocument?: unknown;
  /** True for a template and for a new pop-up: it starts with the website's saved look (brandLook.ts), if there is one. */
  useBrandLook?: unknown;
}
export interface SaveDraftInput { format?: unknown; designDocument?: unknown; expectedRevision?: unknown; expectedDraftId?: unknown }
export interface UpdatePopupSettingsInput { audienceRule?: unknown; trigger?: unknown; frequencyCaps?: unknown; priority?: unknown }
export interface CreatePopupVariantInput { name: unknown }
export interface UpdatePopupVariantInput { name?: unknown; trafficWeight?: unknown }

export interface PopupVersionView {
  id: string; version: number; revision: number; format: PopupFormat; designDocument: PopupDesignDocument;
  createdVia: 'manual' | 'ai_draft'; createdAt: string; updatedAt: string; publishedAt: string | null; isDraft: boolean; isCurrent: boolean;
}
/** Phase 8J: one arm of a campaign's A/B experiment. `trafficWeight` is a RELATIVE share among a
 * campaign's currently `running` variants (see migration 166's header comment) — never itself a percent
 * that must sum to 100. Content is a full draft/publish/rollback version chain of its own, identical in
 * shape to a whole campaign's pre-8J version history, just scoped by variant instead of by campaign. */
export interface PopupVariantView {
  id: string; name: string; trafficWeight: number; status: 'running' | 'paused' | 'completed'; isWinner: boolean; position: number;
  createdAt: string; updatedAt: string;
  draft: PopupVersionView; current: PopupVersionView | null;
}
export interface PopupCampaignView {
  id: string; name: string; status: string; audienceRule: AudienceRule; trigger: PopupTrigger; frequencyCaps: PopupFrequencyCaps;
  priority: number;
  scheduledAt: string | null; endsAt: string | null; createdAt: string; updatedAt: string;
  /** The campaign's primary (lowest-position, "Control") variant's draft/current — kept here so every
   * caller that predates variants (the existing editor shell, its tests) keeps working unchanged against
   * a single-variant campaign without ever passing a variantId. */
  draft: PopupVersionView; current: PopupVersionView | null;
  variants: PopupVariantView[];
}

export async function createPopupCampaign(
  orgId: string, installationId: string, raw: CreatePopupCampaignInput, createdVia: 'manual' | 'ai_draft' = 'manual',
): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    if (!isNonEmptyString(raw.name, NAME_MAX)) throw new WebsiteError(400, 'Invalid name', 'invalid');
    const format = validateFormat(raw.format);
    const audienceRule = raw.audienceRule === undefined ? { all: true as const } : parseAudienceRule(raw.audienceRule);
    if (!audienceRule) throw new WebsiteError(400, 'Invalid audienceRule', 'invalid');
    const trigger = parsePopupTrigger(raw.trigger);
    const frequencyCaps = parsePopupFrequencyCaps(raw.frequencyCaps);
    const priority = parsePopupPriority(raw.priority);
    const plain = validateDesignDocument(raw.designDocument);
    const look = raw.useBrandLook === true ? await loadBrandLook(c, orgId, installationId) : null;
    const designDocument = look ? applyBrandLook(plain, look) : plain;

    const inserted = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaigns (organization_id, installation_id, name, audience_rule, trigger, frequency_caps, priority)
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7) RETURNING id`,
      [orgId, installationId, raw.name.trim(), JSON.stringify(audienceRule), JSON.stringify(trigger), JSON.stringify(frequencyCaps), priority],
    );
    const campaignId = inserted.rows[0]!.id;
    const variant = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaign_variants (organization_id, campaign_id, name, position) VALUES ($1, $2, 'Control', 0) RETURNING id`,
      [orgId, campaignId],
    );
    const variantId = variant.rows[0]!.id;
    await c.query(
      `INSERT INTO engage.website_popup_campaign_versions (organization_id, campaign_id, variant_id, version, format, design_document, created_via)
       VALUES ($1, $2, $3, 1, $4, $5::jsonb, $6)`,
      [orgId, campaignId, variantId, format, JSON.stringify(designDocument), createdVia],
    );
    logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'created' });
    return loadCampaignView(c, orgId, campaignId);
  });
}

export async function listPopupCampaigns(orgId: string, installationId: string): Promise<PopupCampaignView[]> {
  return withEngageTenant(orgId, async (c) => {
    const ids = await c.query<{ id: string }>(
      `SELECT id FROM engage.website_popup_campaigns WHERE organization_id = $1 AND installation_id = $2 ORDER BY created_at DESC`,
      [orgId, installationId],
    );
    const views: PopupCampaignView[] = [];
    for (const row of ids.rows) views.push(await loadCampaignView(c, orgId, row.id));
    return views;
  });
}

export async function getPopupCampaign(orgId: string, installationId: string, campaignId: string): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    return loadCampaignView(c, orgId, campaignId);
  });
}

export async function listPopupCampaignVersions(orgId: string, installationId: string, campaignId: string, variantId?: string): Promise<PopupVersionView[]> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    const resolvedVariantId = await resolveVariantId(c, orgId, campaignId, variantId);
    const rows = await c.query<VersionRow>(
      `SELECT id, version, revision, format, design_document, created_via, created_at, updated_at, published_at, superseded_at
         FROM engage.website_popup_campaign_versions WHERE organization_id = $1 AND variant_id = $2 ORDER BY version DESC`,
      [orgId, resolvedVariantId],
    );
    return rows.rows.map(toVersionView);
  });
}

/** Autosave: updates the campaign's one open draft in place. Refused once that draft has already been
 * published out from under the caller (the trigger in migration 154 would refuse the UPDATE anyway; this
 * check exists to give a clear 409 instead of a raw constraint error).
 *
 * `expectedRevision` + `expectedDraftId` (migration 163, checkpoint 8D.3G): optional optimistic-concurrency
 * token — the draft row's own `revision` counter, paired with the id of the row it was read from (see
 * `validateExpectedDraftId` for why both are required together). Two tabs (or two people) autosaving the
 * same draft used to be unconditional last-write-wins — the second save silently erased the first's edits
 * with no signal to either caller. When the token is given and the row has moved on since the caller last
 * read it, the UPDATE is refused (409 draft_conflict) rather than applied — the caller must reload the
 * current draft before saving again. Omitting both keeps the old unconditional behavior, so existing
 * callers are unaffected. */
export async function savePopupDraft(
  orgId: string, installationId: string, campaignId: string, raw: SaveDraftInput, variantId?: string,
): Promise<PopupVersionView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    const resolvedVariantId = await resolveVariantId(c, orgId, campaignId, variantId);
    const draft = await loadDraftRow(c, orgId, resolvedVariantId);
    const format = raw.format === undefined ? draft.format : validateFormat(raw.format);
    const designDocument = raw.designDocument === undefined ? (draft.design_document as PopupDesignDocument) : validateDesignDocument(raw.designDocument);
    const expectedRevision = validateExpectedRevision(raw.expectedRevision);
    const expectedDraftId = validateExpectedDraftId(raw.expectedDraftId);
    if ((expectedRevision === undefined) !== (expectedDraftId === undefined)) {
      throw new WebsiteError(400, 'expectedRevision and expectedDraftId must be given together', 'invalid');
    }
    const updated = await c.query<VersionRow>(
      `UPDATE engage.website_popup_campaign_versions SET format = $1, design_document = $2::jsonb
        WHERE organization_id = $3 AND id = $4 AND published_at IS NULL
          AND ($5::integer IS NULL OR revision = $5::integer)
          AND ($6::uuid IS NULL OR id = $6::uuid)
        RETURNING id, version, revision, format, design_document, created_via, created_at, updated_at, published_at, superseded_at`,
      [format, JSON.stringify(designDocument), orgId, draft.id, expectedRevision ?? null, expectedDraftId ?? null],
    );
    if (updated.rows[0]) return toVersionView(updated.rows[0]);
    // The UPDATE matched no row — disambiguate why, so the caller gets the right 409 code: the draft may
    // have been published (a pre-existing race, unrelated to the token) or it may simply have moved on
    // since the caller's own last read (the race this token exists to catch). Re-reading here instead of
    // folding both checks into one WHERE clause keeps each error message specific to its actual cause.
    const current = await c.query<{ published_at: Date | null }>(
      `SELECT published_at FROM engage.website_popup_campaign_versions WHERE organization_id = $1 AND id = $2`,
      [orgId, draft.id],
    );
    if (!current.rows[0] || current.rows[0].published_at !== null) {
      throw new WebsiteError(409, 'The draft has already been published; reload to get the new draft', 'draft_already_published');
    }
    throw new WebsiteError(409, 'This draft was changed elsewhere; reload before saving to avoid overwriting it', 'draft_conflict');
  });
}

/**
 * Publishes the open draft (it becomes the immutable current version), supersedes whichever version was
 * current before it, and opens a fresh draft cloned from what was just published — so there is always
 * exactly one open draft, and continuing to edit after publishing can never touch what is now live.
 */
export async function publishPopupDraft(orgId: string, installationId: string, campaignId: string, publishedBy: string | null, variantId?: string): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    const resolvedVariantId = await resolveVariantId(c, orgId, campaignId, variantId);
    const draft = await loadDraftRow(c, orgId, resolvedVariantId);
    const result = validatePopupDesign(draft.design_document);
    if (!result.ok) throw new WebsiteError(409, 'The current draft fails validation and cannot be published', 'invalid_design');

    await c.query(
      `UPDATE engage.website_popup_campaign_versions SET superseded_at = now()
        WHERE organization_id = $1 AND variant_id = $2 AND published_at IS NOT NULL AND superseded_at IS NULL`,
      [orgId, resolvedVariantId],
    );
    // The published row's own design_document is stripped of editor-only metadata (currently just the
    // custom layer `name`, Phase 8D.4A) — the row this UPDATE lands on is what `popupPublic.ts` serves to
    // every visitor's browser from here on, so it must never carry a field the public SDK has no use for.
    // The fresh draft cloned below keeps the *unstripped* document, so a marketer's custom layer names
    // survive their own publish and are still there the next time they open the editor.
    const draftDocument = draft.design_document as PopupDesignDocument;
    const publishedDocument: PopupDesignDocument = { ...draftDocument, root: stripEditorOnlyFields(draftDocument.root) };
    const published = await c.query(
      `UPDATE engage.website_popup_campaign_versions SET published_at = now(), published_by = $1, design_document = $4::jsonb
        WHERE organization_id = $2 AND id = $3 AND published_at IS NULL RETURNING version`,
      [publishedBy, orgId, draft.id, JSON.stringify(publishedDocument)],
    );
    if (!published.rows[0]) throw new WebsiteError(409, 'The draft has already been published', 'draft_already_published');

    await c.query(
      `INSERT INTO engage.website_popup_campaign_versions (organization_id, campaign_id, variant_id, version, format, design_document, created_via)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'manual')`,
      [orgId, campaignId, resolvedVariantId, (published.rows[0] as { version: number }).version + 1, draft.format, JSON.stringify(draft.design_document)],
    );
    logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'published', version: (published.rows[0] as { version: number }).version });
    return loadCampaignView(c, orgId, campaignId);
  });
}

/** Copies an old, published version's content into the current open draft. Does not publish it — rollback
 * is reviewed and published explicitly like any other edit, the same "no silent go-live" rule AI drafts
 * follow. History is never rewritten: the old version row this reads is untouched. */
export async function rollbackPopupDraftTo(orgId: string, installationId: string, campaignId: string, version: number, variantId?: string): Promise<PopupVersionView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    const resolvedVariantId = await resolveVariantId(c, orgId, campaignId, variantId);
    const target = await c.query<{ format: PopupFormat; design_document: PopupDesignDocument }>(
      `SELECT format, design_document FROM engage.website_popup_campaign_versions
        WHERE organization_id = $1 AND variant_id = $2 AND version = $3 AND published_at IS NOT NULL`,
      [orgId, resolvedVariantId, version],
    );
    if (!target.rows[0]) throw new WebsiteError(404, 'Published version not found', 'not_found');
    return savePopupDraft(orgId, installationId, campaignId, { format: target.rows[0].format, designDocument: target.rows[0].design_document }, resolvedVariantId);
  });
}

/** A campaign can only go `scheduled`/`active` once every one of its currently `running` variants has a
 * current published version — otherwise a visitor could be assigned to a running variant with nothing to
 * show. A `paused`/`completed` variant is never checked: it receives no traffic either way. */
async function requireCurrentVersion(c: PoolClient, orgId: string, campaignId: string): Promise<void> {
  const missing = await c.query(
    `SELECT 1 FROM engage.website_popup_campaign_variants variant
      WHERE variant.organization_id = $1 AND variant.campaign_id = $2 AND variant.status = 'running'
        AND NOT EXISTS (
          SELECT 1 FROM engage.website_popup_campaign_versions v
           WHERE v.organization_id = variant.organization_id AND v.variant_id = variant.id
             AND v.published_at IS NOT NULL AND v.superseded_at IS NULL
        )
      LIMIT 1`,
    [orgId, campaignId],
  );
  if ((missing.rowCount ?? 0) > 0) {
    throw new WebsiteError(409, 'Publish a version for every running variant before scheduling or activating this campaign', 'no_published_version');
  }
}

/** Valid transitions (one-way out of `archived`, enforced in the database too — migration 154):
 *   draft -> scheduled | active            (needs a published version)
 *   scheduled -> active | paused | draft   (unschedule)
 *   active -> paused
 *   paused -> active | scheduled
 *   draft | scheduled | active | paused -> archived
 */
const TRANSITIONS: Record<string, string[]> = {
  draft: ['scheduled', 'active', 'archived'],
  scheduled: ['active', 'paused', 'draft', 'archived'],
  active: ['paused', 'archived'],
  paused: ['active', 'scheduled', 'archived'],
  archived: [],
};

async function transition(
  orgId: string, installationId: string, campaignId: string, to: string, extra: { scheduledAt?: Date | null; endsAt?: Date | null } = {},
): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    const row = await c.query<{ status: string }>(
      `SELECT status FROM engage.website_popup_campaigns WHERE organization_id = $1 AND installation_id = $2 AND id = $3`,
      [orgId, installationId, campaignId],
    );
    if (!row.rows[0]) throw new WebsiteError(404, 'Campaign not found', 'not_found');
    const from = row.rows[0].status;
    if (!TRANSITIONS[from]?.includes(to)) throw new WebsiteError(409, `Cannot move from ${from} to ${to}`, 'invalid_transition');
    if (to === 'scheduled' || to === 'active') await requireCurrentVersion(c, orgId, campaignId);

    const scheduledAt = extra.scheduledAt !== undefined ? extra.scheduledAt : to === 'active' ? null : undefined;
    const endsAt = extra.endsAt;
    const sets = ['status = $1', 'updated_at = now()'];
    const params: unknown[] = [to];
    if (scheduledAt !== undefined) { params.push(scheduledAt ? scheduledAt.toISOString() : null); sets.push(`scheduled_at = $${params.length}`); }
    if (endsAt !== undefined) { params.push(endsAt ? endsAt.toISOString() : null); sets.push(`ends_at = $${params.length}`); }
    const orgParam = params.push(orgId);
    const installParam = params.push(installationId);
    const campaignParam = params.push(campaignId);
    await c.query(
      `UPDATE engage.website_popup_campaigns SET ${sets.join(', ')}
        WHERE organization_id = $${orgParam} AND installation_id = $${installParam} AND id = $${campaignParam}`,
      params,
    );
    logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: `${from}->${to}` });
    return loadCampaignView(c, orgId, campaignId);
  });
}

export async function schedulePopupCampaign(orgId: string, installationId: string, campaignId: string, scheduledAt: Date, endsAt: Date | null): Promise<PopupCampaignView> {
  if (!Number.isFinite(scheduledAt.getTime())) throw new WebsiteError(400, 'Invalid scheduledAt', 'invalid');
  if (endsAt && endsAt.getTime() <= scheduledAt.getTime()) throw new WebsiteError(400, 'endsAt must be after scheduledAt', 'invalid');
  return transition(orgId, installationId, campaignId, 'scheduled', { scheduledAt, endsAt });
}
export async function activatePopupCampaign(orgId: string, installationId: string, campaignId: string): Promise<PopupCampaignView> {
  return transition(orgId, installationId, campaignId, 'active');
}
export async function pausePopupCampaign(orgId: string, installationId: string, campaignId: string): Promise<PopupCampaignView> {
  return transition(orgId, installationId, campaignId, 'paused');
}
export async function unschedulePopupCampaign(orgId: string, installationId: string, campaignId: string): Promise<PopupCampaignView> {
  return transition(orgId, installationId, campaignId, 'draft', { scheduledAt: null, endsAt: null });
}
export async function archivePopupCampaign(orgId: string, installationId: string, campaignId: string): Promise<PopupCampaignView> {
  return transition(orgId, installationId, campaignId, 'archived');
}

/** Updates audience/trigger/frequency/priority settings on an existing campaign, independent of its
 * content draft — a campaign created from a Phase 8E template starts with `{all:true}`/`page_load`/no
 * caps/priority 0 and an admin targets or arbitrates it afterward without touching the design document
 * at all. Any field omitted is left unchanged (unlike createPopupCampaign, where omitting means "default"
 * — these already have real values to preserve). Status is untouched; use the transition functions. */
export async function updatePopupCampaignSettings(
  orgId: string, installationId: string, campaignId: string, raw: UpdatePopupSettingsInput,
): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    const sets: string[] = [];
    const params: unknown[] = [orgId, campaignId];
    const add = (column: string, value: unknown, cast: string): void => {
      params.push(value);
      sets.push(`${column} = $${params.length}${cast}`);
    };
    if (raw.audienceRule !== undefined) {
      const audienceRule = parseAudienceRule(raw.audienceRule);
      if (!audienceRule) throw new WebsiteError(400, 'Invalid audienceRule', 'invalid');
      add('audience_rule', JSON.stringify(audienceRule), '::jsonb');
    }
    if (raw.trigger !== undefined) add('trigger', JSON.stringify(parsePopupTrigger(raw.trigger)), '::jsonb');
    if (raw.frequencyCaps !== undefined) add('frequency_caps', JSON.stringify(parsePopupFrequencyCaps(raw.frequencyCaps)), '::jsonb');
    if (raw.priority !== undefined) add('priority', parsePopupPriority(raw.priority), '');
    if (sets.length === 0) return loadCampaignView(c, orgId, campaignId);

    await c.query(
      `UPDATE engage.website_popup_campaigns SET ${sets.join(', ')}, updated_at = now()
         WHERE organization_id = $1 AND id = $2`,
      params,
    );
    logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'settings_updated' });
    return loadCampaignView(c, orgId, campaignId);
  });
}

async function assertOwned(c: PoolClient, orgId: string, installationId: string, campaignId: string): Promise<void> {
  const owned = await c.query(`SELECT 1 FROM engage.website_popup_campaigns WHERE organization_id = $1 AND installation_id = $2 AND id = $3`, [orgId, installationId, campaignId]);
  if ((owned.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Campaign not found', 'not_found');
}

interface VersionRow {
  id: string; version: number; revision: number; format: PopupFormat; design_document: PopupDesignDocument;
  created_via: 'manual' | 'ai_draft'; created_at: Date; updated_at: Date; published_at: Date | null; superseded_at: Date | null;
}
function toVersionView(row: VersionRow): PopupVersionView {
  return {
    id: row.id, version: row.version, revision: row.revision, format: row.format, designDocument: row.design_document, createdVia: row.created_via,
    createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), publishedAt: row.published_at ? row.published_at.toISOString() : null,
    isDraft: row.published_at === null, isCurrent: row.published_at !== null && row.superseded_at === null,
  };
}

/** Resolves which variant a version-editing call (savePopupDraft, publishPopupDraft, rollbackPopupDraftTo,
 * listPopupCampaignVersions) means. Given an explicit `variantId`, it must belong to this campaign (404
 * otherwise, the same posture `assertOwned` already takes). Omitted, it resolves to the campaign's primary
 * (lowest-position, "Control") variant — every one of those four functions predates variants and every
 * existing caller of them keeps working unchanged by never passing one. */
async function resolveVariantId(c: PoolClient, orgId: string, campaignId: string, variantId?: string): Promise<string> {
  if (variantId !== undefined) {
    const owned = await c.query(
      `SELECT 1 FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 AND id = $3`,
      [orgId, campaignId, variantId],
    );
    if ((owned.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Variant not found', 'not_found');
    return variantId;
  }
  const primary = await c.query<{ id: string }>(
    `SELECT id FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 ORDER BY position ASC LIMIT 1`,
    [orgId, campaignId],
  );
  if (!primary.rows[0]) throw new Error(`invariant violated: campaign ${campaignId} has no variants`);
  return primary.rows[0].id;
}

async function loadDraftRow(c: PoolClient, orgId: string, variantId: string): Promise<VersionRow> {
  const row = await c.query<VersionRow>(
    `SELECT id, version, revision, format, design_document, created_via, created_at, updated_at, published_at, superseded_at
       FROM engage.website_popup_campaign_versions WHERE organization_id = $1 AND variant_id = $2 AND published_at IS NULL`,
    [orgId, variantId],
  );
  if (!row.rows[0]) throw new WebsiteError(409, 'No open draft for this variant', 'no_draft');
  return row.rows[0];
}

/** The content a brand-new variant starts from: the campaign's primary variant's current published
 * version if it has one, otherwise its open draft — "duplicate as a new variant" is the point of adding
 * one, not "start from a blank document" (createPopupCampaign already covers that case). */
async function loadSeedContent(c: PoolClient, orgId: string, sourceVariantId: string): Promise<{ format: PopupFormat; designDocument: PopupDesignDocument }> {
  const current = await c.query<{ format: PopupFormat; design_document: PopupDesignDocument }>(
    `SELECT format, design_document FROM engage.website_popup_campaign_versions
      WHERE organization_id = $1 AND variant_id = $2 AND published_at IS NOT NULL AND superseded_at IS NULL`,
    [orgId, sourceVariantId],
  );
  if (current.rows[0]) return { format: current.rows[0].format, designDocument: current.rows[0].design_document };
  const draft = await loadDraftRow(c, orgId, sourceVariantId);
  return { format: draft.format, designDocument: draft.design_document };
}

async function loadCampaignView(c: PoolClient, orgId: string, campaignId: string): Promise<PopupCampaignView> {
  const row = await c.query<{
    id: string; name: string; status: string; audience_rule: AudienceRule; trigger: PopupTrigger; frequency_caps: PopupFrequencyCaps;
    priority: number; scheduled_at: Date | null; ends_at: Date | null; created_at: Date; updated_at: Date;
  }>(
    `SELECT id, name, status, audience_rule, trigger, frequency_caps, priority, scheduled_at, ends_at, created_at, updated_at
       FROM engage.website_popup_campaigns WHERE organization_id = $1 AND id = $2`,
    [orgId, campaignId],
  );
  const campaign = row.rows[0];
  if (!campaign) throw new WebsiteError(404, 'Campaign not found', 'not_found');

  const variantRows = await c.query<{
    id: string; name: string; traffic_weight: number; status: 'running' | 'paused' | 'completed'; is_winner: boolean; position: number;
    created_at: Date; updated_at: Date;
  }>(
    `SELECT id, name, traffic_weight, status, is_winner, position, created_at, updated_at
       FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 ORDER BY position ASC`,
    [orgId, campaignId],
  );
  if (variantRows.rows.length === 0) throw new Error(`invariant violated: campaign ${campaignId} has no variants`);

  const versions = await c.query<VersionRow & { variant_id: string }>(
    `SELECT id, variant_id, version, revision, format, design_document, created_via, created_at, updated_at, published_at, superseded_at
       FROM engage.website_popup_campaign_versions WHERE organization_id = $1 AND campaign_id = $2 AND (published_at IS NULL OR superseded_at IS NULL)`,
    [orgId, campaignId],
  );
  const draftByVariant = new Map(versions.rows.filter((v) => v.published_at === null).map((v) => [v.variant_id, v]));
  const currentByVariant = new Map(versions.rows.filter((v) => v.published_at !== null && v.superseded_at === null).map((v) => [v.variant_id, v]));

  const variants: PopupVariantView[] = variantRows.rows.map((v) => {
    const draftRow = draftByVariant.get(v.id);
    if (!draftRow) throw new Error(`invariant violated: variant ${v.id} has no open draft`);
    const currentRow = currentByVariant.get(v.id);
    return {
      id: v.id, name: v.name, trafficWeight: v.traffic_weight, status: v.status, isWinner: v.is_winner, position: v.position,
      createdAt: v.created_at.toISOString(), updatedAt: v.updated_at.toISOString(),
      draft: toVersionView(draftRow), current: currentRow ? toVersionView(currentRow) : null,
    };
  });
  const primary = variants[0]!;

  return {
    id: campaign.id, name: campaign.name, status: campaign.status, audienceRule: campaign.audience_rule,
    trigger: campaign.trigger, frequencyCaps: campaign.frequency_caps, priority: campaign.priority,
    scheduledAt: campaign.scheduled_at ? campaign.scheduled_at.toISOString() : null,
    endsAt: campaign.ends_at ? campaign.ends_at.toISOString() : null,
    createdAt: campaign.created_at.toISOString(), updatedAt: campaign.updated_at.toISOString(),
    draft: primary.draft, current: primary.current,
    variants,
  };
}

/**
 * Phase 8J: adds a new variant to a campaign's A/B experiment, seeded from the primary variant's current
 * content (see loadSeedContent) — "duplicate as variant B", the standard pattern, not a blank document.
 * Starts at the default weight (100), which already splits evenly with however many other variants exist
 * (migration 166's header comment) without touching any sibling row.
 */
export async function createPopupVariant(orgId: string, installationId: string, campaignId: string, raw: CreatePopupVariantInput): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    if (!isNonEmptyString(raw.name, 100)) throw new WebsiteError(400, 'Invalid name', 'invalid');
    const primaryVariantId = await resolveVariantId(c, orgId, campaignId);
    const seed = await loadSeedContent(c, orgId, primaryVariantId);

    const nextPosition = await c.query<{ next: number }>(
      `SELECT COALESCE(MAX(position), -1) + 1 AS next FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2`,
      [orgId, campaignId],
    );
    const inserted = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaign_variants (organization_id, campaign_id, name, position) VALUES ($1, $2, $3, $4) RETURNING id`,
      [orgId, campaignId, raw.name.trim(), nextPosition.rows[0]!.next],
    );
    const variantId = inserted.rows[0]!.id;
    await c.query(
      `INSERT INTO engage.website_popup_campaign_versions (organization_id, campaign_id, variant_id, version, format, design_document)
       VALUES ($1, $2, $3, 1, $4, $5::jsonb)`,
      [orgId, campaignId, variantId, seed.format, JSON.stringify(seed.designDocument)],
    );
    logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'variant_created', variantId });
    return loadCampaignView(c, orgId, campaignId);
  });
}

/** Renames a variant and/or changes its relative traffic weight. Never touches status/isWinner — those are
 * the dedicated lifecycle actions below, the same split `updatePopupCampaignSettings` vs. the campaign's
 * own `transition()` already makes for a campaign's config vs. its serving dial. */
export async function updatePopupVariant(
  orgId: string, installationId: string, campaignId: string, variantId: string, raw: UpdatePopupVariantInput,
): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    await resolveVariantId(c, orgId, campaignId, variantId);
    const sets: string[] = [];
    const params: unknown[] = [orgId, variantId];
    if (raw.name !== undefined) {
      if (!isNonEmptyString(raw.name, 100)) throw new WebsiteError(400, 'Invalid name', 'invalid');
      params.push(raw.name.trim());
      sets.push(`name = $${params.length}`);
    }
    if (raw.trafficWeight !== undefined) {
      if (typeof raw.trafficWeight !== 'number' || !Number.isInteger(raw.trafficWeight) || raw.trafficWeight < 0 || raw.trafficWeight > 100) {
        throw new WebsiteError(400, 'Invalid trafficWeight', 'invalid');
      }
      params.push(raw.trafficWeight);
      sets.push(`traffic_weight = $${params.length}`);
    }
    if (sets.length > 0) {
      await c.query(`UPDATE engage.website_popup_campaign_variants SET ${sets.join(', ')}, updated_at = now() WHERE organization_id = $1 AND id = $2`, params);
      logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'variant_updated', variantId });
    }
    return loadCampaignView(c, orgId, campaignId);
  });
}

async function transitionVariant(orgId: string, installationId: string, campaignId: string, variantId: string, to: 'running' | 'paused'): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    const row = await c.query<{ status: string }>(
      `SELECT status FROM engage.website_popup_campaign_variants WHERE organization_id = $1 AND campaign_id = $2 AND id = $3`,
      [orgId, campaignId, variantId],
    );
    if (!row.rows[0]) throw new WebsiteError(404, 'Variant not found', 'not_found');
    if (row.rows[0].status === 'completed') throw new WebsiteError(409, 'A completed variant cannot be paused or resumed', 'invalid_transition');
    await c.query(`UPDATE engage.website_popup_campaign_variants SET status = $1, updated_at = now() WHERE organization_id = $2 AND id = $3`, [to, orgId, variantId]);
    logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: `variant_${to}`, variantId });
    return loadCampaignView(c, orgId, campaignId);
  });
}
/** Temporarily stops a variant receiving traffic without ending the experiment — the remaining `running`
 * variants' share grows automatically (migration 166's header comment), no rebalancing write needed. */
export async function pausePopupVariant(orgId: string, installationId: string, campaignId: string, variantId: string): Promise<PopupCampaignView> {
  return transitionVariant(orgId, installationId, campaignId, variantId, 'paused');
}
export async function resumePopupVariant(orgId: string, installationId: string, campaignId: string, variantId: string): Promise<PopupCampaignView> {
  return transitionVariant(orgId, installationId, campaignId, variantId, 'running');
}

/**
 * Manual winner selection: ends the experiment by promoting one variant to sole, full-traffic survivor and
 * marking every other variant of this campaign `completed` (weight 0, excluded from serving, but never
 * deleted — its own historical stats stay queryable). Admin-correctable: calling this again with a
 * different variantId simply redoes the split, including un-winning and completing the previous winner.
 * Clears every OTHER variant's is_winner first, then sets the chosen one — the partial unique index
 * (migration 166) allows at most one is_winner = true at a time, so this order never trips it.
 */
export async function selectPopupVariantWinner(orgId: string, installationId: string, campaignId: string, variantId: string): Promise<PopupCampaignView> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    await resolveVariantId(c, orgId, campaignId, variantId);
    await c.query(
      `UPDATE engage.website_popup_campaign_variants SET is_winner = false, status = 'completed', traffic_weight = 0, updated_at = now()
        WHERE organization_id = $1 AND campaign_id = $2 AND id != $3`,
      [orgId, campaignId, variantId],
    );
    await c.query(
      `UPDATE engage.website_popup_campaign_variants SET is_winner = true, status = 'running', traffic_weight = 100, updated_at = now()
        WHERE organization_id = $1 AND campaign_id = $2 AND id = $3`,
      [orgId, campaignId, variantId],
    );
    logInfo('website popup campaign lifecycle', { organizationId: orgId, installationId, campaignId, transition: 'variant_winner_selected', variantId });
    return loadCampaignView(c, orgId, campaignId);
  });
}

/**
 * §12 of the MVP journey: "preview on site" — a signed, short-lived link to the installation's own real
 * origin that shows one variant's current draft exactly as the SDK renders it, bypassing publish status,
 * schedule, trigger, audience and variant assignment entirely (an admin asking to preview a specific draft
 * wants to see it now, not wait on any of that, and wants to see the exact variant they're editing, not
 * whichever one a weighted pick would land on). `variantId` omitted previews the campaign's primary
 * variant, the same default every other version-editing call in this module takes. Requires an open draft
 * to exist (always true in steady state per this module's own invariant, but checked anyway — the same
 * defensive shape `publishPopupDraft` already uses).
 */
export async function createPopupPreviewLink(
  orgId: string, installationId: string, campaignId: string, variantId?: string,
): Promise<{ url: string; expiresInSeconds: number }> {
  return withEngageTenant(orgId, async (c) => {
    await assertOwned(c, orgId, installationId, campaignId);
    const resolvedVariantId = await resolveVariantId(c, orgId, campaignId, variantId);
    await loadDraftRow(c, orgId, resolvedVariantId);
    const origin = await loadInstallationOrigin(c, orgId, installationId);
    const token = issuePreviewToken(campaignId, orgId, installationId, resolvedVariantId);
    const url = new URL(origin);
    url.searchParams.set('messign_popup_preview', campaignId);
    url.searchParams.set('messign_popup_preview_token', token);
    return { url: url.toString(), expiresInSeconds: PREVIEW_TOKEN_TTL_MS / 1000 };
  });
}

/** Exported for the future SDK eligibility query (8C): a campaign is actually eligible to render right now
 * precisely when it's `active`, or `scheduled` and inside its window — computed, never a separately stored
 * flag, so there is nothing to keep in sync with `status`/`scheduled_at`/`ends_at`. */
export function isPopupCampaignEffectivelyActive(campaign: Pick<PopupCampaignView, 'status' | 'scheduledAt' | 'endsAt'>, now: Date): boolean {
  if (campaign.status === 'active') return true;
  if (campaign.status !== 'scheduled') return false;
  const startsOk = !campaign.scheduledAt || new Date(campaign.scheduledAt).getTime() <= now.getTime();
  const endsOk = !campaign.endsAt || new Date(campaign.endsAt).getTime() > now.getTime();
  return startsOk && endsOk;
}
