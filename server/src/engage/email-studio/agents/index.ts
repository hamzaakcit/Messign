/**
 * AI Email Studio multi-agent pipeline exports.
 */
export { runCreativeDirectorAgent } from './creative-director.agent.js';
export { runCopywriterAgent } from './copywriter.agent.js';
export { runVisualDirectorAgent, generateEmailAssets } from './visual-director.agent.js';
export type { EmailAssetMap, ResolvedEmailAsset } from './visual-director.agent.js';
export { runCodeArchitectAgent } from './code-architect.agent.js';
export type { CodeArchitectResult } from './code-architect.agent.js';
export { runQaCriticAgent, runEmailQACritic } from './qa-critic.agent.js';
export type { QaReport, QAReport, QACheckItem } from './qa-critic.agent.js';
export {
  executeSurgicalRevision,
  type SurgicalRevisionInput,
  type SurgicalRevisionResult,
  type RevisionPlan,
} from './surgical-revision.agent.js';
export {
  runEmailStudioPipeline,
  type EmailStudioPipelineResult,
  type EmailStudioProgressCallback,
  type EmailStudioProgressEvent,
} from './pipeline.orchestrator.js';
