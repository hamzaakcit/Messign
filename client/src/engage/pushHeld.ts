import type { PushCampaign } from './websiteApi';

/** Why pushes are not going out right now, in words. */
export const HELD_NOTE: Record<NonNullable<PushCampaign['heldReason']>, string> = {
  send_mode_off: 'Sending is switched off on this server.',
  send_mode_sandbox: 'This server is in sandbox mode, so campaigns are not delivered to visitors.',
  tenant_send_disabled: 'Sending is off for your organization. You can turn it on in Settings.',
  website_off: 'This website is turned off. You can turn it on in Setup.',
  website_unverified: 'The domain proof of this website has expired. Verify the domain again in Setup.',
  website_test_mode: 'This website is in test mode. Push campaigns go out once it is live, which you can do in Setup.',
};
