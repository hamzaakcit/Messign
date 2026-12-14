import type { PoolClient } from 'pg';
import { withTenantQuery } from '../../middleware/tenantContext.js';
import { eventBus } from '../../events/index.js';
import type { CallerContext, DateRange, PaginatedResult, SortOptions } from '../types.js';
import { reimbursementUsersPk } from '../reimbursementUsersPk.js';
import { paginationClause } from '../helpers.js';
import { upsertContentCalendar } from './contentCalendar.js';
import type { ImageGenerationFields, ImageGenerationMetadata, CarouselSlideImage, ImageVariant } from './instagramTypes.js';
import { toDateOnly } from '../../utils/dateOnly.js';

export { toDateOnly };

async function runInTenant<T>(tenantId: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  return withTenantQuery(tenantId, fn);
}

export interface Content extends ImageGenerationFields {
  id: string;
  organization_id: string | null;
  campaign_id: string | null;
  title: string;
  content_type: string;
  channel: string | null;
  status: string;
  body: string | null;
  body_html: string | null;
  /** Unlayer design JSON for email rows (round-trip with body_html) */
  body_design: Record<string, unknown> | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  published_at: string | null;
  author_id: string | null;
  reviewer_id: string | null;
  tags: string[];
  views: number;
  engagement: number;
  click_throughs: number;
  leads_attributed: number;
  knowledge_doc_id: string | null;
  created_at: string;
  updated_at: string;
  campaign_name?: string | null;
  author_name?: string | null;
  reviewer_name?: string | null;
  truth_validation?: Record<string, unknown> | null;
  truth_validated_at?: string | null;
  brand_voice_check?: Record<string, unknown> | null;
  brand_voice_checked_at?: string | null;
  user_brief?: string | null;
  revision_history?: unknown[];
  /** Meta Graph media id after Instagram publish */
  instagram_media_id?: string | null;
  /** Set when this row was generated via repurpose from another row */
  parent_content_id?: string | null;
  /** Title of parent row (joined in getContentById) */
  parent_title?: string | null;
}

export interface ContentFilters {
  status?: string;
  contentType?: string;
  channel?: string;
  campaignId?: string;
  scheduledDateRange?: DateRange;
  authorId?: string;
  /** List rows where parent_content_id = this id */
  parentContentId?: string;
  brandProfileId?: string;
}

export interface CreateContentInput {
  campaign_id?: string;
  title: string;
  content_type: string;
  channel?: string;
  status?: string;
  body?: string;
  body_html?: string;
  body_design?: Record<string, unknown> | null;
  scheduled_date?: string;
  scheduled_time?: string;
  author_id?: string;
  reviewer_id?: string;
  tags?: string[];
  /** Stored JSON from Product Truth Validator when submitting for review */
  truth_validation?: Record<string, unknown> | null;
  truth_validated_at?: string | null;
  /** Stored JSON from Brand Voice Checker when submitting for review (after truth PASS) */
  brand_voice_check?: Record<string, unknown> | null;
  brand_voice_checked_at?: string | null;
  user_brief?: string | null;
  revision_history?: unknown[];
  image_prompt?: string | null;
  image_url?: string | null;
  reference_image_url?: string | null;
  /** Shop logo placed on generated stills. The image model does not paint it. */
  brand_logo_url?: string | null;
  visual_description?: string | null;
  image_generation_metadata?: ImageGenerationMetadata | null;
  carousel_images?: CarouselSlideImage[] | null;
  image_variants?: ImageVariant[] | null;
  instagram_media_id?: string | null;
  parent_content_id?: string | null;
}

export type UpdateContentInput = Partial<CreateContentInput> & {
  published_at?: string | null;
  views?: number;
  engagement?: number;
  click_throughs?: number;
  leads_attributed?: number;
};

