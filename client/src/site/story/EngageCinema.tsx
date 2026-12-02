import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteHref } from '../i18n/hooks';
import { useCatalog, useLocale } from '../i18n/LocaleContext';
import { CINEMA_CHANNELS, CINEMA_MEDIA, cinemaChannelLabel } from './engageCinemaChannels';
import './engage-cinema.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const PORTRAIT_FILM = '(max-width: 760px)';
const SHOE_IMAGE = CINEMA_MEDIA + '/sapphire-runner.webp';

const FILM_MEDIA = '/assets/engage-cinema-v2';
const PHONE_SHOT = FILM_MEDIA + '/phone-shot.webp';
const SHOE_NAME = 'Sapphire Runner';

type Moment = { kind: 'film' | 'checkout' | 'tap' | 'confirmed' | 'settled' }
  | { kind: 'notice'; received: number; parked: number; departing: boolean; fromFilm?: boolean };

const STACK_LIMIT = 4;

// The film plays once per document. Returning from a channel restores the receipt immediately.
let storyCompleted = false;
const FIRST_NOTICE = { kind: 'notice', received: 1, parked: 0, departing: false } as const;

function initialMoment(): Moment {
  return { kind: storyCompleted || window.matchMedia?.(REDUCED_MOTION).matches ? 'settled' : 'film' };
}

function nextMoment(moment: Moment): { after: number; next: Moment } | undefined {
  if (moment.kind === 'checkout') return { after: 1950, next: { kind: 'tap' } };
  if (moment.kind === 'tap') return { after: 410, next: { kind: 'confirmed' } };
  if (moment.kind !== 'notice') return;
  const { received, parked } = moment;
  if (!moment.departing) {
    const canReceive = received < CINEMA_CHANNELS.length && received - parked < STACK_LIMIT;
    return {
      after: received === 1 ? 830 : 560,
      next: canReceive ? { ...moment, received: received + 1 } : { ...moment, departing: true },
    };
  }
  if (parked + 1 === CINEMA_CHANNELS.length) return { after: 680, next: { kind: 'checkout' } };
  const moreIncoming = received < CINEMA_CHANNELS.length;
  return {
    after: parked === 0 ? 780 : 680,
    next: {
      kind: 'notice',
      received: received + Number(moreIncoming),
      parked: parked + 1,
      departing: !moreIncoming,
    },
  };
}

function followPhoneInPortrait(video: HTMLVideoElement, frame: number): void {
  let anchor = 69;
  if (frame < 70) anchor = 68 + (4.5 * frame) / 70;
  else if (frame < 131) anchor = 28.5;
  else if (frame < 197) anchor = 38;
  else if (frame < 242) anchor = 52;
  else if (frame < 330) {
    const progress = Math.min(1, Math.max(0, (frame - 253) / 64));
    anchor = 25 + 47 * progress * progress * (3 - 2 * progress);
  } else if (frame < 352) anchor = 36;
  video.style.setProperty('--film-x', anchor + '%');
}

