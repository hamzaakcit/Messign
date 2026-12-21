import { ArtworkImage } from './ArtworkImage';
import email from './assets/lavender.webp';
import social from './assets/aurea-social.webp';
import story from './assets/aurea-story.webp';
import reel from './assets/aurea-reel.webp';
import type { GrowthCopy } from './copy';
import type { RefinementCopy } from './refinementCopy';

export const campaignArt = { email, social, story, reel };
export type CampaignFormat = keyof typeof campaignArt;
const dimensions = { email: [960,720], social: [640,640], story: [478,850], reel: [478,850] } as const;

export function CampaignArt({ format, labels, copy, emailDraft }: {
  format: CampaignFormat; labels: RefinementCopy['lucy']; copy: GrowthCopy['lucy']; emailDraft?: { headline: string; body: string };
}) {
  const titles = { email: labels.emailTitle, social: labels.socialTitle, story: labels.storyTitle, reel: labels.reelTitle };
  const [w,h] = dimensions[format];
  return <div className="gc-campaign-art" data-format={format}>
    <ArtworkImage src={campaignArt[format]} alt="" width={w} height={h} />
    <div className="gc-art-editorial">
      <small>{copy.brand}</small><strong>{emailDraft?.headline ?? titles[format]}</strong>
      {format === 'email' && <><p>{emailDraft?.body ?? labels.claim}</p><span>{labels.emailCta}</span></>}
    </div>
  </div>;
}