export interface ContentCalendarDay {
  date: string;
  items: Content[];
}

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseRevisionHistory(raw: unknown): unknown[] {
  if (raw == null) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw) as unknown;
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseImageGenerationMetadata(raw: unknown): ImageGenerationMetadata | null {
  if (raw == null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as ImageGenerationMetadata;
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw) as unknown;
      return typeof p === 'object' && p != null ? (p as ImageGenerationMetadata) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function parseCarouselImagesJson(raw: unknown): CarouselSlideImage[] | null {
  if (raw == null) return null;
  const parsed: unknown =
    typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw) as unknown;
          } catch {
            return null;
          }
        })()
      : raw;
  if (!Array.isArray(parsed)) return null;
  const out: CarouselSlideImage[] = [];
  for (const item of parsed) {
    if (item == null || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const url = o.image_url;
    if (typeof url !== 'string' || url.length === 0) continue;
    const idx = o.index;
    const role = o.role;
    const knownRole =
      role === 'cover' || role === 'product' || role === 'detail' || role === 'proof' || role === 'close'
        ? role
        : undefined;
    out.push({
      index: typeof idx === 'number' && Number.isFinite(idx) ? idx : Number(idx) || 0,
      image_url: url,
      prompt: typeof o.prompt === 'string' ? o.prompt : '',
      storage_key: o.storage_key != null ? String(o.storage_key) : null,
      ...(knownRole ? { role: knownRole } : {}),
      ...(typeof o.claim === 'string' ? { claim: o.claim } : {}),
    });
  }
  return out.length > 0 ? out : null;
}

function parseImageVariantsJson(raw: unknown): ImageVariant[] | null {
  if (raw == null) return null;
  const parsed: unknown =
    typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw) as unknown;
          } catch {
            return null;
          }
        })()
      : raw;
  if (!Array.isArray(parsed)) return null;
  const out: ImageVariant[] = [];
  for (const item of parsed) {
    if (item == null || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const id = o.id;
    const imageUrl = o.image_url;
    if (typeof id !== 'string' || typeof imageUrl !== 'string') continue;
    out.push({
      id,
      image_url: imageUrl,
      style_preset: typeof o.style_preset === 'string' ? o.style_preset : 'photoreal',
      prompt: typeof o.prompt === 'string' ? o.prompt : '',
      selected: typeof o.selected === 'boolean' ? o.selected : undefined,
      generated_at:
        typeof o.generated_at === 'string' ? o.generated_at : new Date().toISOString(),
    });
  }
  return out.length > 0 ? out : null;
}

