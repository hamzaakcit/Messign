import { fetchAPI } from '@/lib/apiCore';
import type { Rule } from './sentence';

/** Groups of people (LW-05). The server calls them segments. */

export interface GroupSize { count: number; emailable: number; faces: Array<{ id: string; name: string }> }
export interface Group extends GroupSize {
  /** Its id, or the key of a group that every shop has. */
  ref: string;
  name: string;
  ready: boolean;
  definition: { where: Rule };
  /** Automations that are on and go to this group. */
  usedBy: string[];
}
export interface Groups { groups: Group[]; hasOrders: boolean; currency: string | null }

const send = <T>(method: string, path: string, body?: unknown): Promise<T> => fetchAPI<T>(`/engage/segments${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
type Saved = { segment: { id: string; name: string } };

export const listGroups = (): Promise<Groups> => fetchAPI<Groups>('/engage/segments/groups');
export const sizeOfRule = (where: Rule): Promise<GroupSize> => send('POST', '/size', { definition: { where } });
export const makeGroup = (name: string, where: Rule): Promise<Saved> => send('POST', '', { name, definition: { where } });
export const changeGroup = (ref: string, name: string, where: Rule): Promise<Saved> => send('PUT', `/${encodeURIComponent(ref)}`, { name, definition: { where } });
export const deleteGroup = (ref: string): Promise<{ removed: true }> => send('DELETE', `/${encodeURIComponent(ref)}`);
/** What a campaign calls the group. A group that every shop has gets its id the first time somebody writes to it. */
export const idOfGroup = async (g: Group): Promise<string> => (g.ready ? (await send<Saved>('POST', `/ready/${encodeURIComponent(g.ref)}`, {})).segment.id : g.ref);
