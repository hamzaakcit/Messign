/**
 * Publishes a compiled Email Studio generation as an Engage email template
 * (create or new version), ready for one-off campaigns / the send gate.
 */
import {
  addTemplateVersion,
  createTemplate,
  listTemplates,
  TemplateConflictError,
  TemplateInputError,
  type TemplateView,
  type TemplateVersionView,
} from '../../templates/templates.js';
import { exportGenerationForCampaign, type CampaignReadyEmailPayload } from '../export-for-campaign.js';
import { syncAiEmailStudioHtmlToMarketingContent } from '../../../dal/marketing/content.js';

export interface PublishStudioTemplateResult {
  template: TemplateView;
  version: TemplateVersionView;
  export: CampaignReadyEmailPayload;
  created: boolean;
  marketingContentId: string | null;
}

function studioTemplateKey(projectId: string): string {
  const compact = projectId.replace(/-/g, '').toLowerCase().slice(0, 20);
  return `studio-${compact}`;
}

function ensureUnsubscribe(html: string, plain: string): { html: string; text: string } {
  const hasTag = /\{\{\s*unsubscribe_url\s*\}\}/.test(html) || /\{\{\s*unsubscribe_url\s*\}\}/.test(plain);
  if (hasTag) return { html, text: plain };
  const footer =
    '<p style="font-size:12px;line-height:1.5;color:#78716c;margin-top:24px;">'
    + '<a href="{{unsubscribe_url}}" style="color:#78716c;text-decoration:underline;">Unsubscribe</a>'
    + '</p>';
  const nextHtml = /<\/body>/i.test(html)
    ? html.replace(/<\/body>/i, `${footer}</body>`)
    : `${html}${footer}`;
  const nextText = `${plain.trim()}\n\nUnsubscribe: {{unsubscribe_url}}`.trim();
  return { html: nextHtml, text: nextText };
}

/**
 * Exports the Studio generation (Engage merge tags), upserts an email template under a stable key,
 * and syncs HTML back onto the Lucy marketing_content draft when one exists.
 */
export async function publishStudioEmailAsTemplate(params: {
  organizationId: string;
  userId: string;
  projectId: string;
  versionNumber?: number;
  /** When set, adds a version on this template instead of the studio-* key. */
  templateId?: string;
}): Promise<PublishStudioTemplateResult> {
  const exported = await exportGenerationForCampaign({
    organizationId: params.organizationId,
    projectId: params.projectId,
    versionNumber: params.versionNumber,
  });

  const subject = exported.subjectLine.trim().replace(/[\r\n]+/g, ' ').slice(0, 200) || 'Studio email';
  const ensured = ensureUnsubscribe(exported.htmlBody, exported.plainTextBody || subject);
  const content = { subject, html: ensured.html, text: ensured.text };

  let template: TemplateView;
  let version: TemplateVersionView;
  let created = false;

  if (params.templateId) {
    version = await addTemplateVersion(params.organizationId, params.userId, params.templateId, content);
    const listed = await listTemplates(params.organizationId);
    const found = listed.find((t) => t.id === params.templateId);
    if (!found) throw new TemplateInputError('Template not found after version save');
    template = found;
  } else {
    const key = studioTemplateKey(params.projectId);
    const name = subject.slice(0, 200);
    try {
      const createdRow = await createTemplate(params.organizationId, params.userId, {
        key,
        name,
        ...content,
      });
      template = createdRow.template;
      version = createdRow.version;
      created = true;
    } catch (err) {
      if (!(err instanceof TemplateConflictError)) throw err;
      const listed = await listTemplates(params.organizationId);
      const existing = listed.find((t) => t.key === key && t.channel === 'email');
      if (!existing) throw err;
      version = await addTemplateVersion(params.organizationId, params.userId, existing.id, content);
      template = { ...existing, latestVersion: version.version, name };
    }
  }

  const synced = await syncAiEmailStudioHtmlToMarketingContent({
    organizationId: params.organizationId,
    projectId: params.projectId,
    subjectLine: subject,
    htmlBody: ensured.html,
    plainTextBody: ensured.text,
    engageTemplateId: template.id,
    versionNumber: exported.versionNumber,
  });

  return {
    template,
    version,
    export: {
      ...exported,
      subjectLine: subject,
      htmlBody: ensured.html,
      plainTextBody: ensured.text,
    },
    created,
    marketingContentId: synced?.contentId ?? null,
  };
}
