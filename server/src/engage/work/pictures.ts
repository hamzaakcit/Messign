import { withEngageTenant } from '../db.js';
import { rewriteEngageMergeTags } from '../email-studio/exportMergeTags.js';
import type { JourneyDefinition } from '../journeys/definition.js';
import { parseTemplate, renderTemplate, type VariableRef } from '../templates/render.js';
import { PREVIEW_UNSUBSCRIBE_URL, senderNameOn } from '../templates/templates.js';
import { WebsiteError } from '../website/errors.js';
import type { PopupDesignDocument } from '../website/popupSchema.js';
import { loadWhatsappVersionOn } from '../whatsapp/templates.js';
import type { WorkKind } from './list.js';

/**
 * What one thing looks like (LW-11): the little picture in the list and the larger one beside it. It is the thing itself and
 * not a drawing of it, made when a row is about to be seen, so the list does not carry a hundred emails. No customer is in it:
 * where an email greets by name there is an example.
 */
export type WorkPicture =
  | { type: 'email'; subject: string; html: string }
  | { type: 'text'; text: string }
  | { type: 'popup'; format: string; design: PopupDesignDocument }
  | { type: 'notification'; title: string; body: string | null; icon: string | null; image: string | null };

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];
type Get = (c: Tx, orgId: string, id: string) => Promise<WorkPicture | null | undefined>;

const EXAMPLE_NAME = 'Ayşe';
const EXAMPLE_PAGE = 'https://preview.invalid/';
const exampleFor = (name: string): string => (/name|isim/i.test(name) || /ad$/i.test(name) ? EXAMPLE_NAME : /url|link/i.test(name) ? EXAMPLE_PAGE : name.replace(/_/g, ' '));

/** A whole email with examples in it. Null when its text cannot be read (an old design may hold something a template may not). */
function email(subject: string, html: string, sender: string | null): WorkPicture | null {
  try {
    const parsed = parseTemplate({ subject, html });
    const fill = (from: VariableRef['source'], pages: ReadonlySet<string>) => Object.fromEntries(parsed.variables
      .filter((v) => v.source === from && (v.defaultValue === null || pages.has(v.name)))
      .map((v) => [v.name, pages.has(v.name) ? EXAMPLE_PAGE : exampleFor(v.name)]));
    const draw = (pages: ReadonlySet<string>) => renderTemplate(parsed, {
      attributes: fill('attribute', pages), payload: fill('payload', pages), system: { unsubscribe_url: PREVIEW_UNSUBSCRIBE_URL, sender_name: sender ?? 'Your shop' },
    });
    const first = draw(new Set());
    // A variable that is a whole address says so by being refused: an example for those, and the rest stays.
    const out = first.ok ? first : draw(new Set(first.errors.filter((e) => e.code === 'unsafe_url').map((e) => e.variable.replace(/^payload\./, ''))));
    return out.ok && out.html ? { type: 'email', subject: out.subject, html: out.html } : null;
  } catch {
    return null;
  }
}

/** The template an email or a step of an automatic message sends, as it was when that was made. */
async function template(c: Tx, orgId: string, key: string, version: number | null): Promise<WorkPicture | null> {
  const t = (await c.query<{ id: string; channel: 'email' | 'whatsapp' }>(`SELECT id, channel FROM engage.templates WHERE organization_id = $1 AND key = $2`, [orgId, key])).rows[0];
  if (!t) return null;
  if (t.channel === 'whatsapp') {
    const { bodyText, variables } = (await loadWhatsappVersionOn(c, orgId, t.id, version ?? undefined)).content;
    return { type: 'text', text: bodyText.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n: string) => exampleFor(variables.find((v) => v.position === Number(n))?.name ?? '…')) };
  }
  const v = (await c.query<{ subject: string; html: string | null; text_body: string | null }>(
    `SELECT subject, html, text_body FROM engage.template_versions WHERE organization_id = $1 AND template_id = $2 AND ($3::int IS NULL OR version = $3)
      ORDER BY version DESC LIMIT 1`, [orgId, t.id, version])).rows[0];
  if (v?.html) return email(v.subject, v.html, await senderNameOn(c, orgId));
  return v?.text_body ? { type: 'text', text: v.text_body.replace(/\{\{[^}]*\}\}/g, '…') } : null;
}

