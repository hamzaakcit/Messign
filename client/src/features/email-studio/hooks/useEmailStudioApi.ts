import { useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { fetchAPI } from '@/lib/apiCore';
import { sanitizeBrandContextForApi } from '../lib/sanitizeBrandContext';
import {
  useEmailStudioStore,
  type BrandContextDraft,
  type LivePipelineStatus,
} from '../stores/useEmailStudioStore';

const PROJECTS_KEY = ['ai-email-studio', 'projects'] as const;
const projectKey = (projectId: string) => ['ai-email-studio', 'project', projectId] as const;

export interface EmailGenerationVersion {
  id: string;
  project_id: string;
  version_number: number;
  generation_type: 'full' | 'surgical_revision';
  parent_version: number | null;
  prompt: string;
  target_section_id: string | null;
  creative_brief: {
    campaignTitle: string;
    aestheticDirection: string;
    brandPersona: string;
    sections: Array<{
      sectionId: string;
      layoutType: string;
      copyRole: string;
      visualNotes: string;
    }>;
    signatureDesignMoves: string[];
  } | null;
  copy_deck: {
    subjectLine: string;
    preheaderText: string;
  } | null;
  generated_assets: Record<string, { publicUrl: string; altText: string; width: number; height: number }>;
  tsx_source: string | null;
  compiled_html: string | null;
  plain_text: string | null;
  qa_report: {
    status?: 'passed' | 'passed_with_warnings' | 'failed' | string;
    score?: number;
    htmlByteSize?: number;
    gmailClipSafe?: boolean;
    checks?: Array<{
      code: string;
      severity: 'pass' | 'warning' | 'critical' | string;
      message: string;
    }>;
    passed?: boolean;
    issues?: string[];
    summary?: string;
  } | null;
  metrics: {
    durationMs?: number;
    htmlByteSize?: number;
  };
  created_at: string;
}

export interface CampaignExportResponse {
  subjectLine: string;
  preheaderText: string;
  htmlBody: string;
  plainTextBody: string;
  generatorSource: 'ai-email-studio';
  qaStatus: string;
  projectId: string;
  versionNumber: number;
}

export interface PublishStudioTemplateResponse extends CampaignExportResponse {
  templateId: string;
  templateKey: string;
  templateName: string;
  version: number;
  created: boolean;
  marketingContentId: string | null;
}

export interface EmailStudioProject {
  id: string;
  title: string;
  brand_context: Record<string, unknown>;
  current_version: number;
  latest_status: 'idle' | 'queued' | 'generating' | 'ready' | 'failed';
  last_error: string | null;
  updated_at: string;
}

function hydratePipelineFromProject(project: EmailStudioProject): Partial<LivePipelineStatus> {
  switch (project.latest_status) {
    case 'queued':
      return {
        isRunning: true,
        stage: 'queued',
        agentName: 'StudioOrchestrator',
        progressPercent: 5,
        message: 'Email Studio job queued…',
        error: undefined,
      };
    case 'generating':
      return {
        isRunning: true,
        stage: 'creative_director',
        agentName: 'StudioOrchestrator',
        progressPercent: 20,
        message: 'Multi-agent pipeline is running…',
        error: undefined,
      };
    case 'failed':
      return {
        isRunning: false,
        stage: 'failed',
        agentName: 'PipelineGuard',
        progressPercent: 100,
        message: project.last_error || 'Generation failed.',
        error: project.last_error || 'Generation failed.',
      };
    case 'ready':
      return {
        isRunning: false,
        stage: 'completed',
        agentName: 'StudioOrchestrator',
        progressPercent: 100,
        message: 'Ready.',
        error: undefined,
      };
    default:
      return {
        isRunning: false,
        stage: 'idle',
        agentName: '',
        progressPercent: 0,
        message: '',
        error: undefined,
      };
  }
}

export function useEmailStudioProjects() {
  return useQuery({
    queryKey: PROJECTS_KEY,
    queryFn: () => fetchAPI<{ projects: EmailStudioProject[] }>('/engage/email-studio/projects'),
  });
}

export function useEmailStudioProjectDetail(projectId: string | null) {
  const brandHydratedRef = useRef<string | null>(null);
  const statusHydratedRef = useRef<string | null>(null);

  const query = useQuery({
    queryKey: projectId ? projectKey(projectId) : ['ai-email-studio', 'project', 'none'],
    queryFn: () =>
      fetchAPI<{ project: EmailStudioProject; generations: EmailGenerationVersion[] }>(
        `/engage/email-studio/projects/${projectId}`,
      ),
    enabled: Boolean(projectId),
    refetchInterval: (q) => {
      const status = q.state.data?.project.latest_status;
      return status === 'queued' || status === 'generating' ? 4000 : false;
    },
  });

  useEffect(() => {
    if (!projectId || !query.data?.project) return;
    const project = query.data.project;
    const store = useEmailStudioStore.getState();

    if (brandHydratedRef.current !== projectId) {
      brandHydratedRef.current = projectId;
      const brand = project.brand_context ?? {};
      store.updateBrandContext({
        brandName: typeof brand.brandName === 'string' ? brand.brandName : '',
        logoUrl: typeof brand.logoUrl === 'string' ? brand.logoUrl : '',
        primaryColor: typeof brand.primaryColor === 'string' ? brand.primaryColor : '#111111',
        secondaryColor: typeof brand.secondaryColor === 'string' ? brand.secondaryColor : '#C8A97E',
        productDetails: typeof brand.productDetails === 'string' ? brand.productDetails : '',
        offerDetails: typeof brand.offerDetails === 'string' ? brand.offerDetails : '',
        targetAudience: typeof brand.targetAudience === 'string' ? brand.targetAudience : '',
        toneOfVoice: typeof brand.toneOfVoice === 'string' ? brand.toneOfVoice : 'Editorial, refined, high-converting',
      });
      if (brand.language === 'tr' || brand.language === 'en') {
        store.setLanguage(brand.language);
      }
    }

    const statusKey = `${projectId}:${project.latest_status}:${project.last_error ?? ''}`;
    const live = store.pipelineStatus;
    const socketAhead =
      live.isRunning
      && live.stage !== 'idle'
      && live.stage !== 'queued'
      && (project.latest_status === 'queued' || project.latest_status === 'generating');

    if (!socketAhead && statusHydratedRef.current !== statusKey) {
      statusHydratedRef.current = statusKey;
      store.updatePipelineStatus(hydratePipelineFromProject(project));
    }

    const gens = query.data.generations;
    if (gens.length > 0 && store.selectedVersionNumber == null) {
      store.setSelectedVersion(gens[0]!.version_number);
    }
  }, [projectId, query.data]);

  return query;
}

export function useGenerateEmailMutation() {
  const queryClient = useQueryClient();
  const { setActiveProject, updatePipelineStatus, language } = useEmailStudioStore();

  return useMutation({
    mutationFn: (payload: {
      title?: string;
      prompt: string;
      brandContext: Partial<BrandContextDraft>;
      language?: 'en' | 'tr';
    }) =>
      fetchAPI<{ project: EmailStudioProject; jobId: string }>(
        '/engage/email-studio/projects/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            title: payload.title,
            prompt: payload.prompt,
            language: payload.language ?? language,
            brandContext: sanitizeBrandContextForApi(payload.brandContext),
          }),
        },
      ),
    onMutate: () => {
      updatePipelineStatus({
        isRunning: true,
        stage: 'queued',
        agentName: 'Studio Dispatcher',
        progressPercent: 8,
        message: 'Initializing multi-agent creative pipeline...',
        error: undefined,
      });
    },
    onSuccess: (data) => {
      setActiveProject(data.project.id);
      void queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
    },
    onError: (err: Error) => {
      updatePipelineStatus({
        isRunning: false,
        stage: 'failed',
        agentName: 'Dispatcher',
        progressPercent: 100,
        message: err.message,
        error: err.message,
      });
    },
  });
}

