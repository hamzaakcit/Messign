import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { fetchAPI } from '@/lib/apiCore';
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

export interface EmailStudioProject {
  id: string;
  title: string;
  brand_context: Record<string, unknown>;
  current_version: number;
  latest_status: 'idle' | 'queued' | 'generating' | 'ready' | 'failed';
  last_error: string | null;
  updated_at: string;
}

export function useEmailStudioProjects() {
  return useQuery({
    queryKey: PROJECTS_KEY,
    queryFn: () => fetchAPI<{ projects: EmailStudioProject[] }>('/engage/email-studio/projects'),
  });
}

export function useEmailStudioProjectDetail(projectId: string | null) {
  return useQuery({
    queryKey: projectId ? projectKey(projectId) : ['ai-email-studio', 'project', 'none'],
    queryFn: () =>
      fetchAPI<{ project: EmailStudioProject; generations: EmailGenerationVersion[] }>(
        `/engage/email-studio/projects/${projectId}`,
      ),
    enabled: Boolean(projectId),
  });
}

export function useGenerateEmailMutation() {
  const queryClient = useQueryClient();
  const { setActiveProject, updatePipelineStatus } = useEmailStudioStore();

  return useMutation({
    mutationFn: (payload: {
      title?: string;
      prompt: string;
      brandContext: Partial<BrandContextDraft>;
    }) =>
      fetchAPI<{ project: EmailStudioProject; jobId: string }>(
        '/engage/email-studio/projects/generate',
        {
          method: 'POST',
          body: JSON.stringify(payload),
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
  const { updatePipelineStatus } = useEmailStudioStore();

  return useMutation({
    mutationFn: (payload: {
      projectId: string;
      prompt: string;
      parentVersion?: number;
      targetSectionId?: string;
    }) =>
      fetchAPI<{ projectId: string; jobId: string; status: string }>(
        `/engage/email-studio/projects/${payload.projectId}/revise`,
        {
          method: 'POST',
          body: JSON.stringify({
            prompt: payload.prompt,
            parentVersion: payload.parentVersion,
            targetSectionId: payload.targetSectionId,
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
 * Subscribes to Socket.io `email-studio:progress` events for the active project.
 * Joins via `email-studio:join` (server validates org ownership).
 */
export function useEmailStudioSocketSync(socket: Socket | null, projectId: string | null): void {
  const queryClient = useQueryClient();
  const { updatePipelineStatus, setSelectedVersion, setRevisionInput } = useEmailStudioStore();

  useEffect(() => {
    if (!socket || !projectId) return;

    socket.emit('email-studio:join', { projectId });

    const handleProgress = (event: {
      projectId: string;
      stage: LivePipelineStatus['stage'];
      agentName: string;
      progressPercent: number;
      message: string;
      versionNumber?: number;
      error?: string;
    }) => {
      if (event.projectId !== projectId) return;

      const isTerminal = event.stage === 'completed' || event.stage === 'failed';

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
      socket.emit('email-studio:leave', { projectId });
    };
  }, [socket, projectId, queryClient, updatePipelineStatus, setSelectedVersion, setRevisionInput]);
}
