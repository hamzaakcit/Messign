import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { ROUTES } from '@/lib/routes';
import { getJourneyResults } from '../builderApi';
import type { EngageWorkspace } from '../engageWorkspace';
import { asksFor, figureOf, RESULT_HOURS, type Figure } from '../work/words';
import { getNumber, getWork, WORK_KEY, type Work, type WorkItem, type WorkNumber } from '../work/workApi';

/** The list, the number of one thing, and where its buttons lead (LW-11). */

/** While something is being made or is on its way, the page looks again by itself: often at first, when somebody is watching. */
const FRESH = 5 * 60_000;
const isFresh = (w: WorkItem): boolean => w.state === 'making' || (w.state === 'going' && w.at !== null && Date.now() - Date.parse(w.at) < FRESH);
const pace = (items: WorkItem[]): number | false => (items.some(isFresh) ? 6_000 : items.some((w) => w.state === 'going') ? 30_000 : false);
export const useWork = (): UseQueryResult<Work> => useQuery({
  queryKey: [...WORK_KEY, 'list'], queryFn: getWork, refetchOnMount: 'always', refetchInterval: (q) => pace(q.state.data?.items ?? []),
});

export function useNumber(w: WorkItem, enabled: boolean): WorkNumber | undefined {
  return useQuery({ queryKey: [...WORK_KEY, 'number', w.kind, w.id, w.state], queryFn: () => getNumber(w), enabled, staleTime: 60_000, retry: 1 }).data;
}
export function useResults(w: WorkItem, enabled: boolean) {
  return useQuery({
    queryKey: ['engage', 'journey-results', w.journeyId, RESULT_HOURS], queryFn: () => getJourneyResults(w.journeyId!, RESULT_HOURS),
    enabled: enabled && w.journeyId !== null, staleTime: 5 * 60_000, retry: 1,
  });
}
/** The number of a row. Nothing is asked before the row is about to be seen, and a number that does not come leaves no mark. */
export function useFigure(w: WorkItem, seen: boolean): Figure | null {
  const ask = seen ? asksFor(w) : null;
  const number = useNumber(w, ask === 'number');
  const results = useResults(w, ask === 'results').data;
  return figureOf(w, { number, results });
}

export interface Next { label: string; run: () => void }
/** Where somebody goes on with a thing, on the screens that exist for each kind. */
export function useDoors(workspace: EngageWorkspace) {
  const navigate = useNavigate();
  const { open, show, openSite, goTo } = workspace;
  const studio = (id: string): void => void navigate(`${ROUTES.MARKETING_EMAIL_STUDIO}?projectId=${encodeURIComponent(id)}`);
  const popup = (w: WorkItem, results = false): void => openSite({ area: 'popups', installationId: w.site?.id, id: w.id, results });
  const push = (w: WorkItem, again = false): void => openSite({ area: 'push', installationId: w.site?.id, id: w.id, again });
  const send = (w: WorkItem): void => show('campaigns', { kind: 'campaign-new', ...(w.templateId && { templateId: w.templateId }), ...(w.segmentId && { segmentId: w.segmentId }) });
  const side = (w: WorkItem): void => open({ kind: 'work', of: { kind: w.kind, id: w.id } });

  /** The one next step of something that waits. */
  const next = (w: WorkItem): Next => {
    if (w.kind === 'design') return w.templateId ? { label: 'Choose who gets it', run: () => send(w) } : { label: w.state === 'failed' ? 'Open it' : 'Go on with it', run: () => studio(w.id) };
    if (w.kind === 'automatic') return { label: 'Check it and turn it on', run: () => open({ kind: 'journey', id: w.id }) };
    if (w.kind === 'popup') return { label: 'Go on with it', run: () => popup(w) };
    if (w.kind === 'notification') return { label: 'Go on with it', run: () => push(w) };
    return { label: 'Look at it', run: () => side(w) };
  };
  /** A second way on, where there is one. */
  const other = (w: WorkItem): Next | null => {
    if (w.kind === 'design' && w.templateId) return { label: 'Change it', run: () => studio(w.id) };
    if (w.kind === 'popup' && w.state === 'draft') return { label: 'Put it live', run: () => popup(w, true) };
    return null;
  };
  return { studio, popup, push, send, side, next, other, goTo, open, openSite };
}
export type Doors = ReturnType<typeof useDoors>;

/** After something changed. Pictures are not asked for again: what they show is part of their key. */
export function useRefreshWork(): () => Promise<unknown> {
  const qc = useQueryClient();
  return () => Promise.all([[...WORK_KEY, 'list'], [...WORK_KEY, 'number'], ['engage', 'website'], ['engage', 'journeys'], ['engage', 'journey'], ['engage', 'campaigns'], ['engage', 'templates']]
    .map((queryKey) => qc.invalidateQueries({ queryKey })));
}
