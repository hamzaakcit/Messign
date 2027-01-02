import { fetchAPI } from '@/lib/apiCore';

/** Loading a list of customers. Mirrors server/src/engage/import/run.ts. */

export interface PeopleCounts { added: number; known: number; emailable: number; stopped: number }
export interface ListCounts {
  rows: number; rows_rejected: number; merged_duplicates: number;
  problems: Record<string, { rows: number; lines: number[] }>;
  people: PeopleCounts;
}
export interface ImportRecord {
  id: string; kind: 'profiles' | 'orders'; status: 'queued' | 'running' | 'completed' | 'failed'; dryRun: boolean;
  rowsTotal: number | null; rowsProcessed: number; counts: Partial<ListCounts>; errorMessage: string | null;
  createdAt: string; finishedAt: string | null;
}

/** The server's limit for one list (MAX_CSV_BYTES in run.ts). */
const MAX_BYTES = 25 * 1024 * 1024;

/** The server takes the list and answers at once; the work itself is a job. `check` writes nothing. */
export async function sendList(csv: string, check: boolean, signal?: AbortSignal): Promise<string> {
  if (new Blob([csv]).size > MAX_BYTES) throw new Error('It is too long for one time. Split the file in two.');
  const r = await fetchAPI<{ id: string }>(`/engage/imports?kind=profiles&match=email${check ? '&dry_run=1' : ''}`, {
    method: 'POST', headers: { 'Content-Type': 'text/csv; charset=utf-8' }, body: csv, signal,
  });
  return r.id;
}

export const listImports = async (): Promise<ImportRecord[]> => (await fetchAPI<{ imports: ImportRecord[] }>('/engage/imports')).imports;

const pause = (ms: number, signal: AbortSignal): Promise<void> => new Promise((resolve, reject) => {
  const stop = (): void => { window.clearTimeout(t); reject(signal.reason as Error); };
  const t = window.setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
  signal.addEventListener('abort', stop, { once: true });
});

/** Sends the list for checking and waits for the numbers. */
export async function checkList(csv: string, signal: AbortSignal): Promise<ListCounts> {
  const id = await sendList(csv, true, signal);
  for (let wait = 300; ; wait = Math.min(wait * 1.4, 2000)) {
    await pause(wait, signal);
    const r = await fetchAPI<ImportRecord>(`/engage/imports/${id}`, { signal });
    if (r.status === 'completed') return r.counts as ListCounts;
    if (r.status === 'failed') throw new Error(r.errorMessage ?? 'The check did not finish');
  }
}
