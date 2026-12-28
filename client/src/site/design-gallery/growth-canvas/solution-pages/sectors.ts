import { artSource, sampleArt, withJourney, withSample, type ArtId, type SampleId } from '../experience/samples';
import { runnerWindow } from '../media';

/** The industries with a page. Each has one fictional brand, which is also an idea in the Experience Center. */
export const sectors = ['ecommerce', 'fashion', 'beauty'] as const;
export type Sector = typeof sectors[number];
export const goals = ['cartRecovery', 'retention'] as const;
export type Goal = typeof goals[number];

export const sectorIdea: Record<Sector, SampleId> = { ecommerce: 'runner', fashion: 'knit', beauty: 'ritual' };
const tall: Record<Sector, { source: string; alt: ArtId | 'window' }> = {
  ecommerce: { source: runnerWindow, alt: 'window' },
  fashion: { source: artSource('knit'), alt: 'knit' },
  beauty: { source: artSource('social'), alt: 'social' },
};
/** What every page needs to draw a sector's brand. `tall` is its large picture, `wide` the one in messages. */
export const sectorArt = (sector: Sector) => {
  const { brand, site, code, wide, square } = sampleArt[sectorIdea[sector]];
  return { brand, site, code, wide: artSource(wide), wideAlt: wide, square: artSource(square), tall: tall[sector].source, tallAlt: tall[sector].alt, initial: [...brand][0]! };
};

/** What sends an automation in Messign, and so where its limits come from. */
export type PlayOwner = 'journey' | 'campaign' | 'popup' | 'push';
export const goalPlays = {
  cartRecovery: { reminders: 'journey', channel: 'journey', onSite: 'popup', push: 'push' },
  retention: { second: 'journey', reorder: 'journey', winback: 'journey', date: 'journey' },
} as const satisfies Record<Goal, Record<string, PlayOwner>>;
export const ownPlays = {
  exit: 'popup', first: 'campaign', size: 'journey', launch: 'popup', care: 'journey', next: 'journey', hello: 'popup',
} as const satisfies Record<string, PlayOwner>;
export type CartPlay = keyof typeof goalPlays.cartRecovery;
export type RetentionPlay = keyof typeof goalPlays.retention;
export type OwnPlay = keyof typeof ownPlays;
export type PlayId = CartPlay | RetentionPlay | OwnPlay;

/** Each industry's playbook, in order. Some of its automations are also part of a goal. */
export const industryPlays: Record<Sector, readonly PlayId[]> = {
  ecommerce: ['reminders', 'exit', 'second', 'winback'],
  fashion: ['first', 'size', 'launch', 'care'],
  beauty: ['reorder', 'next', 'date', 'hello'],
};
export const playsOf = (goal: Goal) => Object.keys(goalPlays[goal]) as PlayId[];
export const playOwner: Record<PlayId, PlayOwner> = { ...goalPlays.cartRecovery, ...goalPlays.retention, ...ownPlays };

/** Which industry a page without one of its own shows. An unknown one is the first. */
export const readSector = (search: string): Sector => sectors.find((id) => id === new URLSearchParams(search).get('industry')) ?? sectors[0];
export const withSector = (href: string, sector: Sector) => sector === sectors[0] ? href : `${href}?industry=${sector}`;

/** The journey of the Time Machine that belongs to a goal. */
export const goalJourney = (href: string, goal: Goal) =>
  withJourney(href, { kind: goal === 'cartRecovery' ? 'cart' : 'winback', wait: goal === 'cartRecovery' ? 1 : 3, stopOnOrder: true });
export const sectorExample = (href: string, sector: Sector) => withSample(href, sectorIdea[sector]);
