/**
 * AI Email Studio — schemas, compiler, agents, persistence, queue, and HTTP routes.
 */
export * from './schemas/index.js';
export * from './compiler/index.js';
export * from './agents/index.js';
export * from './commerce/index.js';
export * from './adapters/commerce-context.adapter.js';
export * from './bridges/campaign-export.bridge.js';
export {
  AiEmailRepository,
  type AiEmailProjectRow,
  type AiEmailGenerationRow,
  type AiEmailProjectStatus,
  type AiEmailGenerationType,
} from './aiEmailRepository.js';
export {
  emailStudioQueue,
  EMAIL_STUDIO_QUEUE_NAME,
  enqueueEmailStudioJob,
  type EmailStudioJobPayload,
} from './queue/emailStudioQueue.js';
export { emailStudioRouter } from './emailStudioRoutes.js';
export {
  exportGenerationForCampaign,
  type CampaignReadyEmailPayload,
} from './export-for-campaign.js';
