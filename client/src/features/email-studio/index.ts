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
  usePublishStudioTemplateMutation,
  useEmailStudioSocketSync,
  type EmailStudioProject,
  type EmailGenerationVersion,
  type CampaignExportResponse,
  type PublishStudioTemplateResponse,
} from './hooks/useEmailStudioApi';

export { EmailLiveCanvas } from './components/EmailLiveCanvas';

export { EmailStudioPage } from './EmailStudioPage';

export {
  stashEmailStudioExport,
  takeEmailStudioExport,
  type EmailStudioExportPayload,
} from './exportHandoff';
