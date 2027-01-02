import type { PoolClient } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { withEngageTenant } from '../db.js';
import { isErasedOn } from '../erasedIdentifiers.js';
import { startPopupJourneys } from '../journeys/popupJourney.js';
import { WAS_NEVER_GIVEN, normalizeEmail, normalizePhone, recordConsentOn, upsertProfileOn } from '../profiles.js';
import { WebsiteError } from './errors.js';
import { consumePopupLeadQuotaOn, utcDay } from './quota.js';
import { forSite, popupLeadInstallDayLimit } from './limits.js';
import { CONSENT_CATEGORIES, validatePopupDesign, type PopupDesignDocument, type PopupNode } from './popupSchema.js';

/**
 * Phase 8H lead capture. A real form submission, server-side validated against the exact published
 * version's own field nodes (never a raw passthrough of the request body), scoped to one
 * installation + one still-live published campaign, deduplicated per visitor (per submission when the page has no
 * visitor token), and matched against an
 * existing customer profile (engage.profiles) rather than silently overwriting one.
 *
 * Website consent never becomes channel consent: a `consent_checkbox` only ever carries a CONSENT_CATEGORIES value (essential /
 * analytics / personalization / website_marketing, all website categories), and its answer is stored on the lead row itself
 * (`fields`, keyed `consent_<category>`, the name popupRender.ts in the SDK gives its `<input>`), nothing more.
 *
 * Permission to send marketing emails has a box of its own, `email_permission` (PX-11, ADR-050). A ticked one is recorded in the
 * consent ledger with the words the visitor read, unless the shop may not email that address for another reason (see
 * `emailPermissionOf`). What became of it is on the lead, so the shop sees why a sign-up can or cannot be mailed.
 */

const FIELD_NODE_TYPES = new Set(['input_field', 'email_field', 'phone_field', 'checkbox']);
const MAX_TEXT_FIELD_LEN = 300;

interface FieldSpec { name: string; type: 'input_field' | 'email_field' | 'phone_field' | 'checkbox'; required: boolean }
interface ConsentSpec { category: string; required: boolean }
interface LeadSpec {
  fields: FieldSpec[]; consents: ConsentSpec[];
  /** The words of the email permission box, or null when the form has none. */
  permission: string | null;
}
/** The name of the email permission box in a submission. `sdk/src/popupRender.ts` uses the same. */
const PERMISSION_FIELD = 'permission_email';

function collect(node: PopupNode, spec: LeadSpec): void {
  if (FIELD_NODE_TYPES.has(node.type)) {
    const props = node.props as { name?: unknown; required?: unknown };
    if (typeof props.name === 'string') {
      spec.fields.push({ name: props.name, type: node.type as FieldSpec['type'], required: props.required === true });
    }
  } else if (node.type === 'consent_checkbox') {
    const props = node.props as { category?: unknown; required?: unknown };
    if (typeof props.category === 'string' && (CONSENT_CATEGORIES as readonly string[]).includes(props.category)) {
      spec.consents.push({ category: props.category, required: props.required === true });
    }
  }
  // A second box would ask the same again: the first one counts, and its words are what is kept.
  else if (node.type === 'email_permission') spec.permission ??= String((node.props as { label?: unknown }).label ?? '');
  for (const child of node.children ?? []) collect(child, spec);
}

/** Walks a published version's own design document for the exact set of fields/consent checkboxes it
 * actually shows — the allow-list a submission is validated against, never the request body's own keys. */
export function leadSpecFor(document: PopupDesignDocument): LeadSpec {
  const spec: LeadSpec = { fields: [], consents: [], permission: null };
  collect(document.root, spec);
  return spec;
}

export interface ValidatedLeadFields {
  values: Record<string, unknown>;
  email: string | null;
  phone: string | null;
  /** The words that the visitor ticked, or false when the box was left empty. Null: no box in the form. */
  permission: string | false | null;
}

/** Rejects anything the submitted body's own keys don't map onto the form that was actually shown (an
 * unknown field name, a missing required one, or a value of the wrong shape) — never silently drops or
 * coerces. `raw` must already be a plain object; the caller (popupPublic.ts) rejects anything else as a
 * malformed body before this is reached. */
