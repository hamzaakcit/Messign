import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteHref } from '../i18n/hooks';
import { useCatalog, useLocale } from '../i18n/LocaleContext';
import { CINEMA_CHANNELS, CINEMA_MEDIA, cinemaChannelLabel } from './engageCinemaChannels';
import './engage-cinema.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const SHOE_IMAGE = CINEMA_MEDIA + '/sapphire-runner.webp';

const ENDING = [
  { moment: 'whatsapp', delay: 700 },
  { moment: 'email', delay: 650 },
  { moment: 'sms', delay: 650 },
  { moment: 'checkout', delay: 1370 },
  { moment: 'tap', delay: 410 },
  { moment: 'confirmed', delay: 0 },
] as const;

type Moment = 'film' | 'settled' | (typeof ENDING)[number]['moment'];

// The film plays once per document. Returning from a channel restores the receipt immediately.
let storyCompleted = false;

function initialMoment(): Moment {
  return storyCompleted || window.matchMedia?.(REDUCED_MOTION).matches ? 'settled' : 'film';
}

function followPhoneInPortrait(video: HTMLVideoElement): void {
  const frame = video.currentTime * 24;
  let anchor = 69;
  if (frame < 70) anchor = 68 + (4.5 * frame) / 70;
  else if (frame < 131) anchor = 31;
  else if (frame < 197) anchor = 38;
  else if (frame < 242) anchor = 52;
  else if (frame < 330) {
    const progress = Math.min(1, Math.max(0, (frame - 253) / 64));
    anchor = 25 + 47 * progress * progress * (3 - 2 * progress);
  } else if (frame < 342) anchor = 36;
  video.style.setProperty('--film-x', anchor + '%');
}

