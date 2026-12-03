import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useSiteHref } from '../i18n/hooks';
import { useCatalog, useLocale } from '../i18n/LocaleContext';
import { SiteMark } from '../ui';
import { CINEMA_CHANNELS, CINEMA_MEDIA, cinemaChannelLabel } from './engageCinemaChannels';
import './engage-cinema.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const PORTRAIT_FILM = '(max-width: 760px)';
const SHOE_IMAGE = CINEMA_MEDIA + '/sapphire-runner.webp';

const FILM_MEDIA = '/assets/engage-cinema-v2';
const PHONE_SHOT = FILM_MEDIA + '/phone-shot.webp';
const SHOE_NAME = 'Sapphire Runner';
// The fallback is the same 222-frame edit, exported as a single-play animation.
const FILM_DURATION_MS = Math.round(222 / 24 * 1000);

type Moment = { kind: 'film' | 'framing' | 'notice' | 'checkout' | 'tap' | 'confirmed' | 'choices' | 'settled' }
  | { kind: 'handoff'; fromFilm: boolean };

const CAMERA_DURATION_MS = 520;
const CHANNEL_WAVE_MS = 135;
const CHANNEL_SIDE_DELAY_MS = 55;
const CHANNEL_FLIGHT_MS = 600;

// The film plays once per document. Returning from a channel restores the receipt immediately.
let storyCompleted = false;

function initialMoment(): Moment {
  return { kind: storyCompleted || window.matchMedia?.(REDUCED_MOTION).matches ? 'settled' : 'film' };
}

function nextMoment(moment: Moment): { after: number; next: Moment } | undefined {
  if (moment.kind === 'handoff') return { after: moment.fromFilm ? 340 : 100, next: { kind: 'framing' } };
  if (moment.kind === 'framing') return { after: CAMERA_DURATION_MS + 48, next: { kind: 'notice' } };
  if (moment.kind === 'notice') {
    const waveCount = Math.ceil(CINEMA_CHANNELS.length / 2);
    const after = (waveCount - 1) * CHANNEL_WAVE_MS + CHANNEL_SIDE_DELAY_MS + CHANNEL_FLIGHT_MS + 90;
    return { after, next: { kind: 'checkout' } };
  }
  if (moment.kind === 'checkout') return { after: 1310, next: { kind: 'tap' } };
  if (moment.kind === 'tap') return { after: 410, next: { kind: 'confirmed' } };
  if (moment.kind === 'confirmed') return { after: 1340, next: { kind: 'choices' } };
}

