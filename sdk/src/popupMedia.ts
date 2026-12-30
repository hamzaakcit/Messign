import { isTurkish } from './popupParts.js';

/**
 * A picture, video or GIF behind the whole pop-up (PX-16, ADR-061). The still picture is always there. The video or GIF is
 * an extra: it is requested only while the pop-up is on the screen, and never from a visitor who asked for less motion or
 * less data. When a browser refuses to play it, or the file is gone, the still picture simply stays.
 */

interface Media { picture?: string; video?: string; veil: number }

const isGif = (address: string): boolean => /\.gif$/i.test(address.split(/[?#]/)[0]!);

export function mayMove(win: Window): boolean {
  const asks = (query: string): boolean => typeof win.matchMedia === 'function' && win.matchMedia(query).matches;
  const line = (win.navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !asks('(prefers-reduced-motion: reduce)') && !asks('(prefers-reduced-data: reduce)') && line?.saveData !== true && !/^(slow-)?[23]g$/.test(line?.effectiveType ?? '');
}

/** `pause` belongs above the content, so that a visitor can stop what moves. It is hidden while nothing does. */
export function renderMedia(media: Media, win: Window, language: string, stillOnly: boolean): { layer: HTMLElement; pause: HTMLButtonElement | null } {
  const layer = document.createElement('div') as HTMLDivElement & { __msCleanup?: () => void };
  layer.className = 'ms-media';
  layer.setAttribute('aria-hidden', 'true');
  if (media.picture) {
    const still = document.createElement('img');
    still.alt = '';
    still.src = media.picture;
    layer.append(still);
  }
  const veil = document.createElement('div');
  veil.className = 'ms-veil';
  veil.style.opacity = String(media.veil);
  layer.append(veil);
  if (!media.video || stillOnly || !mayMove(win)) return { layer, pause: null };

  const address = media.video;
  const gif = isGif(address);
  const moving = document.createElement(gif ? 'img' : 'video');
  const video = gif ? null : (moving as HTMLVideoElement);
  const words = isTurkish(language) ? ['Hareketi durdur', 'Hareketi başlat'] : ['Stop the motion', 'Start the motion'];
  const pause = document.createElement('button');
  let stopped = false;
  let started = false;
  let inView = false;
  let refused = false;
  // No black box before the first frame. WebKit does not start a video with `visibility: hidden`; a GIF costs less with it.
  const show = (on: boolean): void => { if (gif) moving.style.visibility = on ? '' : 'hidden'; else moving.style.opacity = on ? '' : '0'; };
  show(false);
  const gone = (): void => { moving.remove(); pause.remove(); };
  const playing = (): void => { if (!stopped) show(true); pause.hidden = false; };
  moving.addEventListener('error', gone);
  moving.addEventListener(gif ? 'load' : 'playing', playing);
  if (video) {
    video.muted = video.defaultMuted = video.loop = video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.disablePictureInPicture = true;
    video.tabIndex = -1;
  } else (moving as HTMLImageElement).alt = '';

  const update = (): void => {
    const run = inView && !stopped;
    if (run && !started) { started = true; moving.setAttribute('src', address); veil.before(moving); }
    if (!started) return;
    // A GIF cannot be stopped, only taken away. Then the still picture is there.
    if (!video) { if (!pause.hidden) show(!stopped); return; }
    if (!run) { video.pause(); return; }
    // Leaving the screen also ends a play that had not begun. A refusal in the first moments of a page may be only for that
    // moment (seen in WebKit), so it is asked once more. The second one is meant, for example by an iPhone that saves its battery.
    void video.play()?.catch((err: unknown) => {
      const name = (err as { name?: string } | null)?.name;
      if (name === 'AbortError') return;
      if (name !== 'NotAllowedError' || refused) { gone(); return; }
      refused = true;
      win.setTimeout(update, 1000);
    });
  };
  pause.type = 'button';
  pause.className = 'ms-pause';
  pause.hidden = true;
  const label = (): void => { pause.textContent = stopped ? '▶' : '❚❚'; pause.setAttribute('aria-label', words[stopped ? 1 : 0]!); };
  label();
  pause.addEventListener('click', () => { stopped = !stopped; label(); update(); });

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver((entries) => { inView = entries[entries.length - 1]!.isIntersecting; update(); });
    observer.observe(layer);
  } else { inView = true; update(); }
  layer.__msCleanup = () => {
    observer?.disconnect();
    inView = false;
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); } // ends the download too
  };
  return { layer, pause };
}
