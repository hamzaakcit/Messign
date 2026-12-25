import type { PublicRouteId } from '../../../release/registry';
import { campaignArt } from '../CampaignArt';
import { knit, knitDetail, knitWide, runner } from '../media';
import { journeyKinds, waits, firstPlan, type JourneyKind } from '../product/journeyExample';

/** The six formats a visitor can try, by the last part of their /experience address. */
export const formats = ['email', 'image', 'video', 'social-post', 'pop-up', 'journey'] as const;
export type Format = typeof formats[number];
export const formatRoute: Record<Format, PublicRouteId> = {
  email: 'experienceEmail', image: 'experienceImage', video: 'experienceVideo',
  'social-post': 'experienceSocial', 'pop-up': 'experiencePopup', journey: 'experienceJourney',
};

/** The prepared ideas. Brands, products, codes and addresses are fictional. */
export const sampleIds = ['ritual', 'night', 'runner', 'knit'] as const;
export type SampleId = typeof sampleIds[number];

const art = { ...campaignArt, runner, knit, knitWide, knitDetail };
export type ArtId = keyof typeof art;
/** One frame of a storyboard: a picture, the part of it that has to stay in view and, for a close-up, how far to zoom in on it. */
export type Frame = { art: ArtId; zoom?: number; at?: string };

export const sampleArt: Record<SampleId, {
  brand: string; site: string; code: string;
  wide: ArtId; square: ArtId; tall: ArtId;
  /** The only picture is a small landscape one, so other shapes show it whole on a matching ground. */
  whole?: boolean;
  frames: readonly [Frame, Frame, Frame];
}> = {
  ritual: {
    brand: 'Auréa Skin', site: 'aurea.example', code: 'NIGHT10', wide: 'email', square: 'email', tall: 'story',
    frames: [{ art: 'email', at: '74% 50%' }, { art: 'story' }, { art: 'reel', at: '50% 68%' }],
  },
  night: {
    brand: 'Auréa Skin', site: 'aurea.example', code: 'NIGHT10', wide: 'social', square: 'social', tall: 'reel',
    frames: [{ art: 'reel', at: '50% 68%' }, { art: 'social' }, { art: 'story' }],
  },
  runner: {
    brand: 'Safari Athletics', site: 'safari.example', code: 'RUN10', wide: 'runner', square: 'runner', tall: 'runner', whole: true,
    frames: [{ art: 'runner', zoom: 1.25, at: '20% 78%' }, { art: 'runner', zoom: 1.25, at: '62% 22%' }, { art: 'runner' }],
  },
  knit: {
    brand: 'Maison Velin', site: 'velin.example', code: 'VELIN10', wide: 'knitWide', square: 'knit', tall: 'knit',
    frames: [{ art: 'knitDetail', at: '30% 50%' }, { art: 'knit' }, { art: 'knit', zoom: 1.5, at: '30% 90%' }],
  },
};
export const artSource = (id: ArtId) => art[id];

export const shapes = ['wide', 'square', 'portrait', 'story'] as const;
export type Shape = typeof shapes[number];
export const artFor = (sample: SampleId, shape: Shape): ArtId =>
  sampleArt[sample][shape === 'wide' ? 'wide' : shape === 'square' ? 'square' : 'tall'];

export const placements = ['post', 'story', 'reel'] as const;
export type Placement = typeof placements[number];

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | undefined => values.find((item) => item === value);

/** Which idea an address asks for. An unknown one is the first. */
export const readSample = (search: string): SampleId => oneOf(sampleIds, new URLSearchParams(search).get('idea')) ?? sampleIds[0];
export const withSample = (href: string, sample: SampleId) => sample === sampleIds[0] ? href : `${href}?idea=${sample}`;

/** A journey set up on one page and opened on another. Only the three choices travel, never text a visitor typed. */
export type JourneyRules = { kind: JourneyKind; wait: number; stopOnOrder: boolean };
export function readJourney(search: string): JourneyRules {
  const query = new URLSearchParams(search);
  return {
    kind: oneOf(journeyKinds, query.get('journey')) ?? firstPlan.kind,
    wait: waits.find((value) => String(value) === query.get('wait')) ?? firstPlan.wait,
    stopOnOrder: query.get('order') !== 'continues',
  };
}
export const withJourney = (href: string, { kind, wait, stopOnOrder }: JourneyRules) =>
  `${href}?journey=${kind}&wait=${wait}${stopOnOrder ? '' : '&order=continues'}`;
