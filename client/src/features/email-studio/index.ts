export {
  useEmailStudioStore,
  type ViewportMode,
  type ColorSchemeMode,
  type InspectorTab,
  type LivePipelineStatus,
  type BrandContextDraft,
} from './stores/useEmailStudioStore';

export {
  useEmailStudioProjects,
  useEmailStudioProjectDetail,
  useGenerateEmailMutation,
  useReviseEmailMutation,
  useExportToCampaignMutation,
  useEmailStudioSocketSync,
  type EmailStudioProject,
  type EmailGenerationVersion,
  type CampaignExportResponse,
} from './hooks/useEmailStudioApi';

export { EmailLiveCanvas } from './components/EmailLiveCanvas';

export { EmailStudioPage } from './EmailStudioPage';

export {
  stashEmailStudioExport,
  takeEmailStudioExport,
  type EmailStudioExportPayload,
} from './exportHandoff';
