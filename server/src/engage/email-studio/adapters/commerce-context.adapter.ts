/**
 * Compatibility path for Phase 4 (`adapters/commerce-context.adapter.ts`).
 * Canonical implementation: `../commerce/campaign-context.js`.
 */
export {
  ManualContextAdapter,
  CampaignContextResolver,
  toEmailManualContext,
  resolveEmailManualContext,
  type NormalizedProductItem,
  type NormalizedCampaignContext,
  type CommerceContextProvider,
} from '../commerce/campaign-context.js';
