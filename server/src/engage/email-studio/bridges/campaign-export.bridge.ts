/**
 * Campaign bridge: packages a compiled Email Studio generation for engage templates / campaigns.
 */
export {
  exportGenerationForCampaign,
  type CampaignReadyEmailPayload,
} from '../export-for-campaign.js';

export {
  publishStudioEmailAsTemplate,
  type PublishStudioTemplateResult,
} from './publish-template.bridge.js';