export function EngageCinema(): JSX.Element {
  const { home: { cinema: copy } } = useCatalog();
  const locale = useLocale();
  const hrefFor = useSiteHref();
  const { hash } = useLocation();
  const [moment, setMoment] = useState<Moment>(() => hash ? 'settled' : initialMoment());
  const [announcement, setAnnouncement] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const firstChannel = useRef<HTMLAnchorElement>(null);
  const focusFirstChoice = useRef(false);

  const settled = moment === 'settled';
  const confirmed = moment === 'confirmed' || settled;
  const showOrderScreen = confirmed || moment === 'checkout' || moment === 'tap';
  const photo = showOrderScreen || moment === 'film' ? 'idle' : moment;
  const subtotal = new Intl.NumberFormat(locale.tag, { style: 'currency', currency: 'USD' }).format(129);

  useEffect(() => {
    const preference = window.matchMedia?.(REDUCED_MOTION);
    const settleOnPreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMoment('settled');
    };
    preference?.addEventListener?.('change', settleOnPreferenceChange);
    return () => preference?.removeEventListener?.('change', settleOnPreferenceChange);
  }, []);

  useEffect(() => {
    if (moment !== 'film' || hash) return;
    const video = videoRef.current;
    if (!video) return;
    let active = true;
    let frameRequest: number | undefined;
    const updateFrame = () => {
      if (!active) return;
      followPhoneInPortrait(video);
      frameRequest = video.requestVideoFrameCallback(updateFrame);
    };
    if ('requestVideoFrameCallback' in video) {
      frameRequest = video.requestVideoFrameCallback(updateFrame);
    }
    for (const scene of ['whatsapp', 'email', 'sms', 'idle']) {
      const image = new Image();
      image.src = CINEMA_MEDIA + '/scene-' + scene + '.webp';
    }
    const shoe = new Image();
    shoe.src = SHOE_IMAGE;
    video.play()?.catch(() => { if (active) setMoment('settled'); });
    return () => {
      active = false;
      if (frameRequest !== undefined) video.cancelVideoFrameCallback(frameRequest);
    };
  }, [moment, hash]);

  useEffect(() => {
    if (confirmed) storyCompleted = true;
    if (settled && focusFirstChoice.current) {
      firstChannel.current?.focus({ preventScroll: true });
      focusFirstChoice.current = false;
    }
    const stepIndex = ENDING.findIndex((step) => step.moment === moment);
    const step = ENDING[stepIndex];
    const next = ENDING[stepIndex + 1];
    if (!step || !next) return;
    const timer = window.setTimeout(() => setMoment(next.moment), step.delay);
    return () => window.clearTimeout(timer);
  }, [moment, confirmed, settled]);

  // Hash-addressed content already gives the visitor a destination below the film.
  useEffect(() => {
    if (hash && moment === 'film') setMoment('settled');
  }, [hash, moment]);

  const skip = () => {
    focusFirstChoice.current = true;
    setMoment('settled');
  };

  return (
    <section id="engage-cinema" className="ms-engage-cinema" data-testid="engage-cinema" aria-labelledby="cinema-title">
      <h2 id="cinema-title" className="sr-only">{copy.title}</h2>
      <p className="sr-only">{copy.summary}</p>
      {moment !== 'film' && !settled && <p className="sr-only" aria-live="polite">{announcement}</p>}
      {moment === 'film' ? (
        <>
          <video
            className="film"
            ref={videoRef}
            src={CINEMA_MEDIA + '/alexs-story-cut.mp4'}
            poster={CINEMA_MEDIA + '/alex-poster.webp'}
            muted
            playsInline
            disablePictureInPicture
            aria-hidden
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (typeof video.requestVideoFrameCallback !== 'function') followPhoneInPortrait(video);
            }}
            onEnded={() => setMoment('whatsapp')}
            onError={() => setMoment('settled')}
          />
          <button type="button" className="skip-intro" onClick={skip}>{copy.skip}</button>
        </>
      ) : (
        <div className="channel-reveal" data-animate={!settled || undefined} data-testid="cinema-ending">
          <div className="reveal-view">
            <div className="reveal-plane">
              <img className="reveal-photo" src={CINEMA_MEDIA + '/scene-' + photo + '.webp'} alt="" />
              {showOrderScreen && (
                <div className="order-screen" data-step={moment} dir={locale.dir}>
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
                      <p>{copy.thanks}</p>
                      <figure>
                        <img className="order-shoe" src={SHOE_IMAGE} width="640" height="304" alt={copy.shoeAlt} />
                        <figcaption>Sapphire Runner</figcaption>
                      </figure>
                    </div>
                  ) : (
                    <div className="checkout-screen" aria-hidden>
                      <p className="checkout-heading">{copy.checkout}</p>
                      <img className="order-shoe" src={SHOE_IMAGE} width="640" height="304" alt="" />
                      <strong className="order-product-name">Sapphire Runner</strong>
                      <p className="order-variant">{copy.variant}</p>
                      <p className="checkout-subtotal"><span>{copy.subtotal}</span><strong>{subtotal}</strong></p>
                      <span className="checkout-place">{copy.placeOrder}</span>
                    </div>
                  )}
                  <div className="order-home-bar" aria-hidden />
                </div>
              )}
            </div>
          </div>
          <div className="reveal-tint" aria-hidden />
          {confirmed && (
            <nav
              className="channel-network"
              aria-labelledby="cinema-choices"
              onAnimationEnd={(event) => {
                if (event.target === event.currentTarget && event.animationName === 'ms-cinema-choices-ready') {
                  setAnnouncement(copy.choose);
                }
              }}
            >
              <div className="channel-prompt" dir={locale.dir}>
                <p className="cinema-demo-caption">{copy.title}</p>
                <h3 id="cinema-choices">{copy.choose}</h3>
              </div>
              {CINEMA_CHANNELS.map((channel, index) => (
                <Link
                  className="channel-link"
                  key={channel.id}
                  ref={index === 0 ? firstChannel : undefined}
                  to={hrefFor('/engage#channel-' + channel.id)}
                  style={{
                    '--x': channel.x,
                    '--y': channel.y,
                    '--mobile-x': channel.mobileX,
                    '--delay': (0.12 + index * 0.125) + 's',
                    '--from': channel.x < 50 ? '12px' : '-12px',
                  } as CSSProperties}
                >
                  <img src={CINEMA_MEDIA + '/icon-' + channel.id + '.svg'} width="44" height="44" alt="" />
                  <span dir={locale.dir}>{cinemaChannelLabel(channel.label, copy)}</span>
                </Link>
              ))}
            </nav>
          )}
        </div>
      )}
    </section>
  );
}