export function EngageCinema(): JSX.Element {
  const { home: { cinema: copy } } = useCatalog();
  const locale = useLocale();
  const hrefFor = useSiteHref();
  const { hash } = useLocation();
  const [moment, setMoment] = useState<Moment>(() => hash ? { kind: 'settled' } : initialMoment());
  const [needsPlay, setNeedsPlay] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const filmBackdrop = useRef<HTMLCanvasElement>(null);
  const shot = useRef<HTMLImageElement>();
  const firstChannel = useRef<HTMLAnchorElement>(null);
  const focusFirstChoice = useRef(false);

  const settled = moment.kind === 'settled';
  const confirmed = moment.kind === 'confirmed' || settled;
  const filmHandoff = moment.kind === 'notice' && moment.received === 1 && moment.fromFilm;
  const isFirstDeparture = moment.kind === 'notice' && moment.parked === 0 && moment.departing;
  const originalFraming = moment.kind === 'notice' && moment.parked === 0 && !isFirstDeparture;
  const showOrderScreen = confirmed || moment.kind === 'checkout' || moment.kind === 'tap';
  const price = new Intl.NumberFormat(locale.tag, { style: 'currency', currency: 'USD' }).format(129);

  const playFilm = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    void video.play()?.catch(() => {
      if (videoRef.current === video && video.paused) setNeedsPlay(true);
    });
  }, []);

  useEffect(() => {
    const preference = window.matchMedia?.(REDUCED_MOTION);
    const settleOnPreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMoment({ kind: 'settled' });
    };
    preference?.addEventListener?.('change', settleOnPreferenceChange);
    return () => preference?.removeEventListener?.('change', settleOnPreferenceChange);
  }, []);

  useEffect(() => {
    if (moment.kind !== 'film' || hash) return;
    const video = videoRef.current;
    if (!video) return;
    let active = true;
    let frameRequest: number | undefined;
    let animationRequest: number | undefined;
    let previousFrame = -1;
    const portrait = window.matchMedia?.(PORTRAIT_FILM);
    const backdrop = filmBackdrop.current;
    let context: CanvasRenderingContext2D | null | undefined;
    const drawFrame = (time: number) => {
      if (!portrait?.matches) return;
      const frame = Math.floor(time * 24 + .001);
      if (frame === previousFrame) return;
      followPhoneInPortrait(video, frame);
      if (!backdrop || video.readyState < 2) return;
      if (context === undefined) {
        context = backdrop.getContext('2d', { alpha: false });
      }
      if (context) {
        context.drawImage(video, 0, 0, backdrop.width, backdrop.height);
        backdrop.dataset.frame = '';
      }
      previousFrame = frame;
    };
    const updateFrame: VideoFrameRequestCallback = (_now, frame) => {
      if (!active) return;
      drawFrame(frame.mediaTime);
      frameRequest = video.requestVideoFrameCallback(updateFrame);
    };
    const updateFromTime = () => {
      drawFrame(video.currentTime);
      animationRequest = window.requestAnimationFrame(updateFromTime);
    };
    if (typeof video.requestVideoFrameCallback === 'function') {
      frameRequest = video.requestVideoFrameCallback(updateFrame);
    } else {
      animationRequest = window.requestAnimationFrame(updateFromTime);
    }
    const photo = new Image();
    photo.src = PHONE_SHOT;
    shot.current = photo;
    const shoe = new Image();
    shoe.src = SHOE_IMAGE;
    // Some browsers leave the autoplay request pending. Keep playback and skip available.
    const startupTimer = window.setTimeout(() => {
      if (video.paused || video.currentTime === 0) setNeedsPlay(true);
    }, 4000);
    playFilm();
    return () => {
      active = false;
      window.clearTimeout(startupTimer);
      if (frameRequest !== undefined) video.cancelVideoFrameCallback?.(frameRequest);
      if (animationRequest !== undefined) window.cancelAnimationFrame(animationRequest);
    };
  }, [moment.kind, hash, playFilm]);

  useEffect(() => {
    if (confirmed) storyCompleted = true;
    if (settled && focusFirstChoice.current) {
      firstChannel.current?.focus({ preventScroll: true });
      focusFirstChoice.current = false;
    }
    const pending = nextMoment(moment);
    if (!pending) return;
    const timer = window.setTimeout(() => setMoment(pending.next), pending.after);
    return () => window.clearTimeout(timer);
  }, [moment, confirmed, settled]);

  // Hash-addressed content already gives the visitor a destination below the film.
  useEffect(() => {
    if (hash && moment.kind === 'film') setMoment({ kind: 'settled' });
  }, [hash, moment]);

  const finishFilm = (fromFilm: boolean) => {
    const continueFromLastFrame = () => {
      setMoment((current) => current.kind === 'film' ? { ...FIRST_NOTICE, fromFilm } : current);
    };
    if (shot.current?.complete || !shot.current?.decode) continueFromLastFrame();
    else void shot.current.decode().then(continueFromLastFrame, continueFromLastFrame);
  };

  const skip = () => {
    focusFirstChoice.current = true;
    setMoment({ kind: 'settled' });
  };

  return (
    <section id="engage-cinema" className="ms-engage-cinema" data-testid="engage-cinema" aria-labelledby="cinema-title">
      <h2 id="cinema-title" className="sr-only">{copy.title}</h2>
      <p className="sr-only">{copy.summary}</p>
      {moment.kind !== 'film' && !settled && <p className="sr-only" aria-live="polite">{announcement}</p>}
      {(moment.kind === 'film' || filmHandoff) && (
        <div className="film-stage" data-handoff={filmHandoff || undefined}>
          <canvas ref={filmBackdrop} className="film-backdrop" width={240} height={135} aria-hidden />
          <video
            className="film"
            ref={videoRef}
            src={FILM_MEDIA + '/alexs-story-steady.mp4'}
            poster={CINEMA_MEDIA + '/alex-poster.webp'}
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            aria-hidden
            onPlaying={() => setNeedsPlay(false)}
            onPause={(event) => { if (!event.currentTarget.ended) setNeedsPlay(true); }}
            onEnded={() => finishFilm(true)}
            onError={() => finishFilm(false)}
          />
          {!filmHandoff && (needsPlay ? (
            <div className="film-actions" dir={locale.dir}>
              <button type="button" className="play-intro" onClick={playFilm}>{copy.play}</button>
              <button type="button" onClick={skip}>{copy.skip}</button>
            </div>
          ) : (
            <button type="button" className="skip-intro" onClick={skip}>{copy.skip}</button>
          ))}
        </div>
      )}
      {moment.kind !== 'film' && (
        <div
          className="channel-reveal"
          data-animate={!settled || undefined}
          data-camera={originalFraming ? 'original' : 'reframed'}
          data-pulling-back={isFirstDeparture || undefined}
          data-testid="cinema-ending"
        >
          <div className="reveal-view">
            <div className="reveal-plane">
              <img className="reveal-photo" src={PHONE_SHOT} alt="" />
              {showOrderScreen && (
                <div className="order-screen" data-step={moment.kind} dir={locale.dir}>
                  <div className="order-status" dir="ltr" aria-hidden>
                    <span>12:24</span>
                    <span className="camera-island" />
                    <svg viewBox="0 0 30 10" fill="currentColor">
                      <path d="M0 7h2v2H0zm3-2h2v4H3zm3-2h2v6H6zm3-2h2v8H9z" />
                      <rect x="14" y="2" width="14" height="6" rx="1" fill="none" stroke="currentColor" />
                      <rect x="15.5" y="3.5" width="11" height="3" rx=".5" />
                      <path d="M29 4h1v2h-1z" />
                    </svg>
                  </div>
                  {confirmed ? (
                    <div className="receipt-screen">
                      <span className="receipt-check" aria-hidden>
                        <svg viewBox="0 0 24 24" fill="none">
                          <path d="m5.5 12.5 4.3 4.2 8.7-9" pathLength="1" />
                        </svg>
                      </span>
                      <h3>{copy.confirmed}</h3>
                    </div>
                  ) : (
                    <div className="checkout-screen" aria-hidden>
                      <img className="order-shoe" src={SHOE_IMAGE} width="640" height="304" alt="" />
                      <p className="order-product-name">{SHOE_NAME}</p>
                      <p className="order-variant">{copy.variant}</p>
                      <p className="checkout-price">{price}</p>
                      <span className="checkout-place">{copy.placeOrder}</span>
                    </div>
                  )}
                  <div className="order-home-bar" aria-hidden />
                </div>
              )}
            </div>
          </div>
          <div className="reveal-tint" aria-hidden />
          <nav
            className="channel-network"
            data-choices={confirmed || undefined}
            aria-hidden={!confirmed}
            aria-labelledby={confirmed ? 'cinema-choices' : undefined}
          >
            {confirmed && (
              <div className="channel-prompt" dir={locale.dir} onAnimationEnd={() => setAnnouncement(copy.choose)}>
                <h3 id="cinema-choices">{copy.choose}</h3>
              </div>
            )}
            {CINEMA_CHANNELS.map((channel, index) => {
              if (moment.kind === 'notice' && index >= moment.received) return null;
              let placement = 'parked';
              if (moment.kind === 'notice' && index >= moment.parked) {
                placement = index === moment.parked && moment.departing ? 'moving' : 'on-phone';
              }
              const name = cinemaChannelLabel(channel.label, copy);
              const icon = CINEMA_MEDIA + '/icon-' + channel.id + '.svg';
              return (
                <Link
                  className="channel-link"
                  key={channel.id}
                  ref={index === 0 ? firstChannel : undefined}
                  to={hrefFor('/engage#channel-' + channel.id)}
                  data-channel={channel.id}
                  data-placement={placement}
                  tabIndex={confirmed ? undefined : -1}
                  onClick={(event) => { if (!confirmed) event.preventDefault(); }}
                  aria-label={name}
                  style={{
                    '--x': channel.x,
                    '--y': channel.y,
                    '--mobile-x': channel.mobileX,
                    '--stack-row': moment.kind === 'notice' ? moment.received - index - 1 : 0,
                  } as CSSProperties}
                >
                  <span className="channel-glass" aria-hidden>
                    <img src={icon} width="44" height="44" alt="" />
                    <span className="channel-name" dir={locale.dir}>{name}</span>
                  </span>
                  <span className="notification-card" aria-hidden>
                    <img src={icon} width="44" height="44" alt="" />
                    <span className="notification-message" dir={locale.dir}>
                      <span>{name}</span>
                      <strong>{channel.id === 'voice' ? copy.voice : SHOE_NAME}</strong>
                      <span>{copy.reminder}</span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </section>
  );
}
