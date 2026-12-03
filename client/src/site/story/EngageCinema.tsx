import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteHref } from '../i18n/hooks';
import { useCatalog, useLocale } from '../i18n/LocaleContext';
import { SiteMark } from '../ui';
import { CINEMA_CHANNELS, CINEMA_MEDIA, cinemaChannelLabel } from './engageCinemaChannels';
import { startCinema } from './engageCinemaPlayback';
import './engage-cinema.css';

const STORY_MEDIA = '/assets/engage-cinema-v3';
const STILL_MEDIA = '/assets/engage-cinema-v2';
const SHOE_IMAGE = CINEMA_MEDIA + '/sapphire-runner.webp';
const FILM = STORY_MEDIA + '/alex-shops';
let storyCompleted = false;

export function EngageCinema(): JSX.Element {
  const { home: { cinema: copy } } = useCatalog();
  const locale = useLocale();
  const hrefFor = useSiteHref();
  const { hash } = useLocation();
  const stage = useRef<HTMLElement>(null);
  const [replay, setReplay] = useState(0);
  const [ready, setReady] = useState(false);
  const price = new Intl.NumberFormat(locale.tag, { style: 'currency', currency: 'USD' }).format(129);

  useEffect(() => {
    if (!stage.current) return;
    const skip = replay === 0 && (Boolean(hash) || storyCompleted);
    return startCinema(stage.current, FILM + '.webp', skip, (complete) => {
      if (complete) storyCompleted = true;
      setReady(complete);
    });
  }, [hash, replay]);

  return (
    <section id="engage-cinema" ref={stage} className="ms-engage-cinema" data-testid="engage-cinema" aria-labelledby="cinema-title">
      <h2 id="cinema-title" className="sr-only">{copy.title}</h2>
      <p className="sr-only">{copy.summary}</p>
      <div className="walk" aria-hidden="true">
        <video className="story-film" src={FILM + '.mp4'} poster={FILM + '-poster.webp'} muted playsInline preload="none" disablePictureInPicture />
        <img className="story-film film-fallback" hidden alt="" />
      </div>
      <div className="phone-scene" aria-hidden="true">
        <div className="photo-stage">
          <img className="phone-photo" src={STILL_MEDIA + '/phone-shot.webp'} alt="" />
          <div className="phone-screen">
            <div className="camera-island" />
            <div className="phone-clock" dir="ltr">
              <time className="clock-first" dateTime="12:30">12:30</time>
              <time className="clock-later" dateTime="12:35">12:35</time>
            </div>
            <div className="reminder" dir={locale.dir}>
              <div><strong>Messign</strong><span className="reminder-copy">{copy.shoeReminder}</span></div>
              <img className="reminder-shoe" src={SHOE_IMAGE} alt="" />
            </div>
            <div className="confirmed" dir={locale.dir}>
              <span className="receipt-check">
                <svg viewBox="0 0 24 24"><path d="m5 12 4.5 4.5L19 7" /></svg>
              </span>
              <strong>{copy.confirmed}</strong>
              <small><SiteMark size={24} />{copy.poweredBy}</small>
            </div>
            <div className="home-bar" />
          </div>
        </div>
      </div>
      <div className="price" aria-hidden="true">
        <img src={SHOE_IMAGE} alt="" />
        <div className="price-row" dir={locale.dir}><strong>{price}</strong><span className="buy">{copy.buyNow}</span></div>
      </div>
      <div className="finish-tint" aria-hidden="true" />
      <div className="choices" aria-hidden={!ready} dir={locale.dir} data-testid="cinema-ending">
        <h3 id="cinema-choices">{copy.choose}</h3>
        <nav className="channel-grid" aria-labelledby="cinema-choices">
          {CINEMA_CHANNELS.map((channel, index) => {
            const name = cinemaChannelLabel(channel.label, copy);
            return (
              <Link
                key={channel.id}
                className="channel"
                to={hrefFor('/engage#channel-' + channel.id)}
                tabIndex={ready ? undefined : -1}
                aria-label={name}
                style={{
                  '--accent': channel.accent,
                  '--tile-dark': channel.dark,
                  '--tile-light': channel.light,
                  '--glow-delay': `${-index * .44}s`,
                } as CSSProperties}
              >
                <span className="channel-icon" aria-hidden="true">
                  <img src={STORY_MEDIA + '/icon-' + channel.id + '.svg'} width="34" height="34" alt="" />
                </span>
                <span className="channel-name">
                  {locale.tag.toLowerCase().startsWith('en') && channel.id === 'push' ? (
                    <><span className="channel-name-long">{name}</span><span className="channel-name-short">Push</span></>
                  ) : name}
                </span>
              </Link>
            );
          })}
        </nav>
        <button className="replay" type="button" tabIndex={ready ? undefined : -1} onClick={() => setReplay((count) => count + 1)}>
          {copy.replay}
        </button>
      </div>
    </section>
  );
}