function mapContent(row: Record<string, unknown>): Content {
  return {
    id: String(row.id),
    organization_id: row.organization_id ? String(row.organization_id) : null,
    campaign_id: row.campaign_id ? String(row.campaign_id) : null,
    title: String(row.title),
    content_type: String(row.content_type),
    channel: row.channel ? String(row.channel) : null,
    status: String(row.status),
    body: row.body ? String(row.body) : null,
    body_html: row.body_html ? String(row.body_html) : null,
    body_design:
      row.body_design != null && typeof row.body_design === 'object' && !Array.isArray(row.body_design)
        ? (row.body_design as Record<string, unknown>)
        : null,
    scheduled_date: toDateOnly(row.scheduled_date),
    scheduled_time: row.scheduled_time ? String(row.scheduled_time) : null,
    published_at: row.published_at ? String(row.published_at) : null,
    author_id: row.author_id ? String(row.author_id) : null,
    reviewer_id: row.reviewer_id ? String(row.reviewer_id) : null,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    views: toNumber(row.views),
    engagement: toNumber(row.engagement),
    click_throughs: toNumber(row.click_throughs),
    leads_attributed: toNumber(row.leads_attributed),
    knowledge_doc_id: row.knowledge_doc_id ? String(row.knowledge_doc_id) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    campaign_name: row.campaign_name ? String(row.campaign_name) : null,
    author_name: row.author_name ? String(row.author_name) : null,
    reviewer_name: row.reviewer_name ? String(row.reviewer_name) : null,
    truth_validation: (() => {
      const v = row.truth_validation;
      if (v == null) return null;
      if (typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
      try {
        return JSON.parse(String(v)) as Record<string, unknown>;
      } catch {
        return null;
      }
    })(),
    truth_validated_at: row.truth_validated_at ? String(row.truth_validated_at) : null,
    brand_voice_check: (() => {
      const v = row.brand_voice_check;
      if (v == null) return null;
      if (typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
      try {
        return JSON.parse(String(v)) as Record<string, unknown>;
      } catch {
        return null;
      }
    })(),
    brand_voice_checked_at: row.brand_voice_checked_at ? String(row.brand_voice_checked_at) : null,
    user_brief: row.user_brief != null ? String(row.user_brief) : null,
    revision_history: parseRevisionHistory(row.revision_history),
    image_prompt: row.image_prompt != null ? String(row.image_prompt) : null,
    image_url: row.image_url != null ? String(row.image_url) : null,
    reference_image_url: row.reference_image_url != null ? String(row.reference_image_url) : null,
    brand_logo_url: row.brand_logo_url != null ? String(row.brand_logo_url) : null,
    visual_description: row.visual_description != null ? String(row.visual_description) : null,
    image_generation_metadata: parseImageGenerationMetadata(row.image_generation_metadata),
    carousel_images: parseCarouselImagesJson(row.carousel_images),
    image_variants: parseImageVariantsJson(row.image_variants),
    instagram_media_id: row.instagram_media_id != null ? String(row.instagram_media_id) : null,
    parent_content_id: row.parent_content_id ? String(row.parent_content_id) : null,
    parent_title: row.parent_title != null ? String(row.parent_title) : null,
  };
}

export async function listContent(
  ctx: CallerContext,
  filters?: ContentFilters,
  sort?: SortOptions,
  page: number = 1,
  pageSize: number = 20,
): Promise<PaginatedResult<Content>> {
  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required for listContent');

  return runInTenant(tenantId, async (client) => {
    const conditions: string[] = ['mc.organization_id = $1'];
    const params: unknown[] = [tenantId];
    let idx = 2;

      if (filters?.status) {
      conditions.push(`mc.status = $${idx++}`);
      params.push(filters.status);
    }
    if (filters?.contentType) {
      conditions.push(`mc.content_type = $${idx++}`);
      params.push(filters.contentType);
    }
    if (filters?.channel) {
      conditions.push(`mc.channel = $${idx++}`);
      params.push(filters.channel);
    }
    if (filters?.campaignId) {
      conditions.push(`mc.campaign_id = $${idx++}`);
      params.push(filters.campaignId);
    }
    if (filters?.authorId) {
      conditions.push(`mc.author_id = $${idx++}`);
      params.push(filters.authorId);
    }
    if (filters?.scheduledDateRange?.from) {
      conditions.push(`mc.scheduled_date >= $${idx++}::date`);
      params.push(filters.scheduledDateRange.from);
    }
    if (filters?.scheduledDateRange?.to) {
      conditions.push(`mc.scheduled_date <= $${idx++}::date`);
      params.push(filters.scheduledDateRange.to);
    }
    if (filters?.parentContentId) {
      conditions.push(`mc.parent_content_id = $${idx++}`);
      params.push(filters.parentContentId);
    }
    if (filters?.brandProfileId) {
      conditions.push(`mc.brand_profile_id = $${idx++}`);
      params.push(filters.brandProfileId);
    }

    const whereSQL = conditions.length > 0 ? conditions.join(' AND ') : '1=1';
    const sortColumns: Record<string, string> = {
      title: 'mc.title',
      status: 'mc.status',
      content_type: 'mc.content_type',
      channel: 'mc.channel',
      scheduled_date: 'mc.scheduled_date',
      created: 'mc.created_at',
      engagement: 'mc.engagement',
    };
    const orderBy = sortColumns[sort?.field ?? 'scheduled_date'] ?? 'mc.scheduled_date';
    const direction = sort?.direction === 'asc' ? 'ASC' : 'DESC';

    const countResult = await client.query<{ count: string }>(
      `SELECT COUNT(*)::int AS count
       FROM marketing_content mc
       WHERE ${whereSQL}`,
      params,
    );
    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    const pg = paginationClause(page, pageSize, idx);
    const result = await client.query(
      `SELECT
         mc.*,
         c.name AS campaign_name,
         au.full_name AS author_name,
         rv.full_name AS reviewer_name
       FROM marketing_content mc
       LEFT JOIN marketing_campaigns c ON c.id = mc.campaign_id
       LEFT JOIN reimbursement_users au ON au.id = mc.author_id
       LEFT JOIN reimbursement_users rv ON rv.id = mc.reviewer_id
       WHERE ${whereSQL}
       ORDER BY ${orderBy} ${direction} NULLS LAST, mc.created_at DESC
       ${pg.clause}`,
      [...params, ...pg.params],
    );

    return {
      data: result.rows.map((row) => mapContent(row as Record<string, unknown>)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  });
}

/** Strip tags for short excerpts (email HTML preview for AI context). */
export function excerptFromEmailContent(
  body: string | null,
  body_html: string | null,
  maxLen = 400,
): string {
  const raw = (body?.trim() || stripHtmlSimple(body_html ?? '')).trim();
  if (!raw) return '';
  if (raw.length <= maxLen) return raw;
  return `${raw.slice(0, maxLen - 1)}…`;
}

function stripHtmlSimple(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface EmailContentVisualRef {
  id: string;
  title: string;
  status: string;
  updated_at: string;
  excerpt: string;
  has_design: boolean;
  has_html: boolean;
}

/**
 * Recent email rows with saved visual (Unlayer design or HTML) for strategist prior context / template tools.
 */
export async function listRecentEmailContentWithVisuals(
  ctx: CallerContext,
  options: { limit?: number; excludeContentId?: string | null } = {},
): Promise<EmailContentVisualRef[]> {
  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required for listRecentEmailContentWithVisuals');

  const limit = Math.min(20, Math.max(1, options.limit ?? 8));
  const excludeId = options.excludeContentId?.trim() || null;

  return runInTenant(tenantId, async (client) => {
    const params: unknown[] = [tenantId, limit];
    let excludeSql = '';
    if (excludeId) {
      excludeSql = ' AND mc.id <> $3::uuid';
      params.push(excludeId);
    }
    const result = await client.query(
      `SELECT mc.id, mc.title, mc.status, mc.updated_at::text AS updated_at,
              mc.body, mc.body_html, mc.body_design
       FROM marketing_content mc
       WHERE mc.organization_id = $1::uuid
         AND LOWER(TRIM(COALESCE(mc.channel, ''))) = 'email'
         AND (
           (mc.body_design IS NOT NULL AND COALESCE(mc.body_design::text, '') NOT IN ('', '{}', 'null'))
           OR (mc.body_html IS NOT NULL AND LENGTH(TRIM(mc.body_html)) > 0)
         )
         ${excludeSql}
       ORDER BY mc.updated_at DESC NULLS LAST
       LIMIT $2`,
      params,
    );
    return result.rows.map((row) => {
      const r = row as Record<string, unknown>;
      const body = r.body != null ? String(r.body) : null;
      const bodyHtml = r.body_html != null ? String(r.body_html) : null;
      const bd = r.body_design;
      const hasDesign =
        bd != null &&
        typeof bd === 'object' &&
        !Array.isArray(bd) &&
        Object.keys(bd as object).length > 0;
      return {
        id: String(r.id),
        title: String(r.title ?? ''),
        status: String(r.status ?? ''),
        updated_at: String(r.updated_at ?? ''),
        excerpt: excerptFromEmailContent(body, bodyHtml, 400),
        has_design: hasDesign,
        has_html: !!(bodyHtml && bodyHtml.trim().length > 0),
      };
    });
  });
}

export async function getContentById(ctx: CallerContext, contentId: string): Promise<Content | null> {
  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required for getContentById');

  return runInTenant(tenantId, async (client) => {
    const result = await client.query(
      `SELECT
         mc.*,
         c.name AS campaign_name,
         au.full_name AS author_name,
         rv.full_name AS reviewer_name,
         parent_mc.title AS parent_title
       FROM marketing_content mc
       LEFT JOIN marketing_campaigns c ON c.id = mc.campaign_id
       LEFT JOIN reimbursement_users au ON au.id = mc.author_id
       LEFT JOIN reimbursement_users rv ON rv.id = mc.reviewer_id
       LEFT JOIN marketing_content parent_mc
         ON parent_mc.id = mc.parent_content_id
        AND parent_mc.organization_id = mc.organization_id
       WHERE mc.id = $1
         AND mc.organization_id = $2
       LIMIT 1`,
      [contentId, tenantId],
    );
    return result.rows[0] ? mapContent(result.rows[0] as Record<string, unknown>) : null;
  });
}

export async function createContent(ctx: CallerContext, data: CreateContentInput): Promise<Content> {
  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required for createContent');

  return runInTenant(tenantId, async (client) => {
    const row = await insertContent(client, tenantId, ctx, data);
    return (await getContentById(ctx, row.id)) ?? row;
  });
}

async function insertContent(client: PoolClient, tenantId: string, ctx: CallerContext, data: CreateContentInput): Promise<Content> {
  const result = await client.query(
      `INSERT INTO marketing_content (
         organization_id, campaign_id, title, content_type, channel, status, body,
         body_html, body_design, scheduled_date, scheduled_time, author_id, reviewer_id, tags,
         truth_validation, truth_validated_at, brand_voice_check, brand_voice_checked_at,
         user_brief, revision_history,
         image_prompt, image_url, reference_image_url, visual_description, image_generation_metadata, instagram_media_id,
         parent_content_id, tenant_id
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)
       RETURNING *`,
      [
        tenantId,
        data.campaign_id ?? null,
        data.title,
        data.content_type,
        data.channel ?? null,
        data.status ?? 'idea',
        data.body ?? null,
        data.body_html ?? null,
        data.body_design ?? null,
        data.scheduled_date ?? null,
        data.scheduled_time ?? null,
        data.author_id ?? reimbursementUsersPk(ctx),
        data.reviewer_id ?? null,
        JSON.stringify(data.tags ?? []),
        data.truth_validation ?? null,
        data.truth_validated_at ?? null,
        data.brand_voice_check ?? null,
        data.brand_voice_checked_at ?? null,
        data.user_brief ?? null,
        data.revision_history != null ? JSON.stringify(data.revision_history) : '[]',
        data.image_prompt ?? null,
        data.image_url ?? null,
        data.reference_image_url ?? null,
        data.visual_description ?? null,
        data.image_generation_metadata ?? null,
        data.instagram_media_id ?? null,
        data.parent_content_id ?? null,
        tenantId,
      ],
    );
  return mapContent(result.rows[0] as Record<string, unknown>);
}

interface LucyDraft {
  offer: Content;
  draft: Content;
}

async function readLucyDraft(client: PoolClient, tenantId: string, ctx: CallerContext, requestId: string): Promise<LucyDraft | null> {
  const result = await client.query(
    `SELECT offer.*, to_jsonb(child) AS studio_child
      FROM marketing_content AS offer
      JOIN marketing_content AS child ON child.parent_content_id = offer.id AND child.organization_id = offer.organization_id
      WHERE offer.organization_id = $1 AND offer.author_id = $2 AND offer.content_type = 'offer'
        AND offer.tags ? $3 AND child.tags ? $3 LIMIT 1`,
    [tenantId, reimbursementUsersPk(ctx), `lucy-draft:${requestId}`],
  );
  const row = result.rows[0];
  return row ? { offer: mapContent(row), draft: mapContent(row.studio_child) } : null;
}

export async function getLucyDraft(ctx: CallerContext, requestId: string): Promise<LucyDraft | null> {
  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required for Lucy Studio');
  return runInTenant(tenantId, (client) => readLucyDraft(client, tenantId, ctx, requestId));
}

/** A Studio draft and its offer appear together, even when a write is retried. */
export async function createLucyDraft(
  ctx: CallerContext,
  requestId: string,
  offerData: CreateContentInput,
  draftData: CreateContentInput,
): Promise<LucyDraft> {
  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required for Lucy Studio');
  const requestTag = `lucy-draft:${requestId}`;
  return runInTenant(tenantId, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${tenantId}:${ctx.userId}:${requestTag}`]);
    const existing = await readLucyDraft(client, tenantId, ctx, requestId);
    if (existing) return existing;
    const offer = await insertContent(client, tenantId, ctx, {
      ...offerData, status: 'draft', channel: 'internal', content_type: 'offer',
      tags: [...(offerData.tags ?? []), requestTag],
    });
    const draft = await insertContent(client, tenantId, ctx, {
      ...draftData, status: 'draft', parent_content_id: offer.id,
      tags: [...(draftData.tags ?? []), requestTag],
    });
    return { offer, draft };
  });
}

/** What publishing to Instagram needs from a content row. */
export interface InstagramShareSource {
  id: string;
  channel: string | null;
  status: string;
  body: string | null;
  image_url: string | null;
  carousel_images: unknown;
  tags: string[];
  instagram_media_id: string | null;
}

export async function getInstagramShareSource(organizationId: string, id: string): Promise<InstagramShareSource | null> {
  return runInTenant(organizationId, async (client) => {
    const result = await client.query(`SELECT id, channel, status, body, image_url, carousel_images, tags, instagram_media_id
      FROM marketing_content WHERE id = $1 AND organization_id = $2`, [id, organizationId]);
    const row = result.rows[0] as InstagramShareSource | undefined;
    return row ? { ...row, tags: Array.isArray(row.tags) ? row.tags : [] } : null;
  });
}

/**
 * Adds an Instagram publishing state tag only when no tag with the same prefix exists, so two requests cannot both
 * hold it. State lives in tags: `ig-container:<fingerprint>:<id>` and `ig-claim:<epoch ms>`.
 */
export async function addInstagramStateTag(organizationId: string, id: string, prefix: string, value: string): Promise<boolean> {
  return runInTenant(organizationId, async (client) => {
    const result = await client.query(`UPDATE marketing_content
      SET tags = COALESCE(tags, '[]'::jsonb) || jsonb_build_array($3::text || $4::text), updated_at = NOW()
      WHERE id = $1 AND organization_id = $2 AND instagram_media_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(tags, '[]'::jsonb)) AS t(tag) WHERE starts_with(t.tag, $3))`,
    [id, organizationId, prefix, value]);
    return result.rowCount === 1;
  });
}

export async function removeInstagramStateTags(organizationId: string, id: string, prefixes: string[]): Promise<void> {
  await runInTenant(organizationId, async (client) => {
    await client.query(`UPDATE marketing_content
      SET tags = (SELECT COALESCE(jsonb_agg(t.tag), '[]'::jsonb) FROM jsonb_array_elements_text(COALESCE(tags, '[]'::jsonb)) AS t(tag)
                  WHERE NOT EXISTS (SELECT 1 FROM unnest($3::text[]) AS p(prefix) WHERE starts_with(t.tag, p.prefix))),
          updated_at = NOW()
      WHERE id = $1 AND organization_id = $2`, [id, organizationId, prefixes]);
  });
}

export async function markInstagramPublished(organizationId: string, id: string, mediaId: string, statePrefixes: string[]): Promise<void> {
  await runInTenant(organizationId, async (client) => {
    await client.query(`UPDATE marketing_content
      SET status = 'published', published_at = COALESCE(published_at, NOW()), instagram_media_id = $3,
          tags = (SELECT COALESCE(jsonb_agg(t.tag), '[]'::jsonb) FROM jsonb_array_elements_text(COALESCE(tags, '[]'::jsonb)) AS t(tag)
                  WHERE NOT EXISTS (SELECT 1 FROM unnest($4::text[]) AS p(prefix) WHERE starts_with(t.tag, p.prefix))),
          updated_at = NOW()
      WHERE id = $1 AND organization_id = $2`, [id, organizationId, mediaId, statePrefixes]);
  });
}

export async function updateContent(
  ctx: CallerContext,
  contentId: string,
  data: UpdateContentInput,
): Promise<Content> {
  const fields: Array<[string, unknown]> = [
    ['campaign_id', data.campaign_id],
    ['title', data.title],
    ['content_type', data.content_type],
    ['channel', data.channel],
    ['status', data.status],
    ['body', data.body],
    ['body_html', data.body_html],
    ['body_design', data.body_design],
    ['scheduled_date', data.scheduled_date],
    ['scheduled_time', data.scheduled_time],
    ['author_id', data.author_id],
    ['reviewer_id', data.reviewer_id],
    ['published_at', data.published_at],
    ['views', data.views],
    ['engagement', data.engagement],
    ['click_throughs', data.click_throughs],
    ['leads_attributed', data.leads_attributed],
  ];
  if (data.tags !== undefined) {
    fields.push(['tags', JSON.stringify(data.tags)]);
  }
  if (data.truth_validation !== undefined) {
    fields.push(['truth_validation', data.truth_validation ?? null]);
  }
  if (data.truth_validated_at !== undefined) {
    fields.push(['truth_validated_at', data.truth_validated_at]);
  }
  if (data.brand_voice_check !== undefined) {
    fields.push(['brand_voice_check', data.brand_voice_check ?? null]);
  }
  if (data.brand_voice_checked_at !== undefined) {
    fields.push(['brand_voice_checked_at', data.brand_voice_checked_at]);
  }
  if (data.user_brief !== undefined) {
    fields.push(['user_brief', data.user_brief ?? null]);
  }
  if (data.revision_history !== undefined) {
    fields.push(['revision_history', JSON.stringify(data.revision_history ?? [])]);
  }
  if (data.image_prompt !== undefined) {
    fields.push(['image_prompt', data.image_prompt ?? null]);
  }
  if (data.image_url !== undefined) {
    fields.push(['image_url', data.image_url ?? null]);
  }
  if (data.reference_image_url !== undefined) {
    fields.push(['reference_image_url', data.reference_image_url ?? null]);
  }
  if (data.brand_logo_url !== undefined) {
    fields.push(['brand_logo_url', data.brand_logo_url ?? null]);
  }
  if (data.visual_description !== undefined) {
    fields.push(['visual_description', data.visual_description ?? null]);
  }
  if (data.image_generation_metadata !== undefined) {
    fields.push(['image_generation_metadata', data.image_generation_metadata ?? null]);
  }
  if (data.carousel_images !== undefined) {
    fields.push(['carousel_images', data.carousel_images ? JSON.stringify(data.carousel_images) : null]);
  }
  if (data.image_variants !== undefined) {
    fields.push(['image_variants', data.image_variants ? JSON.stringify(data.image_variants) : null]);
  }
  if (data.instagram_media_id !== undefined) {
    fields.push(['instagram_media_id', data.instagram_media_id ?? null]);
  }
  if (data.parent_content_id !== undefined) {
    fields.push(['parent_content_id', data.parent_content_id ?? null]);
  }

  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;
  for (const [field, value] of fields) {
    if (value !== undefined) {
      sets.push(`${field} = $${idx++}`);
      params.push(value);
    }
  }
  sets.push('updated_at = NOW()');
  params.push(contentId);

  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required for updateContent');
  params.push(tenantId);
  const idParam = idx;
  const orgParam = idx + 1;

  return runInTenant(tenantId, async (client) => {
    const result = await client.query(
      `UPDATE marketing_content
       SET ${sets.join(', ')}
       WHERE id = $${idParam}
         AND organization_id = $${orgParam}
       RETURNING *`,
      params,
    );
    if (!result.rows[0]) throw new Error('Content not found');
    return (await getContentById(ctx, contentId)) ?? mapContent(result.rows[0] as Record<string, unknown>);
  });
}

/**
 * Hands approved content to the publisher. The publisher (marketingPublisherService) only sends calendar rows with
 * status `scheduled` whose `scheduled_at` has passed, so both publish and schedule write that row. The publisher
 * marks the content `published` once the channel accepts it.
 */
async function queueForPublisher(ctx: CallerContext, content: Content, scheduledAtIso: string): Promise<Content> {
  if (content.tags.includes('ig_format:reel')) throw new Error('Share the finished video from the Reel video panel.');
  const tenantId = ctx.organizationId;
  if (!tenantId) throw new Error('Tenant context required to queue content for publishing');
  if (!content.channel) throw new Error('Content needs a channel before it can be published.');
  await runInTenant(tenantId, (client) =>
    upsertContentCalendar(
      client,
      tenantId,
      content.id,
      content.campaign_id ?? null,
      scheduledAtIso,
      content.channel as string,
      'scheduled',
    ),
  );
  return updateContent(ctx, content.id, { status: 'scheduled' });
}

export async function publishContent(ctx: CallerContext, contentId: string): Promise<Content> {
  const content = await getContentById(ctx, contentId);
  if (!content) throw new Error('Content not found');
  if (content.status !== 'approved') throw new Error('Content must be approved before it can be published.');
  return queueForPublisher(ctx, content, new Date().toISOString());
}

export async function scheduleContent(
  ctx: CallerContext,
  contentId: string,
  date: string,
  time?: string,
): Promise<Content> {
  const content = await getContentById(ctx, contentId);
  if (!content) throw new Error('Content not found');
  if (content.status !== 'approved') throw new Error('Content must be approved before it can be scheduled.');
  const scheduledAtIso = new Date(`${date}T${time ?? '09:00'}:00Z`).toISOString();
  const queued = await queueForPublisher(ctx, content, scheduledAtIso);
  await updateContent(ctx, contentId, { scheduled_date: date, scheduled_time: time });
  eventBus.emit('marketing.content.scheduled', {
    contentId: queued.id,
    title: queued.title,
    scheduledFor: time ? `${date}T${time}` : date,
  });
  return getContentById(ctx, contentId) as Promise<Content>;
}

export async function getCalendarView(
  ctx: CallerContext,
  month: number,
  year: number,
): Promise<ContentCalendarDay[]> {
  const monthValue = String(month).padStart(2, '0');
  const startDate = `${year}-${monthValue}-01`;
  // The last day of the month, as local parts: toISOString() of local midnight is the day before east of UTC.
  const endDate = `${year}-${monthValue}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
  const content = await listContent(
    ctx,
    { scheduledDateRange: { from: startDate, to: endDate } },
    { field: 'scheduled_date', direction: 'asc' },
    1,
    500,
  );

  const grouped = new Map<string, Content[]>();
  for (const item of content.data) {
    const key = item.scheduled_date ?? startDate;
    const list = grouped.get(key) ?? [];
    list.push(item);
    grouped.set(key, list);
  }

  return Array.from(grouped.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, items]) => ({ date, items }));
}

export interface SyncAiEmailStudioHtmlInput {
  organizationId: string;
  projectId: string;
  subjectLine: string;
  htmlBody: string;
  plainTextBody: string;
  /** Optional Engage template id stamped into body_design after publish. */
  engageTemplateId?: string;
  versionNumber?: number;
}

/**
 * Writes compiled Email Studio HTML onto the matching Lucy `marketing_content` email row
 * (linked via `body_design.ai_email_project_id`). Safe no-op when no draft exists yet.
 */
export async function syncAiEmailStudioHtmlToMarketingContent(
  input: SyncAiEmailStudioHtmlInput,
): Promise<{ contentId: string } | null> {
  const orgId = input.organizationId.trim();
  const projectId = input.projectId.trim();
  if (!orgId || !projectId) return null;

  const subject = input.subjectLine.trim().replace(/[\r\n]+/g, ' ').slice(0, 200) || 'Studio email';
  const html = input.htmlBody;
  const text = input.plainTextBody.trim() || subject;

  return runInTenant(orgId, async (client) => {
    const found = await client.query<{ id: string; body_design: Record<string, unknown> | null }>(
      `SELECT id, body_design
         FROM marketing_content
        WHERE organization_id = $1
          AND channel = 'email'
          AND body_design->>'ai_email_project_id' = $2
        ORDER BY updated_at DESC
        LIMIT 1`,
      [orgId, projectId],
    );
    const row = found.rows[0];
    if (!row) return null;

    const prev = row.body_design && typeof row.body_design === 'object' ? row.body_design : {};
    const nextDesign: Record<string, unknown> = {
      ...prev,
      generatorSource: 'ai-email-studio',
      ai_email_project_id: projectId,
      ...(input.versionNumber != null ? { ai_email_version: input.versionNumber } : {}),
      ...(input.engageTemplateId ? { engage_template_id: input.engageTemplateId } : {}),
      synced_at: new Date().toISOString(),
    };

    await client.query(
      `UPDATE marketing_content
          SET title = $1,
              body = $2,
              body_html = $3,
              body_design = $4::jsonb,
              updated_at = NOW()
        WHERE id = $5 AND organization_id = $6`,
      [subject, text, html, JSON.stringify(nextDesign), row.id, orgId],
    );
    return { contentId: row.id };
  });
}
