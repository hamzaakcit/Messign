import { listCodeLists } from '../codes/codes.js';
import { withEngageTenant } from '../db.js';
import { createTemplate, listTemplates, TemplateConflictError } from '../templates/templates.js';
import { WebsiteError } from '../website/errors.js';
import { leadSpecFor } from '../website/popupLeads.js';
import type { PopupDesignDocument } from '../website/popupSchema.js';
import { createJourney, JourneyConflictError } from './journeys.js';

/**
 * "Send a code after sign-up" (PX-11, ADR-050): the ready-made journey behind a pop-up form.
 *
 *   someone sends the form -> may we email them? -> a code of their own -> the email with it
 *     -> until some days before the code ends -> a reminder; an order at any moment ends it
 *
 * Like the cart journey (WP-18), setting it up makes the emails that are missing and the journey as a draft. A person reads the
 * emails, and an admin approves and activates it in Journeys.
 */

export const signupJourneyKey = (popupId: string): string => `signup-code-${popupId.slice(0, 8)}`;

const footer = '<p style="font-size:12px;color:#666">Bu e-postaları almak istemiyorsanız <a href="{{unsubscribe_url}}">abonelikten çıkabilirsiniz</a>.</p>';
const code = '<p style="font-size:24px;font-weight:bold;letter-spacing:2px">{{payload.code}}</p>';
const hello = '<p>Merhaba {{first_name | default: "değerli müşterimiz"}},</p>';
export const SIGNUP_TEMPLATES = {
  'signup-code': {
    name: 'Kayıt kodu', subject: 'İndirim kodunuz: {{payload.code}}',
    html: `${hello}<p>Kaydolduğunuz için teşekkürler. İndirim kodunuz:</p>${code}<p>Kod size özeldir ve bir kez kullanılır. Son kullanım günü: {{payload.code_ends}}.</p>${footer}`,
  },
  'signup-code-reminder': {
    name: 'Kayıt kodu hatırlatma', subject: 'İndirim kodunuzun süresi doluyor',
    html: `${hello}<p>İndirim kodunuzu henüz kullanmadıysanız hatırlatmak istedik:</p>${code}<p>Son kullanım günü: {{payload.code_ends}}.</p>${footer}`,
  },
  'signup-code-no-end': {
    name: 'Kayıt kodu (süresiz)', subject: 'İndirim kodunuz: {{payload.code}}',
    html: `${hello}<p>Kaydolduğunuz için teşekkürler. İndirim kodunuz:</p>${code}<p>Kod size özeldir ve bir kez kullanılır.</p>${footer}`,
  },
} as const;

export function signupCodeDefinition(o: { website: string; popup: string; list: string; ends: boolean; reminderDays: number | null }) {
  const reminder = o.ends && o.reminderDays !== null ? [
    { id: 'wait-for-end', type: 'wait_code_end', days_before: o.reminderDays, at_local_time: '10:00' },
    { id: 'remind', type: 'message', channel: 'email', template: 'signup-code-reminder', purpose: 'marketing' },
  ] : [];
  return {
    trigger: { type: 'popup_answered', website: o.website, popup: o.popup },
    exit_when: [{ event: 'order_completed' }],
    re_entry: 'never',
    holdout_percent: 0,
    steps: [
      // Whoever may not be emailed gets no code: it would be used up without anybody knowing it.
      { id: 'may-we-email', type: 'branch', branches: [{ when: { field: 'reachable.email', op: 'eq', value: true }, next: 'give-code' }], otherwise: 'done' },
      { id: 'give-code', type: 'code', list: o.list },
      { id: 'send-code', type: 'message', channel: 'email', template: o.ends ? 'signup-code' : 'signup-code-no-end', purpose: 'marketing' },
      ...reminder,
      { id: 'done', type: 'exit' },
    ],
  };
}

export interface SignupCode {
  /** What the form asks: from the published design, or from the draft when nothing is published yet. */
  asks: { email: boolean; permission: boolean };
  journey: { id: string; running: boolean } | null;
  /** Customers that entered the journey, and the codes it gave them. */
  entered: number; codes: number;
}

