const END = 14.84;
const FILM_DURATION = 7.25;
const PRICE_CUE = 4.3;
const CHOICES_READY = 13.56;

function fraction(time: number, start: number, end: number): number {
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

function ease(time: number, start: number, end: number): number {
  const value = fraction(time, start, end);
  return value * value * (3 - 2 * value);
}

function opacity(element: HTMLElement, value: number): void {
  element.style.opacity = String(value);
}

export function startCinema(
  stage: HTMLElement,
  fallbackSource: string,
  skip: boolean,
  onReady: (ready: boolean) => void,
): () => void {
  // These layers stay mounted so video and image fades can share the same clock.
  const film = stage.querySelector<HTMLVideoElement>('video')!;
  const fallback = stage.querySelector<HTMLImageElement>('.film-fallback')!;
  const track = (name: string) => stage.querySelector<HTMLElement>('.' + name)!;
  const walk = track('walk');
  const phone = track('phone-scene');
  const price = track('price');
  const firstClock = track('clock-first');
  const laterClock = track('clock-later');
  const reminder = track('reminder');
  const receipt = track('confirmed');
  const tint = track('finish-tint');
  const choices = track('choices');
  const channels = [...choices.querySelectorAll<HTMLElement>('.channel')];
  const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const compactFrame = window.matchMedia?.('(max-width: 680px), (max-aspect-ratio: 1/1)');

  let frame = 0;
  let ready: boolean | undefined;
  let finished = false;
  let mode: 'video' | 'loading' | 'image' | 'ending' = 'video';
  let start = performance.now();
  let endingFrom = FILM_DURATION;
  let active = true;

  function draw(time: number) {
    const width = stage.clientWidth;
    const crossfade = ease(time, 6.88, 7.62);
    const offer = ease(time, PRICE_CUE, PRICE_CUE + .31) * (1 - ease(time, 6.77, 7.12));
    const later = ease(time, 8.12, 8.48);
    const reminderVisible = ease(time, 8.56, 8.96) * (1 - ease(time, 10.49, 10.84));
    const finale = ease(time, 12.27, 13.27);
    opacity(walk, 1 - crossfade);
    opacity(phone, crossfade);
    phone.style.filter = finale > 0
      ? `blur(${finale * 5}px) brightness(${1 + finale * .38}) saturate(${1 - finale * .20})`
      : '';

    opacity(price, offer);
    price.style.transform = `translateY(${-10 * (1 - offer)}px) scale(${.94 + .06 * offer})`;
    const priceX = compactFrame?.matches
      ? Math.max(16, Math.min(width - 206, width * .54 + 8))
      : width * (.342 + .076 * ease(time, PRICE_CUE, 6.91));
    price.style.left = `${priceX}px`;
    price.style.top = `${compactFrame?.matches ? 47 : 35}%`;

    opacity(firstClock, 1 - later);
    firstClock.style.transform = `translateY(${-5 * later}px)`;
    opacity(laterClock, later);
    laterClock.style.transform = `translateY(${5 * (1 - later)}px)`;
    const tap = fraction(time, 10.26, 10.66);
    const pressure = Math.sin(tap * Math.PI);
    opacity(reminder, reminderVisible);
    reminder.style.setProperty('--tap-alpha', String(pressure * .7));
    reminder.style.setProperty('--tap-scale', String(.5 + tap * 1.5));
    reminder.style.transform = `translateY(${-12 * (1 - reminderVisible)}px) scale(${1 - pressure * .025})`;
    opacity(receipt, ease(time, 10.81, 11.20));

    opacity(tint, finale);
    const menu = ease(time, 12.48, 13.12);
    opacity(choices, menu);
    choices.style.transform = `translateY(${(1 - menu) * 11}px)`;
    if (time >= 12.48 || !ready) {
      channels.forEach((card, index) => {
        const arrival = 12.56 + index * .065;
        const progress = ease(time, arrival, arrival + .51);
        const edge = preference?.matches
          ? 0
          : ease(time, arrival + .12, arrival + .51) * (1 - ease(time, arrival + .87, arrival + 1.32));
        card.style.setProperty('--edge-light', String(edge));
        card.style.setProperty('--edge-sweep', `${100 * (1 - ease(time, arrival + .14, arrival + 1.12))}%`);
        card.style.transform = `scale(${.93 + .07 * progress})`;
        opacity(card, progress);
      });
    }
    const interactive = time >= CHOICES_READY;
    choices.classList.toggle('ready', interactive);
    choices.classList.toggle('settled', time >= END);
    if (ready !== interactive) {
      ready = interactive;
      onReady(interactive);
    }
  }

  function playEnding(from = FILM_DURATION) {
    mode = 'ending';
    start = performance.now();
    endingFrom = from;
  }

  function useFallback() {
    if (!active || finished || mode !== 'video') return;
    if (film.currentTime > .1) {
      playEnding(6.88);
      return;
    }
    mode = 'loading';
    start = performance.now();
    fallback.src = fallbackSource;
  }

  function fallbackLoaded() {
    if (mode !== 'loading' || finished) return;
    mode = 'image';
    start = performance.now();
    film.hidden = true;
    fallback.hidden = false;
    film.pause();
  }

  function fallbackFailed() {
    if (mode === 'loading' && !finished) playEnding(6.88);
  }

  function finish() {
    finished = true;
    cancelAnimationFrame(frame);
    if (!film.paused) film.pause();
    draw(END);
  }

  function step(now: number) {
    const elapsed = (now - start) / 1000;
    if (mode === 'video') {
      if (film.ended) playEnding();
      else if (elapsed > 4 && film.currentTime === 0) useFallback();
    }
    if (mode === 'loading' && elapsed > 5) playEnding(6.88);
    if (mode === 'image' && elapsed >= FILM_DURATION) playEnding();
    let time = 0;
    if (mode === 'video') time = film.currentTime;
    else if (mode === 'image') time = elapsed;
    else if (mode === 'ending') time = endingFrom + (now - start) / 1000;
    if (time >= END) finish();
    else {
      draw(time);
      frame = requestAnimationFrame(step);
    }
  }

  function preferenceChanged(event: MediaQueryListEvent) {
    if (event.matches) finish();
  }

  preference?.addEventListener?.('change', preferenceChanged);
  if (skip || preference?.matches) finish();
  else {
    draw(0);
    film.hidden = false;
    film.defaultMuted = true;
    film.currentTime = 0;
    film.addEventListener('error', useFallback);
    fallback.addEventListener('load', fallbackLoaded);
    fallback.addEventListener('error', fallbackFailed);
    void film.play()?.catch(useFallback);
    frame = requestAnimationFrame(step);
  }

  return () => {
    active = false;
    cancelAnimationFrame(frame);
    preference?.removeEventListener?.('change', preferenceChanged);
    film.removeEventListener('error', useFallback);
    fallback.removeEventListener('load', fallbackLoaded);
    fallback.removeEventListener('error', fallbackFailed);
    if (!film.paused) film.pause();
    fallback.hidden = true;
    fallback.removeAttribute('src');
  };
}
