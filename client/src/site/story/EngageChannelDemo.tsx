import { Link, useLocation } from 'react-router-dom';
import { useCatalog } from '../i18n/LocaleContext';
import { useSiteHref } from '../i18n/hooks';
import { Kicker, PrimaryLink, SiteContainer } from '../ui';
import { CINEMA_CHANNELS, CINEMA_MEDIA, cinemaChannelLabel } from './engageCinemaChannels';

export function EngageChannelDemo(): JSX.Element | null {
  const { hash } = useLocation();
  const { home } = useCatalog();
  const hrefFor = useSiteHref();
  const channel = CINEMA_CHANNELS.find(({ id }) => hash === '#channel-' + id);
  if (!channel) return null;

  const copy = home.cinema;
  const name = cinemaChannelLabel(channel.label, copy);
  return (
    <section id={'channel-' + channel.id} aria-labelledby="selected-channel-title" className="bg-[#0c1733] text-white">
      <SiteContainer className="grid items-center gap-8 py-14 md:grid-cols-2 md:py-20">
        <div>
          <Link to={hrefFor('/#engage-cinema')} className="mb-8 inline-flex text-[15px] font-medium text-[#c9d3e3] hover:text-white">
            {copy.back}
          </Link>
          <Kicker tone="ink">{copy.demo}</Kicker>
          <h2 id="selected-channel-title" className="mt-3 text-[clamp(2rem,4vw,3.5rem)] font-medium tracking-tight">
            {name}
          </h2>
          <p className="mb-6 mt-4 max-w-[32rem] text-base leading-7 text-[#c9d3e3]">{copy.summary}</p>
          <PrimaryLink href={channel.learnHref}>{home.hero.explore}</PrimaryLink>
        </div>
        <img
          src={CINEMA_MEDIA + '/scene-' + channel.id + '.webp'}
          alt=""
          width="1440"
          height="810"
          className="w-full rounded-2xl"
        />
      </SiteContainer>
    </section>
  );
}
