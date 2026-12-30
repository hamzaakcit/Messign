import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';
import type { PopupCampaign, PopupVariant } from '../websiteApi';
import { formatTime } from '../ui';
import { structurallyEqual } from './documentEquality';

/**
 * What visitors get next to what was saved (PX-19, A5). Saving never changes a live pop-up, only publishing does
 * (ADR-027), and the server opens a new draft right after each publish. So two different row ids say nothing: only the
 * designs themselves tell whether something waits to be published.
 */

/** Layer names are for the editor and are taken out on publishing; an empty list of children is the same as none. */
function forVisitors({ name: _name, children, ...node }: PopupNode & { name?: unknown }): unknown {
  return children && children.length > 0 ? { ...node, children: children.map(forVisitors) } : node;
}

export function looksTheSame(a: PopupDesignDocument, b: PopupDesignDocument): boolean {
  return structurallyEqual({ ...a, root: forVisitors(a.root) }, { ...b, root: forVisitors(b.root) });
}

/** False for a variant that was never published: it has nothing its changes could differ from. */
export function hasChanges({ draft, current }: Pick<PopupVariant, 'draft' | 'current'>): boolean {
  return current !== null && (draft.format !== current.format || !looksTheSame(draft.designDocument, current.designDocument));
}

/** When visitors get the published version: now, at the start, or after "Resume". Null: not at all as things are. */
export type Shown = 'now' | 'at_start' | 'on_resume';
export function shownWhen(campaign: Pick<PopupCampaign, 'status' | 'scheduledAt' | 'endsAt'>, now = Date.now()): Shown | null {
  if (campaign.endsAt && Date.parse(campaign.endsAt) <= now) return null;
  if (campaign.status === 'active') return 'now';
  if (campaign.status === 'scheduled') return campaign.scheduledAt && Date.parse(campaign.scheduledAt) <= now ? 'now' : 'at_start';
  return campaign.status === 'paused' ? 'on_resume' : null;
}

/** The variants visitors get whose saved changes are not published. */
export function waitingToPublish(campaign: PopupCampaign): PopupVariant[] {
  return shownWhen(campaign) === null ? [] : campaign.variants.filter((v) => v.status === 'running' && hasChanges(v));
}

export function waitingText(shown: Shown, publishedAt: string | null, variant?: string): string {
  const version = `the version${variant ? ` of “${variant}”` : ''} you published ${publishedAt ? formatTime(publishedAt) : 'earlier'}`;
  if (shown === 'now') return `Visitors still see ${version}. Your changes are not live yet.`;
  return `${shown === 'at_start' ? 'When it starts' : 'When you resume it'}, visitors get ${version}. Your later changes are not in it.`;
}
export const PUBLISHED_TEXT: Record<Shown, string> = {
  now: 'Published. Visitors see this version from their next page on.',
  at_start: 'Published. Visitors get this version when it starts.',
  on_resume: 'Published. Visitors get this version when you resume it.',
};