export function validateLeadFields(spec: LeadSpec, raw: Record<string, unknown>): ValidatedLeadFields {
  const allowedKeys = new Set<string>([...spec.fields.map((f) => f.name), ...spec.consents.map((c) => `consent_${c.category}`), ...(spec.permission === null ? [] : [PERMISSION_FIELD])]);
  for (const key of Object.keys(raw)) {
    if (!allowedKeys.has(key)) throw new WebsiteError(400, `Unknown field: ${key}`, 'invalid');
  }

  const values: Record<string, unknown> = {};
  let email: string | null = null;
  let phone: string | null = null;

  for (const field of spec.fields) {
    const present = Object.prototype.hasOwnProperty.call(raw, field.name);
    const value = raw[field.name];
    if (field.type === 'checkbox') {
      if (!present) { if (field.required) throw new WebsiteError(400, `${field.name} is required`, 'invalid'); continue; }
      if (typeof value !== 'boolean') throw new WebsiteError(400, `${field.name} must be a boolean`, 'invalid');
      if (field.required && value !== true) throw new WebsiteError(400, `${field.name} is required`, 'invalid');
      values[field.name] = value;
      continue;
    }
    if (!present || typeof value !== 'string' || value.trim().length === 0) {
      if (field.required) throw new WebsiteError(400, `${field.name} is required`, 'invalid');
      continue;
    }
    if (field.type === 'email_field') {
      const normalized = normalizeEmail(value);
      if (!normalized) throw new WebsiteError(400, `${field.name} must be a valid email address`, 'invalid');
      values[field.name] = normalized;
      email = normalized;
    } else if (field.type === 'phone_field') {
      const normalized = normalizePhone(value);
      if (!normalized) throw new WebsiteError(400, `${field.name} must be a valid phone number`, 'invalid');
      values[field.name] = normalized;
      phone = normalized;
    } else {
      if (value.length > MAX_TEXT_FIELD_LEN) throw new WebsiteError(400, `${field.name} is too long`, 'invalid');
      values[field.name] = value.trim();
    }
  }

  for (const consent of spec.consents) {
    const key = `consent_${consent.category}`;
    const present = Object.prototype.hasOwnProperty.call(raw, key);
    const value = raw[key];
    if (!present) { if (consent.required) throw new WebsiteError(400, `${key} is required`, 'invalid'); continue; }
    if (typeof value !== 'boolean') throw new WebsiteError(400, `${key} must be a boolean`, 'invalid');
    if (consent.required && value !== true) throw new WebsiteError(400, `${key} is required`, 'invalid');
    values[key] = value;
  }

  let permission: ValidatedLeadFields['permission'] = null;
  if (spec.permission !== null) {
    const ticked = raw[PERMISSION_FIELD];
    if (ticked !== undefined && typeof ticked !== 'boolean') throw new WebsiteError(400, `${PERMISSION_FIELD} must be a boolean`, 'invalid');
    permission = ticked === true ? spec.permission : false;
  }

  return { values, email, phone, permission };
}

/** Finds the profile this tenant already has for `email`/`phone` (tried in that order), if any. Never
 * matches across tenants — `engage.identifiers`'s one-active-owner constraint is itself per-tenant. */
async function findExistingProfileId(c: PoolClient, orgId: string, email: string | null, phone: string | null): Promise<string | null> {
  for (const [type, value] of [['email', email], ['phone', phone]] as const) {
    if (!value) continue;
    const r = await c.query<{ profile_id: string }>(
      `SELECT profile_id FROM engage.identifiers WHERE organization_id = $1 AND type = $2 AND value_normalized = $3 AND is_active LIMIT 1`,
      [orgId, type, value],
    );
    if (r.rows[0]) return r.rows[0].profile_id;
  }
  return null;
}

/**
 * Matches an existing customer profile by submitted email/phone, or creates a brand-new one — an
 * existing profile is only ever read here, never written to, so a lead can never silently overwrite data
 * a more authoritative source (import, checkout, CRM sync) already put on that profile.
 */
async function matchOrCreateProfile(c: PoolClient, orgId: string, email: string | null, phone: string | null): Promise<string> {
  const existing = await findExistingProfileId(c, orgId, email, phone);
  if (existing) return existing;
  const view = await upsertProfileOn(c, orgId, { externalId: `popup_lead_${randomUUID()}`, email, phone });
  return view.id;
}

export interface LiveCampaignVersion { versionId: string; document: PopupDesignDocument }

