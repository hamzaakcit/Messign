import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { ROUTES } from '@/lib/routes';
import { connectSocket, getSocket } from '@/lib/socket';
import { useAuthStore } from '@/stores/authStore';
import { marketingAPI } from '@/lib/marketingApi';
import { EmailStudioPage } from './EmailStudioPage';
import { stashEmailStudioExport } from './exportHandoff';
import type { CampaignExportResponse } from './hooks/useEmailStudioApi';

/**
 * Authenticated entry for AI Email Studio (`/marketing/email-studio`).
 * "Use in Campaign" calls the export-to-campaign bridge, then either updates a
 * Builder campaign or opens Engage Templates with the compiled HTML prefilled.
 */
export function EmailStudioRoute(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const userId = user?.authUserId || user?.id || '';

  const socket = useMemo(() => {
    if (user?.id) return connectSocket(user.id);
    return getSocket();
  }, [user?.id]);

  const campaignId = searchParams.get('campaignId');
  const returnTo = searchParams.get('returnTo');

  const handleExportToCampaign = (payload: CampaignExportResponse): void => {
    void (async () => {
      if (campaignId && userId) {
        try {
          await marketingAPI.updateEmailCampaign(userId, campaignId, {
            subject: payload.subjectLine,
            body_html: payload.htmlBody,
          });
          toast.success('AI Email Studio HTML applied to the campaign.');
          navigate(`${ROUTES.MARKETING_BUILDER}?open=${encodeURIComponent(campaignId)}`);
          return;
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not update the campaign.');
          return;
        }
      }

      stashEmailStudioExport(payload.htmlBody, payload.subjectLine, {
        preheaderText: payload.preheaderText,
        plainTextBody: payload.plainTextBody,
        qaStatus: payload.qaStatus,
      });
      toast.success('Campaign-ready HTML exported. Opening the template editor…');
      navigate(`${ROUTES.MARKETING}?engageTab=templates&engagePanel=template-new`);
    })();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-2">
        <Link
          to={returnTo === 'builder' || campaignId ? ROUTES.MARKETING_BUILDER : ROUTES.MARKETING}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
        <span className="text-[10px] uppercase tracking-widest text-zinc-600">AI Email Studio</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <EmailStudioPage socket={socket} onExportHtmlToCampaign={handleExportToCampaign} />
      </div>
    </div>
  );
}
