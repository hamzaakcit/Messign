import { useInfiniteQuery, useQuery, type QueryClient } from '@tanstack/react-query';
import { getPeople, getRecords, type RecordKind } from '../settingsApi';

/** What changed and who works here (LW-09). A saved setting is a new entry, so saving asks for both again. */
export const RECORDS_KEY = ['engage', 'records'] as const;
export const PEOPLE_KEY = ['engage', 'people'] as const;

/**
 * After something was saved. An answer that is still on its way was asked for before that and does not have the new entry. The
 * very first one would be kept all the same (invalidating waits for it instead of asking again), so it is dropped here.
 */
export async function askRecordsAgain(qc: QueryClient): Promise<void> {
  await qc.cancelQueries({ queryKey: RECORDS_KEY });
  await qc.invalidateQueries({ queryKey: RECORDS_KEY });
}

/** The newest first; "Show older" asks for the next page. Only an admin may read it. */
export function useRecords(kind: RecordKind, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...RECORDS_KEY, kind], enabled, retry: 1, refetchOnMount: 'always',
    queryFn: ({ pageParam }) => getRecords(kind, pageParam), initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.more ? last.records[last.records.length - 1]?.seq : undefined),
  });
}

export const usePeople = () => useQuery({ queryKey: PEOPLE_KEY, queryFn: getPeople, retry: 1, refetchOnMount: 'always' });

/** Whether an email really leaves when something breaks, and to whom: the page promises nothing else. */
export function useWrittenTo(): 'you' | 'others' | null {
  const view = usePeople().data;
  if (!view?.canWrite) return null;
  const chosen = view.people.filter((p) => p.alerts && p.canSignIn);
  return chosen.some((p) => p.you) ? 'you' : chosen.length ? 'others' : null;
}