/**
 * Loads one specific published version, identified by `versionId` (the one the SDK was actually showing
 * the visitor when they submitted — Phase 8J, a campaign can have several concurrently-live variants, so
 * "the" live version no longer identifies a single row), but only if the campaign is still actually live
 * overall (same status/window condition `popupPublic.ts`'s `loadEligibleCampaigns` uses) and `versionId`
 * really is the current (non-superseded) published version of one of that campaign's variants — a paused,
 * archived, draft, or not-yet/no-longer-scheduled campaign has no live version here, by design, so a
 * leftover client-side form from a page the visitor still has open cannot capture a lead once the admin
 * has taken the campaign off the air. Deliberately NOT filtered to `variant.status = 'running'`: a visitor
 * who already had the form open when an admin paused that exact variant mid-session should still be able
 * to submit it, same as pausing a whole campaign never invalidates a draft already open in an editor tab.
 */
export async function loadLiveCampaignVersion(
  orgId: string, installationId: string, campaignId: string, versionId: string,
): Promise<LiveCampaignVersion | null> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query<{ version_id: string; design_document: unknown }>(
      `SELECT v.id AS version_id, v.design_document
         FROM engage.website_popup_campaigns c
         JOIN engage.website_popup_campaign_variants variant
           ON variant.organization_id = c.organization_id AND variant.campaign_id = c.id
         JOIN engage.website_popup_campaign_versions v
           ON v.organization_id = c.organization_id AND v.variant_id = variant.id AND v.id = $4
          AND v.published_at IS NOT NULL AND v.superseded_at IS NULL
        WHERE c.organization_id = $1 AND c.installation_id = $2 AND c.id = $3
          AND (
            c.status = 'active'
            OR (c.status = 'scheduled' AND c.scheduled_at <= now() AND (c.ends_at IS NULL OR c.ends_at > now()))
          )
        LIMIT 1`,
      [orgId, installationId, campaignId, versionId],
    );
    const row = r.rows[0];
    if (!row) return null;
    const parsed = validatePopupDesign(row.design_document);
    if (!parsed.ok) return null; // defense in depth: a published version is already validated at publish time
    return { versionId: row.version_id, document: parsed.document };
  });
}

export type EmailPermission = 'given' | 'already_given' | 'not_ticked' | 'no_address' | 'unsubscribed';

/**
 * What a form's email permission box means for this customer. Only `given` is new permission. It is refused when:
 *   - the address typed here is not this customer's address (they were found by phone number): the permission is about another one
 *   - the address unsubscribed, was reported undeliverable or belonged to someone whose data was deleted. Anybody can type an
 *     address in a form, so a form does not undo that.
 */
