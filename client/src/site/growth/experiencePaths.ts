import type { PublicRouteId } from '../release/registry';

/** The Experience Center pages built so far: everything after the language in their address. */
export const experiencePages = {
  experience: 'experience',
  experienceEmail: 'experience/email',
  experienceImage: 'experience/image',
  experienceVideo: 'experience/video',
  experienceSocial: 'experience/social-post',
  experiencePopup: 'experience/pop-up',
  experienceJourney: 'experience/journey',
  journeyTimeMachine: 'experience/journey-time-machine',
  campaignTransformer: 'experience/campaign-transformer',
  livingStorefront: 'experience/living-storefront',
  experienceInbox: 'experience/social-inbox',
  experienceIntelligence: 'experience/customer-intelligence',
} as const satisfies Partial<Record<PublicRouteId, string>>;
export type ExperiencePath = typeof experiencePages[keyof typeof experiencePages];
export const experiencePaths = Object.values(experiencePages);
