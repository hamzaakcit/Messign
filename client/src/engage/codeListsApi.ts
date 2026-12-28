import { fetchAPI } from '@/lib/apiCore';

/** Lists of single-use discount codes (PX-11, ADR-050). The server counts codes and never shows them. */
export interface CodeList {
  id: string; name: string; validDays: number | null; endsOn: string | null; ended: boolean;
  total: number; given: number; left: number; waiting: number; createdAt: string;
}
export interface CodesAdded { list: CodeList; added: number; alreadyThere: number }

export const codeListsKey = ['engage', 'code-lists'] as const;
export const listCodeLists = (): Promise<CodeList[]> => fetchAPI<{ lists: CodeList[] }>('/engage/code-lists').then((r) => r.lists);
export const createCodeList = (input: { name: string; validDays?: number; endsOn?: string; codes: string[] }): Promise<CodesAdded> =>
  fetchAPI<CodesAdded>('/engage/code-lists', { method: 'POST', body: JSON.stringify(input) });
export const addCodes = (id: string, codes: string[]): Promise<CodesAdded> =>
  fetchAPI<CodesAdded>(`/engage/code-lists/${encodeURIComponent(id)}/codes`, { method: 'POST', body: JSON.stringify({ codes }) });
export const removeUnusedCodes = (id: string): Promise<{ list: CodeList; removed: number }> =>
  fetchAPI(`/engage/code-lists/${encodeURIComponent(id)}/unused`, { method: 'DELETE' });

/** Codes as pasted: one per line, or with commas or semicolons between them, as a spreadsheet gives them. */
export const readCodes = (text: string): string[] => [...new Set(text.split(/[\s,;]+/).map((x) => x.replace(/^"|"$/g, '')).filter(Boolean))];

const day = (iso: string): string => iso.split('-').reverse().join('.');
export const codeListEnd = (l: Pick<CodeList, 'validDays' | 'endsOn'>): string =>
  l.validDays !== null ? `each code works for ${l.validDays} ${l.validDays === 1 ? 'day' : 'days'}` : l.endsOn ? `last day ${day(l.endsOn)}` : 'no end date';
