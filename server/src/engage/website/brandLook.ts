import type { PoolClient } from 'pg';
import { z, maxUnits } from '../../utils/zod.js';
import { withEngageTenant } from '../db.js';
import { logInfo } from '../log.js';
import { WebsiteError } from './errors.js';
import { dress, type PopupPalette } from './popupDress.js';
import { POPUP_FONT_NAMES, type PopupDesignDocument, type PopupNode } from './popupSchema.js';

/**
 * PX-03 (ADR-041): the look of one website. brandReader.ts proposes it from the site itself; only what a person saved is
 * ever used. New pop-ups start with it, from a template, from nothing or from "Write with AI". It is never sent to the
 * AI model, and a pop-up that exists already does not change with it.
 */

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/).transform((v) => v.toLowerCase());
const picture = z.string().trim().check(maxUnits(1000)).refine((v) => { try { return new URL(v).protocol === 'https:'; } catch { return false; } }).nullable();
const brandLook = z.object({
  background: color, text: color, accent: color, button: color, buttonText: color,
  corners: z.enum(['square', 'soft', 'round']),
  font: z.enum(POPUP_FONT_NAMES),
  /** Shown at the top of a centred pop-up. */
  logoUrl: picture,
  /** A square picture, for notifications. */
  iconUrl: picture,
}).strict();
export type BrandLook = z.infer<typeof brandLook>;

/** Null for anything that is not a complete look, so an odd row can never stop a pop-up from being made. */
export function asBrandLook(value: unknown): BrandLook | null {
  const parsed = brandLook.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function loadBrandLook(c: PoolClient, orgId: string, installationId: string): Promise<BrandLook | null> {
  const r = await c.query<{ brand_look: unknown }>(
    `SELECT brand_look FROM engage.website_installations WHERE organization_id = $1 AND id = $2`, [orgId, installationId]);
  if (!r.rows[0]) throw new WebsiteError(404, 'Installation not found', 'not_found');
  return asBrandLook(r.rows[0].brand_look);
}

export async function getBrandLook(orgId: string, installationId: string): Promise<BrandLook | null> {
  return withEngageTenant(orgId, (c) => loadBrandLook(c, orgId, installationId));
}

/** `null` forgets the look: new pop-ups start plain again. */
export async function saveBrandLook(orgId: string, installationId: string, raw: unknown): Promise<BrandLook | null> {
  const look = raw === null ? null : asBrandLook(raw);
  if (raw !== null && !look) throw new WebsiteError(400, 'Invalid look', 'invalid');
  return withEngageTenant(orgId, async (c) => {
    const r = await c.query(
      `UPDATE engage.website_installations SET brand_look = $3::jsonb, updated_at = now() WHERE organization_id = $1 AND id = $2`,
      [orgId, installationId, look ? JSON.stringify(look) : null]);
    if ((r.rowCount ?? 0) === 0) throw new WebsiteError(404, 'Installation not found', 'not_found');
    logInfo('website brand look saved', { organizationId: orgId, installationId, cleared: look === null });
    return look;
  });
}

export function paletteOf(look: BrandLook): PopupPalette {
  return { background: look.background, text: look.text, accent: look.accent, accent_end: null, button: look.button, button_text: look.buttonText, corners: look.corners, font: look.font };
}

/** Dresses a design that has no look yet. What a component already says about itself stays. */
export function applyBrandLook(document: PopupDesignDocument, look: BrandLook): PopupDesignDocument {
  const dressed = dress(paletteOf(look));
  const walk = (node: PopupNode): PopupNode => {
    const children = (node as { children?: PopupNode[] }).children?.map(walk);
    const props = node.type === 'button' && ((node.props as { style?: string }).style ?? 'primary') === 'primary'
      ? { ...dressed.button, ...node.props } : node.props;
    return { ...node, props, ...(children ? { children } : {}) } as PopupNode;
  };
  const root = walk(document.root as PopupNode);
  return { ...document, root: { ...root, props: { ...dressed.root, ...root.props } } } as PopupDesignDocument;
}