export function useReviseEmailMutation() {
  const { updatePipelineStatus, language } = useEmailStudioStore();

  return useMutation({
    mutationFn: (payload: {
      projectId: string;
      prompt: string;
      parentVersion?: number;
      targetSectionId?: string;
      language?: 'en' | 'tr';
    }) =>
      fetchAPI<{ projectId: string; jobId: string; status: string }>(
        `/engage/email-studio/projects/${payload.projectId}/revise`,
        {
          method: 'POST',
          body: JSON.stringify({
            prompt: payload.prompt,
            parentVersion: payload.parentVersion,
            targetSectionId: payload.targetSectionId,
            language: payload.language ?? language,
          }),
        },
      ),
    onMutate: () => {
      updatePipelineStatus({
        isRunning: true,
        stage: 'queued',
        agentName: 'Surgical Director',
        progressPercent: 12,
        message: 'Preparing surgical design revision...',
        error: undefined,
      });
    },
    onError: (err: Error) => {
      updatePipelineStatus({
        isRunning: false,
        stage: 'failed',
        agentName: 'Surgical Director',
        progressPercent: 100,
        message: err.message,
        error: err.message,
      });
    },
  });
}

/**
 * Exports a compiled generation through the campaign bridge endpoint.
 */
export function useExportToCampaignMutation() {
  return useMutation({
    mutationFn: (payload: { projectId: string; versionNumber?: number }) =>
      fetchAPI<CampaignExportResponse>(
        `/engage/email-studio/projects/${payload.projectId}/export-to-campaign`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(payload.versionNumber != null ? { versionNumber: payload.versionNumber } : {}),
          }),
        },
      ),
  });
}

