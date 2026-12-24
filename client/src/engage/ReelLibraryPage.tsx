import { useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Film } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/stores/authStore';
import { reelVideoApi, type SavedReel } from './reelVideoApi';

const action = 'min-h-10 rounded-lg border border-[#d7c6d9] bg-white px-3 py-2 text-sm font-medium hover:bg-[#f5edf6] disabled:opacity-50';
const createdAt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function SavedReelPlayer({ reel, userId }: { reel: SavedReel; userId: string }) {
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const access = useQuery({
    queryKey: ['engage', 'reel-file', userId, reel.id],
    queryFn: ({ signal }) => reelVideoApi.access(reel.contentId, reel.id, signal),
    gcTime: 0,
    retry: false,
  });
  if (access.isFetching) return <p role="status">Opening saved video…</p>;
  if (access.isError || playbackFailed) return (
    <div>
      <p role="alert">The saved video could not be opened.</p>
      <button type="button" className={action} onClick={() => { setPlaybackFailed(false); void access.refetch(); }}>Retry playback</button>
    </div>
  );
  if (!access.data) return null;
  return (
    <div className="space-y-3">
      <video controls playsInline preload="none" className="aspect-[9/16] w-full rounded-lg bg-black"
        src={access.data.previewUrl} onError={() => setPlaybackFailed(true)} aria-label="Saved Reel preview" />
      <a href={access.data.downloadUrl} className={`${action} inline-block`}>Download MP4</a>
    </div>
  );
}

export function ReelLibraryPage() {
  const userId = useAuthStore((state) => state.user?.authUserId ?? state.user?.id ?? '');
  const [selected, setSelected] = useState<string | null>(null);
  const library = useInfiniteQuery({
    queryKey: ['engage', 'saved-reels', userId],
    queryFn: ({ pageParam, signal }) => reelVideoApi.library(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled: Boolean(userId),
    retry: false,
  });
  const reels = library.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="min-h-0 flex-1 overflow-y-auto bg-[#f4efe8] px-4 py-6 text-[#1c1917] sm:px-7">
      <div className="mx-auto max-w-6xl">
        <nav aria-label="Marketing" className="mb-5 flex flex-wrap gap-3 text-sm">
          <Link className="underline" to={ROUTES.MARKETING}>Offers</Link>
          <Link className="underline" to={ROUTES.MARKETING_OFFER_NEW}>Ask Lucy</Link>
        </nav>
        <h1 className="text-2xl font-semibold">Saved Reels</h1>
        {library.isPending ? <p role="status" className="mt-4">Loading saved Reels…</p> : null}
        {library.isError ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p role="alert">Could not load saved Reels.</p>
            <button type="button" className={action} onClick={() => void library.refetch()}>Try again</button>
          </div>
        ) : null}
        {library.isSuccess && !reels.length ? <p className="mt-4">No finished Reels are available in this workspace.</p> : null}
        <ul className="mt-5 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {reels.map((reel) => (
            <li key={reel.id} className="space-y-3 rounded-xl border border-[#e7e0d6] bg-[#fffdf9] p-4">
              <p className="text-sm font-medium"><time dateTime={reel.createdAt}>{createdAt.format(new Date(reel.createdAt))}</time> · {reel.seconds}s</p>
              {selected === reel.id ? <SavedReelPlayer reel={reel} userId={userId} /> : reel.coverUrl ? (
                <img src={reel.coverUrl} alt="" loading="lazy" className="aspect-[9/16] w-full rounded-lg object-cover" />
              ) : <div className="grid aspect-[9/16] place-items-center rounded-lg bg-[#f0e8f1]"><Film aria-hidden="true" /></div>}
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={action} aria-expanded={selected === reel.id}
                  onClick={() => setSelected(selected === reel.id ? null : reel.id)}>{selected === reel.id ? 'Close video' : 'Open video'}</button>
                <Link className={`${action} inline-block`} to={`${ROUTES.MARKETING}?contentId=${encodeURIComponent(reel.contentId)}`}>Open draft</Link>
              </div>
            </li>
          ))}
        </ul>
        {library.hasNextPage ? <button type="button" disabled={library.isFetching} className={`${action} mt-5`}
          onClick={() => void library.fetchNextPage()}>Load older Reels</button> : null}
      </div>
    </main>
  );
}