export function EngageCinema(): JSX.Element {
  const { home: { cinema: copy } } = useCatalog();
  const locale = useLocale();
  const hrefFor = useSiteHref();
  const { hash } = useLocation();
  const [moment, setMoment] = useState<Moment>(() => hash ? { kind: 'settled' } : initialMoment());
  const [portrait] = useState(() => window.matchMedia?.(PORTRAIT_FILM).matches ?? false);
  const [animatedFilm, setAnimatedFilm] = useState(false);
  const [animationLoaded, setAnimationLoaded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const shot = useRef<HTMLImageElement>();

  const filmSource = `${FILM_MEDIA}/alexs-story-compact-${portrait ? 'portrait' : 'landscape'}`;
  const settled = moment.kind === 'settled';
  const choices = moment.kind === 'choices' || settled;
  const confirmed = moment.kind === 'confirmed' || choices;
  const filmHandoff = moment.kind === 'handoff' && moment.fromFilm;
  const originalFraming = moment.kind === 'handoff';
  const showOrderScreen = confirmed || moment.kind === 'checkout' || moment.kind === 'tap';
  const price = new Intl.NumberFormat(locale.tag, { style: 'currency', currency: 'USD' }).format(129);

  const finishFilm = useCallback((fromFilm: boolean) => {
    const continueFromLastFrame = () => {
      setMoment((current) => current.kind === 'film' ? { kind: 'handoff', fromFilm } : current);
    };
    if (shot.current?.complete || !shot.current?.decode) continueFromLastFrame();
    else void shot.current.decode().then(continueFromLastFrame, continueFromLastFrame);
  }, []);

  const recoverPlayback = useCallback((video: HTMLVideoElement) => {
    if (videoRef.current !== video) return;
    if (video.currentTime >= .1) finishFilm(false);
    else setAnimatedFilm(true);
  }, [finishFilm]);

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
    const photo = new Image();
    photo.src = PHONE_SHOT;
    shot.current = photo;
    const shoe = new Image();
    shoe.src = SHOE_IMAGE;
  }, [moment.kind, hash]);

  useEffect(() => {
    if (moment.kind !== 'film' || hash || animatedFilm) return;
    const video = videoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    void video.play()?.catch(() => recoverPlayback(video));
    const startupTimer = window.setTimeout(() => {
      if (video.currentTime === 0) recoverPlayback(video);
    }, 4000);
    return () => window.clearTimeout(startupTimer);
  }, [moment.kind, hash, animatedFilm, recoverPlayback]);

  useEffect(() => {
    if (moment.kind !== 'film' || !animatedFilm) return;
    const timer = window.setTimeout(
      () => finishFilm(animationLoaded),
      animationLoaded ? FILM_DURATION_MS : 12000,
    );
    return () => window.clearTimeout(timer);
  }, [moment.kind, animatedFilm, animationLoaded, finishFilm]);

  useEffect(() => {
    if (confirmed) storyCompleted = true;
    const pending = nextMoment(moment);
    if (!pending) return;
    const timer = window.setTimeout(() => setMoment(pending.next), pending.after);
    return () => window.clearTimeout(timer);
  }, [moment, confirmed]);

  // Hash-addressed content already gives the visitor a destination below the film.
  useEffect(() => {
    if (hash && moment.kind === 'film') setMoment({ kind: 'settled' });
  }, [hash, moment]);

  return (
    <section id="engage-cinema" className="ms-engage-cinema" data-testid="engage-cinema" aria-labelledby="cinema-title">
      <h2 id="cinema-title" className="sr-only">{copy.title}</h2>
      <p className="sr-only">{copy.summary}</p>
      {!settled && <p className="sr-only" role="status">{choices ? copy.choose : ''}</p>}
      {(moment.kind === 'film' || filmHandoff) && (
        <div className="film-stage" data-handoff={filmHandoff || undefined}>
          {animatedFilm ? (
            <>
              {!animationLoaded && <img className="film" src={`${filmSource}-poster.webp`} alt="" />}
              <img
                className="film film-animation"
                src={`${filmSource}.webp`}
                alt=""
                onLoad={() => setAnimationLoaded(true)}
                onError={() => finishFilm(false)}
              />
            </>
          ) : (
            <video
              className="film"
              ref={videoRef}
              src={`${filmSource}.mp4`}
              poster={`${filmSource}-poster.webp`}
              autoPlay
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              aria-hidden
              onEnded={() => finishFilm(true)}
              onError={(event) => recoverPlayback(event.currentTarget)}
            />
          )}
        </div>
      )}
      {moment.kind !== 'film' && (
        <div
          className="channel-reveal"
          data-animate={!settled || undefined}
          data-interactive={choices || undefined}
          data-camera={originalFraming ? 'original' : 'reframed'}
          style={{ '--camera-duration': `${CAMERA_DURATION_MS}ms` } as CSSProperties}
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
                      <p className="receipt-brand"><SiteMark size={26} />{copy.poweredBy}</p>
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
          {moment.kind === 'confirmed' && (
            <div className="receipt-flight" aria-hidden>
              <span className="receipt-flight-plane"><SiteMark size={80} /></span>
              <span className="receipt-flight-trail" />
              <span className="receipt-flight-burst" />
            </div>
          )}
          <nav
            className="channel-network"
            data-choices={choices || undefined}
            dir={locale.dir}
            aria-hidden={!choices}
            aria-labelledby={choices ? 'cinema-choices' : undefined}
          >
            {choices && (
              <div className="channel-prompt">
                <h3 id="cinema-choices">{copy.choose}</h3>
              </div>
            )}
            {CINEMA_CHANNELS.map((channel, index) => {
              if (moment.kind === 'handoff' || moment.kind === 'framing') return null;
              const placement = moment.kind === 'notice' ? 'moving' : 'parked';
              const name = cinemaChannelLabel(channel.label, copy);
              const icon = CINEMA_MEDIA + '/icon-' + channel.id + '.svg';
              return (
                <Link
                  className="channel-link"
                  key={channel.id}
                  to={hrefFor('/engage#channel-' + channel.id)}
                  data-channel={channel.id}
                  data-placement={placement}
                  tabIndex={choices ? undefined : -1}
                  onClick={(event) => { if (!choices) event.preventDefault(); }}
                  aria-label={name}
                  style={{
                    '--channel-accent': channel.accent,
                    '--x': channel.x,
                    '--y': channel.y,
                    '--mobile-x': channel.mobileX,
                    '--flight-delay': `${Math.floor(index / 2) * CHANNEL_WAVE_MS + (index % 2) * CHANNEL_SIDE_DELAY_MS}ms`,
                    '--flight-duration': `${CHANNEL_FLIGHT_MS}ms`,
                    '--choice-column': index % 4,
                    '--choice-row': Math.floor(index / 4),
                    '--mobile-choice-column': index % 2,
                    '--mobile-choice-row': Math.floor(index / 2),
                  } as CSSProperties}
                >
                  <span className="channel-glass" aria-hidden>
                    <span className="channel-facet" />
                    <span className="channel-emblem"><img src={icon} width="44" height="44" alt="" /></span>
                    <span className="channel-name">{name}</span>
                    <span className="channel-action"><ChevronRight className="channel-arrow" /></span>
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
