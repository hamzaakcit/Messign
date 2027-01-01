import { useQuery } from '@tanstack/react-query';
import { getShopState } from '../settingsApi';

/** Whether emails go out and how the connections are doing: one query for Settings, the first page, Campaigns and the dot in the menu. */
export const STATE_KEY = ['engage', 'state'] as const;

/** `fresh`: Settings itself always looks again, because something may have been set up on the page behind it. */
export function useShopState(fresh = false) {
  return useQuery({ queryKey: STATE_KEY, queryFn: getShopState, staleTime: 30_000, refetchInterval: 2 * 60_000, retry: 1, refetchOnMount: fresh ? 'always' : true });
}