export function getSignupCode(orgId: string, installationId: string, popupId: string): Promise<SignupCode> {
  return withEngageTenant(orgId, async (c) => {
    const popup = (await c.query<{ design_document: PopupDesignDocument | null }>(
      `SELECT (SELECT v.design_document FROM engage.website_popup_campaign_versions v
                WHERE v.organization_id = k.organization_id AND v.campaign_id = k.id AND v.superseded_at IS NULL
                ORDER BY v.published_at IS NOT NULL DESC, v.version LIMIT 1) AS design_document
         FROM engage.website_popup_campaigns k WHERE k.organization_id = $1 AND k.installation_id = $2 AND k.id = $3`, [orgId, installationId, popupId])).rows[0];
    if (!popup) throw new WebsiteError(404, 'Campaign not found', 'not_found');
    const spec = popup.design_document ? leadSpecFor(popup.design_document) : null;
    const j = (await c.query<{ id: string; running: boolean; entered: number; codes: number }>(
      `SELECT j.id,
              EXISTS (SELECT 1 FROM engage.journey_versions v WHERE v.organization_id = j.organization_id AND v.journey_id = j.id AND v.activated_at IS NOT NULL AND v.deactivated_at IS NULL) AS running,
              (SELECT count(*) FROM engage.enrollments e WHERE e.organization_id = j.organization_id AND e.journey_id = j.id)::int AS entered,
              (SELECT count(*) FROM engage.enrollments e JOIN engage.enrollment_steps s ON s.organization_id = e.organization_id AND s.enrollment_id = e.id
                WHERE e.organization_id = j.organization_id AND e.journey_id = j.id AND s.step_type = 'code' AND s.outcome = 'given')::int AS codes
         FROM engage.journeys j WHERE j.organization_id = $1 AND j.key = $2`, [orgId, signupJourneyKey(popupId)])).rows[0];
    return {
      asks: { email: spec?.fields.some((x) => x.type === 'email_field') ?? false, permission: spec !== null && spec.permission !== null },
      journey: j ? { id: j.id, running: j.running } : null, entered: j?.entered ?? 0, codes: j?.codes ?? 0,
    };
  });
}

export async function setUpSignupCode(
  orgId: string, userId: string, installationId: string, popupId: string, raw: { listId?: unknown; reminderDays?: unknown },
): Promise<SignupCode> {
  const { journey } = await getSignupCode(orgId, installationId, popupId); // 404 for another shop's pop-up
  if (journey) throw new WebsiteError(409, 'This pop-up already has a journey that sends codes. Change it in Journeys', 'already_there');
  const reminderDays = raw.reminderDays ?? null;
  if (reminderDays !== null && !(Number.isInteger(reminderDays) && (reminderDays as number) >= 0 && (reminderDays as number) <= 60)) throw new WebsiteError(400, 'Remind 0 to 60 days before the end', 'invalid');
  const list = (await listCodeLists(orgId)).find((l) => l.id === raw.listId);
  if (!list) throw new WebsiteError(400, 'Choose a code list', 'invalid');
  const definition = signupCodeDefinition({
    website: installationId, popup: popupId, list: list.id, ends: list.validDays !== null || list.endsOn !== null, reminderDays: reminderDays as number | null });
  const wanted = definition.steps.flatMap((s) => ('template' in s ? [s.template as keyof typeof SIGNUP_TEMPLATES] : []));
  const existing = new Set((await listTemplates(orgId)).map((t) => t.key));
  try {
    for (const key of wanted) if (!existing.has(key)) await createTemplate(orgId, userId, { key, ...SIGNUP_TEMPLATES[key] });
    await createJourney(orgId, userId, { key: signupJourneyKey(popupId), name: 'Kayıt kodu', definition });
  } catch (err) {
    if (err instanceof JourneyConflictError || err instanceof TemplateConflictError) throw new WebsiteError(409, 'Someone set this up at the same moment', 'already_there');
    throw err;
  }
  return getSignupCode(orgId, installationId, popupId);
}