async function emailPermissionOf(c: PoolClient, orgId: string, profileId: string, validated: ValidatedLeadFields): Promise<EmailPermission | null> {
  if (validated.permission === null) return null;
  if (validated.permission === false) return 'not_ticked';
  const { email } = validated;
  if (!email) return 'no_address';
  const at = (await c.query<{ own: boolean; status: string | null; blocked: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM engage.identifiers WHERE organization_id = $1 AND profile_id = $2 AND type = 'email' AND value_normalized = $3 AND is_active) AS own,
            (SELECT CASE WHEN ${WAS_NEVER_GIVEN('cs')} THEN NULL ELSE cs.status END FROM engage.consent_state cs
              WHERE cs.organization_id = $1 AND cs.profile_id = $2 AND cs.channel = 'email' AND cs.purpose = 'marketing') AS status,
            EXISTS (SELECT 1 FROM engage.suppressions WHERE organization_id = $1 AND channel = 'email' AND value_normalized = $3) AS blocked`, [orgId, profileId, email])).rows[0]!;
  if (!at.own) return 'no_address';
  if (at.blocked || at.status === 'revoked' || await isErasedOn(c, orgId, 'email', email)) return 'unsubscribed';
  return at.status === 'granted' ? 'already_given' : 'given';
}

export interface SubmitPopupLeadResult {
  leadId: string; created: boolean;
  /** A journey began, so it is worth looking for work at once. */
  started: boolean;
}

/** Who sent the answers: a known visitor, the id the browser gave this one shown form (old scripts send none), or both. */
export type LeadSubmitter = { visitorId: string; submissionId?: string | null } | { visitorId?: null; submissionId: string };

/** The row id of a submission, so a retry finds the first one. Hashed with where it was sent, so an
 * id made up by a caller can never point at another campaign's or tenant's row. */
function submissionLeadId(orgId: string, installationId: string, campaignId: string, submissionId: string): string {
  const h = createHash('sha256').update([orgId, installationId, campaignId, submissionId].join('|')).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Inserts the lead row (idempotent: the same submission, or the same answers from the same visitor, resolve to the
 * already-created row rather than erroring or duplicating). Other answers of the same browser (somebody else at the same
 * computer, or a corrected address) are saved too; the table holds one row for each visitor and campaign, so without the visitor. Matching/creating
 * the customer profile first only when this is genuinely new. Runs inside its own tenant transaction.
 */
export async function recordPopupLead(
  orgId: string, installationId: string, campaignId: string, versionId: string, submitter: LeadSubmitter,
  validated: ValidatedLeadFields,
): Promise<SubmitPopupLeadResult> {
  const visitorId = submitter.visitorId ?? null;
  const leadId = submitter.submissionId ? submissionLeadId(orgId, installationId, campaignId, submitter.submissionId) : randomUUID();
  return withEngageTenant(orgId, async (c) => {
    const saved = async (): Promise<string | undefined> => (await c.query<{ id: string }>(
      `SELECT id FROM engage.website_popup_leads
        WHERE organization_id = $1 AND installation_id = $2 AND campaign_id = $3
          AND (id = $5 OR (visitor_id = $4 AND ($6::jsonb IS NULL OR fields = $6::jsonb)))`,
      [orgId, installationId, campaignId, visitorId, leadId, submitter.submissionId ? JSON.stringify(validated.values) : null],
    )).rows[0]?.id;
    const existing = await saved();
    if (existing) return { leadId: existing, created: false, started: false };

    const allowed = await consumePopupLeadQuotaOn(c, orgId, installationId, utcDay(), forSite(installationId, popupLeadInstallDayLimit()));
    if (!allowed) throw new WebsiteError(429, 'Daily lead limit reached for this installation', 'quota_exceeded');

    const profileId = await matchOrCreateProfile(c, orgId, validated.email, validated.phone);
    const permission = await emailPermissionOf(c, orgId, profileId, validated);
    const insert = (forVisitor: string | null) => c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_leads (id, organization_id, installation_id, campaign_id, version_id, visitor_id, profile_id, fields, email_permission)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [leadId, orgId, installationId, campaignId, versionId, forVisitor, profileId, JSON.stringify(validated.values), permission],
    );
    let inserted = await insert(visitorId);
    if (!inserted.rows[0] && !(await saved())) inserted = await insert(null);
    if (inserted.rows[0]) {
      // What they read, where and when: the shop has to be able to show it. `text_version` is the published pop-up version, and the
      // one key that also stays when the customer's data is deleted (engage.erased_evidence).
      if (permission === 'given') {
        await recordConsentOn(c, orgId, profileId, {
          channel: 'email', status: 'granted', source: 'web',
          evidence: { via: 'popup', text: validated.permission, text_version: versionId, campaign_id: campaignId, lead_id: leadId },
        });
      }
      return { leadId, created: true, started: await startPopupJourneys(c, orgId, campaignId, profileId, leadId) };
    }

    // Lost the race to a concurrent submission of the same answers — fetch the row it created.
    return { leadId: (await saved())!, created: false, started: false };
  });
}

export interface PopupLeadView {
  id: string; versionId: string; profileId: string; fields: Record<string, unknown>; createdAt: Date;
  /** What became of the email permission box. Null: the form had none, so nothing was asked. */
  emailPermission: EmailPermission | null;
}

/** Admin read path: the captured leads for one campaign, newest first. */
export async function listPopupLeads(orgId: string, installationId: string, campaignId: string): Promise<PopupLeadView[]> {
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query<{ id: string; version_id: string; profile_id: string; fields: Record<string, unknown>; created_at: Date; email_permission: EmailPermission | null }>(
      `SELECT id, version_id, profile_id, fields, created_at, email_permission FROM engage.website_popup_leads
        WHERE organization_id = $1 AND installation_id = $2 AND campaign_id = $3
        ORDER BY created_at DESC LIMIT 1000`,
      [orgId, installationId, campaignId],
    );
    return r.rows.map((row) => ({ id: row.id, versionId: row.version_id, profileId: row.profile_id, fields: row.fields, createdAt: row.created_at, emailPermission: row.email_permission }));
  });
}