const notification = (r: { title: string; body?: string | null; icon?: string | null; image?: string | null }): WorkPicture =>
  ({ type: 'notification', title: r.title, body: r.body ?? null, icon: r.icon ?? null, image: r.image ?? null });

/** `undefined`: there is no such thing. `null`: there is, and nothing to draw. */
const PICTURE: Record<WorkKind, Get> = {
  design: async (c, orgId, id) => {
    const p = (await c.query<{ title: string; subject: string | null; html: string | null }>(
      `SELECT p.title, g.copy_deck ->> 'subjectLine' AS subject, g.compiled_html AS html FROM engage.ai_email_projects p
         LEFT JOIN LATERAL (SELECT copy_deck, compiled_html FROM engage.ai_email_generations x WHERE x.organization_id = p.organization_id AND x.project_id = p.id
                             AND x.compiled_html IS NOT NULL ORDER BY x.version_number DESC LIMIT 1) g ON true
        WHERE p.organization_id = $1 AND p.id = $2`, [orgId, id])).rows[0];
    if (!p) return undefined;
    return p.html ? email(rewriteEngageMergeTags(p.subject || p.title), rewriteEngageMergeTags(p.html), await senderNameOn(c, orgId)) : null;
  },
  email: async (c, orgId, id) => {
    const k = (await c.query<{ template_key: string; template_version: number }>(
      `SELECT template_key, template_version FROM engage.campaigns WHERE organization_id = $1 AND id = $2`, [orgId, id])).rows[0];
    return k && template(c, orgId, k.template_key, k.template_version);
  },
  automatic: async (c, orgId, id) => {
    const v = (await c.query<{ definition: JourneyDefinition }>(
      `SELECT definition FROM engage.journey_versions WHERE organization_id = $1 AND journey_id = $2
        ORDER BY activated_at IS NOT NULL AND deactivated_at IS NULL DESC, activated_at DESC NULLS LAST, version DESC LIMIT 1`, [orgId, id])).rows[0];
    if (!v) return undefined;
    const first = v.definition.steps.find((s) => s.type === 'message' || s.type === 'push');
    if (first?.type === 'message') return template(c, orgId, first.template, first.template_version ?? null);
    return first?.type === 'push' ? notification(first) : null;
  },
  popup: async (c, orgId, id) => {
    const v = (await c.query<{ format: string; design_document: PopupDesignDocument }>(
      `SELECT d.format, d.design_document FROM engage.website_popup_campaign_variants v
         JOIN engage.website_popup_campaign_versions d ON d.organization_id = v.organization_id AND d.variant_id = v.id AND (d.published_at IS NULL OR d.superseded_at IS NULL)
        WHERE v.organization_id = $1 AND v.campaign_id = $2
        ORDER BY v.status = 'running' DESC, v.position, d.published_at IS NOT NULL DESC LIMIT 1`, [orgId, id])).rows[0];
    return v && { type: 'popup', format: v.format, design: v.design_document };
  },
  notification: async (c, orgId, id) => {
    const k = (await c.query<{ title: string; body: string | null; icon: string | null; image: string | null }>(
      `SELECT title, body, icon_url AS icon, image_url AS image FROM engage.website_push_campaigns
        WHERE organization_id = $1 AND id = $2 AND journey_version_id IS NULL`, [orgId, id])).rows[0];
    return k && notification(k);
  },
};

export async function pictureOf(orgId: string, kind: WorkKind, id: string): Promise<WorkPicture | null> {
  const picture = await withEngageTenant(orgId, (c) => PICTURE[kind](c, orgId, id));
  if (picture === undefined) throw new WebsiteError(404, 'There is nothing with this id', 'not_found');
  return picture;
}