/**
 * Publishes compiled Studio HTML as an Engage email template (create or new version).
 */
export function usePublishStudioTemplateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { projectId: string; versionNumber?: number; templateId?: string }) =>
      fetchAPI<PublishStudioTemplateResponse>(
        `/engage/email-studio/projects/${payload.projectId}/publish-template`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(payload.versionNumber != null ? { versionNumber: payload.versionNumber } : {}),
            ...(payload.templateId ? { templateId: payload.templateId } : {}),
          }),
        },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['engage', 'templates'] });
    },
  });
}

/**
 * Subscribes to Socket.io `email-studio:progress` events for the active project.
 * Joins via `email-studio:join` after the socket is connected (server validates org ownership).
 */
export function useEmailStudioSocketSync(socket: Socket | null, projectId: string | null): void {
  const queryClient = useQueryClient();
  const { updatePipelineStatus, setSelectedVersion, setRevisionInput, setPreviewHtml } = useEmailStudioStore();

  useEffect(() => {
    if (!socket || !projectId) return;

    const join = (): void => {
      socket.emit('email-studio:join', { projectId });
    };

    if (socket.connected) {
      join();
    } else {
      socket.once('connect', join);
    }

    const handleProgress = (event: {
      projectId: string;
      stage: LivePipelineStatus['stage'];
      agentName: string;
      progressPercent: number;
      message: string;
      versionNumber?: number;
      previewHtml?: string;
      error?: string;
    }) => {
      if (event.projectId !== projectId) return;

      // Ignore premature completed without a persisted version (race with DB save).
      if (event.stage === 'completed' && event.versionNumber == null) {
        if (event.previewHtml) setPreviewHtml(event.previewHtml);
        updatePipelineStatus({
          isRunning: true,
          stage: 'qa_critic',
          agentName: event.agentName,
          progressPercent: Math.min(event.progressPercent, 97),
          message: event.message || 'Persisting compiled HTML…',
          error: undefined,
        });
        return;
      }

      const isTerminal = event.stage === 'completed' || event.stage === 'failed';

      if (event.previewHtml) {
        setPreviewHtml(event.previewHtml);
      }

      updatePipelineStatus({
        isRunning: !isTerminal,
        stage: event.stage,
        agentName: event.agentName,
        progressPercent: event.progressPercent,
        message: event.message,
        error: event.error,
      });

      if (event.stage === 'completed') {
        if (event.versionNumber) {
          setSelectedVersion(event.versionNumber);
        }
        setRevisionInput('');
        void queryClient.invalidateQueries({ queryKey: projectKey(projectId) });
        void queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      }
    };

    socket.on('email-studio:progress', handleProgress);
    return () => {
      socket.off('email-studio:progress', handleProgress);
      socket.off('connect', join);
      socket.emit('email-studio:leave', { projectId });
    };
  }, [socket, projectId, queryClient, updatePipelineStatus, setSelectedVersion, setRevisionInput, setPreviewHtml]);
}
