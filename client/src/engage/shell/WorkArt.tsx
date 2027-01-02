import { useEffect, useRef, useState, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Clock, Mail, MousePointerClick, type LucideIcon } from 'lucide-react';
import { PopupThumbnail } from '../popupEditor/PopupThumbnail';
import { getPicture, type WorkItem, type WorkKind, type WorkPicture } from '../work/workApi';

/**
 * What a thing looks like (LW-11): the email, the pop-up or the notification itself, small. It is only looked at, so it takes no
 * clicks and no keyboard and a screen reader goes past it; the name is beside it.
 */

export const KIND_ICON: Record<WorkKind, LucideIcon> = { design: Mail, email: Mail, automatic: Clock, popup: MousePointerClick, notification: Bell };
const TINT: Record<WorkKind, string> = { design: 'mail', email: 'mail', automatic: 'auto', popup: 'pop', notification: 'push' };
export const tintOf = (w: Pick<WorkItem, 'kind'>): string => `lw-tint-${TINT[w.kind]}`;

/** True from the moment the element is about to be seen: a long list does not ask for every picture and number at once. */
export function useSeen<T extends Element>(): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    // The page scrolls inside its own box: measured from the window, the 300px would count for nothing.
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); }, { root: ref.current.closest('#main-content'), rootMargin: '300px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen]);
  return [ref, seen];
}

function Drawn({ picture: p }: { picture: WorkPicture }): JSX.Element {
  if (p.type === 'popup') return <div className="lw-art-pop"><PopupThumbnail format={p.format} designDocument={p.design} device="mobile" bare /></div>;
  if (p.type === 'email') {
    return (
      <div className="lw-art-mail">
        <b>{p.subject}</b>
        {/* An empty `sandbox`: nothing in an email may run or leave the frame. */}
        <div><iframe sandbox="" srcDoc={p.html} title="" tabIndex={-1} loading="lazy" /></div>
      </div>
    );
  }
  if (p.type === 'text') return <div className="lw-art-text"><p>{p.text}</p></div>;
  return (
    <div className="lw-art-note">
      {p.icon ? <img src={p.icon} alt="" /> : <span><Bell /></span>}
      <div><b>{p.title}</b>{p.body && <p>{p.body}</p>}</div>
      {p.image && <img className="lw-art-wide" src={p.image} alt="" />}
    </div>
  );
}

export function WorkArt({ work, size, show = true }: { work: WorkItem; size: 'tile' | 'card' | 'side'; show?: boolean }): JSX.Element {
  // What a draft looks like changes with every save, so the time of the last one is part of the question.
  const q = useQuery({
    queryKey: ['engage', 'work', 'picture', work.kind, work.id, work.state, work.at, work.changed], queryFn: () => getPicture(work),
    enabled: show && work.state !== 'making' && work.state !== 'failed', staleTime: 60_000, retry: 1, refetchOnWindowFocus: false,
  });
  const Icon = KIND_ICON[work.kind];
  return (
    <div className={`lw-art lw-art-${size} ${tintOf(work)}`} aria-hidden="true">
      {q.data ? <Drawn picture={q.data} /> : <Icon className="lw-art-none" strokeWidth={1.6} />}
    </div>
  );
}
