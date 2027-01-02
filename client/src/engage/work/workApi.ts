import { fetchAPI } from '@/lib/apiCore';
import type { PopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import type { PopupFormat } from '../websiteApi';

/** The one list of everything a shop makes (LW-11, ADR-070). Mirrors server/src/engage/work, which says what each part means. */

export type WorkKind = 'design' | 'email' | 'automatic' | 'popup' | 'notification';
export type WorkState = 'making' | 'failed' | 'draft' | 'stuck' | 'later' | 'going' | 'on' | 'off' | 'sent' | 'ended' | 'stopped' | 'not_sent';
export interface WorkItem {
  kind: WorkKind; id: string; name: string; state: WorkState; channel: 'email' | 'whatsapp' | 'push' | null;
  at: string | null; endsAt: string | null; changed: boolean;
  site: { id: string; origin: string } | null; hidden: 'website_off' | 'website_unverified' | 'website_test_mode' | null;
  journeyId: string | null; audience: number | null; compared: boolean; templateId: string | null; segmentId: string | null;
  asks: boolean; ready: 'welcome' | 'cart' | null;
}
export interface Work { items: WorkItem[]; pushHold: 'send_mode_off' | 'send_mode_sandbox' | 'tenant_send_disabled' | null; more: boolean }
export type WorkPicture =
  | { type: 'email'; subject: string; html: string }
  | { type: 'text'; text: string }
  | { type: 'popup'; format: PopupFormat; design: PopupDesignDocument }
  | { type: 'notification'; title: string; body: string | null; icon: string | null; image: string | null };
/** `people` got or saw it, `acted` answered or pressed it; each in all and in the last seven days. */
export interface WorkNumber { people: number; week: number; waiting: number; acted: number; actedWeek: number }

export type WorkRef = Pick<WorkItem, 'kind' | 'id'>;
export const keyOf = ({ kind, id }: WorkRef): string => `${kind}-${id}`;
const path = ({ kind, id }: WorkRef, what: string): string => `/engage/work/${kind}/${encodeURIComponent(id)}/${what}`;

export const WORK_KEY = ['engage', 'work'] as const;
export const getWork = (): Promise<Work> => fetchAPI<Work>('/engage/work');
export const getPicture = (w: WorkRef): Promise<WorkPicture | null> => fetchAPI<{ picture: WorkPicture | null }>(path(w, 'picture')).then((r) => r.picture);
export const getNumber = (w: WorkRef): Promise<WorkNumber> => fetchAPI<WorkNumber>(path(w, 'number'));
/** Turns an automatic message on again as it was. */
export const activateAgain = (journeyId: string): Promise<unknown> =>
  fetchAPI(`/engage/journeys/${encodeURIComponent(journeyId)}/activate-again`, { method: 'POST', body: JSON.stringify({}) });
export const deleteDesign = (id: string): Promise<unknown> => fetchAPI(`/engage/email-studio/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
