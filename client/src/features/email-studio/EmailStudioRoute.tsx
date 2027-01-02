import { useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { ROUTES } from '@/lib/routes';
import { connectSocket, getSocket } from '@/lib/socket';
import { useAuthStore } from '@/stores/authStore';
import { marketingAPI } from '@/lib/marketingApi';
import { EmailStudioPage } from './EmailStudioPage';
import { fetchAPI } from '@/lib/apiCore';
import { useEngageReadOnly } from '@/engage/engageAccess';
import { useCanWriteMarketing } from '@/pages/marketing/lib/marketingWrite';
import {
  useEmailStudioProjectDetail,
  usePublishStudioTemplateMutation,
  type CampaignExportResponse,
} from './hooks/useEmailStudioApi';
import { useEmailStudioStore } from './stores/useEmailStudioStore';

/**
 * Authenticated entry for AI Email Studio (`/marketing/email-studio`).
 * "Use in Campaign" / auto-save writes compiled HTML to a Lucy draft, Builder campaign,
 * or Engage Templates handoff.
 */
export function EmailStudioRoute(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const userId = user?.authUserId || user?.id || '';
  const setActiveProject = useEmailStudioStore((s) => s.setActiveProject);
  const setLanguage = useEmailStudioStore((s) => s.setLanguage);
  const pipelineStatus = useEmailStudioStore((s) => s.pipelineStatus);
  const autoSavedRef = useRef<string | null>(null);

  const socket = useMemo(() => {
    if (user?.id) return connectSocket(user.id);
    return getSocket();
  }, [user?.id]);

  const campaignId = searchParams.get('campaignId');
  const contentId = searchParams.get('contentId');
  const projectId = searchParams.get('projectId');
  const returnTo = searchParams.get('returnTo');
  const languageParam = searchParams.get('language');

  useEffect(() => {
    if (projectId) setActiveProject(projectId);
  }, [projectId, setActiveProject]);

  useEffect(() => {
    if (languageParam === 'tr' || languageParam === 'en') setLanguage(languageParam);
  }, [languageParam, setLanguage]);

  const { data: projectDetail } = useEmailStudioProjectDetail(
    useEmailStudioStore((s) => s.activeProjectId),
  );
  const publishMutation = usePublishStudioTemplateMutation();
  const engageReadOnly = useEngageReadOnly();
  const canWriteMarketing = useCanWriteMarketing();

  // A link into a marketing draft or campaign writes back to it, which the server allows a manager or admin only.
  const readOnly = engageReadOnly || (Boolean(contentId || campaignId) && !canWriteMarketing);

  const persistToContent = async (payload: CampaignExportResponse): Promise<void> => {
    if (!contentId || !userId) return;
    const existingLanguage =
      languageParam
      || (typeof projectDetail?.project.brand_context?.language === 'string'
        ? projectDetail.project.brand_context.language
        : undefined);
    await marketingAPI.updateContent(userId, contentId, {
      title: payload.subjectLine,
      body: payload.plainTextBody || payload.subjectLine,
      body_html: payload.htmlBody,
      body_design: {
        generatorSource: 'ai-email-studio',
        ai_email_project_id: payload.projectId,
        ...(existingLanguage === 'tr' || existingLanguage === 'en' ? { language: existingLanguage } : {}),
      },
    });
  };

  // Auto-save compiled HTML back to the Lucy email child when generation completes.
  useEffect(() => {
    if (!contentId || !userId || !canWriteMarketing) return;
    if (pipelineStatus.stage !== 'completed') return;
    const gens = projectDetail?.generations ?? [];
    const ready = gens.find((g) => g.compiled_html) ?? null;
    if (!ready?.compiled_html) return;
    const stamp = `${contentId}:${ready.id}`;
    if (autoSavedRef.current === stamp) return;
    autoSavedRef.current = stamp;

    void (async () => {
      try {
        // Go through export-to-campaign so Engage merge tags are rewritten before draft save.
        const payload = await fetchAPI<CampaignExportResponse>(
          `/engage/email-studio/projects/${ready.project_id}/export-to-campaign`,
          {
            method: 'POST',
            body: JSON.stringify({ versionNumber: ready.version_number }),
          },
        );
        await persistToContent(payload);
        toast.success('Email Studio HTML saved to the Lucy draft.');
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not auto-save HTML to the draft.');
      }
    })();
    // persistToContent closes over latest projectDetail intentionally
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stamp-gated
  }, [contentId, userId, canWriteMarketing, pipelineStatus.stage, projectDetail?.generations]);

  const handleExportToCampaign = (payload: CampaignExportResponse): void => {
    void (async () => {
      if (contentId && userId) {
        try {
          await persistToContent(payload);
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not save HTML to the draft.');
          return;
        }
      }

      if (campaignId && userId) {
        try {
          await marketingAPI.updateEmailCampaign(userId, campaignId, {
            subject: payload.subjectLine,
            body_html: payload.htmlBody,
            body_design: {
              generatorSource: 'ai-email-studio',
              ai_email_project_id: payload.projectId,
            },
          });
          toast.success('AI Email Studio HTML applied to the campaign.');
          navigate(`${ROUTES.MARKETING_BUILDER}?open=${encodeURIComponent(campaignId)}`);
          return;
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not update the campaign.');
          return;
        }
      }

      try {
        const published = await publishMutation.mutateAsync({
          projectId: payload.projectId,
          versionNumber: payload.versionNumber,
        });
        toast.success('Engage template ready — pick a segment to send.');
        navigate(
          `${ROUTES.MARKETING}?engageTab=campaigns&engagePanel=campaign-new&templateId=${encodeURIComponent(published.templateId)}`,
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not publish Engage template.');
      }
    })();
  };

  const backTo =
    returnTo === 'lucy' && contentId
      ? `${ROUTES.MARKETING}?contentId=${encodeURIComponent(contentId)}`
      : returnTo === 'lucy' ? ROUTES.MARKETING
        : returnTo === 'builder' || campaignId ? ROUTES.MARKETING_BUILDER
          : ROUTES.MARKETING;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-2">
        <Link
          to={backTo}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
        <span className="text-[10px] uppercase tracking-widest text-zinc-600">AI Email Studio</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <EmailStudioPage
          socket={socket}
          readOnly={readOnly}
          readOnlyMessage={engageReadOnly ? undefined : 'Only a manager or admin can change this email. You can open it and look at every version.'}
          onExportHtmlToCampaign={handleExportToCampaign}
          exportLabel={
            campaignId ? 'Apply to campaign'
              : contentId ? 'Save & prepare to send'
                : 'Prepare to send'
          }
        />
      </div>
    </div>
  );
}
