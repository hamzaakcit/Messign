import { campaignArt } from './CampaignArt';
import type { GrowthCopy } from './copy';
import { channelArt } from './media';
import type { RefinementCopy } from './refinementCopy';

export const channelFormats = ['sms', 'whatsapp', 'push', 'popup'] as const;
export type ChannelFormat = typeof channelFormats[number];

/** The prepared campaign as a message a shopper would see. Pictures and text only: the calls to action do nothing. */
export function CampaignChannel({ format, copy, labels }: {
  format: ChannelFormat; copy: GrowthCopy['lucy']; labels: RefinementCopy['lucy'];
}) {
  return <div className="gc-channel-card" data-channel-format={format}>
    <p className="gc-channel-head"><img src={channelArt[format]} alt="" width="18" height="18" /><b>{labels.channelNames[format]}</b></p>
    {format === 'sms' && <p className="gc-channel-bubble">{`${copy.brand}: ${labels.smsBody}`}</p>}
    {format === 'whatsapp' && <div className="gc-channel-bubble gc-channel-wa">
      <b>{copy.brand}</b><p>{labels.whatsappBody}</p><span>{labels.emailCta}</span>
    </div>}
    {format === 'push' && <div className="gc-channel-note">
      <img src={campaignArt.social} alt="" width="40" height="40" loading="lazy" />
      <div><small>{copy.brand}</small><b>{labels.emailTitle}</b><p>{labels.pushBody}</p></div>
    </div>}
    {format === 'popup' && <div className="gc-channel-popup">
      <img src={campaignArt.email} alt="" width="960" height="720" loading="lazy" />
      <b>{labels.popupBody}</b><span>{labels.emailCta}</span>
    </div>}
  </div>;
}
