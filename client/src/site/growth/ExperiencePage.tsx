import { useLocation } from 'react-router-dom';
import { CampaignTransformer } from '../design-gallery/growth-canvas/experience/CampaignTransformer';
import { CustomerPassport } from '../design-gallery/growth-canvas/experience/CustomerPassport';
import { ExperienceCenter } from '../design-gallery/growth-canvas/experience/ExperienceCenter';
import { FormatPage } from '../design-gallery/growth-canvas/experience/FormatPage';
import { LivingStorefront } from '../design-gallery/growth-canvas/experience/LivingStorefront';
import { formats } from '../design-gallery/growth-canvas/experience/samples';
import { SocialInbox } from '../design-gallery/growth-canvas/experience/SocialInbox';
import { TimeMachine } from '../design-gallery/growth-canvas/experience/TimeMachine';
import { experiencePaths } from './experiencePaths';
import { PreviewPage } from './PreviewPage';

const simulations: Partial<Record<string, () => JSX.Element>> = {
  'experience/journey-time-machine': TimeMachine,
  'experience/campaign-transformer': CampaignTransformer,
  'experience/living-storefront': LivingStorefront,
  'experience/social-inbox': SocialInbox,
  'experience/customer-intelligence': CustomerPassport,
};

/** Which Experience Center page an address shows. The format pages are one component, so a draft lives across them. */
export function ExperienceView({ path }: { path: string }): JSX.Element {
  const Simulation = simulations[path];
  if (Simulation) return <Simulation />;
  const format = formats.find((item) => path === `experience/${item}`);
  return format ? <FormatPage format={format} /> : <ExperienceCenter />;
}

/** The Experience Center, served at /experience and the paths under it, with their /en and /tr addresses, for review. */
export function ExperiencePage(): JSX.Element {
  const { pathname } = useLocation();
  const path = experiencePaths.find((item) => pathname.endsWith(`/${item}`)) ?? 'experience';
  return <PreviewPage name={path}><ExperienceView path={path} /></PreviewPage>;
}
