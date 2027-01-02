import { useEffect } from 'react';

/** For a page whose link carries a credential: kept out of search results and out of Referer headers. */
export function useUnlisted(): void {
  useEffect(() => {
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow';
    const referrer = document.createElement('meta'); referrer.name = 'referrer'; referrer.content = 'no-referrer';
    document.head.append(robots, referrer);
    return () => { robots.remove(); referrer.remove(); };
  }, []);
}
